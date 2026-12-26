# SEO GoblinCodex

Карта сайта теперь отдается сервером в зависимости от публичного хоста:
- https://goblincodex.fun/sitemap-index.xml
- https://sfl.goblincodex.fun/sitemap-index.xml
- https://yakk.goblincodex.fun/sitemap-index.xml
- https://blog.goblincodex.fun/sitemap-index.xml

Каждый индекс включает только канонические URL своего хоста. Черновики,
архивные материалы Yakkamon, редиректы и страницы с noindex исключаются.
Зеркало .ru сохраняет функциональность; canonical указывает на .fun.
Dev и test не рекламируют sitemap. Dev отдаёт X-Robots-Tag: noindex, nofollow
и метатег noindex, чтобы поисковые роботы могли удалить уже известные URL.
Запрещать им обход через Disallow сейчас не следует: тогда они не увидят noindex.

У каждой опубликованной особи с игровым артом есть /yakkamon/mon/<name>,
у ресурсов и культур — /yakkamon/resursy/<id>. Страницы серверные, с
самостоятельными title/description, полезными данными и ссылками на рабочие
калькуляторы. Названия URL не зависят от временных placeholder-ID.
Результаты идеального состава — лучший найденный вариант по выборке, не
доказанный глобальный максимум и не реальная производительность всей фермы.

## Проверка после сборки
```bash
npm run check
npm run build
HOST=127.0.0.1 PORT=4185 node dist/server/entry.mjs
# во втором терминале
python3 scripts/seo-smoke.py
```
Тест проверяет ответ 200, canonical, noindex, все URL в sitemap, карточки и
ключи IndexNow с реальными заголовками Host production.

## IndexNow
Отдельный публичный ключ каждого домена лежит в public, соответствие в
scripts/seo-indexnow-keys.json (это НЕ секреты). Workflow отправляет только
измененные публичные адреса после успешного production-деплоя: публикации,
изменения маршрутов, новые страницы монов/ресурсов. Dev не отправляет ничего.
Уведомление с HTTP 200 или 202 принято, но не гарантирует попадание в поиск.
Ошибка API не отменяет деплой; проверять шаг IndexNow в GitHub Actions.

Локальный dry-run: `node scripts/seo-indexnow.mjs --from=HEAD --working-tree`.
После релиза можно проверить план `node scripts/seo-indexnow.mjs --from=<предыдущий_релиз>`,
а для отправки добавить `--submit` только после того, как публичные ключи и
sitemap доступны на production.

## Ручные действия владельца
1. Google Search Console: добавить доменное свойство goblincodex.fun через DNS
   TXT (охватывает поддомены), отправить четыре sitemap.
2. Яндекс Вебмастер: подтвердить каждый из четырёх хостов, добавить их
   sitemap. Отправить ключевые новые страницы, включая /yakkamon/mon/araknit
   и /yakkamon/resursy/clay, на переобход.
3. Следить за покрытием индекса, показами, кликами, ошибками URL и зависшими
   редиректами; измерять изменения относительно исходных данных.

Официальные источники:
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview
- https://yandex.ru/support/webmaster/ru/controlling-robot/sitemap
- https://yandex.ru/support/webmaster/ru/indexnow/key
- https://www.indexnow.org/documentation
