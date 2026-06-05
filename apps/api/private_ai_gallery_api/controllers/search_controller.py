from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from private_ai_gallery_api.core.database import get_db
from private_ai_gallery_api.repositories.image_repository import ImageRepository
from private_ai_gallery_api.schemas.image_schema import ImageResponse, SearchRequest
from private_ai_gallery_api.services.search_service import SearchService

router = APIRouter(tags=["search"])


def get_search_service(db: Session = Depends(get_db)) -> SearchService:
    return SearchService(ImageRepository(db))


@router.post("/search", response_model=list[ImageResponse])
def search_images(
    request: SearchRequest,
    service: SearchService = Depends(get_search_service),
) -> list[ImageResponse]:
    return service.search(request.query)
