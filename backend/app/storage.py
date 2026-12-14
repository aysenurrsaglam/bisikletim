from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from .db import settings
from .models import Photo, Report, Task, now


def store(
    db: Session, owner: Report | Task, images: list[UploadFile], uid: int | None = None, when=None
):
    work = isinstance(owner, Task)
    if not 1 <= len(images) <= (5 if work else 1):
        raise HTTPException(422, "Fotoğraf sayısı geçersiz.")
    folder = settings.upload_dir
    folder.mkdir(parents=True, exist_ok=True)
    for upload in images:
        raw = upload.file.read(settings.max_mb * 1024**2 + 1)
        if len(raw) > settings.max_mb * 1024**2:
            raise HTTPException(413, f"Fotoğraf en fazla {settings.max_mb} MB olabilir.")
        try:
            source = BytesIO(raw)
            formats = ["PNG", "JPEG", "WEBP"]
            with Image.open(source, formats=formats) as image:
                if image.width * image.height > 20000000:
                    raise ValueError()
                image.verify()
            with Image.open(source, formats=formats) as image:
                clean = ImageOps.exif_transpose(image).convert("RGB")
                clean.thumbnail((2400, 2400))
                clean.info.clear()
                output = BytesIO()
                clean.save(output, "JPEG", quality=88)
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
            raise HTTPException(422, "Geçerli bir JPEG, PNG veya WebP fotoğraf seçin.") from exc
        path = folder / (uuid4().hex + ".jpg")
        db.info.setdefault("new_files", []).append(path)
        size = path.write_bytes(output.getvalue())
        owner.photos.append(
            Photo(
                photo_type="work" if work else "issue",
                original_filename=Path(upload.filename or "image").name[:200],
                storage_path=path.name,
                content_type="image/jpeg",
                file_size=size,
                uploaded_by=uid,
                created_at=when or now(),
            )
        )


def commit(db: Session):
    db.commit()
    db.info.pop("new_files", None)


def cleanup(db: Session):
    for path in db.info.pop("new_files", []):
        path.unlink(missing_ok=True)
