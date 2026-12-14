import json
import random
from datetime import timedelta
from io import BytesIO

from fastapi import UploadFile
from PIL import Image, ImageDraw
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import storage, workflow
from app.db import engine, settings
from app.identity import hasher
from app.models import Report, User, now
from app.models import Status as S
from app.schemas import CATEGORIES, DISTRICTS, Issue

from .import_infrastructure import DATA


def sample():
    out = BytesIO()
    image = Image.new("RGB", (480, 300), "#DDEBE1")
    draw = ImageDraw.Draw(image)
    draw.text((240, 150), "DEMO", fill="#315C4C", font_size=54, anchor="mm")
    image.save(out, "JPEG")
    out.seek(0)
    return UploadFile(out, filename="DEMO.jpg")


def seed(db: Session):
    if settings.environment == "production" or len(settings.demo_password) < 6:
        raise ValueError("Set a development DEMO_PASSWORD of at least 6 characters.")
    if db.scalar(select(Report.id).filter_by(is_demo=True)):
        print("Demo already present")
        return
    names = [
        "Hakan Aşan",
        "Ece Örnek",
        "Can Örnek",
        "Ada Örnek",
        "Efe Örnek",
        "Elif Örnek",
        "Mert Örnek",
        "Aslı Örnek",
        "Ozan Örnek",
    ]
    accounts = []
    for login, name in zip(
        [
            "admin",
            "supervisor",
            "supervisor2",
            "worker",
            "worker2",
            "worker3",
            "worker4",
            "worker5",
            "worker6",
        ],
        names,
        strict=True,
    ):
        email = login + "@bisikletim.test"
        user = db.scalar(select(User).filter_by(email=email))
        if not user:
            role = "field_worker" if login.startswith("worker") else login.rstrip("2")
            user = User(
                email=email,
                password_hash=hasher.hash(settings.demo_password),
                full_name=name,
                role=role,
            )
            db.add(user)
            db.flush()
        accounts.append(user)
    rng = random.Random(41)
    anchor = now() - timedelta(hours=50)
    paths = [
        f
        for f in json.loads((DATA / "raw/bisikletyollari.geojson").read_text())["features"]
        if f["properties"]["ilce"] in DISTRICTS
    ]
    descriptions = [
        "Bisiklet yolunda derin bir çatlak var.",
        "Yağmur sonrası zeminde çökme oluştu.",
        "Yol çizgileri silinmiş, şerit seçilemiyor.",
        "Pompanın hava hortumu kopmuş.",
        "Park demirlerinden biri yerinden çıkmış.",
        "Bisiklet yolunu ağaç dalları kapatıyor.",
    ]
    repairs = [
        "Çatlak dolgu malzemesiyle kapatıldı.",
        "Zemin düzeltildi ve kaplama yenilendi.",
        "Şerit çizgileri yeniden boyandı.",
        "Hortum değiştirildi ve pompa denendi.",
        "Gevşek bağlantılar yenilendi.",
        "Yol üzerindeki dallar temizlendi.",
    ]
    for i in range(84):
        path = rng.choice(paths)
        x, y = rng.choice(rng.choice(path["geometry"]["coordinates"]))
        cat = rng.randrange(6)
        t = anchor - timedelta(hours=(83 - i) * 31)
        issue = Issue(
            category=CATEGORIES[cat],
            district=path["properties"]["ilce"],
            latitude=y,
            longitude=x,
            description=descriptions[cat],
        )
        r = workflow.create(db, issue, [], t, True)
        boss = accounts[1 + i % 2]
        worker = accounts[3 + (i // 2) % 6]
        depth = rng.choice([0, 1, 2, 3, 4, 5, 6, 6, 6, 6, 7]) if i < 77 else 83 - i

        def step(target, actor=boss, r=r, **kwargs):
            nonlocal t
            t += timedelta(minutes=rng.randrange(25, 400))
            workflow.transition(db, r, actor, target, when=t, **kwargs)

        if depth:
            step(S.UNDER_REVIEW, severity=rng.choice(["minor", "partial", "blocked"]))
        if depth == 7:
            step(S.REJECTED, note="Aynı konumda kayıtlı bir bildirim var.")
            continue
        if depth >= 2:
            step(S.APPROVED)
        if depth >= 3:
            step(S.ASSIGNED, worker_id=worker.id, note="Konumu kontrol edip gerekli bakımı yapın.")
        if depth >= 4:
            step(S.IN_PROGRESS, worker)
        if depth >= 5:
            step(S.PENDING_VERIFICATION, worker, note=repairs[cat], photos=[sample()])
        if depth == 6:
            step(S.RESOLVED)
    print("Created 84 demonstration reports")


if __name__ == "__main__":
    with Session(engine) as db:
        try:
            seed(db)
            storage.commit(db)
        finally:
            storage.cleanup(db)
