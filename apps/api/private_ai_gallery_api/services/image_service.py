from __future__ import annotations

import io

from fastapi import UploadFile
from PIL import Image, ImageOps

from private_ai_gallery_api.models.image import ImageAsset
from private_ai_gallery_api.repositories.image_repository import ImageRepository
from private_ai_gallery_api.schemas.image_schema import ImageResponse, image_to_response
from private_ai_gallery_api.services.clip_service import clip_service
from private_ai_gallery_api.services.ocr_service import ocr_service
from private_ai_gallery_api.services.caption_service import caption_service
from private_ai_gallery_api.services.storage_service import (
    create_thumbnail,
    delete_image_files,
    delete_gallery_files,
    new_image_id,
    original_path_for,
    safe_filename,
    thumbnail_path_for,
)


class ImageService:
    def __init__(self, repository: ImageRepository) -> None:
        self.repository = repository

    def list_images(self) -> list[ImageResponse]:
        return [image_to_response(image) for image in self.repository.list()]

    async def import_images(self, files: list[UploadFile]) -> list[ImageResponse]:
        imported: list[ImageResponse] = []

        for upload in files:
            if not upload.content_type or not upload.content_type.startswith("image/"):
                continue

            image_id = new_image_id()
            contents = await upload.read()
            original_path = original_path_for(image_id, upload.filename)
            thumbnail_path = thumbnail_path_for(image_id)
            original_path.write_bytes(contents)

            image = Image.open(io.BytesIO(contents))
            image.filename = upload.filename
            image = ImageOps.exif_transpose(image)
            width, height = image.size
            create_thumbnail(image, thumbnail_path)

            # --- Do not run heavy processing on import ---
            status = "ready"
            embedding: list[float] | None = None
            ocr_text: str | None = None
            ocr_confidence: float | None = None
            ocr_blocks: list[dict] | None = None
            caption: str | None = None
            detailed_caption: str | None = None
            tags: list[str] | None = None
            image_type: str | None = None
            dominant_colors: list[str] | None = None

            asset = ImageAsset(
                id=image_id,
                file_name=safe_filename(upload.filename),
                file_type=upload.content_type,
                file_size=len(contents),
                width=width,
                height=height,
                original_path=str(original_path),
                thumbnail_path=str(thumbnail_path),
                embedding=embedding,
                ocr_text=ocr_text,
                ocr_confidence=ocr_confidence,
                ocr_blocks=ocr_blocks,
                caption=caption,
                detailed_caption=detailed_caption,
                tags=tags,
                image_type=image_type,
                dominant_colors=dominant_colors,
                status=status,
            )
            imported.append(image_to_response(self.repository.add(asset)))

        return imported

    def get_thumbnail_path(self, image_id: str) -> str | None:
        image = self.repository.get(image_id)
        if not image:
            return None
        return image.thumbnail_path

    def get_original_path(self, image_id: str) -> str | None:
        image = self.repository.get(image_id)
        if not image:
            return None
        return image.original_path

    def clear_images(self) -> int:
        deleted = self.repository.clear()
        delete_gallery_files()
        return deleted

    def delete_image(self, image_id: str) -> bool:
        image = self.repository.get(image_id)
        if not image:
            return False

        original_path = image.original_path
        thumbnail_path = image.thumbnail_path
        deleted = self.repository.delete(image_id)
        if not deleted:
            return False

        delete_image_files(original_path, thumbnail_path)
        return True

    def reprocess_ocr(self, only_missing: bool = True) -> list[ImageResponse]:
        import logging
        logger = logging.getLogger(__name__)
        
        images = self.repository.list()
        updated = []
        for img in images:
            if only_missing and img.ocr_text:
                continue
            try:
                # Load the original image from file path
                from PIL import Image
                import pathlib
                
                path = pathlib.Path(img.original_path)
                if not path.exists():
                    logger.warning("Original image file %s does not exist, skipping", img.original_path)
                    continue
                    
                original_img = Image.open(path)
                original_img.filename = img.file_name
                
                # Run OCR
                ocr_result = ocr_service.extract_text(original_img)
                img.ocr_text = ocr_result.text
                img.ocr_confidence = ocr_result.confidence
                img.ocr_blocks = ocr_result.raw_blocks
                img.status = "ready"
                
                self.repository.db.commit()
                self.repository.db.refresh(img)
                updated.append(image_to_response(img))
                logger.info("Successfully reprocessed OCR for image: %s", img.id)
            except Exception as e:
                logger.error("Failed to reprocess OCR for image %s: %s", img.id, e)
        return updated

    def reprocess_image_ocr(self, image_id: str) -> ImageResponse:
        import pathlib
        from PIL import Image
        
        img = self.repository.get(image_id)
        if not img:
            raise ValueError("Image not found")
            
        path = pathlib.Path(img.original_path)
        if not path.exists():
            raise ValueError("Original image file not found")
            
        original_img = Image.open(path)
        original_img.filename = img.file_name
        
        ocr_result = ocr_service.extract_text(original_img)
        img.ocr_text = ocr_result.text
        img.ocr_confidence = ocr_result.confidence
        img.ocr_blocks = ocr_result.raw_blocks
        img.status = "ready"
        
        self.repository.db.commit()
        self.repository.db.refresh(img)
        return image_to_response(img)

    def reprocess_image_analysis(self, image_id: str) -> ImageResponse:
        import pathlib
        from PIL import Image
        
        img = self.repository.get(image_id)
        if not img:
            raise ValueError("Image not found")
            
        path = pathlib.Path(img.original_path)
        if not path.exists():
            raise ValueError("Original image file not found")
            
        original_img = Image.open(path)
        original_img.filename = img.file_name
        
        analysis = caption_service.analyze_image(original_img, ocr_text=img.ocr_text)
        img.caption = analysis.get("caption")
        img.detailed_caption = analysis.get("detailed_caption")
        img.tags = analysis.get("tags")
        img.image_type = analysis.get("image_type")
        img.dominant_colors = analysis.get("dominant_colors")
        img.status = "ready"
        
        self.repository.db.commit()
        self.repository.db.refresh(img)
        return image_to_response(img)

    def reprocess_all_image_analysis(self, only_missing: bool = True) -> list[ImageResponse]:
        import logging
        import pathlib
        from PIL import Image
        logger = logging.getLogger(__name__)
        
        images = self.repository.list()
        updated = []
        for img in images:
            if only_missing and img.caption:
                continue
            try:
                path = pathlib.Path(img.original_path)
                if not path.exists():
                    logger.warning("Original image file %s does not exist, skipping", img.original_path)
                    continue
                    
                original_img = Image.open(path)
                original_img.filename = img.file_name
                
                analysis = caption_service.analyze_image(original_img, ocr_text=img.ocr_text)
                img.caption = analysis.get("caption")
                img.detailed_caption = analysis.get("detailed_caption")
                img.tags = analysis.get("tags")
                img.image_type = analysis.get("image_type")
                img.dominant_colors = analysis.get("dominant_colors")
                img.status = "ready"
                
                self.repository.db.commit()
                self.repository.db.refresh(img)
                updated.append(image_to_response(img))
                logger.info("Successfully reprocessed image analysis for image: %s", img.id)
            except Exception as e:
                logger.error("Failed to reprocess image analysis for image %s: %s", img.id, e)
        return updated
