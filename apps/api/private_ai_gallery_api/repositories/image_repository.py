from __future__ import annotations

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from private_ai_gallery_api.models.image import ImageAsset


class ImageRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(self) -> list[ImageAsset]:
        statement = select(ImageAsset).order_by(ImageAsset.indexed_at.desc())
        return list(self.db.scalars(statement).all())

    def get(self, image_id: str) -> ImageAsset | None:
        return self.db.get(ImageAsset, image_id)

    def add(self, image: ImageAsset) -> ImageAsset:
        self.db.add(image)
        self.db.commit()
        self.db.refresh(image)
        return image

    def delete(self, image_id: str) -> ImageAsset | None:
        image = self.get(image_id)
        if not image:
            return None
        self.db.delete(image)
        self.db.commit()
        return image

    def clear(self) -> int:
        count = len(self.list())
        self.db.execute(delete(ImageAsset))
        self.db.commit()
        return count
