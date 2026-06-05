from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from private_ai_gallery_api.core.database import get_db
from private_ai_gallery_api.repositories.image_repository import ImageRepository
from private_ai_gallery_api.schemas.image_schema import ImageResponse
from private_ai_gallery_api.services.image_service import ImageService

router = APIRouter(tags=["images"])


def get_image_service(db: Session = Depends(get_db)) -> ImageService:
    return ImageService(ImageRepository(db))


@router.get("/images", response_model=list[ImageResponse])
def list_images(service: ImageService = Depends(get_image_service)) -> list[ImageResponse]:
    return service.list_images()


@router.post("/images", response_model=list[ImageResponse])
async def import_images(
    files: list[UploadFile] = File(...),
    service: ImageService = Depends(get_image_service),
) -> list[ImageResponse]:
    try:
        return await service.import_images(files)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not import images: {exc}") from exc


@router.get("/images/{image_id}/thumbnail")
def get_thumbnail(image_id: str, service: ImageService = Depends(get_image_service)) -> FileResponse:
    thumbnail_path = service.get_thumbnail_path(image_id)
    if not thumbnail_path:
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(thumbnail_path, media_type="image/jpeg")


@router.get("/images/{image_id}/original")
def get_original_image(image_id: str, service: ImageService = Depends(get_image_service)) -> FileResponse:
    original_path = service.get_original_path(image_id)
    if not original_path:
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(original_path)


@router.delete("/images")
def clear_images(service: ImageService = Depends(get_image_service)) -> dict[str, int]:
    return {"deleted": service.clear_images()}


@router.delete("/images/{image_id}")
def delete_image(image_id: str, service: ImageService = Depends(get_image_service)) -> dict[str, bool]:
    if not service.delete_image(image_id):
        raise HTTPException(status_code=404, detail="Image not found")
    return {"deleted": True}


@router.post("/images/ocr/reprocess", response_model=list[ImageResponse])
def reprocess_ocr(
    only_missing: bool = True,
    service: ImageService = Depends(get_image_service)
) -> list[ImageResponse]:
    try:
        return service.reprocess_ocr(only_missing=only_missing)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not reprocess OCR: {exc}") from exc


@router.post("/images/{image_id}/ocr/reprocess", response_model=ImageResponse)
def reprocess_image_ocr(image_id: str, service: ImageService = Depends(get_image_service)) -> ImageResponse:
    try:
        return service.reprocess_image_ocr(image_id)
    except ValueError as val_err:
        raise HTTPException(status_code=404, detail=str(val_err)) from val_err
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not reprocess image OCR: {exc}") from exc


@router.post("/images/reprocess", response_model=list[ImageResponse])
def reprocess_all_image_analysis(
    only_missing: bool = True,
    service: ImageService = Depends(get_image_service)
) -> list[ImageResponse]:
    try:
        return service.reprocess_all_image_analysis(only_missing=only_missing)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not reprocess image analysis: {exc}") from exc


@router.post("/images/{image_id}/reprocess", response_model=ImageResponse)
def reprocess_image_analysis(image_id: str, service: ImageService = Depends(get_image_service)) -> ImageResponse:
    try:
        return service.reprocess_image_analysis(image_id)
    except ValueError as val_err:
        raise HTTPException(status_code=404, detail=str(val_err)) from val_err
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not reprocess image analysis: {exc}") from exc
