// Логика переключения светлой/тёмной темы — используется в Header.astro.
// Каждая страница вызывает initThemeToggle() один раз в своём <script> —
// сама функция находит на странице все кнопки-переключатели (полная шапка
// рендерит по одной на десктоп/мобилку) и работает с любым их набором.
//
// Тема хранится в cookie (не localStorage) с Domain=.goblincodex.fun/.ru —
// так она переживает переходы между основным доменом и зеркалом .ru.

function rootDomain(): string | null {
  const host = location.hostname;
  const parts = host.split('.');
  if (parts.length < 2) return null; // localhost, IP и т.п. — cookie без Domain (per-host)
  return parts.slice(-2).join('.'); // www.goblincodex.fun -> goblincodex.fun
}

function readThemeCookie(): string | null {
  const match = document.cookie.match(/(?:^|; )gc_theme=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function writeThemeCookie(theme: 'dark' | 'light'): void {
  const domain = rootDomain();
  const domainPart = domain ? `; Domain=.${domain}` : '';
  document.cookie = `gc_theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${domainPart}`;
}

export function initThemeToggle(): void {
  const html = document.documentElement;
  let isDark = readThemeCookie() === 'dark';

  const toggles = document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]');

  const choices = document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]');

  const applyTheme = () => {
    html.setAttribute('data-theme', isDark ? 'dark' : '');
    const label = isDark ? 'Включить светлую тему' : 'Включить тёмную тему';
    toggles.forEach(btn => {
      btn.setAttribute('aria-label', label);
      btn.title = label;
    });
    choices.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.themeChoice === (isDark ? 'dark' : 'light'))));
    writeThemeCookie(isDark ? 'dark' : 'light');
  };

  applyTheme();

  choices.forEach(btn => btn.addEventListener('click', () => {
    isDark = btn.dataset.themeChoice === 'dark';
    applyTheme();
  }));

  toggles.forEach(btn => {
    btn.addEventListener('click', () => {
      isDark = !isDark;
      applyTheme();
    });
  });
}
