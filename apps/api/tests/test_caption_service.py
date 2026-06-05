import json

from PIL import Image
import pytest

from private_ai_gallery_api.core.config import settings
from private_ai_gallery_api.services.caption_service import CaptionService


def test_gemini_caption_prompt_requires_vietnamese(monkeypatch):
    captured_payload = {}

    class FakeResponse:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict:
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "caption": "Một trang sách thiếu nhi có hình minh họa.",
                                            "detailed_caption": "Ảnh có hình minh họa và chữ tiếng Việt.",
                                            "tags": ["sách thiếu nhi", "hình minh họa"],
                                            "image_type": "illustration",
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    def fake_post(url, json, timeout):
        captured_payload["url"] = url
        captured_payload["json"] = json
        captured_payload["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr("requests.post", fake_post)

    service = CaptionService()
    image = Image.new("RGB", (16, 16), color="white")
    result = service._analyze_image_gemini(image, ocr_text="tập đọc\nhọp lớp")

    prompt = captured_payload["json"]["contents"][0]["parts"][0]["text"]
    system_prompt = captured_payload["json"]["systemInstruction"]["parts"][0]["text"]

    assert result["caption"] == "Một trang sách thiếu nhi có hình minh họa."
    assert "Chỉ viết tiếng Việt tự nhiên" in prompt
    assert "Không dùng văn phong pha tiếng Anh" in prompt
    assert "tập đọc" in prompt
    assert "Luôn trả lời bằng tiếng Việt" in system_prompt
    assert "Analyze this image" not in prompt


def test_captioning_without_gemini_uses_local_caption_model(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")

    service = CaptionService()
    monkeypatch.setattr(
        service,
        "_analyze_image_local",
        lambda image, ocr_text=None: {
            "caption": "A page from a children's book.",
            "detailed_caption": "A page with an illustration and Vietnamese text.",
            "tags": [],
            "image_type": "photo",
            "dominant_colors": [],
        },
    )
    image = Image.new("RGB", (16, 16), color="white")
    result = service.analyze_image(image)

    assert result["caption"] == "A page from a children's book."
    assert result["detailed_caption"] == "A page with an illustration and Vietnamese text."
    assert result["tags"] == []


def test_gemini_failure_falls_back_to_local_caption_model(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "real-key")

    service = CaptionService()
    monkeypatch.setattr(service, "_analyze_image_gemini", lambda image, ocr_text=None: None)
    monkeypatch.setattr(
        service,
        "_analyze_image_local",
        lambda image, ocr_text=None: {
            "caption": "A fallback local caption.",
            "detailed_caption": "A fallback local detailed caption.",
            "tags": [],
            "image_type": "photo",
            "dominant_colors": [],
        },
    )

    image = Image.new("RGB", (16, 16), color="white")
    result = service.analyze_image(image)

    assert result["caption"] == "A fallback local caption."
    assert result["detailed_caption"] == "A fallback local detailed caption."


def test_florence_task_loads_local_model_even_when_gemini_key_exists(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "real-key")

    class LocalLoadCalled(Exception):
        pass

    service = CaptionService()

    def fake_load_local_model() -> None:
        raise LocalLoadCalled

    monkeypatch.setattr(service, "load_local_model", fake_load_local_model)

    image = Image.new("RGB", (16, 16), color="white")
    with pytest.raises(LocalLoadCalled):
        service._run_florence_task(image, "<CAPTION>")
