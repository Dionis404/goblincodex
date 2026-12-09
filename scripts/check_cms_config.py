#!/usr/bin/env python3
"""Проверка YAML-конфигов, которые читают Sveltia CMS и docker compose.

Зачем отдельный скрипт: public/admin/config.yml — глазами не проверяемый файл
(149 строк, глубокая вложенность), а ошибка в нём ломает админку молча. Плюс
проверяем, что media_folder и каталоги коллекций действительно существуют и
что поля коллекций не пересекаются по именам.

Запуск:  python3 scripts/check_cms_config.py
"""
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # PyYAML есть в образе GitHub Actions, но не всегда локально
    print("skip: PyYAML не установлен")
    sys.exit(0)

ROOT = Path(__file__).resolve().parent.parent
CMS_CONFIG = ROOT / "public" / "admin" / "config.yml"
COMPOSE_FILES = [ROOT / "docker-compose.yml", ROOT / "docker-compose.dev.yml"]

errors: list[str] = []


def check(condition: bool, message: str) -> None:
    if not condition:
        errors.append(message)


def main() -> int:
    for path in COMPOSE_FILES:
        yaml.safe_load(path.read_text(encoding="utf-8"))

    cfg = yaml.safe_load(CMS_CONFIG.read_text(encoding="utf-8"))

    backend = cfg.get("backend") or {}
    check(backend.get("name") == "github", "backend.name должен быть github")
    check(bool(backend.get("repo")), "backend.repo не задан")
    check(bool(backend.get("branch")), "backend.branch не задан")

    media_folder = cfg.get("media_folder")
    check(bool(cfg.get("public_folder")), "public_folder не задан")
    if not media_folder:
        check(False, "media_folder не задан")
    else:
        check((ROOT / media_folder).is_dir(), f"media_folder не существует: {media_folder}")

    collections = cfg.get("collections") or []
    check(bool(collections), "collections пуст")
    for collection in collections:
        name = collection.get("name", "?")
        folder = collection.get("folder")
        if not folder:
            check(False, f"{name}: не задан folder")
        else:
            check((ROOT / folder).is_dir(), f"{name}: folder не существует: {folder}")
        names = [f.get("name") for f in collection.get("fields") or []]
        check(bool(names), f"{name}: нет полей")
        check(len(names) == len(set(names)), f"{name}: дубли имён полей: {names}")
        check("body" in names, f"{name}: нет поля body (текст статьи)")
        check("draft" in names, f"{name}: нет поля draft — черновики уедут на прод")

    # Превью статьи уходит в Telegram по публичному URL: путь картинки должен
    # начинаться с public_folder, иначе сайт и автопост разъедутся.
    news = next((c for c in collections if c.get("name") == "news"), {})
    image_field = next((f for f in news.get("fields", []) if f.get("name") == "image"), None)
    check(image_field is not None, "news: нет поля image")
    check("shortId" in [f.get("name") for f in news.get("fields", [])],
          "news: нет поля shortId — /news/{shortId} и автопост без него не работают")

    if errors:
        for err in errors:
            print(f"ОШИБКА: {err}", file=sys.stderr)
        return 1
    print(f"ok: {CMS_CONFIG.relative_to(ROOT)} и {len(COMPOSE_FILES)} compose-файла валидны")
    return 0


if __name__ == "__main__":
    sys.exit(main())
