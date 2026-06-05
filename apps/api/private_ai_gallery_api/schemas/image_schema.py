from __future__ import annotations

from pydantic import BaseModel

from private_ai_gallery_api.models.image import ImageAsset


class ImageResponse(BaseModel):
    id: str
    fileName: str
    fileType: str
    fileSize: int
    width: int
    height: int
    thumbnailUrl: str
    status: str
    embeddingReady: bool
    ocrText: str | None = None
    ocrConfidence: float | None = None
    ocrBlocks: list[dict] | None = None
    caption: str | None = None
    detailedCaption: str | None = None
    tags: list[str] | None = None
    imageType: str | None = None
    dominantColors: list[str] | None = None
    indexedAt: int
    score: float | None = None
    reason: str | None = None


class SearchRequest(BaseModel):
    query: str


def image_to_response(image: ImageAsset, score: float | None = None, reason: str | None = None) -> ImageResponse:
    indexed_at = int(image.indexed_at.timestamp())
    return ImageResponse(
        id=image.id,
        fileName=image.file_name,
        fileType=image.file_type,
        fileSize=image.file_size,
        width=image.width,
        height=image.height,
        thumbnailUrl=f"/api/images/{image.id}/thumbnail",
        status=image.status,
        embeddingReady=bool(image.embedding),
        ocrText=image.ocr_text,
        ocrConfidence=image.ocr_confidence,
        ocrBlocks=image.ocr_blocks,
        caption=image.caption,
        detailedCaption=image.detailed_caption,
        tags=image.tags,
        imageType=image.image_type,
        dominantColors=image.dominant_colors,
        indexedAt=indexed_at,
        score=score,
        reason=reason,
    )

