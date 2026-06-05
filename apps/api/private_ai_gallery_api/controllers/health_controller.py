from __future__ import annotations

from typing import Any
from fastapi import APIRouter

from private_ai_gallery_api.services.clip_service import clip_service
from private_ai_gallery_api.services.ocr_service import ocr_service
from private_ai_gallery_api.services.caption_service import caption_service

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/ai/status")
def ai_status() -> dict[str, Any]:
    return {
        "clip": {
            "loaded": clip_service.loaded,
            "model_id": clip_service.model_id,
            "error": clip_service.error,
        },
        "ocr": {
            "available": ocr_service.is_available(),
        },
        "caption": {
            "loaded": caption_service.loaded,
            "model_id": caption_service.model_id,
            "error": caption_service.error,
        },
    }
