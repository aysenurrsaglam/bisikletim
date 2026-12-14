from datetime import timedelta
from io import BytesIO

import pytest
from conftest import PASSWORD
from PIL import Image
from sqlalchemy import func, select

from app.db import settings
from app.models import Maintenance, Priority, Report, User
from app.schemas import CATEGORIES
from app.scripts.import_infrastructure import DATA, PORTAL, ingest
from app.workflow import classify, score

issue = dict(
    district="Bornova",
    category=CATEGORIES[0],
    description="Yolda büyük bir çukur var.",
    latitude=38.45,
    longitude=27.2,
)


def picture():
    output = BytesIO()
    Image.new("RGB", (80, 60), "red").save(output, "PNG")
    return ("test.png", output.getvalue(), "image/png")


def create(c, **overrides):
    r = c.post("reports", data={**issue, **overrides}, files={"photo": picture()})
    assert r.status_code == 201 and r.json() == {"ok": True}
    return c.get("reports").json()["items"][0]


def test_identity(clients, db):
    c = clients()
    assert c.get("reports").status_code == 401
    for name, pw in [("inactive", PASSWORD), ("boss", "bad")]:
        assert (
            c.post("auth/login", json={"email": name + "@bike.test", "password": pw}).status_code
            == 401
        )
    boss = clients("boss")
    assert boss.get("auth/me").json()["role"] == "supervisor"
    assert boss.post("auth/logout", headers={"X-CSRF": "bad"}).status_code == 403
    assert boss.post("auth/logout").is_success
    assert boss.get("auth/me").status_code == 401
    worker = clients("ada")
    assert worker.get("reports").status_code == 403
    obj = db.scalar(select(User).filter_by(full_name="ada"))
    obj.is_active = False
    db.commit()
    assert worker.get("tasks").status_code == 401


def test_personnel_order_and_visibility(clients):
    staff = clients("admin").get("users").json()
    assert [(u["role"], u["full_name"]) for u in staff] == [
        ("admin", "admin"),
        ("supervisor", "boss"),
        ("field_worker", "ada"),
        ("field_worker", "efe"),
        ("field_worker", "inactive"),
    ]
    workers = clients("boss").get("users").json()
    assert [u["full_name"] for u in workers] == ["ada", "efe"]


def test_accounts(clients):
    c = clients("admin")
    me = c.get("auth/me").json()
    uid = me.pop("id")
    assert c.patch(f"users/{uid}", json={**me, "is_active": False}).status_code == 409
    res = c.post("users", json={**me, "email": "test@example.com", "password": PASSWORD})
    assert res.status_code == 201 and "password_hash" not in res.json()
    assert c.patch(f"users/{uid}", json={**me, "role": "supervisor"}).status_code == 200


def test_delete_employee_access_and_email_reuse(clients, db):
    admin = clients("admin")
    worker = clients("ada")
    supervisor = clients("boss")
    profile = worker.get("auth/me").json()
    uid = profile.pop("id")
    path = f"users/{uid}"
    assert clients().delete(path).status_code == 401
    assert worker.delete(path).status_code == 403
    assert supervisor.delete(path).status_code == 403
    assert admin.delete(path, headers={"X-CSRF": "bad"}).status_code == 403
    assert admin.delete(path).status_code == 204
    deleted = db.get(User, uid)
    assert deleted.deleted_at and not deleted.is_active
    assert deleted.email is None and deleted.password_hash is None
    assert worker.get("auth/me").status_code == 401
    assert (
        clients()
        .post("auth/login", json={"email": profile["email"], "password": PASSWORD})
        .status_code
        == 401
    )
    for staff in [admin, supervisor]:
        assert uid not in [item["id"] for item in staff.get("users").json()]
    assert admin.get(path).status_code == 404
    assert admin.patch(path, json=profile).status_code == 404
    assert admin.delete(path).status_code == 404
    replacement = admin.post("users", json={**profile, "password": PASSWORD})
    assert replacement.status_code == 201 and replacement.json()["id"] != uid


def test_cannot_delete_own_or_last_admin(clients):
    admin = clients("admin")
    profile = admin.get("auth/me").json()
    path = f"users/{profile.pop('id')}"
    assert admin.delete(path).status_code == 409
    other = admin.post("users", json={**profile, "email": "second@bike.test", "password": PASSWORD})
    assert other.status_code == 201
    assert admin.delete(path).status_code == 409
    assert admin.delete(f"users/{other.json()['id']}").status_code == 204
    assert admin.get("auth/me").is_success


@pytest.mark.parametrize(
    "bad",
    [
        {"latitude": -1},
        {"longitude": 181},
        {"category": "bad"},
        {"district": "Ankara"},
        {"description": "     "},
    ],
)
def test_validation(clients, bad):
    assert clients().post("reports", data={**issue, **bad}).status_code == 422


def test_uploads_and_limit(clients, monkeypatch):
    c = clients()
    monkeypatch.setattr(settings, "report_limit", 2)
    assert (
        c.post("reports", data=issue, files={"photo": ("x.jpg", b"bad", "image/jpeg")}).status_code
        == 422
    )
    assert not list(settings.upload_dir.iterdir())
    assert c.post("reports", data=issue).status_code == 201
    assert c.post("reports", data=issue).status_code == 429


def test_rejection_and_repeat(clients):
    c = clients("boss")
    a = create(c)
    assert create(c, latitude=38.451)["priority_score"] == 4
    assert create(c, latitude=38.47)["priority_score"] == 2
    path = f"reports/{a['id']}/"
    assert c.post(path + "approve", json={"priority": "LOW"}).status_code == 409
    assert c.post(path + "review", json={"severity": "minor"}).is_success
    assert c.post(path + "reject", json={"reason": " "}).status_code == 422
    assert c.post(path + "reject", json={"reason": "Çift kayıt"}).json()["status"] == "REJECTED"
    assert c.get("analytics/overview").json()["pending"] == 2


def test_lifecycle(clients, db):
    c = clients("boss")
    worker, other = clients("ada"), clients("efe")
    r = create(c)
    rid = r["id"]
    path = f"reports/{rid}/"
    photo = "photos/" + str(r["photos"][0]["id"])
    assert clients().get(photo).status_code == 401
    assert c.get(photo).headers["content-type"] == "image/jpeg"
    assert (
        c.post(path + "review", json={"severity": "blocked"}).json()["suggested_priority"] == "HIGH"
    )
    assert c.post(path + "approve", json={"priority": "LOW"}).json()["final_priority"] == "LOW"
    uid = worker.get("auth/me").json()["id"]
    assignment = {"worker_id": uid}
    assert (
        c.post(path + "assign", json={"worker_id": c.get("auth/me").json()["id"]}).status_code
        == 422
    )
    result = c.post(path + "assign", json=assignment).json()
    admin = clients("admin")
    assert admin.delete(f"users/{uid}").status_code == 409
    assert c.post(path + "assign", json=assignment).status_code == 409
    task = "tasks/" + str(result["task"]["id"])
    assert worker.get(photo).status_code == 200
    assert other.get(photo).status_code == 403
    assert other.get(task).status_code == 403
    assert other.post(task + "/start").status_code == 403
    assert other.get("tasks/my").json()["total"] == 0
    assert worker.post(task + "/start").json()["status"] == "IN_PROGRESS"
    assert worker.post(task + "/submit", data=issue).status_code == 422
    for correction in (True, False):
        submitted = worker.post(
            task + "/submit", data={"description": "Yol onarıldı."}, files={"photos": picture()}
        )
        assert submitted.json()["status"] == "PENDING_VERIFICATION"
        if correction:
            assert c.post(task + "/return", json={"reason": ""}).status_code == 422
            assert (
                c.post(task + "/return", json={"reason": "Kontrol edin."}).json()["status"]
                == "IN_PROGRESS"
            )
    assert worker.post(task + "/verify").status_code == 403
    assert c.post(task + "/verify").json()["status"] == "RESOLVED"
    assert c.post(task + "/verify").status_code == 409
    assert db.scalar(select(func.count(Maintenance.id))) == 1
    assert len(c.get(path + "history").json()) == 9
    assert len(worker.get("maintenance").json()) == 1 and not other.get("maintenance").json()
    report = db.get(Report, rid)
    report.task.started_at = report.created_at + timedelta(hours=2)
    report.resolved_at = report.created_at + timedelta(hours=5)
    db.commit()
    metrics = c.get("analytics/overview?district=Bornova&worker_id=" + str(uid)).json()
    assert float(metrics["response"]) == 2 and float(metrics["resolution"]) == 5
    assert metrics["pending"] == 0 and metrics["personnel"][0]["value"] == 1
    assert c.get("analytics/overview?district=Konak").json()["total"] == 0
    assert admin.delete(f"users/{uid}").status_code == 204
    assert admin.get(task).json()["task"]["worker"]["full_name"] == "ada"
    assert admin.get("maintenance").json()[0]["performed_by"] == uid
    assert admin.get("analytics/overview").json()["personnel"] == metrics["personnel"]


@pytest.mark.parametrize(
    "points,expected",
    [(1, "LOW"), (2, "LOW"), (3, "MEDIUM"), (4, "MEDIUM"), (5, "HIGH"), (7, "HIGH")],
)
def test_priority(points, expected):
    assert classify(points) == Priority(expected)
    assert score(CATEGORIES[3], "blocked", False)[0] == 3
    assert score(CATEGORIES[4], "minor", True)[0] == 3


def test_gis(db):
    path = DATA / "raw/bisikletyollari.geojson"
    assert ingest(db, path, "path", PORTAL)["imported"] == 50
    assert ingest(db, path, "path", PORTAL)["skipped"] == 50


def test_catalog_and_limits(clients, monkeypatch):
    c = clients()
    options = c.get("options").json()
    assert len(options["districts"]) == 30 and len(options["categories"]) == 6
    assert c.get("infrastructure/geojson").json()["features"] == []
    assert c.get("infrastructure/summary").json()["km"] == 0
    assert c.post("reports", data=issue, files=[("photo", picture())] * 2).status_code == 422
    monkeypatch.setattr(settings, "login_limit", 1)
    assert (
        c.post("auth/login", json={"email": "boss@bike.test", "password": "bad"}).status_code == 401
    )
    assert (
        c.post("auth/login", json={"email": "boss@bike.test", "password": "bad"}).status_code == 429
    )


def test_geometry_reprojection_and_invalid(db, tmp_path):
    import json

    from pyproj import Transformer

    x, y = Transformer.from_crs(4326, 3857, always_xy=True).transform(27.14, 38.42)
    path = tmp_path / "points.geojson"
    feature = {
        "type": "Feature",
        "id": 18,
        "properties": {"name": "Test"},
        "geometry": {"type": "Point", "coordinates": [x, y]},
    }
    path.write_text(json.dumps({"type": "FeatureCollection", "features": [feature, {}]}))
    result = ingest(db, path, "repair", "fixture", "EPSG:3857")
    assert result["imported"] == result["invalid"] == 1
    from app.models import Infrastructure

    point = db.scalar(select(Infrastructure))
    assert point.geometry["coordinates"] == pytest.approx([27.14, 38.42])


def test_supervisor_creates_and_assigns(clients):
    supervisor = clients("boss")
    worker = clients("ada")
    uid = supervisor.get("auth/me").json()["id"]
    worker_id = worker.get("auth/me").json()["id"]
    data = dict(
        **issue,
        severity="blocked",
        priority="MEDIUM",
        worker_id=worker_id,
        instructions="Yüzeyi kontrol edin.",
    )
    result = supervisor.post("reports/supervisor", data=data, files={"photo": picture()})
    assert result.status_code == 201, result.text
    report = result.json()
    assert report["status"] == "ASSIGNED" and report["reviewed_by"] == uid
    assert report["suggested_priority"] == "HIGH" and report["final_priority"] == "MEDIUM"
    task = report["task"]
    assert task["assigned_to"] == worker_id and task["instructions"] == data["instructions"]
    events = supervisor.get(f"reports/{report['id']}/history").json()
    assert [e["new_status"] for e in events] == ["NEW", "UNDER_REVIEW", "APPROVED", "ASSIGNED"]
    assert all(e["changed_by"] == uid for e in events)
    assert worker.get(f"photos/{report['photos'][0]['id']}").status_code == 200
    assert clients("efe").get(f"tasks/{task['id']}").status_code == 403
    assert worker.post(f"tasks/{task['id']}/start").json()["status"] == "IN_PROGRESS"


def test_supervisor_assigns_later(clients):
    supervisor = clients("boss")
    result = supervisor.post("reports/supervisor", data={**issue, "severity": "minor"})
    assert result.status_code == 201
    report = result.json()
    assert report["status"] == "APPROVED" and report["task"] is None
    assert report["final_priority"] == report["suggested_priority"] == "LOW"
    uid = supervisor.get("users").json()[0]["id"]
    assigned = supervisor.post(f"reports/{report['id']}/assign", json={"worker_id": uid})
    assert assigned.json()["task"]["assigned_to"] == uid


def test_supervisor_report_permissions_and_validation(clients):
    data = {**issue, "severity": "partial"}
    path = "reports/supervisor"
    for who, status in [(None, 401), ("admin", 403), ("ada", 403)]:
        assert clients(who).post(path, data=data).status_code == status
    supervisor = clients("boss")
    for bad in [{"instructions": "Talimat"}, {"severity": "bad"}, {"priority": "bad"}]:
        assert supervisor.post(path, data={**data, **bad}).status_code == 422
    assert supervisor.get("reports").json()["total"] == 0


@pytest.mark.parametrize("name", ["inactive", "admin"])
def test_invalid_direct_assignment_is_atomic(clients, db, name):
    supervisor = clients("boss")
    uid = db.scalar(select(User.id).filter_by(full_name=name))
    response = supervisor.post(
        "reports/supervisor",
        data={**issue, "severity": "minor", "worker_id": uid},
        files={"photo": picture()},
    )
    assert response.status_code == 422
    # The fixture shares one session across requests. Simulate request teardown.
    db.rollback()
    assert supervisor.get("reports").json()["total"] == 0
    assert not list(settings.upload_dir.iterdir())
