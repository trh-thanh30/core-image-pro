import io
import pytest
from fastapi import HTTPException
from PIL import Image

import private_ai_gallery_api.controllers.bg_removal_controller as bg_controller
from private_ai_gallery_api.services.bg_removal_service import BackgroundRemovalUnavailable


def make_image_bytes() -> bytes:
    img_byte_arr = io.BytesIO()
    Image.new("RGB", (100, 100), color="red").save(img_byte_arr, format="JPEG")
    return img_byte_arr.getvalue()


class FakeBgRemovalService:
    def remove_background(self, image):
        return image.convert("RGBA")


class UnavailableBgRemovalService:
    def remove_background(self, image):
        raise BackgroundRemovalUnavailable("missing rembg")


def test_bg_removal_endpoint_returns_png_when_model_is_available(monkeypatch):
    monkeypatch.setattr(bg_controller, "bg_removal_service", FakeBgRemovalService())

    response = bg_controller.remove_background_from_bytes(make_image_bytes())

    assert response.status_code == 200
    assert response.media_type == "image/png"
    assert response.body.startswith(b"\x89PNG")


def test_bg_removal_endpoint_returns_503_when_model_is_unavailable(monkeypatch):
    monkeypatch.setattr(bg_controller, "bg_removal_service", UnavailableBgRemovalService())

    with pytest.raises(HTTPException) as exc_info:
        bg_controller.remove_background_from_bytes(make_image_bytes())

    assert exc_info.value.status_code == 503
    assert "thiếu rembg" in exc_info.value.detail
