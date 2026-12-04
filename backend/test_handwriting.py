import unittest
import io
import json
from urllib.error import HTTPError
from unittest.mock import patch
from fastapi import HTTPException
from backend.handwriting import extract_latex, image_type, recognize, provider_error


def reply(value, finish="STOP"):
    return {"candidates": [{"finishReason": finish, "content": {"parts": [{"text": value}]}}]}


class HandwritingTests(unittest.TestCase):
    def test_latex_preserved(self):
        self.assertEqual(extract_latex(reply(r"\frac{x^2+1}{2}")), r"\frac{x^2+1}{2}")

    def test_math_delimiters(self):
        self.assertEqual(extract_latex(reply(r"\(x^2+3x\)")), "x^2+3x")

    def test_invalid_recognition(self):
        for result in (reply("UNREADABLE"), reply("x\n y"), reply("x", "MAX_TOKENS"), {}):
            with self.subTest(result=result), self.assertRaises(HTTPException) as err:
                extract_latex(result)
            self.assertEqual(err.exception.status_code, 422)

    def test_image_formats(self):
        self.assertEqual(image_type(b"\xff\xd8\xff"), "image/jpeg")
        self.assertEqual(image_type(b"\x89PNG\r\n\x1a\n"), "image/png")
        self.assertEqual(image_type(b"RIFF1234WEBP"), "image/webp")
        with self.assertRaises(HTTPException) as err:
            image_type(b"not an image")
        self.assertEqual(err.exception.status_code, 415)

    def test_invalid_key_diagnostic(self):
        payload = {"error": {"status": "INVALID_ARGUMENT",
                             "details": [{"reason": "API_KEY_INVALID"}]}}
        error = HTTPError("https://example.com", 400, "Bad Request", {},
                          io.BytesIO(json.dumps(payload).encode()))
        code, message = provider_error(error)
        self.assertEqual(code, 503)
        self.assertIn("API_KEY_INVALID", message)

    @patch("backend.handwriting.json.load")
    @patch("backend.handwriting.urlopen")
    def test_provider_request(self, mock_open, mock_load):
        mock_load.return_value = reply("x^2")
        self.assertEqual(recognize(b"\xff\xd8\xff", "image/jpeg", "test-key", "gemini-3.8-flash"), "x^2")
        req = mock_open.call_args.args[0]
        self.assertTrue(req.full_url.endswith("/gemini-3.8-flash:generateContent"))
        self.assertIn(b'"mimeType": "image/jpeg"', req.data)
        self.assertEqual(req.get_header("X-goog-api-key"), "test-key")


if __name__ == "__main__":
    unittest.main()
