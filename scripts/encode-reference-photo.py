"""Read one clothing photo from stdin and return its FashionCLIP embedding."""
import io
import json
from pathlib import Path
import sys

from PIL import Image, ImageOps

from fashion_image_encoder import FashionImageEncoder

MAX_BYTES = 4 * 1024 * 1024
MAX_PIXELS = 16_000_000


def main():
    photo = sys.stdin.buffer.read(MAX_BYTES + 1)
    try:
        if len(photo) > MAX_BYTES:
            raise ValueError("Photo exceeds 4 MB")
        with Image.open(io.BytesIO(photo), formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > MAX_PIXELS or getattr(image, "n_frames", 1) != 1:
                raise ValueError("Choose a single image under 16 million pixels")
            pixels = ImageOps.exif_transpose(image).convert("RGB")
    except (ValueError, OSError, Image.DecompressionBombError):
        return 2

    vector = FashionImageEncoder(Path(sys.argv[1])).encode(pixels)
    print(json.dumps(vector.tolist(), allow_nan=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
