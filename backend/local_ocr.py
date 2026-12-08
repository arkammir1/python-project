"""Optional local formula OCR; imported only on a local/auto backend."""
import io
import re
import threading

from fastapi import HTTPException

_lock = threading.Lock()
_model = None


def _load_model():
    global _model
    if _model is None:
        from pix2tex.cli import LatexOCR
        _model = LatexOCR()
    return _model


def warmup():
    """Download/initialize the pretrained model during online preparation."""
    with _lock:
        _load_model()


def clean_latex(value):
    value = str(value).strip()
    value = re.sub(r"^\s*(?:\\left)?\s*(?:f\s*\(\s*x\s*\)|y)\s*=\s*", "", value)
    # OCR output is a transcription, not a trusted answer.
    if (not value or len(value) > 1000 or "\n" in value or "\r" in value
            or "$" in value or "\x60" in value or "=" in value):
        raise HTTPException(422, "Crop to one mathematical expression and try again.")
    return value


def recognize_local(data):
    from PIL import Image, ImageOps, UnidentifiedImageError
    try:
        with Image.open(io.BytesIO(data)) as source:
            if source.width * source.height > 20_000_000:
                raise HTTPException(413, "Image is too large. Crop to one expression.")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((1600, 1600))
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError):
        raise HTTPException(422, "Cannot read this image. Try a clear JPEG or PNG.") from None
    with _lock:
        latex = _load_model()(image)
    return clean_latex(latex)
