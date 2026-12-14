from datetime import datetime, timedelta

from fastapi import HTTPException, UploadFile
from pyproj import Geod
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import settings
from .identity import employee, require
from .models import Event, Maintenance, Priority, Report, Role, Task, User, now
from .models import Status as S
from .schemas import CATEGORIES, Issue, Severity
from .storage import store

geod = Geod(ellps="WGS84")
EDGES = {
    S.NEW: {S.UNDER_REVIEW},
    S.UNDER_REVIEW: {S.APPROVED, S.REJECTED},
    S.APPROVED: {S.ASSIGNED},
    S.ASSIGNED: {S.IN_PROGRESS},
    S.IN_PROGRESS: {S.PENDING_VERIFICATION},
    S.PENDING_VERIFICATION: {S.RESOLVED, S.IN_PROGRESS},
}


def classify(points: int) -> Priority:
    return Priority.HIGH if points >= 5 else Priority.MEDIUM if points >= 3 else Priority.LOW


def score(category: str, severity: str, repeated: bool) -> tuple[int, dict]:
    value, label = {
        "minor": (1, "Hafif hasar"),
        "partial": (2, "Kısmi hasar"),
        "unknown": (2, "İlk değerlendirme"),
        "blocked": (3, "Kullanılamıyor"),
    }[severity]
    if severity == "blocked" and category in CATEGORIES[:2]:
        value, label = 5, "Bisiklet yolu kullanılamıyor"
    factors = [f"{label} (+{value})"]
    if repeated:
        value += 2
        factors.append(
            f"Son {settings.repeat_days} günde {settings.repeat_meters} m içinde benzer bildirim (+2)"
        )
    return value, dict(severity=severity, repeated=repeated, reasons=factors)


def recommend(db: Session, r: Report, severity: str):
    candidates = select(Report.longitude, Report.latitude).where(
        Report.category == r.category,
        Report.status != S.REJECTED,
        Report.id != r.id,
        Report.created_at >= r.created_at - timedelta(days=settings.repeat_days),
        Report.created_at < r.created_at,
        Report.is_demo == r.is_demo,
    )
    repeat = any(
        geod.inv(r.longitude, r.latitude, x, y)[2] <= settings.repeat_meters
        for x, y in db.execute(candidates)
    )
    r.priority_score, r.priority_factors = score(r.category, severity, repeat)
    r.suggested_priority = classify(r.priority_score)


def create(
    db: Session,
    body: Issue,
    photos: list[UploadFile],
    when: datetime | None = None,
    demo: bool = False,
    *,
    creator: User | None = None,
) -> Report:
    t = when or now()
    r = Report(**body.model_dump(), created_at=t, updated_at=t, status=S.NEW, is_demo=demo)
    recommend(db, r, "unknown")
    db.add(r)
    db.flush()
    uid = creator.id if creator else None
    db.add(
        Event(
            report_id=r.id,
            new_status=S.NEW,
            created_at=t,
            changed_by=uid,
            notes=f"Bakım sorumlusu {creator.full_name} kaydı oluşturdu." if creator else None,
        )
    )
    if photos:
        store(db, r, photos, uid, t)
    return r


def create_supervisor_report(
    db: Session,
    user: User,
    body: Issue,
    photos: list[UploadFile],
    severity: Severity,
    priority: Priority | None,
    worker_id: int | None,
    instructions: str,
) -> Report:
    require(user, Role.supervisor)
    if worker_id is None and instructions.strip():
        raise HTTPException(422, "Talimat eklemek için saha personeli seçin.")
    report = create(db, body, photos, creator=user)
    transition(db, report, user, S.UNDER_REVIEW, severity=severity)
    transition(db, report, user, S.APPROVED, priority=priority)
    if worker_id is not None:
        transition(db, report, user, S.ASSIGNED, worker_id=worker_id, note=instructions)
    return report


def transition(
    db: Session,
    r: Report,
    user: User,
    target: S,
    *,
    severity: str = "partial",
    priority: Priority | None = None,
    worker_id: int | None = None,
    note: str = "",
    photos: list[UploadFile] | None = None,
    when: datetime | None = None,
):
    previous = r.status
    worker_action = target == S.PENDING_VERIFICATION or (
        target == S.IN_PROGRESS and previous == S.ASSIGNED
    )
    require(user, Role.field_worker if worker_action else Role.supervisor)
    task = r.task
    if worker_action and (not task or task.assigned_to != user.id):
        raise HTTPException(403, "Görev size atanmadı.")
    if target not in EDGES.get(previous, set()):
        raise HTTPException(409, "Bu işlem güncel durumda yapılamaz.")
    t = when or now()
    note = note.strip()
    if (
        target == S.REJECTED or (previous == S.PENDING_VERIFICATION and target == S.IN_PROGRESS)
    ) and len(note) < 3:
        raise HTTPException(422, "Gerekçe gerekli.")
    if target == S.UNDER_REVIEW:
        recommend(db, r, severity)
        r.reviewed_by, r.reviewed_at = user.id, t
        note = " · ".join(r.priority_factors["reasons"])
    elif target == S.APPROVED:
        r.final_priority = priority or r.suggested_priority
        r.reviewed_by = user.id
    elif target == S.REJECTED:
        r.rejection_reason = note
        r.reviewed_by = user.id
    elif target == S.ASSIGNED:
        worker = employee(db, worker_id)
        if not worker.is_active or worker.role != Role.field_worker:
            raise HTTPException(422, "Etkin bir saha personeli seçin.")
        task = Task(
            report=r,
            assigned_by=user.id,
            worker=worker,
            status=target.value,
            instructions=note,
            assigned_at=t,
            created_at=t,
        )
        db.add(task)
        db.flush()
    elif target == S.IN_PROGRESS and previous == S.ASSIGNED:
        task.started_at = t
    elif target == S.PENDING_VERIFICATION:
        if not 10 <= len(note) <= 2000:
            raise HTTPException(422, "Bakım açıklaması 10–2000 karakter olmalı.")
        store(db, task, photos or [], user.id, t)
        task.submitted_at = t
        task.maintenance_description = note
    elif target == S.RESOLVED:
        task.completed_at = r.resolved_at = t
        db.add(
            Maintenance(
                report_id=r.id,
                task_id=task.id,
                performed_by=task.assigned_to,
                approved_by=user.id,
                description=task.maintenance_description,
                completed_at=t,
                created_at=t,
            )
        )
    if task:
        task.status = "COMPLETED" if target == S.RESOLVED else target.value
        task.updated_at = t
    r.status = target
    r.updated_at = t
    db.add(
        Event(
            report_id=r.id,
            task_id=task.id if task else None,
            previous_status=previous,
            new_status=target,
            changed_by=user.id,
            notes=note,
            created_at=t,
        )
    )
