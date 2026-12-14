import secrets
from collections import defaultdict, deque
from datetime import timedelta
from threading import Lock
from time import monotonic
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import case, select, text
from sqlalchemy.orm import Session

from .db import session, settings
from .models import Role, Task, User, now
from .schemas import Edit, Employee, Login, Profile

router = APIRouter()
DB = Annotated[Session, Depends(session)]
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_urlsafe())
limits = defaultdict(deque)
mutex = Lock()


def throttle(request: Request, kind: str, count: int):
    key = (kind, request.client.host if request.client else "local")
    with mutex:
        t = monotonic()
        for k in list(limits):
            queue = limits[k]
            while queue and queue[0] < t - 60:
                queue.popleft()
            if not queue:
                del limits[k]
        if len(limits[key]) >= count:
            raise HTTPException(429, "Çok fazla deneme. Bir dakika bekleyin.")
        limits[key].append(t)


def current(db: DB, request: Request) -> User:
    denied = HTTPException(401, "Personel girişi gerekli.")
    try:
        claims = jwt.decode(
            request.cookies.get("session", ""),
            settings.jwt_secret,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "csrf", "version"]},
        )
    except jwt.InvalidTokenError:
        raise denied from None
    user = db.get(User, int(claims["sub"]))
    if not user or user.deleted_at or not user.is_active or user.version != claims["version"]:
        raise denied
    if request.method != "GET" and not secrets.compare_digest(
        request.headers.get("X-CSRF", "").encode(), claims["csrf"].encode()
    ):
        raise HTTPException(403, "Oturumu yenileyin.")
    return user


Staff = Annotated[User, Depends(current)]


def require(user: User, *roles: Role):
    if user.role not in roles:
        raise HTTPException(403, "Bu işlem için yetkiniz yok.")


@router.post("/auth/login")
def login(body: Login, request: Request, response: Response, db: DB) -> Profile:
    throttle(request, "login", settings.login_limit)
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    try:
        hasher.verify(user.password_hash if user else dummy, body.password)
    except VerificationError:
        user = None
    if not user or not user.is_active:
        raise HTTPException(401, "E-posta veya parola hatalı ya da hesap pasif.")
    csrf = secrets.token_urlsafe()
    token = jwt.encode(
        dict(
            sub=str(user.id),
            exp=now() + timedelta(minutes=settings.session_minutes),
            csrf=csrf,
            version=user.version,
        ),
        settings.jwt_secret,
        algorithm="HS256",
    )
    for key, value in [("session", token), ("csrf", csrf)]:
        response.set_cookie(
            key,
            value,
            httponly=key == "session",
            secure=settings.secure_cookie,
            samesite="strict",
            max_age=60 * settings.session_minutes,
        )
    return user


@router.get("/auth/me")
def me(user: Staff) -> Profile:
    return user


@router.post("/auth/logout")
def logout(user: Staff, response: Response, db: DB) -> dict[str, bool]:
    user.version += 1
    db.commit()
    for key in ("csrf", "session"):
        response.delete_cookie(key)
    return {"ok": True}


@router.get("/users")
def users(db: DB, user: Staff) -> list[Profile]:
    require(user, Role.admin, Role.supervisor)
    query = select(User).where(User.deleted_at.is_(None))
    if user.role == Role.supervisor:
        query = query.where(User.role == Role.field_worker, User.is_active)
    else:
        role_order = case(
            (User.role == Role.admin, 0),
            (User.role == Role.supervisor, 1),
            (User.role == Role.field_worker, 2),
            else_=3,
        )
        query = query.order_by(role_order)
    return db.scalars(query.order_by(User.full_name, User.id)).all()


@router.get("/users/{uid}")
def show(uid: int, user: Staff, db: DB) -> Profile:
    require(user, Role.admin)
    return employee(db, uid)


def employee(db: Session, uid: int) -> User:
    obj = db.get(User, uid, with_for_update=True)
    if not obj or obj.deleted_at is not None:
        raise HTTPException(404, "Personel bulunamadı.")
    return obj


def save(db: Session, obj: User, data: Edit | Employee) -> User:
    for key, value in data.model_dump(exclude={"password"}).items():
        setattr(obj, key, value)
    obj.email = obj.email.lower()
    if data.password:
        obj.password_hash = hasher.hash(data.password)
    db.add(obj)
    db.commit()
    return obj


@router.post("/users", status_code=201)
def create(body: Employee, db: DB, user: Staff) -> Profile:
    require(user, Role.admin)
    return save(db, User(), body)


def lock_employee_change(db: Session, user: User, uid: int, active_role: Role | None) -> User:
    require(user, Role.admin)
    db.execute(text("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE"))
    db.refresh(user)
    require(user, Role.admin)
    if not user.is_active:
        raise HTTPException(403, "Hesabınız etkin değil.")
    obj = employee(db, uid)
    if obj.is_active and obj.role == Role.admin and active_role != Role.admin:
        if not db.scalar(
            select(User.id).where(User.id != uid, User.role == Role.admin, User.is_active)
        ):
            raise HTTPException(409, "Son etkin yönetici devre dışı bırakılamaz.")
    if active_role != Role.field_worker and db.scalar(
        select(Task.id).where(Task.assigned_to == uid, Task.status != "COMPLETED")
    ):
        raise HTTPException(409, "Önce bu personele atanmış tüm açık görevleri tamamlayın.")
    return obj


@router.patch("/users/{uid}")
def edit(uid: int, body: Edit, db: DB, user: Staff) -> Profile:
    obj = lock_employee_change(db, user, uid, body.role if body.is_active else None)
    obj.version += 1
    return save(db, obj, body)


@router.delete("/users/{uid}", status_code=204)
def delete_employee(uid: int, db: DB, user: Staff) -> Response:
    obj = lock_employee_change(db, user, uid, None)
    if obj.id == user.id:
        raise HTTPException(409, "Kendi hesabınızı silemezsiniz.")
    obj.is_active = False
    obj.deleted_at = now()
    obj.email = obj.password_hash = obj.district = None
    obj.version += 1
    db.commit()
    return Response(status_code=204)
