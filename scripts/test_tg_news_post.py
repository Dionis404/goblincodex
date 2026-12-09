#!/usr/bin/env python3
"""Тесты scripts/tg_news_post.py — без сети и без токенов.

Запуск:  python3 -m unittest discover -s scripts -p 'test_*.py' -v
"""
import io
import json
import os
import sys
import unittest
import urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tg_news_post as tg  # noqa: E402

ARTICLE = """---
title: 'Тестовая статья про Yakamon'
slug: 2026-12-08-test
shortId: 184
date: 2026-12-08
category: Бродкаст
game: yakkamon
description: 'Команда подвела итоги недели.'
image: /blog-images/pasted-image-1796742872094.png
draft: false
---

Текст статьи **с разметкой** и [ссылкой](https://example.com).
"""

DRAFT = ARTICLE.replace("draft: false", "draft: true")


def http_error(code: int, body: bytes) -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://example.test", code, "err", {}, io.BytesIO(body))


class TmpArticle:
    """Пишет файл статьи во временный каталог и убирает его после теста."""

    def __init__(self, text: str = ARTICLE):
        self.text = text
        self.path = ""

    def __enter__(self) -> str:
        import tempfile
        fd, self.path = tempfile.mkstemp(suffix=".md")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(self.text)
        return self.path

    def __exit__(self, *exc) -> None:
        os.unlink(self.path)


class ParseFrontmatterTest(unittest.TestCase):
    def test_reads_top_level_keys_and_strips_quotes(self):
        with TmpArticle() as path:
            fm = tg.parse_frontmatter(path)
        self.assertEqual(fm["title"], "Тестовая статья про Yakamon")
        self.assertEqual(fm["shortId"], "184")
        self.assertEqual(fm["game"], "yakkamon")
        self.assertEqual(fm["image"], "/blog-images/pasted-image-1796742872094.png")

    def test_missing_frontmatter_is_none(self):
        with TmpArticle("просто текст без frontmatter") as path:
            self.assertIsNone(tg.parse_frontmatter(path))

    def test_bom_does_not_break_frontmatter(self):
        # Windows-редакторы пишут BOM; из-за него «---» перестаёт быть началом
        # файла и статья молча выпадала из постинга.
        with TmpArticle("\ufeff" + ARTICLE) as path:
            fm = tg.parse_frontmatter(path)
        self.assertIsNotNone(fm)
        self.assertEqual(fm["shortId"], "184")


class BuildMessageTest(unittest.TestCase):
    def test_uses_description_when_llm_is_off(self):
        os.environ.pop("LLM_API_KEY", None)
        with TmpArticle() as path:
            text, image_url = tg.build_message(tg.parse_frontmatter(path), path)
        self.assertIn("<b>Тестовая статья про Yakamon</b>", text)
        self.assertIn("Команда подвела итоги недели.", text)
        self.assertIn('href="https://blog.goblincodex.fun/news/184"', text)
        self.assertIn("#yakkamon", text)
        self.assertEqual(image_url,
                         "https://blog.goblincodex.fun/blog-images/pasted-image-1796742872094.png")

    def test_draft_is_skipped(self):
        with TmpArticle(DRAFT) as path:
            self.assertIsNone(tg.build_message(tg.parse_frontmatter(path), path))

    def test_without_short_id_is_skipped(self):
        with TmpArticle(ARTICLE.replace("shortId: 184\n", "")) as path:
            self.assertIsNone(tg.build_message(tg.parse_frontmatter(path), path))

    def test_angle_brackets_in_title_are_escaped(self):
        html_article = ARTICLE.replace("<Yakamon>", "&lt;Yakamon&gt;").replace(
            "title: 'Тестовая статья про Yakamon'", "title: 'Тест <b>жирный</b>'")
        with TmpArticle(html_article) as path:
            text, _ = tg.build_message(tg.parse_frontmatter(path), path)
        self.assertIn("&lt;b&gt;жирный&lt;/b&gt;", text)
        self.assertNotIn("<b>жирный</b>", text)


class GenerateAnnounceTest(unittest.TestCase):
    """Пустой content — известная ловушка: Haiku сжигает max_tokens на reasoning."""

    def setUp(self):
        os.environ["LLM_API_KEY"] = "test-key"
        self.calls = []
        self._real_chat = tg.llm_chat

    def tearDown(self):
        os.environ.pop("LLM_API_KEY", None)
        tg.llm_chat = self._real_chat

    def _chat(self, responses):
        def fake(key, payload):
            self.calls.append(payload["max_tokens"])
            return responses[min(len(self.calls) - 1, len(responses) - 1)]
        tg.llm_chat = fake

    def test_empty_content_triggers_retry_with_bigger_budget(self):
        prompts = []

        def fake(key, payload):
            prompts.append(payload["messages"][0]["content"])
            self.calls.append(payload["max_tokens"])
            if len(self.calls) == 1:
                return {"choices": [{"message": {"content": ""}, "finish_reason": "length"}],
                        "usage": {"completion_tokens": 1200}}
            return {"choices": [{"message": {"content": "Готовый анонс"},
                                 "finish_reason": "stop"}],
                    "usage": {"completion_tokens": 500}}

        tg.llm_chat = fake
        with TmpArticle() as path:
            result = tg.generate_announce(tg.parse_frontmatter(path), path, "Yakkamon")
        self.assertEqual(result, "Готовый анонс")
        self.assertEqual(self.calls, [tg.LLM_MAX_TOKENS, tg.LLM_RETRY_MAX_TOKENS])
        # На повтор просим ответить без рассуждений — иначе модель снова
        # сожжёт бюджет на reasoning и вернёт пустой content.
        self.assertNotIn("без рассуждений", prompts[0])
        self.assertIn("без рассуждений", prompts[1])

    def test_empty_content_twice_falls_back_to_description(self):
        self._chat([{"choices": [{"message": {"content": ""}, "finish_reason": "length"}]}])
        with TmpArticle() as path:
            built = tg.build_message(tg.parse_frontmatter(path), path)
        self.assertEqual(self.calls, [tg.LLM_MAX_TOKENS, tg.LLM_RETRY_MAX_TOKENS])
        self.assertIn("Команда подвела итоги недели.", built[0])

    def test_http_error_prints_body_and_falls_back(self):
        def fake(key, payload):
            raise http_error(400, b'{"error":{"message":"Model \'x\' not found"}}')
        tg.llm_chat = fake
        stderr = io.StringIO()
        real_stderr, sys.stderr = sys.stderr, stderr
        try:
            with TmpArticle() as path:
                result = tg.generate_announce(tg.parse_frontmatter(path), path, "Yakkamon")
        finally:
            sys.stderr = real_stderr
        self.assertIsNone(result)
        self.assertIn("Model 'x' not found", stderr.getvalue())

    def test_announce_is_used_in_post(self):
        self._chat([{"choices": [{"message": {"content": "Анонс от LLM"},
                                  "finish_reason": "stop"}]}])
        with TmpArticle() as path:
            text, _ = tg.build_message(tg.parse_frontmatter(path), path)
        self.assertIn("Анонс от LLM", text)
        self.assertNotIn("Команда подвела итоги недели.", text)


class TgApiTest(unittest.TestCase):
    def setUp(self):
        self._real_urlopen = tg.urllib.request.urlopen
        self._real_sleep = tg.time.sleep
        tg.time.sleep = lambda _seconds: None
        self.calls = []

    def tearDown(self):
        tg.urllib.request.urlopen = self._real_urlopen
        tg.time.sleep = self._real_sleep

    def test_400_raises_telegram_error_with_description(self):
        def fake_urlopen(req, timeout=None):
            self.calls.append(req.full_url)
            raise http_error(400, json.dumps(
                {"ok": False, "description": "Bad Request: failed to get HTTP URL content"}
            ).encode())
        tg.urllib.request.urlopen = fake_urlopen
        with self.assertRaises(tg.TelegramError) as ctx:
            tg.tg_api("token", "sendPhoto", {"chat_id": "1"})
        self.assertIn("failed to get HTTP URL content", str(ctx.exception))
        self.assertEqual(len(self.calls), 1, "4xx не должен повторяться")

    def test_500_is_retried_then_succeeds(self):
        attempts = {"n": 0}

        class Resp(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

        def fake_urlopen(req, timeout=None):
            attempts["n"] += 1
            if attempts["n"] < 3:
                raise http_error(500, b'{"ok":false,"description":"Internal Server Error"}')
            return Resp(json.dumps({"ok": True}).encode())
        tg.urllib.request.urlopen = fake_urlopen
        self.assertTrue(tg.tg_api("token", "sendMessage", {"chat_id": "1"}).get("ok"))
        self.assertEqual(attempts["n"], 3)

    def test_retries_exhausted_raise(self):
        def fake_urlopen(req, timeout=None):
            raise urllib.error.URLError("network is unreachable")
        tg.urllib.request.urlopen = fake_urlopen
        with self.assertRaises(tg.TelegramError):
            tg.tg_api("token", "sendMessage", {"chat_id": "1"})


class SendPostTest(unittest.TestCase):
    def setUp(self):
        self.sent = []
        self._real_tg_api = tg.tg_api
        self._real_probe = tg.probe_image

    def tearDown(self):
        tg.tg_api = self._real_tg_api
        tg.probe_image = self._real_probe

    def _api(self, results):
        def fake_api(token, method, payload):
            self.sent.append(method)
            return results.get(method, {"ok": False, "description": "nope"})
        tg.tg_api = fake_api

    def test_image_is_skipped_when_probe_fails(self):
        tg.probe_image = lambda url: "HTTP 403"
        self._api({"sendMessage": {"ok": True}})
        tg.send_post("t", "1", "текст", "https://example.test/a.png")
        self.assertEqual(self.sent, ["sendMessage"])

    def test_photo_failure_falls_back_to_document(self):
        tg.probe_image = lambda url: None
        self._api({"sendDocument": {"ok": True}})
        tg.send_post("t", "1", "текст", "https://example.test/a.png")
        self.assertEqual(self.sent, ["sendPhoto", "sendDocument"])

    def test_photo_failure_falls_back_to_text(self):
        tg.probe_image = lambda url: None
        self._api({"sendMessage": {"ok": True}})
        tg.send_post("t", "1", "текст", "https://example.test/a.png")
        self.assertEqual(self.sent, ["sendPhoto", "sendDocument", "sendMessage"])

    def test_all_attempts_failing_raises(self):
        tg.probe_image = lambda url: None
        self._api({})
        with self.assertRaises(tg.TelegramError):
            tg.send_post("t", "1", "текст", "https://example.test/a.png")
        self.assertEqual(self.sent, ["sendPhoto", "sendDocument", "sendMessage"])

    def test_without_image_goes_straight_to_text(self):
        tg.probe_image = lambda url: self.fail("probe не нужен без картинки")
        self._api({"sendMessage": {"ok": True}})
        tg.send_post("t", "1", "текст", None)
        self.assertEqual(self.sent, ["sendMessage"])


class ContentSizeTest(unittest.TestCase):
    def test_partial_content_uses_content_range(self):
        size = tg._content_size({"Content-Range": "bytes 0-1/10485760"}, 206)
        self.assertEqual(size, 10485760)

    def test_full_response_uses_content_length(self):
        self.assertEqual(tg._content_size({"Content-Length": "123"}, 200), 123)

    def test_missing_headers_are_zero(self):
        self.assertEqual(tg._content_size({}, 200), 0)


if __name__ == "__main__":
    unittest.main()
