from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import ValidationError
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from . import queries, storage, workflow
from . import schemas as s
from .db import settings
from .identity import DB, Staff, require, throttle
from .identity import router as auth
from .models import Event, Maintenance, Photo, Priority, Report, Role, Task
from .models import Infrastructure as I
from .models import Status as S

app = FastAPI(title="BİSİKLETİM", version="1.0")
api = APIRouter(prefix="/api/v1")
api.include_router(auth)
Filters = Annotated[s.Filters, Query()]


@app.exception_handler(RequestValidationError)
@app.exception_handler(ValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {
            "detail": "Bilgiler geçersiz. Seçimleri, koordinatları ve metin uzunluklarını kontrol edin."
        },
        status_code=422,
    )


@app.exception_handler(IntegrityError)
async def conflict(request, exc):
    return JSONResponse({"detail": "Kayıt zaten var veya ilişkili veri geçersiz."}, status_code=409)


@api.get("/health")
def health() -> dict:
    return {"ok": True}


@api.get("/ready")
def ready(db: DB) -> dict:
    db.execute(text("SELECT 1 FROM reports LIMIT 1"))
    return {
        "ok": True,
        "isolated": settings.environment == "test" and settings.db_name == "bike_e2e",
    }


@api.get("/options")
def options() -> s.Options:
    return dict(
        categories=s.CATEGORIES,
        districts=s.DISTRICTS,
        max_mb=settings.max_mb,
        demo=bool(settings.demo_password),
    )


@api.get("/infrastructure")
@api.get("/infrastructure/geojson")
def infrastructure(db: DB) -> s.Collection:
    return dict(
        type="FeatureCollection",
        features=[
            dict(
                type="Feature",
                id=row.id,
                geometry=row.geometry,
                properties=dict(
                    kind=row.infrastructure_type,
                    name=row.name,
                    district=row.district,
                    source=row.source_url,
                    length=row.length_m,
                    details=row.source_properties,
                ),
            )
            for row in db.scalars(select(I).order_by(I.id))
        ],
    )


@api.get("/infrastructure/summary")
def summary(db: DB) -> s.Summary:
    result = dict(path=0, parking=0, repair=0, km=0)
    for kind, n, length in db.execute(
        select(I.infrastructure_type, func.count(), func.sum(I.length_m)).group_by(
            I.infrastructure_type
        )
    ):
        result[kind] = n
        if length:
            result["km"] = round(length / 1000, 1)
    return result


def issue_form(
    category: Annotated[str, Form()],
    district: Annotated[str, Form()],
    latitude: Annotated[float, Form()],
    longitude: Annotated[float, Form()],
    description: Annotated[str, Form()],
    infrastructure_id: Annotated[int | None, Form()] = None,
) -> s.Issue:
    return s.Issue(
        category=category,
        district=district,
        latitude=latitude,
        longitude=longitude,
        description=description,
        infrastructure_id=infrastructure_id,
    )


@api.post("/reports", status_code=201)
def submit_report(
    db: DB,
    request: Request,
    body: Annotated[s.Issue, Depends(issue_form)],
    photo: Annotated[list[UploadFile] | None, File()] = None,
) -> dict[str, bool]:
    throttle(request, "report", settings.report_limit)
    workflow.create(db, body, photo or [])
    storage.commit(db)
    return {"ok": True}


@api.post("/reports/supervisor", status_code=201)
def supervisor_report(
    db: DB,
    user: Staff,
    body: Annotated[s.Issue, Depends(issue_form)],
    severity: Annotated[s.Severity, Form()],
    priority: Annotated[Priority | None, Form()] = None,
    worker_id: Annotated[int | None, Form(gt=0)] = None,
    instructions: Annotated[str, Form(max_length=1000)] = "",
    photo: Annotated[list[UploadFile] | None, File()] = None,
) -> s.Case:
    report = workflow.create_supervisor_report(
        db, user, body, photo or [], severity, priority, worker_id, instructions
    )
    storage.commit(db)
    return report


def find(
    db: DB, user, rid: int | None = None, tid: int | None = None, lock: bool = False
) -> Report:
    stmt = select(Report).where(
        Report.id
        == (select(Task.report_id).where(Task.id == tid).scalar_subquery() if tid else rid)
    )
    if lock:
        stmt = stmt.with_for_update()
    obj = db.scalar(stmt)
    if not obj:
        raise HTTPException(404, "Kayıt bulunamadı.")
    if user.role == Role.field_worker and (not obj.task or obj.task.assigned_to != user.id):
        raise HTTPException(403, "Görev size atanmadı.")
    return obj


@api.get("/reports")
def reports(db: DB, user: Staff, f: Filters) -> s.Page:
    require(user, Role.admin, Role.supervisor)
    return queries.listing(db, user, f)


@api.get("/reports/{rid}")
def report(rid: int, db: DB, user: Staff) -> s.Case:
    require(user, Role.admin, Role.supervisor)
    return find(db, user, rid)


@api.get("/reports/{rid}/history")
def history(rid: int, db: DB, user: Staff) -> list[s.Change]:
    find(db, user, rid)
    return db.scalars(select(Event).where(Event.report_id == rid).order_by(Event.id)).all()


def change(db, user, target: S, rid=None, tid=None, **kwargs):
    obj = find(db, user, rid, tid, True)
    workflow.transition(db, obj, user, target, **kwargs)
    storage.commit(db)
    return obj


@api.post("/reports/{rid}/review")
def review(rid: int, body: s.Conditions, db: DB, user: Staff) -> s.Case:
    return change(db, user, S.UNDER_REVIEW, rid, severity=body.severity)


@api.post("/reports/{rid}/approve")
def approve(rid: int, body: s.Approval, db: DB, user: Staff) -> s.Case:
    return change(db, user, S.APPROVED, rid, priority=body.priority)


@api.post("/reports/{rid}/reject")
def reject(rid: int, body: s.Reason, db: DB, user: Staff) -> s.Case:
    return change(db, user, S.REJECTED, rid, note=body.reason)


@api.post("/reports/{rid}/assign")
def assign(rid: int, body: s.Assignment, db: DB, user: Staff) -> s.Case:
    return change(db, user, S.ASSIGNED, rid, worker_id=body.worker_id, note=body.instructions)


@api.get("/tasks")
@api.get("/tasks/my")
def tasks(db: DB, user: Staff, f: Filters) -> s.Page:
    return queries.listing(db, user, f, True)


@api.get("/tasks/{tid}")
def task(tid: int, db: DB, user: Staff) -> s.Case:
    return find(db, user, tid=tid)


@api.post("/tasks/{tid}/start")
def start(tid: int, db: DB, user: Staff) -> s.Case:
    require(user, Role.field_worker)
    return change(db, user, S.IN_PROGRESS, tid=tid)


@api.post("/tasks/{tid}/submit")
def submit(
    tid: int,
    db: DB,
    user: Staff,
    description: Annotated[str, Form()],
    photos: Annotated[list[UploadFile], File()],
) -> s.Case:
    return change(db, user, S.PENDING_VERIFICATION, tid=tid, note=description, photos=photos)


@api.post("/tasks/{tid}/verify")
def verify(tid: int, db: DB, user: Staff) -> s.Case:
    return change(db, user, S.RESOLVED, tid=tid)


@api.post("/tasks/{tid}/return")
def correction(tid: int, body: s.Reason, db: DB, user: Staff) -> s.Case:
    require(user, Role.supervisor)
    return change(db, user, S.IN_PROGRESS, tid=tid, note=body.reason)


@api.get("/maintenance")
def maintenance(
    db: DB,
    user: Staff,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    report_id: int | None = None,
) -> list[s.History]:
    stmt = select(Maintenance)
    if user.role == Role.field_worker:
        stmt = stmt.where(Maintenance.performed_by == user.id)
    if report_id:
        stmt = stmt.where(Maintenance.report_id == report_id)
    return db.scalars(
        stmt.order_by(Maintenance.completed_at.desc()).offset((page - 1) * size).limit(size)
    ).all()


@api.get("/maintenance/{mid}")
def record(mid: int, db: DB, user: Staff) -> s.History:
    obj = db.get(Maintenance, mid)
    if not obj:
        raise HTTPException(404, "Bakım kaydı bulunamadı.")
    find(db, user, obj.report_id)
    return obj


@api.get("/photos/{pid}")
def photo(pid: int, db: DB, user: Staff):
    obj = db.get(Photo, pid)
    if obj:
        find(db, user, obj.report_id, obj.task_id)
        path = settings.upload_dir / obj.storage_path
        if path.resolve().parent == settings.upload_dir.resolve() and path.is_file():
            return FileResponse(
                path,
                media_type=obj.content_type,
                headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
            )
    raise HTTPException(404, "Fotoğraf bulunamadı.")


@api.get("/analytics/overview")
def overview(db: DB, user: Staff, f: Filters) -> s.Overview:
    return queries.analytics(db, user, f)


@api.get("/analytics/{metric}")
def group(metric: str, db: DB, user: Staff, f: Filters) -> list[dict]:
    require(user, Role.admin, Role.supervisor)
    key = {
        "by-district": "district",
        "by-category": "category",
        "by-status": "status",
        "trends": "trends",
        "personnel-performance": "personnel",
        "by-priority": "priority",
    }.get(metric)
    if not key:
        raise HTTPException(404, "Rapor bulunamadı.")
    return queries.analytics(db, user, f)[key]


app.include_router(api)
