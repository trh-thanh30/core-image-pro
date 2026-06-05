from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from private_ai_gallery_api.core.database import get_db
from private_ai_gallery_api.repositories.image_repository import ImageRepository
from private_ai_gallery_api.repositories.similar_group_repository import SimilarGroupRepository
from private_ai_gallery_api.schemas.duplicate_schema import (
    DuplicateGroupImage,
    DuplicateGroupResponse,
    DuplicateScanRequest,
)
from private_ai_gallery_api.services.duplicate_service import DuplicateService

router = APIRouter(tags=["duplicates"])


def get_duplicate_service(db: Session = Depends(get_db)) -> DuplicateService:
    return DuplicateService(ImageRepository(db), SimilarGroupRepository(db))


def _build_group_response(
    group_data: dict,
    image_repo: ImageRepository,
) -> DuplicateGroupResponse:
    """Build a DuplicateGroupResponse with full image info."""
    best_id = group_data.get("bestImageId", "")
    images: list[DuplicateGroupImage] = []

    for img_id in group_data["imageIds"]:
        img = image_repo.get(img_id)
        if img:
            images.append(
                DuplicateGroupImage(
                    id=img.id,
                    fileName=img.file_name,
                    fileType=img.file_type,
                    fileSize=img.file_size,
                    width=img.width,
                    height=img.height,
                    thumbnailUrl=f"/api/images/{img.id}/thumbnail",
                    isBestPick=img.id == best_id,
                )
            )

    return DuplicateGroupResponse(
        id=group_data["id"],
        images=images,
        imageIds=group_data["imageIds"],
        maxScore=group_data["maxScore"],
        type=group_data["type"],
        bestImageId=best_id,
        count=group_data["count"],
        createdAt=group_data.get("createdAt"),
    )


@router.post("/duplicates/scan", response_model=list[DuplicateGroupResponse])
def scan_duplicates(
    request: DuplicateScanRequest = DuplicateScanRequest(),
    service: DuplicateService = Depends(get_duplicate_service),
) -> list[DuplicateGroupResponse]:
    """Trigger a full duplicate/similarity scan across all indexed images."""
    groups = service.scan(threshold=request.threshold)
    # Reuse the same session from the injected service to avoid stale reads
    return [_build_group_response(g, service.image_repository) for g in groups]


@router.get("/duplicates", response_model=list[DuplicateGroupResponse])
def list_duplicates(
    service: DuplicateService = Depends(get_duplicate_service),
) -> list[DuplicateGroupResponse]:
    """List cached duplicate groups."""
    groups = service.list_groups()
    # Reuse the same session from the injected service
    return [_build_group_response(g, service.image_repository) for g in groups]


@router.delete("/duplicates/{group_id}")
def delete_duplicate_group(
    group_id: str,
    service: DuplicateService = Depends(get_duplicate_service),
) -> dict[str, bool]:
    """Remove a resolved duplicate group."""
    deleted = service.delete_group(group_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Group not found")
    return {"deleted": True}
