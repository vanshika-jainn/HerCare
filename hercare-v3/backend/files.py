"""Turns an uploaded photo or PDF into a content block Claude can read."""
import base64

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_BYTES = 8 * 1024 * 1024


def file_block(f):
    """Returns (block, error_message). The file is never written to disk."""
    if not f:
        return None, "Choose a photo or PDF."
    data = f.read()
    if not data:
        return None, "That file is empty."
    if len(data) > MAX_BYTES:
        return None, "That file is over 8 MB. Try a smaller photo."
    mime = (f.mimetype or "").lower()
    b64 = base64.standard_b64encode(data).decode()
    if mime == "application/pdf":
        return {"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": b64}}, None
    if mime in IMAGE_TYPES:
        return {"type": "image", "source": {"type": "base64", "media_type": mime, "data": b64}}, None
    return None, "Use a JPG, PNG, WEBP or PDF file."
