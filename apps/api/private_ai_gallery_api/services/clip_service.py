from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from PIL import Image

from private_ai_gallery_api.core.config import settings
from private_ai_gallery_api.services.vector_service import normalize


@dataclass
class ClipService:
    model_id: str = settings.clip_model_id
    loaded: bool = False
    error: str | None = None
    model: Any = None
    processor: Any = None
    tokenizer: Any = None
    torch: Any = None

    def load(self) -> None:
        if self.loaded:
            return

        try:
            import torch
            from transformers import CLIPModel, CLIPProcessor, CLIPTokenizerFast

            self.torch = torch
            self.model = CLIPModel.from_pretrained(self.model_id)
            self.processor = CLIPProcessor.from_pretrained(self.model_id)
            self.tokenizer = CLIPTokenizerFast.from_pretrained(self.model_id)
            self.model.eval()
            self.loaded = True
            self.error = None
        except Exception as exc:
            self.error = str(exc)
            raise

    def embed_image(self, image: Image.Image) -> list[float]:
        self.load()
        inputs = self.processor(images=image.convert("RGB"), return_tensors="pt")
        with self.torch.no_grad():
            features = self.model.get_image_features(**inputs)
        
        if hasattr(features, "pooler_output"):
            tensor = features.pooler_output[0]
        else:
            tensor = features[0]
        return normalize(tensor.detach().cpu().numpy())

    def embed_text(self, query: str) -> list[float]:
        self.load()
        inputs = self.tokenizer([query], padding=True, truncation=True, return_tensors="pt")
        with self.torch.no_grad():
            features = self.model.get_text_features(**inputs)
            
        if hasattr(features, "pooler_output"):
            tensor = features.pooler_output[0]
        else:
            tensor = features[0]
        return normalize(tensor.detach().cpu().numpy())



clip_service = ClipService()
