from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, relationship
from sqlalchemy.orm import Mapped as M
from sqlalchemy.orm import mapped_column as col


def now() -> datetime:
    return datetime.now(UTC)


class Role(StrEnum):
    admin = "admin"
    supervisor = "supervisor"
    field_worker = "field_worker"


class Status(StrEnum):
    NEW = "NEW"
    UNDER_REVIEW = "UNDER_REVIEW"
    APPROVED = "APPROVED"
    ASSIGNED = "ASSIGNED"
    IN_PROGRESS = "IN_PROGRESS"
    PENDING_VERIFICATION = "PENDING_VERIFICATION"
    RESOLVED = "RESOLVED"
    REJECTED = "REJECTED"


class Priority(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class Base(DeclarativeBase):
    type_annotation_map = {
        datetime: DateTime(timezone=True),
        dict: JSONB,
        StrEnum: Enum(StrEnum, native_enum=False, create_constraint=True),
    }


class Row(Base):
    __abstract__ = True
    id: M[int] = col(primary_key=True)
    created_at: M[datetime] = col(default=now, index=True)


class Record(Row):
    __abstract__ = True
    updated_at: M[datetime] = col(default=now, onupdate=now)


class User(Record):
    __tablename__ = "users"
    full_name: M[str]
    email: M[str | None] = col(unique=True)
    password_hash: M[str | None]
    role: M[Role]
    district: M[str | None]
    is_active: M[bool] = col(default=True)
    version: M[int] = col(default=0)
    deleted_at: M[datetime | None]
    __table_args__ = (
        CheckConstraint(
            "(deleted_at IS NULL AND email IS NOT NULL AND password_hash IS NOT NULL) OR "
            "(deleted_at IS NOT NULL AND NOT is_active AND email IS NULL AND password_hash IS NULL)",
            name="user_account_state",
        ),
    )


class Infrastructure(Record):
    __tablename__ = "infrastructure"
    external_source_id: M[str] = col(unique=True)
    name: M[str]
    infrastructure_type: M[str] = col(index=True)
    district: M[str | None] = col(index=True)
    geometry: M[dict]
    source_properties: M[dict]
    source_url: M[str]
    imported_at: M[datetime] = col(default=now)
    length_m: M[float | None]
    __table_args__ = (CheckConstraint("infrastructure_type IN ('path','parking','repair')"),)


class Report(Record):
    __tablename__ = "reports"
    infrastructure_id: M[int | None] = col(ForeignKey("infrastructure.id"))
    category: M[str] = col(index=True)
    district: M[str] = col(index=True)
    latitude: M[float]
    longitude: M[float]
    description: M[str]
    status: M[Status] = col(default=Status.NEW, index=True)
    suggested_priority: M[Priority]
    final_priority: M[Priority | None] = col(
        Enum(Priority, name="final_priority", native_enum=False, create_constraint=True), index=True
    )
    priority_score: M[int]
    priority_factors: M[dict]
    rejection_reason: M[str | None]
    reviewed_by: M[int | None] = col(ForeignKey("users.id"))
    reviewed_at: M[datetime | None]
    resolved_at: M[datetime | None]
    is_demo: M[bool] = col(default=False)
    task: M["Task | None"] = relationship(back_populates="report")
    photos: M[list["Photo"]] = relationship()
    __table_args__ = (
        CheckConstraint("latitude BETWEEN 37.7 AND 39.5 AND longitude BETWEEN 25.8 AND 28.6"),
        CheckConstraint("priority_score>0"),
    )


class Task(Record):
    __tablename__ = "tasks"
    report_id: M[int] = col(ForeignKey("reports.id"), unique=True)
    assigned_to: M[int] = col(ForeignKey("users.id"), index=True)
    assigned_by: M[int] = col(ForeignKey("users.id"))
    status: M[str] = col(index=True)
    instructions: M[str | None]
    maintenance_description: M[str | None]
    assigned_at: M[datetime] = col(default=now)
    started_at: M[datetime | None]
    submitted_at: M[datetime | None]
    completed_at: M[datetime | None]
    report: M[Report] = relationship(back_populates="task")
    worker: M[User] = relationship(foreign_keys=[assigned_to])
    photos: M[list["Photo"]] = relationship()
    __table_args__ = (
        CheckConstraint("status IN ('ASSIGNED','IN_PROGRESS','PENDING_VERIFICATION','COMPLETED')"),
    )


class Maintenance(Row):
    __tablename__ = "maintenance_history"
    report_id: M[int] = col(ForeignKey("reports.id"), unique=True)
    task_id: M[int] = col(ForeignKey("tasks.id"), unique=True)
    performed_by: M[int] = col(ForeignKey("users.id"))
    approved_by: M[int] = col(ForeignKey("users.id"))
    description: M[str]
    completed_at: M[datetime]


class Photo(Row):
    __tablename__ = "photos"
    report_id: M[int | None] = col(ForeignKey("reports.id"), unique=True)
    task_id: M[int | None] = col(ForeignKey("tasks.id"), index=True)
    photo_type: M[str]
    original_filename: M[str]
    storage_path: M[str] = col(unique=True)
    content_type: M[str]
    file_size: M[int]
    uploaded_by: M[int | None] = col(ForeignKey("users.id"))
    __table_args__ = (
        CheckConstraint(
            "(photo_type='issue' AND report_id IS NOT NULL AND task_id IS NULL) OR (photo_type='work' AND report_id IS NULL AND task_id IS NOT NULL)"
        ),
    )


class Event(Row):
    __tablename__ = "status_history"
    report_id: M[int] = col(ForeignKey("reports.id"), index=True)
    task_id: M[int | None] = col(ForeignKey("tasks.id"))
    previous_status: M[str | None]
    new_status: M[str]
    changed_by: M[int | None] = col(ForeignKey("users.id"))
    notes: M[str | None]
