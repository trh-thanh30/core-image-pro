from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

from PIL import Image

from private_ai_gallery_api.core.config import settings

logger = logging.getLogger(__name__)

def has_usable_gemini_key() -> bool:
    api_key = (settings.gemini_api_key or "").strip()
    return bool(api_key and "your_gemini_api_key" not in api_key and "placeholder" not in api_key)



def extract_dominant_colors(image: Image.Image, num_colors: int = 5) -> list[str]:
    try:
        img = image.copy()
        img = img.convert("RGB")
        img.thumbnail((150, 150))
        quantized = img.quantize(colors=num_colors, method=Image.Quantize.FASTOCTREE)
        
        palette = quantized.getpalette()
        color_counts = quantized.getcolors()
        
        if not color_counts or not palette:
            return []
            
        sorted_colors = sorted(color_counts, key=lambda x: x[0], reverse=True)
        
        hex_colors = []
        for count, idx in sorted_colors[:num_colors]:
            r = palette[idx * 3]
            g = palette[idx * 3 + 1]
            b = palette[idx * 3 + 2]
            hex_colors.append(f"#{r:02x}{g:02x}{b:02x}")
        return hex_colors
    except Exception as e:
        logger.warning("Failed to extract dominant colors: %s", e)
        return []


def default_image_type(ocr_text: str | None) -> str:
    return "document" if ocr_text and len(ocr_text.strip()) > 100 else "photo"


def caption_unavailable(reason: str, ocr_text: str | None = None) -> dict[str, Any]:
    return {
        "caption": "Chưa thể tạo mô tả hình ảnh.",
        "detailed_caption": reason,
        "tags": [],
        "image_type": default_image_type(ocr_text),
        "dominant_colors": [],
    }


@dataclass
class CaptionService:
    model_id: str = settings.caption_model_id
    local_model_id: str = settings.caption_model_id
    loaded: bool = False
    error: str | None = None
    processor: Any = None
    model: Any = None
    torch: Any = None
    device: str = "cpu"

    def load(self) -> None:
        if has_usable_gemini_key():
            self.model_id = "gemini-1.5-flash"
            self.loaded = True
            self.error = None
            return

        self.load_local_model()

    def load_local_model(self) -> None:
        if self.loaded and self.model is not None and self.processor is not None:
            self.model_id = self.local_model_id
            self.error = None
            return

        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoProcessor

            self.torch = torch
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
            self.model_id = self.local_model_id
            logger.info("Loading caption model %s on %s", self.local_model_id, self.device)
            self.processor = AutoProcessor.from_pretrained(self.local_model_id, trust_remote_code=True)
            self.model = AutoModelForCausalLM.from_pretrained(self.local_model_id, trust_remote_code=True)
            self.model.to(self.device)
            self.model.eval()
            self.loaded = True
            self.error = None
        except Exception as exc:
            self.loaded = False
            self.error = (
                f"Không thể tải caption model local '{self.model_id}'. "
                "Hãy cài optional dependencies torch/transformers hoặc cấu hình GEMINI_API_KEY. "
                f"Chi tiết: {exc}"
            )
            logger.warning(self.error)

    def _move_inputs_to_device(self, inputs: dict[str, Any]) -> dict[str, Any]:
        return {
            key: value.to(self.device) if hasattr(value, "to") else value
            for key, value in inputs.items()
        }

    def _run_florence_task(self, image: Image.Image, task: str, max_new_tokens: int = 512) -> str:
        if self.model is None or self.processor is None or self.torch is None:
            self.load_local_model()
        if self.model is None or self.processor is None or self.torch is None:
            raise RuntimeError(self.error or "Caption model local chưa sẵn sàng.")

        rgb_image = image.convert("RGB")
        inputs = self.processor(text=task, images=rgb_image, return_tensors="pt")
        inputs = self._move_inputs_to_device(inputs)

        with self.torch.no_grad():
            generated_ids = self.model.generate(
                input_ids=inputs.get("input_ids"),
                pixel_values=inputs.get("pixel_values"),
                max_new_tokens=max_new_tokens,
                num_beams=3,
                do_sample=False,
            )

        generated_text = self.processor.batch_decode(generated_ids, skip_special_tokens=False)[0]
        parsed = self.processor.post_process_generation(
            generated_text,
            task=task,
            image_size=(rgb_image.width, rgb_image.height),
        )
        result = parsed.get(task, generated_text)
        return str(result).strip()

    def _analyze_image_local(self, image: Image.Image, ocr_text: str | None = None) -> dict[str, Any] | None:
        try:
            caption = self._run_florence_task(image, "<CAPTION>", max_new_tokens=128)
            detailed_caption = self._run_florence_task(image, "<DETAILED_CAPTION>", max_new_tokens=512)
            return {
                "caption": caption,
                "detailed_caption": detailed_caption or caption,
                "tags": [],
                "image_type": default_image_type(ocr_text),
                "dominant_colors": extract_dominant_colors(image),
            }
        except Exception as exc:
            logger.error("Local Florence image analysis failed: %s", exc)
            return None

    def _analyze_image_gemini(self, image: Image.Image, ocr_text: str | None = None) -> dict[str, Any] | None:
        import base64
        import io
        import json
        import requests

        try:
            buffered = io.BytesIO()
            image.convert("RGB").save(buffered, format="JPEG")
            img_str = base64.b64encode(buffered.getvalue()).decode("utf-8")

            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={settings.gemini_api_key}"
            
            ocr_context = ""
            if ocr_text and ocr_text.strip():
                ocr_context = (
                    "\n\nVăn bản OCR trích xuất từ ảnh, dùng làm ngữ cảnh nếu hữu ích. "
                    "Không cần chép lại toàn bộ, chỉ nhắc nội dung quan trọng:\n"
                    f"{ocr_text.strip()[:2000]}"
                )

            prompt = (
                "Hãy phân tích hình ảnh cho một ứng dụng thư viện ảnh tiếng Việt.\n"
                "YÊU CẦU BẮT BUỘC:\n"
                "- Chỉ viết tiếng Việt tự nhiên trong các trường caption, detailed_caption và tags.\n"
                "- Không dùng văn phong pha tiếng Anh kiểu 'image is', 'the image shows', 'left side'.\n"
                "- Nếu trong ảnh có chữ tiếng Anh hoặc chữ tiếng Việt, hãy mô tả bằng tiếng Việt; "
                "các chữ nhìn thấy trong ảnh có thể giữ nguyên trong dấu ngoặc kép khi cần.\n"
                "- Trả về đúng JSON object có các trường: caption, detailed_caption, tags, image_type.\n"
                "- caption: 1-2 câu ngắn bằng tiếng Việt.\n"
                "- detailed_caption: mô tả chi tiết bố cục, nội dung, màu sắc, chữ trong ảnh bằng tiếng Việt.\n"
                "- tags: danh sách nhãn ngắn bằng tiếng Việt, không viết tiếng Anh.\n"
                "- image_type chỉ được là một trong: photo, screenshot, illustration, diagram, document."
                f"{ocr_context}"
            )

            payload = {
                "systemInstruction": {
                    "parts": [
                        {
                            "text": (
                                "Bạn là trợ lý thị giác máy tính. Luôn trả lời bằng tiếng Việt tự nhiên "
                                "cho mọi mô tả và nhãn, trừ trường image_type theo enum kỹ thuật."
                            )
                        }
                    ]
                },
                "contents": [
                    {
                        "parts": [
                            {
                                "text": prompt
                            },
                            {
                                "inlineData": {
                                    "mimeType": "image/jpeg",
                                    "data": img_str
                                }
                            }
                        ]
                    }
                ],
                "generationConfig": {
                    "temperature": 0.2,
                    "responseMimeType": "application/json",
                    "responseSchema": {
                        "type": "object",
                        "properties": {
                            "caption": {
                                "type": "string",
                                "description": "Mô tả ngắn gọn hình ảnh bằng tiếng Việt (1-2 câu)."
                            },
                            "detailed_caption": {
                                "type": "string",
                                "description": "Mô tả chi tiết nội dung, bố cục, màu sắc và các thành phần trong hình ảnh bằng tiếng Việt."
                            },
                            "tags": {
                                "type": "array",
                                "items": {"type": "string"},
                                "description": "Danh sách các nhãn/đối tượng xuất hiện trong ảnh bằng tiếng Việt (ví dụ: ['bàn phím', 'máy tính'])."
                            },
                            "image_type": {
                                "type": "string",
                                "enum": ["photo", "screenshot", "illustration", "diagram", "document"],
                                "description": "Phân loại kiểu hình ảnh."
                            }
                        },
                        "required": ["caption", "detailed_caption", "tags", "image_type"]
                    }
                }
            }

            logger.info("Analyzing image via Gemini API...")
            response = requests.post(url, json=payload, timeout=15)
            response.raise_for_status()
            res_json = response.json()

            text_response = res_json["candidates"][0]["content"]["parts"][0]["text"]
            parsed_data = json.loads(text_response)
            
            # Extract dominant colors locally as Gemini might not do this as precisely/consistently as native pillow
            parsed_data["caption"] = str(parsed_data.get("caption") or "").strip()
            parsed_data["detailed_caption"] = str(parsed_data.get("detailed_caption") or "").strip()
            parsed_data["tags"] = [
                str(tag).strip()
                for tag in parsed_data.get("tags", [])
                if str(tag).strip()
            ]
            parsed_data["dominant_colors"] = extract_dominant_colors(image)
            return parsed_data
        except Exception as e:
            logger.error("Gemini image analysis failed: %s", e)
            return None

    def analyze_image(self, image: Image.Image, ocr_text: str | None = None) -> dict[str, Any]:
        if has_usable_gemini_key():
            res = self._analyze_image_gemini(image, ocr_text=ocr_text)
            if res:
                return res
            logger.warning("Gemini analysis failed; falling back to local caption model.")

        local_res = self._analyze_image_local(image, ocr_text=ocr_text)
        if local_res:
            return local_res

        return caption_unavailable(
            "Không thể tạo mô tả: Gemini chưa khả dụng và caption model local chưa tải được.",
            ocr_text=ocr_text,
        )

    def generate_caption(self, image: Image.Image) -> str | None:
        analysis = self.analyze_image(image)
        return analysis.get("caption")


caption_service = CaptionService()
