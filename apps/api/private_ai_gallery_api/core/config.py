from __future__ import annotations

import os
from pathlib import Path


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return

    for raw_line in path.read_text().splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


_API_ROOT = Path(__file__).resolve().parents[2]
_load_env_file(_API_ROOT / ".env")


class Settings:
    database_url: str
    image_storage_dir: Path
    clip_model_id: str
    caption_model_id: str
    gemini_api_key: str | None
    cors_origins: list[str]

    def __init__(self) -> None:
        self.database_url = os.getenv(
            "DATABASE_URL",
            "postgresql+psycopg://gallery:gallery@localhost:5432/private_ai_gallery",
        )
        storage_dir = os.getenv("IMAGE_STORAGE_DIR", ".data")
        self.image_storage_dir = Path(storage_dir)
        if not self.image_storage_dir.is_absolute():
            self.image_storage_dir = Path(__file__).resolve().parents[2] / self.image_storage_dir
        self.clip_model_id = os.getenv("CLIP_MODEL_ID", "openai/clip-vit-base-patch32")
        self.caption_model_id = os.getenv("CAPTION_MODEL_ID", "microsoft/Florence-2-base")
        self.gemini_api_key = os.getenv("GEMINI_API_KEY")
        if self.gemini_api_key == "your_gemini_api_key_here":
            self.gemini_api_key = None
            
        cors_origins_raw = os.getenv("CORS_ORIGINS", "")
        if cors_origins_raw:
            self.cors_origins = [o.strip() for o in cors_origins_raw.split(",") if o.strip()]
        else:
            self.cors_origins = [
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:5174",
                "http://127.0.0.1:5174",
                "https://ai-gallery-fawn.vercel.app",
            ]


settings = Settings()
