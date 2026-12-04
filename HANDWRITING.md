# Handwritten mathematics (v0.4.0)

The existing camera and upload buttons attach an image. Select **Recognize equation** to send a cropped image to Google Gemini for transcription. The resulting LaTeX is inserted into the editable MathLive field. Verify it before choosing an existing operation.

## Configure the backend

Create an API key in Google AI Studio: https://aistudio.google.com/app/apikey

Set these environment variables on the backend Render service (not the static frontend):

- `GEMINI_API_KEY`: your private key. Never put it in source code or frontend JavaScript.
- `GEMINI_OCR_MODEL`: optional; defaults to `gemini-3.8-flash`.
- `OCR_DAILY_LIMIT`: optional; defaults to 30 requests per UTC day, per running process. It resets on process restart and is not a durable billing guard. Use a free-tier-only project and provider quotas; do not enable billing unless you accept costs.

Redeploy the backend and frontend after merging. Without a key the recognition endpoint returns a helpful 503; typed mathematics remains available.

Google processes the uploaded image. Free-tier data may be used to improve Google products. Crop out names or private information. The app resizes images and removes metadata via canvas; it does not write images to disk. Browser-decodable photos are converted to JPEG (some HEIC photos may require conversion). The endpoint accepts JPEG/PNG/WebP up to 4 MiB. Recognition is not guaranteed accurate. The current calculator supports expressions rather than general equation solving; a function label such as f(x)= is removed by the transcription prompt.

## Test locally

From the repository root:

    python3 -m pip install -r backend/requirements.txt
    python3 -m unittest backend.test_handwriting -v
    python3 -m uvicorn backend.main:app --reload

The deployed frontend still targets the production API. To use a local backend while testing, temporarily change API_URL in frontend/app.js to http://127.0.0.1:8000/api, and serve the frontend separately using python3 -m http.server 5500 --directory frontend.

Manual test: photograph a single handwritten expression such as x^2+3x+2, upload it, recognize, confirm it in MathLive, and differentiate (expected 2*x+3). Also try a fraction, a blurry picture, removal during recognition and an unconfigured API.
