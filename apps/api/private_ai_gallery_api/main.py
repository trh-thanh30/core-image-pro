from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from private_ai_gallery_api.controllers.duplicate_controller import router as duplicate_router
from private_ai_gallery_api.controllers.health_controller import router as health_router
from private_ai_gallery_api.controllers.image_controller import router as image_router
from private_ai_gallery_api.controllers.search_controller import router as search_router
from private_ai_gallery_api.controllers.bg_removal_controller import router as bg_removal_router
from private_ai_gallery_api.core.database import Base, engine
from private_ai_gallery_api.models import image as _image_model  # noqa: F401
from private_ai_gallery_api.models import similar_group as _similar_group_model  # noqa: F401
from private_ai_gallery_api.services.storage_service import ensure_storage_dirs

from private_ai_gallery_api.core.config import settings

app = FastAPI(title="Private AI Gallery API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


from sqlalchemy import inspect, text
import logging

logger = logging.getLogger(__name__)


@app.on_event("startup")
def startup() -> None:
    ensure_storage_dirs()
    Base.metadata.create_all(bind=engine)
    
    # Auto-migration: check if columns exist, if not add them
    try:
        inspector = inspect(engine)
        if "images" in inspector.get_table_names():
            columns = [col["name"] for col in inspector.get_columns("images")]
            if "caption" not in columns:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE images ADD COLUMN caption TEXT"))
                logger.info("Database migration: Added 'caption' column to 'images' table.")
            if "ocr_blocks" not in columns:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE images ADD COLUMN ocr_blocks JSON"))
                logger.info("Database migration: Added 'ocr_blocks' column to 'images' table.")
            if "detailed_caption" not in columns:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE images ADD COLUMN detailed_caption TEXT"))
                logger.info("Database migration: Added 'detailed_caption' column to 'images' table.")
            if "tags" not in columns:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE images ADD COLUMN tags JSON"))
                logger.info("Database migration: Added 'tags' column to 'images' table.")
            if "image_type" not in columns:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE images ADD COLUMN image_type VARCHAR(64)"))
                logger.info("Database migration: Added 'image_type' column to 'images' table.")
            if "dominant_colors" not in columns:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE images ADD COLUMN dominant_colors JSON"))
                logger.info("Database migration: Added 'dominant_colors' column to 'images' table.")

    except Exception as e:
        logger.error("Auto-migration failed: %s", e)
        
    # Pre-load AI models to satisfy status checks
    from private_ai_gallery_api.services.clip_service import clip_service
    from private_ai_gallery_api.services.caption_service import caption_service
    from private_ai_gallery_api.services.ocr_service import ocr_service
    try:
        logger.info("Pre-loading CLIP model...")
        clip_service.load()
        logger.info("CLIP model loaded successfully.")
    except Exception as e:
        logger.error("Failed to load CLIP model on startup: %s", e)
        
    try:
        logger.info("Pre-loading Caption model...")
        caption_service.load()
        logger.info("Caption model loaded successfully.")
    except Exception as e:
        logger.error("Failed to load Caption model on startup: %s", e)

    try:
        logger.info("Pre-loading OCR model...")
        ocr_service.load_model()
        logger.info("OCR model loaded successfully.")
    except Exception as e:
        logger.error("Failed to load OCR model on startup: %s", e)



app.include_router(health_router, prefix="/api")
app.include_router(image_router, prefix="/api")
app.include_router(search_router, prefix="/api")
app.include_router(duplicate_router, prefix="/api")
app.include_router(bg_removal_router, prefix="/api")
