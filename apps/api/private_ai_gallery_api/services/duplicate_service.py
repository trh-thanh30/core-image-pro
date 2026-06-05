from __future__ import annotations

import uuid
from datetime import UTC, datetime
import logging
import pathlib
from typing import Any

import numpy as np
from PIL import Image

from private_ai_gallery_api.models.image import ImageAsset
from private_ai_gallery_api.models.similar_group import SimilarGroup
from private_ai_gallery_api.repositories.image_repository import ImageRepository
from private_ai_gallery_api.repositories.similar_group_repository import SimilarGroupRepository
from private_ai_gallery_api.services.clip_service import clip_service
from private_ai_gallery_api.services.vector_service import cosine_similarity

# Threshold levels
DUPLICATE_THRESHOLD = 0.95
VERY_SIMILAR_THRESHOLD = 0.90
SIMILAR_THRESHOLD = 0.80

logger = logging.getLogger(__name__)


def _classify_group(max_score: float, scan_threshold: float = SIMILAR_THRESHOLD) -> str:
    """Classify a group based on the max similarity score and the scan threshold used."""
    if max_score >= DUPLICATE_THRESHOLD:
        return "duplicate"
    if max_score >= VERY_SIMILAR_THRESHOLD:
        return "very_similar"
    # Anything between scan_threshold and VERY_SIMILAR_THRESHOLD is 'similar'
    return "similar"


def _pick_best_image(images: list[ImageAsset]) -> str:
    """Heuristic: pick the 'best' image in a group to keep.

    Priority order:
    1. Highest resolution (width * height)
    2. Largest file size (higher quality)
    3. Most recent (indexed_at)
    """
    if not images:
        return ""

    def sort_key(img: ImageAsset) -> tuple[int, int, float]:
        # Ensure timezone-aware before calling .timestamp() to avoid TypeError
        # if DB returns naive datetime (e.g. PostgreSQL without explicit TZ info)
        indexed_at = img.indexed_at
        if indexed_at.tzinfo is None:
            indexed_at = indexed_at.replace(tzinfo=UTC)
        return (img.width * img.height, img.file_size, indexed_at.timestamp())

    return max(images, key=sort_key).id


class UnionFind:
    """Simple Union-Find data structure for grouping similar images."""

    def __init__(self, n: int) -> None:
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x: int) -> int:
        if self.parent[x] != x:
            self.parent[x] = self.find(self.parent[x])
        return self.parent[x]

    def union(self, x: int, y: int) -> None:
        root_x = self.find(x)
        root_y = self.find(y)
        if root_x == root_y:
            return
        if self.rank[root_x] < self.rank[root_y]:
            root_x, root_y = root_y, root_x
        self.parent[root_y] = root_x
        if self.rank[root_x] == self.rank[root_y]:
            self.rank[root_x] += 1


class DuplicateService:
    def __init__(
        self,
        image_repository: ImageRepository,
        group_repository: SimilarGroupRepository,
    ) -> None:
        self.image_repository = image_repository
        self.group_repository = group_repository

    def _ensure_embeddings(self) -> int:
        """Create missing CLIP embeddings before duplicate scanning."""
        generated = 0

        for image in self.image_repository.list():
            if image.embedding:
                continue

            try:
                path = pathlib.Path(image.original_path)
                if not path.exists():
                    logger.warning("Original image file %s does not exist, skipping embedding", image.original_path)
                    continue

                with Image.open(path) as pil_image:
                    image.embedding = clip_service.embed_image(pil_image)
                generated += 1
            except Exception as exc:
                logger.warning("Failed to generate duplicate-scan embedding for image %s: %s", image.id, exc)

        if generated > 0:
            self.image_repository.db.commit()

        return generated

    def scan(self, threshold: float = SIMILAR_THRESHOLD) -> list[dict[str, Any]]:
        """Scan all images for duplicates/similar photos.

        1. Load all images with embeddings.
        2. Build similarity matrix using vectorized NumPy ops.
        3. Group images using Union-Find above the given threshold.
        4. Save groups to database.
        5. Return group summaries.
        """
        # Clear existing groups before re-scanning
        self.group_repository.clear()
        self._ensure_embeddings()

        images = [img for img in self.image_repository.list() if img.embedding]
        if len(images) < 2:
            return []

        # Build embedding matrix (N x D)
        embeddings = np.array([img.embedding for img in images], dtype=np.float32)

        # Normalize rows for cosine similarity via dot product
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        norms = np.where(norms == 0, 1.0, norms)
        embeddings_normalized = embeddings / norms

        # Cosine similarity matrix (N x N) via batch dot product
        similarity_matrix = embeddings_normalized @ embeddings_normalized.T

        # Union-Find grouping
        n = len(images)
        uf = UnionFind(n)

        for i in range(n):
            for j in range(i + 1, n):
                if float(similarity_matrix[i, j]) >= threshold:
                    uf.union(i, j)

        # Collect groups (only groups with 2+ images)
        group_map: dict[int, list[int]] = {}
        for i in range(n):
            root = uf.find(i)
            group_map.setdefault(root, []).append(i)

        result_groups: list[dict[str, Any]] = []
        db_groups: list[SimilarGroup] = []

        for indices in group_map.values():
            if len(indices) < 2:
                continue

            # Compute max pairwise score within the group
            max_score = 0.0
            for idx_a, a in enumerate(indices):
                for b in indices[idx_a + 1 :]:
                    score = float(similarity_matrix[a, b])
                    if score > max_score:
                        max_score = score

            group_images = [images[i] for i in indices]
            image_ids = [img.id for img in group_images]
            best_id = _pick_best_image(group_images) or (image_ids[0] if image_ids else "")
            group_type = _classify_group(max_score, scan_threshold=threshold)

            group = SimilarGroup(
                id=str(uuid.uuid4()),
                image_ids=image_ids,
                max_score=max_score,
                type=group_type,
            )
            db_groups.append(group)

            result_groups.append(
                {
                    "id": group.id,
                    "imageIds": image_ids,
                    "maxScore": max_score,
                    "type": group_type,
                    "bestImageId": best_id,
                    "count": len(image_ids),
                }
            )

        if db_groups:
            self.group_repository.bulk_add(db_groups)

        # Sort by score descending
        result_groups.sort(key=lambda g: g["maxScore"], reverse=True)
        return result_groups

    def list_groups(self) -> list[dict[str, Any]]:
        """List cached duplicate groups with best-image heuristic."""
        groups = self.group_repository.list()
        result: list[dict[str, Any]] = []

        for group in groups:
            # Fetch actual images to compute best pick
            group_images = [
                img
                for img in (self.image_repository.get(img_id) for img_id in group.image_ids)
                if img is not None
            ]
            best_id = _pick_best_image(group_images) if group_images else (group.image_ids[0] if group.image_ids else "")

            result.append(
                {
                    "id": group.id,
                    "imageIds": group.image_ids,
                    "maxScore": group.max_score,
                    "type": group.type,
                    "bestImageId": best_id,
                    "count": len(group.image_ids),
                    "createdAt": int(group.created_at.timestamp()),
                }
            )

        return result

    def delete_group(self, group_id: str) -> bool:
        """Remove a resolved duplicate group."""
        return self.group_repository.delete(group_id)
