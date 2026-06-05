import pytest
from PIL import Image
from private_ai_gallery_api.services.bg_removal_service import (
    BackgroundRemovalUnavailable,
    BgRemovalService,
)


class FakeRembg:
    @staticmethod
    def remove(image):
        result = image.convert("RGBA")
        result.putpixel((0, 0), (255, 255, 255, 0))
        return result


def test_remove_background_requires_real_model_when_rembg_is_missing():
    service = BgRemovalService()
    service.has_rembg = False
    service._rembg = None

    img = Image.new("RGB", (100, 100), color="white")
    with pytest.raises(BackgroundRemovalUnavailable):
        service.remove_background(img)


def test_remove_background_uses_rembg_result():
    service = BgRemovalService()
    service.has_rembg = True
    service._rembg = FakeRembg()

    img = Image.new("RGB", (100, 100), color="white")
    result = service.remove_background(img)
    
    assert result.mode == "RGBA"
    assert result.getpixel((0, 0))[3] == 0
