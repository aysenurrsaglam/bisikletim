from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .models import Priority, Role, Status

DISTRICTS = "Aliağa Balçova Bayındır Bayraklı Bergama Beydağ Bornova Buca Çeşme Çiğli Dikili Foça Gaziemir Güzelbahçe Karabağlar Karaburun Karşıyaka Kemalpaşa Kınık Kiraz Konak Menderes Menemen Narlıdere Ödemiş Seferihisar Selçuk Tire Torbalı Urla".split()
CATEGORIES = [
    "Bisiklet yolu hasarı",
    "Zemin bozulması",
    "Yol işaretleme sorunu",
    "Tamir istasyonu arızası",
    "Bisiklet park alanı hasarı",
    "Diğer",
]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")

    @field_validator(
        "district",
        "category",
        "description",
        "reason",
        "full_name",
        check_fields=False,
        mode="before",
    )
    @classmethod
    def validate_field(cls, v, info):
        if isinstance(v, str):
            v = v.strip()
            choices = {"district": DISTRICTS, "category": CATEGORIES}.get(info.field_name)
            if choices and v not in choices:
                raise ValueError("Geçersiz seçim")
        return v


class Login(Input):
    email: str = Field(max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=1, max_length=128)


class Employee(Login):
    full_name: str = Field(min_length=2, max_length=100)
    role: Role
    district: str | None = None
    is_active: bool = True
    password: str = Field(min_length=10, max_length=128)


class Edit(Employee):
    password: str | None = Field(default=None, min_length=10, max_length=128)


class EmployeeReference(BaseModel, from_attributes=True):
    id: int
    full_name: str


class Profile(EmployeeReference):
    email: str
    role: Role
    district: str | None
    is_active: bool


class Issue(Input):
    category: str
    district: str
    description: str = Field(min_length=10, max_length=2000)
    latitude: float = Field(ge=37.7, le=39.5)
    longitude: float = Field(ge=25.8, le=28.6)
    infrastructure_id: int | None = None


Severity = Literal["minor", "partial", "blocked"]


class Conditions(Input):
    severity: Severity


class Approval(Input):
    priority: Priority


class Reason(Input):
    reason: str = Field(min_length=3, max_length=1000)


class Assignment(Input):
    worker_id: int
    instructions: str = Field(default="", max_length=1000)


class Filters(Input):
    page: int = Field(default=1, ge=1)
    size: int = Field(default=10, ge=1, le=100)
    q: str = Field(default="", max_length=120)
    district: str | None = None
    category: str | None = None
    status: Status | None = None
    priority: Priority | None = None
    worker_id: int | None = None
    start: date | None = None
    end: date | None = None
    sort: Literal["newest", "oldest", "priority", "district", "activity"] = "newest"
    pending: bool = False

    @model_validator(mode="after")
    def range_valid(self):
        if self.start and self.end and self.start > self.end:
            raise ValueError("Tarih aralığı geçersiz")
        return self


class Picture(BaseModel, from_attributes=True):
    id: int
    created_at: datetime


class Work(BaseModel, from_attributes=True):
    id: int
    assigned_to: int
    worker: EmployeeReference
    status: str
    instructions: str | None
    maintenance_description: str | None
    assigned_at: datetime
    started_at: datetime | None
    submitted_at: datetime | None
    completed_at: datetime | None
    photos: list[Picture]


class Case(Issue):
    model_config = ConfigDict(from_attributes=True)
    id: int
    status: Status
    suggested_priority: Priority
    final_priority: Priority | None
    priority_score: int
    priority_factors: dict
    rejection_reason: str | None
    reviewed_by: int | None
    created_at: datetime
    resolved_at: datetime | None
    updated_at: datetime
    is_demo: bool
    task: Work | None
    photos: list[Picture]


class Page(BaseModel):
    items: list[Case]
    total: int
    page: int
    size: int


class Change(BaseModel):
    new_status: Status
    previous_status: str | None
    changed_by: int | None
    notes: str | None
    created_at: datetime


class History(BaseModel):
    id: int
    report_id: int
    task_id: int
    performed_by: int
    approved_by: int
    description: str
    completed_at: datetime


class Options(BaseModel):
    categories: list[str]
    districts: list[str]
    max_mb: int
    demo: bool


class Summary(BaseModel):
    path: int
    parking: int
    repair: int
    km: float


class FeatureProperties(BaseModel):
    kind: Literal["path", "parking", "repair"]
    name: str
    district: str | None
    source: str
    length: float | None
    details: dict


class Feature(BaseModel):
    type: Literal["Feature"]
    id: int
    geometry: dict
    properties: FeatureProperties


class Collection(BaseModel):
    type: Literal["FeatureCollection"]
    features: list[Feature]


class Count(BaseModel):
    name: str
    value: int


class Performance(Count):
    active: int


class Marker(BaseModel):
    id: int
    latitude: float
    longitude: float
    status: Status
    priority: Priority


class Overview(BaseModel):
    total: int
    pending: int
    demo: bool | None
    response: float | None
    resolution: float | None
    district: list[Count]
    category: list[Count]
    priority: list[Count]
    status: list[Count]
    trends: list[Count]
    personnel: list[Performance] = Field(default_factory=list)
    locations: list[Marker] = Field(default_factory=list)
