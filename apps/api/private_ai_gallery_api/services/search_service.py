from __future__ import annotations

import logging
import re
import unicodedata

from private_ai_gallery_api.repositories.image_repository import ImageRepository
from private_ai_gallery_api.schemas.image_schema import ImageResponse, image_to_response
from private_ai_gallery_api.services.clip_service import clip_service
from private_ai_gallery_api.services.vector_service import cosine_similarity

logger = logging.getLogger(__name__)


def _normalize_text(text: str) -> str:
    """Normalize text for fuzzy matching: lowercase, strip diacritics, collapse whitespace."""
    text = text.lower().strip()
    # Normalize Unicode (NFD) and strip combining marks for diacritics-insensitive matching
    nfkd = unicodedata.normalize("NFKD", text)
    ascii_text = "".join(c for c in nfkd if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", ascii_text)


def _fuzzy_text_match(query: str, text: str) -> float:
    """Score text match between query and OCR text.

    Returns a score between 0.0 and 1.0:
    - 1.0 for exact substring match
    - Partial score based on word overlap
    """
    if not query or not text:
        return 0.0

    norm_query = _normalize_text(query)
    norm_text = _normalize_text(text)

    # Exact substring match → highest score
    if norm_query in norm_text:
        return 1.0

    # Word overlap scoring
    query_words = set(norm_query.split())
    text_words = set(norm_text.split())

    if not query_words:
        return 0.0

    matches = query_words & text_words
    if not matches:
        return 0.0

    return len(matches) / len(query_words)


class SearchService:
    def __init__(self, repository: ImageRepository) -> None:
        self.repository = repository

    def search(self, query: str) -> list[ImageResponse]:
        normalized_query = query.strip().lower()
        if not normalized_query:
            return [image_to_response(image) for image in self.repository.list()]

        # Compute text embedding for visual search
        try:
            query_embedding = clip_service.embed_text(normalized_query)
        except Exception as exc:
            logger.warning("CLIP text embedding failed (is torch installed?): %s", exc)
            query_embedding = []

        results: list[ImageResponse] = []
        for image in self.repository.list():
            # Generate embedding on-demand if missing
            if not image.embedding:
                try:
                    from PIL import Image
                    import pathlib
                    path = pathlib.Path(image.original_path)
                    if path.exists():
                        pil_img = Image.open(path)
                        image.embedding = clip_service.embed_image(pil_img)
                        self.repository.db.commit()
                        self.repository.db.refresh(image)
                except Exception as exc:
                    logger.warning("Failed to generate embedding on-demand for image %s: %s", image.id, exc)

            # --- Metadata score ---
            # Use 0.60 so metadata matches don't completely overshadow visual scores
            metadata = f"{image.file_name} {image.file_type}".lower()
            metadata_score = 0.60 if normalized_query in metadata else 0.0

            # --- Visual / embedding score ---
            visual_score = 0.0
            if query_embedding and image.embedding:
                visual_score = cosine_similarity(query_embedding, image.embedding)

            # --- OCR text score ---
            ocr_score = 0.0
            if image.ocr_text:
                ocr_score = _fuzzy_text_match(normalized_query, image.ocr_text)

            # --- AI caption score ---
            caption_score = 0.0
            if image.caption:
                caption_score = _fuzzy_text_match(normalized_query, image.caption)

            # --- AI detailed caption score ---
            detailed_caption_score = 0.0
            if image.detailed_caption:
                detailed_caption_score = _fuzzy_text_match(normalized_query, image.detailed_caption)

            # --- AI tags score ---
            tags_score = 0.0
            if image.tags:
                if any(_normalize_text(normalized_query) in _normalize_text(tag) for tag in image.tags):
                    tags_score = 1.0

            # --- Image type score ---
            image_type_score = 0.0
            if image.image_type and _normalize_text(normalized_query) in _normalize_text(image.image_type):
                image_type_score = 0.8

            # Combine all AI content scores
            ai_score = max(caption_score, detailed_caption_score, tags_score, image_type_score)

            # --- Combined scoring ---
            if ocr_score > 0 or ai_score > 0:
                final_score = (
                    0.45 * visual_score
                    + 0.25 * ocr_score
                    + 0.20 * ai_score
                    + 0.10 * metadata_score
                )
                max_comp = max(visual_score, ocr_score, ai_score)
                if max_comp == ocr_score:
                    reason = "ocr"
                elif max_comp == ai_score:
                    if tags_score == ai_score:
                        reason = "tag"
                    elif image_type_score == ai_score:
                        reason = "image_type"
                    else:
                        reason = "caption"
                else:
                    reason = "visual"
            else:
                final_score = max(visual_score, metadata_score)
                reason = "visual" if visual_score >= metadata_score else "metadata"

            if final_score > 0:
                results.append(image_to_response(image, score=round(final_score, 4), reason=reason))

        return sorted(results, key=lambda item: item.score or 0, reverse=True)
