import io
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from fastapi import HTTPException
from backend import handwriting as h
from backend.local_ocr import clean_latex


class ResilienceTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"OCR_MODE": "cloud", "GEMINI_API_KEY": "test-key",
            "GEMINI_OCR_MODEL": "primary", "GEMINI_OCR_FALLBACK_MODEL": "backup"})
        self.env.start()
        self.addCleanup(self.env.stop)

    @patch.object(h, "reserve_request")
    @patch.object(h.time, "sleep")
    @patch.object(h, "recognize")
    def test_retry_success(self, recognize, sleep, reserve):
        recognize.side_effect = [h.ProviderFailure(502, "busy", retryable=True, alternative=True), "x^2"]
        self.assertEqual(h.recognize_with_fallback(b"test", "image/jpeg"), ("x^2", "gemini"))
        self.assertEqual(recognize.call_count, 2)
        self.assertEqual(reserve.call_count, 2)
        sleep.assert_called_once()

    @patch.object(h, "reserve_request")
    @patch.object(h.time, "sleep")
    @patch.object(h, "recognize")
    def test_fallback(self, recognize, sleep, reserve):
        failure = h.ProviderFailure(502, "busy", retryable=True, alternative=True)
        recognize.side_effect = [failure, failure, failure, "x^2"]
        self.assertEqual(h.recognize_with_fallback(b"test", "image/jpeg"), ("x^2", "gemini-fallback"))
        self.assertEqual(recognize.call_args.args[-1], "backup")
        self.assertEqual(reserve.call_count, 4)

    @patch.object(h, "reserve_request")
    @patch.object(h, "recognize")
    def test_invalid_key_is_not_retried(self, recognize, reserve):
        recognize.side_effect = h.ProviderFailure(503, "invalid key")
        with self.assertRaises(HTTPException):
            h.recognize_with_fallback(b"test", "image/jpeg")
        recognize.assert_called_once()

    @patch.object(h, "reserve_request")
    @patch.object(h, "recognize")
    def test_quota_is_not_retried(self, recognize, reserve):
        recognize.side_effect = h.ProviderFailure(429, "quota reached")
        with self.assertRaises(HTTPException):
            h.recognize_with_fallback(b"test", "image/jpeg")
        recognize.assert_called_once()

    @patch.object(h, "cloud_recognize")
    @patch.object(h, "local_result", return_value=("x^2", "local"))
    def test_local_mode_never_calls_cloud(self, local, cloud):
        with patch.dict(os.environ, {"OCR_MODE": "local", "GEMINI_API_KEY": ""}):
            self.assertEqual(h.recognize_with_fallback(b"test", "image/jpeg"), ("x^2", "local"))
        cloud.assert_not_called()

    @patch.object(h, "cloud_recognize", side_effect=HTTPException(502, "busy"))
    @patch.object(h, "local_result", return_value=("x^2", "local"))
    def test_auto_local_fallback(self, local, cloud):
        with patch.dict(os.environ, {"OCR_MODE": "auto"}):
            self.assertEqual(h.recognize_with_fallback(b"test", "image/jpeg"), ("x^2", "local"))
        local.assert_called_once()

    @patch.object(h, "urlopen")
    def test_provider_http_503(self, urlopen):
        urlopen.side_effect = HTTPError("https://example.com", 503, "busy", {}, io.BytesIO(b"{}"))
        with self.assertRaises(h.ProviderFailure) as err:
            h.recognize(b"test", "image/jpeg", "key", "primary")
        self.assertTrue(err.exception.retryable)
        self.assertIn("503", err.exception.detail)

    def test_local_cleaning(self):
        self.assertEqual(clean_latex("f(x)=x^2"), "x^2")
        with self.assertRaises(HTTPException):
            clean_latex("x=2")


if __name__ == "__main__":
    unittest.main()
