#!/usr/bin/env python3
"""Автопостинг новых статей из CMS в Telegram-группу (от имени goblin-bot).

Вызывается из CI после деплоя: получает список .md, ДОБАВЛЕННЫХ в коммите
в src/content/news/, собирает пост из frontmatter и шлёт в Telegram.

Правки существующих статей сюда не попадают (--diff-filter=A в вызывающем
workflow), черновики (draft: true) пропускаются.

Переменные окружения:
  TG_BOT_TOKEN   — токен goblin-bot
  TG_CHAT_ID     — id группы
  TG_API_BASE    — default https://api.telegram.org (нужен только тестам)
  LLM_API_KEY    — ключ routerai (если задан, текст поста генерирует LLM;
                   при любой ошибке — фолбэк на шаблон из frontmatter)
  LLM_API_BASE   — default https://routerai.ru/api/v1
  LLM_MODEL      — default anthropic/claude-haiku-5.5
  DRY_RUN=1      — только напечатать пост, не отправлять

Две ловушки, из-за которых постинг уже падал (не повторять):

* Haiku 5.5 тратит часть бюджета ответа на reasoning. При max_tokens=300
  ответ приходит с ПУСТЫМ content — раньше это молча уходило в фолбэк на
  description. Поэтому лимит взят с запасом, а при пустом content запрос
  повторяется: с большим лимитом и просьбой ответить без рассуждений.
* Telegram отдаёт 400 не только на плохой текст, но и когда не может
  скачать картинку по URL. Картинка сначала проверяется (probe_image),
  а постинг идёт по цепочке sendPhoto → sendDocument → sendMessage:
  пост с одним текстом лучше, чем отсутствие поста.
"""
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

NEWS_DIR = "src/content/news/"
SITE = "https://blog.goblincodex.fun"

# Telegram скачивает картинку по URL сам. Без User-Agent его запрос могут
# отбить на краю (у blog.goblincodex.fun Cloudflare отвечает 403 на запросы
# без UA), поэтому проверяем картинку ровно так же, как это сделает он.
TELEGRAM_UA = "TelegramBot (like TwitterBot)"
HTTP_TIMEOUT = 20
LLM_TIMEOUT = 60
TG_RETRIES = 3
# Лимит Telegram на photo по URL — 10 МБ; берём с небольшим запасом.
MAX_PHOTO_BYTES = 9 * 1024 * 1024
LLM_MAX_TOKENS = 1200
LLM_RETRY_MAX_TOKENS = 2500

GAME_META = {
    "sunflower": {"emoji": "🌻", "tag": "#sunflowerLand", "name": "Sunflower Land"},
    "yakkamon": {"emoji": "🧚", "tag": "#yakkamon", "name": "Yakkamon"},
}

LLM_PROMPT = """Ты — Гоблин, автор Telegram-канала Goblin Codex про игры {game}.
Напиши короткий анонс статьи для группы: 2-4 предложения (до 350 символов),
цепляющий первый рядок, суть статьи своими словами, лёгкий призыв читать.
Можно 1-2 эмодзи. Пиши по-русски. Не выдумывай факты, числа и даты —
используй только те, что есть в описании и тексте ниже.
Без заголовка, без ссылок, без хэштегов — только текст анонса.

Заголовок статьи: {title}
Описание: {description}

Начало статьи:
{body}"""


class TelegramError(RuntimeError):
    """Сбой Bot API с человекочитаемой причиной (без трассировки)."""

    def __init__(self, method: str, reason: str):
        super().__init__(f"{method}: {reason}")
        self.method = method
        self.reason = reason


def parse_frontmatter(path: str) -> dict | None:
    """Минимальный разбор frontmatter без PyYAML: ключи верхнего уровня."""
    with open(path, encoding="utf-8-sig") as f:  # utf-8-sig съедает BOM, если он есть
        text = f.read()
    m = re.match(r"^---\r?\n(.*?)\r?\n---", text, re.S)
    if not m:
        return None
    data: dict[str, str] = {}
    for line in m.group(1).splitlines():
        kv = re.match(r"^([A-Za-z_]+):\s*(.*)$", line)
        if not kv:
            continue
        key, val = kv.group(1), kv.group(2).strip()
        if len(val) >= 2 and val[0] in "\"'" and val[-1] == val[0]:
            val = val[1:-1]
        data[key] = val
    return data


def article_body(path: str, limit: int = 1500) -> str:
    """Первые ~limit символов текста статьи (после frontmatter), без разметки."""
    with open(path, encoding="utf-8-sig") as f:
        text = f.read()
    m = re.match(r"^---\r?\n.*?\r?\n---\r?\n", text, re.S)
    body = text[m.end():] if m else text
    body = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", body)      # картинки
    body = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", body)  # ссылки -> текст
    body = re.sub(r"[#*`>]", "", body)
    return re.sub(r"\n{2,}", "\n", body).strip()[:limit]


def llm_chat(key: str, payload: dict) -> dict:
    """Один запрос к routerai (OpenAI-совместимый chat/completions)."""
    base = os.environ.get("LLM_API_BASE", "https://routerai.ru/api/v1").rstrip("/")
    req = urllib.request.Request(
        f"{base}/chat/completions",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json",
                 "Authorization": f"Bearer {key}",
                 "User-Agent": TELEGRAM_UA},
    )
    with urllib.request.urlopen(req, timeout=LLM_TIMEOUT) as resp:
        return json.loads(resp.read())


def generate_announce(fm: dict, path: str, game_name: str) -> str | None:
    """Текст анонса от LLM (routerai) или None — тогда берётся description."""
    key = os.environ.get("LLM_API_KEY", "")
    if not key:
        return None
    model = os.environ.get("LLM_MODEL", "anthropic/claude-haiku-5.5")
    prompt = LLM_PROMPT.format(
        game=game_name,
        title=fm.get("title", ""),
        description=fm.get("description", ""),
        body=article_body(path),
    )
    for max_tokens in (LLM_MAX_TOKENS, LLM_RETRY_MAX_TOKENS):
        payload = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": max_tokens,
            "temperature": 0.7,
        }
        # При повторе просим короткий анонс: если модель сожгла весь бюджет
        # на reasoning, с большим лимитом она рискует сделать это снова.
        if max_tokens == LLM_RETRY_MAX_TOKENS:
            payload["messages"] = [{"role": "user",
                                    "content": prompt + "\n\nОтветь сразу, без рассуждений."}]
        try:
            data = llm_chat(key, payload)
        except urllib.error.HTTPError as e:
            # Тело ответа обязательно: 400 от routerai объясняет причину
            # ("Model 'x' not found", нет доступа к модели и т.п.).
            body = e.read().decode("utf-8", "replace")[:300]
            print(f"LLM fallback (HTTP {e.code}: {body})", file=sys.stderr)
            return None
        except Exception as e:  # любой сбой LLM не должен ломать постинг
            print(f"LLM fallback ({type(e).__name__}: {e})", file=sys.stderr)
            return None

        choice = (data.get("choices") or [{}])[0]
        text = ((choice.get("message") or {}).get("content") or "").strip()
        usage = data.get("usage") or {}
        print(f"LLM {model}: {len(text)} симв., finish_reason={choice.get('finish_reason')}, "
              f"completion_tokens={usage.get('completion_tokens')}")
        if text:
            return text
        print(f"LLM вернул пустой content при max_tokens={max_tokens}", file=sys.stderr)
        if max_tokens == LLM_RETRY_MAX_TOKENS:
            continue
        print(f"повтор с max_tokens={LLM_RETRY_MAX_TOKENS} и просьбой ответить сразу",
              file=sys.stderr)
    return None


def build_message(fm: dict, path: str) -> tuple[str, str | None] | None:
    """(html-текст поста, url картинки|None) или None, если пост не нужен."""
    if fm.get("draft", "false").lower() == "true":
        print(f"skip (draft): {path}")
        return None
    title, short_id = fm.get("title", ""), fm.get("shortId", "")
    if not title or not short_id.isdigit():
        print(f"skip (нет title/shortId): {path}")
        return None

    meta = GAME_META.get(fm.get("game", "sunflower"), GAME_META["sunflower"])
    url = f"{SITE}/news/{short_id}"

    # Текст анонса: LLM, при сбое/отсутствии ключа — description из frontmatter
    announce = generate_announce(fm, path, meta["name"])
    if not announce:
        announce = fm.get("description", "").strip()

    lines = [
        f"{meta['emoji']} <b>{html.escape(title)}</b>",
        "",
    ]
    if announce:
        lines += [html.escape(announce), ""]
    lines.append(f'👉 <a href="{url}">Читать на GoblinCodex</a>')
    lines += ["", meta["tag"]]

    image = fm.get("image", "").strip()
    image_url = f"{SITE}{urllib.parse.quote(image)}" if image.startswith("/") else None
    return "\n".join(lines), image_url


def api_base() -> str:
    return os.environ.get("TG_API_BASE", "https://api.telegram.org").rstrip("/")


def tg_api(token: str, method: str, payload: dict) -> dict:
    """Вызов Bot API. 4xx — сразу TelegramError, 5xx/сеть — с повторами."""
    req = urllib.request.Request(
        f"{api_base()}/bot{token}/{method}",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "User-Agent": TELEGRAM_UA},
    )
    last = ""
    for attempt in range(1, TG_RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
                raw = resp.read()
            try:
                return json.loads(raw)
            except ValueError:
                raise TelegramError(method, f"не-JSON ответ: {raw[:200]!r}") from None
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            try:
                desc = json.loads(body).get("description") or body
            except ValueError:
                desc = body
            last = f"HTTP {e.code}: {desc[:300]}"
            if e.code < 500:  # 400/403 повтором не лечатся — сразу наверх
                raise TelegramError(method, last) from None
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            last = f"{type(e).__name__}: {e}"
        if attempt < TG_RETRIES:
            time.sleep(2 * attempt)
    raise TelegramError(method, f"{last} (после {TG_RETRIES} попыток)")


def _content_size(headers, status: int) -> int:
    """Полный размер файла: при 206 он живёт в Content-Range, не в Content-Length."""
    if status == 206:
        m = re.match(r"bytes\s+\d+-\d+/(\d+)", headers.get("Content-Range") or "")
        return int(m.group(1)) if m else 0
    try:
        return int(headers.get("Content-Length") or 0)
    except ValueError:
        return 0


def probe_image(url: str) -> str | None:
    """None — Telegram, скорее всего, скачает картинку; иначе причина отказа."""
    req = urllib.request.Request(
        url, headers={"User-Agent": TELEGRAM_UA, "Range": "bytes=0-1"})
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            size = _content_size(resp.headers, resp.status)
            resp.read(2)  # качаем два байта вместо двух мегабайт
    except urllib.error.HTTPError as e:
        return f"HTTP {e.code}"
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        return f"{type(e).__name__}: {e}"
    if not ctype.startswith("image/"):
        return f"Content-Type {ctype or '?'}"
    if size > MAX_PHOTO_BYTES:
        return f"{size} байт > {MAX_PHOTO_BYTES}"
    return None


def send_post(token: str, chat_id: str, text: str, image_url: str | None) -> None:
    """Отправляет пост, деградируя по цепочке. Бросает TelegramError, если всё мимо."""
    attempts: list[tuple[str, dict]] = []
    if image_url:
        problem = probe_image(image_url)
        if problem:
            print(f"картинка не годится ({problem}) — пост без картинки: {image_url}",
                  file=sys.stderr)
        else:
            attempts.append(("sendPhoto", {"chat_id": chat_id, "photo": image_url,
                                           "caption": text, "parse_mode": "HTML"}))
            # Картинка может не понравиться уже самому Telegram (размер,
            # формат, 400 при скачивании) — тогда шлём её документом.
            attempts.append(("sendDocument", {"chat_id": chat_id, "document": image_url,
                                              "caption": text, "parse_mode": "HTML"}))
    attempts.append(("sendMessage", {"chat_id": chat_id, "text": text,
                                     "parse_mode": "HTML"}))

    errors: list[str] = []
    for method, payload in attempts:
        try:
            result = tg_api(token, method, payload)
        except TelegramError as e:
            errors.append(str(e))
            print(f"{method} не прошёл: {e}", file=sys.stderr)
            continue
        if result.get("ok"):
            print(f"отправлено ✅ ({method})")
            return
        reason = result.get("description", result)
        errors.append(f"{method}: {reason}")
        print(f"{method} не прошёл: {reason}", file=sys.stderr)
    raise TelegramError("send", "; ".join(errors))


def main() -> int:
    files = [f for f in sys.argv[1:] if f.startswith(NEWS_DIR) and f.endswith(".md")]
    if not files:
        print("новых статей в коммите нет")
        return 0

    token = os.environ.get("TG_BOT_TOKEN", "")
    chat_id = os.environ.get("TG_CHAT_ID", "")
    dry = os.environ.get("DRY_RUN") == "1"
    if not dry and (not token or not chat_id):
        print("TG_BOT_TOKEN/TG_CHAT_ID не заданы", file=sys.stderr)
        return 1

    for path in files:
        fm = parse_frontmatter(path)
        if fm is None:
            # Файл без frontmatter (или записанный с BOM — тогда «---» не в
            # начале файла) раньше просто исчезал из обработки без следа.
            print(f"skip (не разобрал frontmatter): {path}", file=sys.stderr)
            continue
        built = build_message(fm, path)
        if not built:
            continue
        text, image_url = built
        print(f"--- пост для {path} ---\n{text}\nкартинка: {image_url}\n")
        if dry:
            continue
        try:
            send_post(token, chat_id, text, image_url)
        except TelegramError as e:
            print(f"Telegram error: {e}", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
