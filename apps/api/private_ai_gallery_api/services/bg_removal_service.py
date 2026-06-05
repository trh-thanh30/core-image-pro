from __future__ import annotations
import logging
import os
from typing import Any

from PIL import Image
from private_ai_gallery_api.core.config import settings

logger = logging.getLogger(__name__)


class BackgroundRemovalUnavailable(RuntimeError):
    """Raised when the real background removal model is not available."""


class BgRemovalService:
    def __init__(self) -> None:
        self.has_rembg = False
        self._rembg: Any | None = None
        model_cache_dir = settings.image_storage_dir / "model-cache" / "rembg"
        model_cache_dir.mkdir(parents=True, exist_ok=True)
        os.environ.setdefault("U2NET_HOME", str(model_cache_dir))
        try:
            import rembg

            self.has_rembg = True
            self._rembg = rembg
        except ImportError:
            logger.warning("rembg library not found. Background removal is unavailable.")
        except SystemExit as exc:
            logger.warning("rembg is installed but no onnxruntime backend is available: %s", exc)

    def remove_background(self, image: Image.Image) -> Image.Image:
        if not self.has_rembg or self._rembg is None:
            raise BackgroundRemovalUnavailable(
                "rembg is not installed. Install the bg-removal optional dependency to remove backgrounds."
            )

        try:
            if image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA")
            result = self._rembg.remove(image)
            if not isinstance(result, Image.Image):
                raise TypeError("rembg returned an unsupported result type.")
            return result.convert("RGBA")
        except BackgroundRemovalUnavailable:
            raise
        except Exception as exc:
            logger.exception("Actual background removal failed.")
            raise RuntimeError(f"rembg background removal failed: {exc}") from exc

bg_removal_service = BgRemovalService()
