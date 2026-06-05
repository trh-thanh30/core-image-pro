from __future__ import annotations
import io
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, ImageOps, UnidentifiedImageError
from private_ai_gallery_api.services.bg_removal_service import (
    BackgroundRemovalUnavailable,
    bg_removal_service,
)

router = APIRouter(tags=["bg-removal"])


def remove_background_from_bytes(contents: bytes) -> Response:
    try:
        pil_img = ImageOps.exif_transpose(Image.open(io.BytesIO(contents)))

        result_img = bg_removal_service.remove_background(pil_img)

        output_bytes = io.BytesIO()
        result_img.save(output_bytes, format="PNG")
        output_bytes.seek(0)

        return Response(content=output_bytes.getvalue(), media_type="image/png")
    except UnidentifiedImageError:
        raise HTTPException(status_code=400, detail="Uploaded file could not be decoded as an image.")
    except BackgroundRemovalUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail=(
                "Tách nền AI chưa khả dụng vì thiếu rembg. "
                "Cài optional dependency bg-removal/rembg để nhận diện người, đồ vật và xóa nền thật."
            ),
        ) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Background removal failed: {exc}")


@router.post("/images/remove-background")
async def remove_background_endpoint(file: UploadFile = File(...)) -> Response:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid image.")

    contents = await file.read()
    return remove_background_from_bytes(contents)
