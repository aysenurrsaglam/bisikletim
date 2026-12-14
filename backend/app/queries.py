from datetime import datetime, time
from zoneinfo import ZoneInfo

from sqlalchemy import String, case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from .models import Report as R
from .models import Role, User
from .models import Status as S
from .models import Task as T
from .schemas import Filters, Page

TZ = ZoneInfo("Europe/Istanbul")
P = func.coalesce(R.final_priority, R.suggested_priority)
pending = R.status.not_in([S.RESOLVED, S.REJECTED])


def conditions(f: Filters, user: User, tasks: bool = False) -> list:
    result = []
    if tasks:
        result.append(T.id.is_not(None))
    if user.role == Role.field_worker:
        result.append(T.assigned_to == user.id)
    if f.pending:
        result.append(pending)
    if f.q:
        result.append(
            or_(
                *(
                    col.icontains(f.q, autoescape=True)
                    for col in (
                        R.description,
                        R.district,
                        R.category,
                        R.id.cast(String),
                        User.full_name,
                    )
                )
            )
        )
    for col, val in (
        (R.district, f.district),
        (R.category, f.category),
        (R.status, f.status),
        (P, f.priority),
        (T.assigned_to, f.worker_id),
    ):
        if val is not None:
            result.append(col == val)
    if f.start:
        result.append(R.created_at >= datetime.combine(f.start, time.min, TZ))
    if f.end:
        result.append(R.created_at <= datetime.combine(f.end, time.max, TZ))
    return result


def query(*fields):
    return (
        select(*fields)
        .select_from(R)
        .outerjoin(T, T.report_id == R.id)
        .outerjoin(User, T.assigned_to == User.id)
    )


def listing(db: Session, user: User, f: Filters, tasks: bool = False) -> Page:
    where = conditions(f, user, tasks)
    count = db.scalar(query(func.count()).where(*where))
    date = T.assigned_at if tasks else R.created_at
    order = {
        "newest": date.desc(),
        "activity": R.updated_at.desc(),
        "oldest": date.asc(),
        "priority": case((P == "HIGH", 0), (P == "MEDIUM", 1), else_=2),
        "district": R.district,
    }[f.sort]
    stmt = (
        query(R)
        .where(*where)
        .options(
            selectinload(R.photos),
            selectinload(R.task).selectinload(T.worker),
            selectinload(R.task).selectinload(T.photos),
        )
        .order_by(order, R.id.desc())
        .offset((f.page - 1) * f.size)
        .limit(f.size)
    )
    return Page(items=db.scalars(stmt).all(), total=count, page=f.page, size=f.size)


def analytics(db: Session, user: User, f: Filters) -> dict:
    where = conditions(f, user)

    def hours(column):
        return func.round(func.avg(func.extract("epoch", column - R.created_at)) / 3600, 1)

    totals = (
        db.execute(
            query(
                func.count().label("total"),
                func.count().filter(pending).label("pending"),
                hours(T.started_at).label("response"),
                hours(R.resolved_at).label("resolution"),
                func.bool_or(R.is_demo).label("demo"),
            ).where(*where)
        )
        .mappings()
        .one()
    )

    def grouped(col, sort=None, extra=()):
        stmt = (
            query(col.label("name"), func.count().label("value"))
            .where(*where, *extra)
            .group_by(col)
            .order_by(sort if sort is not None else func.count().desc())
        )
        return [dict(row) for row in db.execute(stmt).mappings()]

    month = func.to_char(func.timezone("Europe/Istanbul", R.created_at), "YYYY-MM")
    result = dict(totals)
    result.update(
        district=grouped(R.district),
        category=grouped(R.category),
        status=grouped(R.status),
        priority=grouped(P),
        trends=grouped(month, month),
    )
    if user.role != Role.field_worker:
        stmt = (
            query(
                User.full_name.label("name"),
                func.count().filter(R.status == S.RESOLVED).label("value"),
                func.count().filter(pending).label("active"),
            )
            .where(*where, T.id.is_not(None))
            .group_by(User.id)
            .order_by(User.full_name)
        )
        result["personnel"] = [dict(row) for row in db.execute(stmt).mappings()]
        result["locations"] = [
            dict(row)
            for row in db.execute(
                query(R.id, R.latitude, R.longitude, R.status, P.label("priority"))
                .where(*where)
                .limit(500)
            ).mappings()
        ]
    return result
