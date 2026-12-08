"""Prepare and serve a self-contained local demonstration on loopback.

Run --prepare once online; then run without arguments, even without Wi-Fi.
"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path.home() / ".python-math-engine-offline"
VENDOR = CACHE / "node_modules"
UI = CACHE / "frontend"


def prepare():
    CACHE.mkdir(parents=True, exist_ok=True)
    # npm is needed only during initial preparation.
    subprocess.run(["npm", "install", "--prefix", str(CACHE), "--no-save",
                    "katex@0.16.11", "plotly.js-dist-min@2.35.2"], check=True)
    from .local_ocr import warmup
    warmup()
    (CACHE / "prepared").write_text("ready\n")
    print("Offline dependencies prepared. Test with Wi-Fi disabled before the demo.")


def make_ui():
    if not (CACHE / "prepared").is_file():
        raise SystemExit("Run python -m backend.offline_demo --prepare while online first.")
    shutil.copytree(ROOT / "frontend", UI, dirs_exist_ok=True)
    vendor = UI / "vendor"
    vendor.mkdir(exist_ok=True)
    shutil.copytree(VENDOR / "katex" / "dist", vendor / "katex", dirs_exist_ok=True)
    shutil.copy2(VENDOR / "plotly.js-dist-min" / "plotly.min.js", vendor / "plotly.min.js")
    html = (UI / "index.html").read_text()
    html = html.replace("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/", "./vendor/katex/")
    # Plain text and recognized LaTeX work without the remote MathLive editor.
    html = html.replace('<script async src="https://cdn.jsdelivr.net/npm/mathlive"></script>', "")
    html = html.replace("Photos are processed by Google Gemini for handwriting recognition. Crop out private information.",
                        "Images are recognized on this computer using local OCR. Crop to one expression.")
    html = html.replace("Handwriting recognition uses Google Gemini to process uploaded images.",
                        "Offline recognition processes uploaded images on this computer; no image is sent to Gemini.")
    html = html.replace("PYTHON MATH ENGINE</a>", "PYTHON MATH ENGINE · OFFLINE</a>")
    (UI / "index.html").write_text(html)
    js = (UI / "app.js").read_text()
    import re
    js, count = re.subn(r'const API_URL\s*=\s*"[^"]+";', 'const API_URL = "/api";', js, count=1)
    if count != 1:
        raise RuntimeError("Could not configure the local API URL.")
    js = js.replace("https://cdn.plot.ly/plotly-2.35.2.min.js", "./vendor/plotly.min.js")
    # On the local UI the math keyboard is not available; regular typing remains.
    js += '\nkeyboardButton.hidden = true;\n'
    (UI / "app.js").write_text(js)
    css = (UI / "style.css").read_text()
    (UI / "style.css").write_text(re.sub(r'@import\s+[^;]+;', '', css))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prepare", action="store_true")
    args = parser.parse_args()
    if args.prepare:
        prepare()
        return
    os.environ["OCR_MODE"] = "local"
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    make_ui()
    # Fail before the demonstration if model loading is not possible.
    from .local_ocr import warmup
    warmup()
    from .main import app
    from fastapi.staticfiles import StaticFiles
    import uvicorn
    app.mount("/", StaticFiles(directory=UI, html=True), name="offline-ui")
    print("Open http://127.0.0.1:8765 (local OCR, no Gemini calls).")
    uvicorn.run(app, host="127.0.0.1", port=8765)


if __name__ == "__main__":
    main()
