"""Build a small FashionCLIP index of garment and colour descriptions."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from fashion_image_encoder import MODEL, MODEL_SHA256, unit

ROOT = Path(__file__).resolve().parents[1]
REVISION = "44f4c655124ed71e90cbf528d82f508d69d8a81b"
MODEL_URL = f"https://huggingface.co/Marqo/marqo-fashionCLIP/resolve/{REVISION}"
TEXT_MODEL = "text_model_quantized.onnx"
FILES = {
    f"onnx/{MODEL}": (87301119, MODEL_SHA256),
    f"onnx/{TEXT_MODEL}": (64358586, "2a941099c0a03b7b5535eb5e541c76170a821c1ba19169e95cf137fe064d4d3c"),
    "tokenizer.json": (2224109, "d2c22662278b8c26ed9ffb46428534fdda1a9f60de2fbec87b2c4377e775d1ac"),
}


def get_asset(directory, remote_file):
    size, digest = FILES[remote_file]
    path = directory / Path(remote_file).name
    if path.is_file() and path.stat().st_size == size:
        with path.open("rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() == digest:
                return path

    print(f"Fetching pinned {path.name}", flush=True)
    with urlopen(f"{MODEL_URL}/{remote_file}?download=true", timeout=45) as response:
        with NamedTemporaryFile(dir=directory, delete=False) as file:
            temporary = Path(file.name)
            try:
                shutil.copyfileobj(response, file)
                file.close()
                with temporary.open("rb") as downloaded:
                    if temporary.stat().st_size != size or hashlib.file_digest(downloaded, "sha256").hexdigest() != digest:
                        raise ValueError(f"Unexpected bytes for {path.name}")
                temporary.replace(path)
            finally:
                file.close()
                temporary.unlink(missing_ok=True)
    return path


def build_index(directory):
    directory.mkdir(parents=True, exist_ok=True)
    for remote in FILES:
        get_asset(directory, remote)
    labels = json.loads((ROOT / "photo-search-labels.json").read_text(encoding="utf-8"))
    captions = {
        f"{category}:{colour}": " ".join(part for part in ("product photo of", colour, garment) if part)
        for category, garment in labels["garments"].items()
        for colour in ["", *labels["colours"]]
    }
    tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
    tokenizer.enable_padding(length=77, pad_id=49407, pad_token="<|endoftext|>")
    settings = ort.SessionOptions()
    settings.intra_op_num_threads = 2
    settings.inter_op_num_threads = 1
    session = ort.InferenceSession(str(directory / TEXT_MODEL), settings, providers=["CPUExecutionProvider"])
    keys = list(captions)
    vectors = {}
    for start in range(0, len(keys), 16):
        batch = keys[start:start + 16]
        tokens = tokenizer.encode_batch([captions[key] for key in batch])
        inputs = {
            "input_ids": np.asarray([token.ids for token in tokens], dtype=np.int64),
            "attention_mask": np.asarray([token.attention_mask for token in tokens], dtype=np.int64),
        }
        output, = session.run(["text_embeds"], {spec.name: inputs[spec.name] for spec in session.get_inputs()})
        vectors.update({key: unit(row).round(7).tolist() for key, row in zip(batch, output, strict=True)})
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory, delete=False) as file:
        temporary = Path(file.name)
        try:
            json.dump({"model": MODEL_SHA256, "vectors": vectors}, file, separators=(",", ":"))
            file.close()
            temporary.replace(directory / "catalogue-labels.json")
        finally:
            file.close()
            temporary.unlink(missing_ok=True)
    print(f"Prepared {len(vectors)} garment and colour descriptions.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, default=ROOT / "data" / "photo-search")
    build_index(parser.parse_args().directory)
