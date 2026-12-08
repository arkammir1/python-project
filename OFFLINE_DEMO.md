# Reliable recognition and offline demo

## Hosted app
The default OCR_MODE=cloud keeps the hosted backend lightweight. On network errors and HTTP 408/500/502/503/504, it makes at most three primary attempts with exponential backoff (about 1 and 2 seconds plus small jitter), then one backup-model attempt. HTTP 404 can switch directly to the backup. Invalid keys, region restrictions and quota errors are not blindly retried. Every cloud attempt uses the existing per-process daily request limit.

The default backup is gemini-3.8-flash. Set GEMINI_OCR_FALLBACK_MODEL to a model available to your Google AI Studio project, or to an empty value to disable backup. Keep the Google project free-tier-only if avoiding charges; additional requests consume quota. No billing settings or keys are changed by this code.

OCR_MODE=auto is for machines with optional local OCR dependencies and model weights installed. It tries the cloud first and can then try local OCR. Do not set auto on a small Render instance without the model installed.

## Mac demo (prepare while online)
Install an arm64 Python 3.11 or 3.12 and Node.js (npm). In a terminal, from the repository root:

    git pull origin main
    python3.11 -m venv .venv-offline
    source .venv-offline/bin/activate
    python -m pip install --upgrade pip
    python -m pip install -r backend/requirements-offline.txt
    python -m backend.offline_demo --prepare

The preparation step installs local KaTeX and Plotly assets in ~/.python-math-engine-offline and initializes the pretrained pix2tex model, which may download model weights. Do this well before your demonstration.

## Start without Wi-Fi
    source .venv-offline/bin/activate
    python -m backend.offline_demo

Open http://127.0.0.1:8765 in your browser. This loopback-only FastAPI server serves both the interface and API. It forces OCR_MODE=local: no Gemini requests, no API key required. The MathLive cloud-loaded virtual keyboard is omitted in the local UI; regular typing and recognized LaTeX still work, KaTeX renders results and Plotly renders graphs from local files.

Test by turning Wi-Fi off, reloading the page, uploading a clear crop of one formula, checking and editing the recognition, differentiating it, and plotting a graph. Test your actual handwritten examples; pix2tex is a formula transcriber, not a guarantee of handwriting accuracy. No local model is embedded in the existing APK, and the installed web/PWA/APK versions still need their hosted backend.

## Tests
    python -m unittest backend.test_solution_steps backend.test_handwriting backend.test_recognition_resilience -v

These mock temporary provider failures and local dispatch; they are not a real-world OCR accuracy benchmark or an Apple Silicon installation test.
