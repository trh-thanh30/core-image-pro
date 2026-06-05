from __future__ import annotations

import re
import uuid
from pathlib import Path

from PIL import Image, ImageOps

from private_ai_gallery_api.core.config import settings

IMAGE_DIR = settings.image_storage_dir / "images"
THUMB_DIR = settings.image_storage_dir / "thumbnails"


def ensure_storage_dirs() -> None:
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    THUMB_DIR.mkdir(parents=True, exist_ok=True)


def safe_filename(filename: str | None) -> str:
    name = filename or "image"
    return re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("._") or "image"


def original_path_for(image_id: str, filename: str | None) -> Path:
    return IMAGE_DIR / f"{image_id}_{safe_filename(filename)}"


def thumbnail_path_for(image_id: str) -> Path:
    return THUMB_DIR / f"{image_id}.jpg"


def create_thumbnail(image: Image.Image, output_path: Path) -> None:
    thumbnail = ImageOps.exif_transpose(image).convert("RGB")
    thumbnail.thumbnail((640, 640))
    thumbnail.save(output_path, format="JPEG", quality=84, optimize=True)


def delete_gallery_files() -> None:
    for directory in (IMAGE_DIR, THUMB_DIR):
        if not directory.exists():
            continue
        for path in directory.iterdir():
            if path.is_file():
                path.unlink()


def delete_image_files(original_path: str, thumbnail_path: str) -> None:
    for path_value in (original_path, thumbnail_path):
        path = Path(path_value)
        if path.exists() and path.is_file():
            path.unlink()


def new_image_id() -> str:
    return str(uuid.uuid4())
