from __future__ import annotations

from pydantic import BaseModel


class DuplicateScanRequest(BaseModel):
    threshold: float = 0.80


class DuplicateGroupImage(BaseModel):
    id: str
    fileName: str
    fileType: str
    fileSize: int
    width: int
    height: int
    thumbnailUrl: str
    isBestPick: bool = False


class DuplicateGroupResponse(BaseModel):
    id: str
    images: list[DuplicateGroupImage]
    imageIds: list[str]
    maxScore: float
    type: str  # duplicate | very_similar | similar
    bestImageId: str
    count: int
    createdAt: int | None = None

