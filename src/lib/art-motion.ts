const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const effects: Record<string, Array<[string, number, number, number, number]>> = {
  hero: [
    ['glint',13,39,13,0],['glint',30,29,12,580],['glint',77,49,15,350],
    ['glint',85,34,12,1180],['glint',66,48,10,1440],['glint',36,63,12,980],['glint',57,30,10,1730],
    ['water',47.1,80,3,20],['water',48.2,82,3,350],['water',49.1,79,3,150],['water',48.7,85,3,620],
  ],
  sfl: [
    ['leaf',11,58,13,0],['leaf',70,54,15,480],['leaf',81,66,12,1080],['leaf',19,37,11,1660],
    ['glint',23,46,8,620],['glint',78,37,8,1230],
  ],
  yak: [
    ['glint',19,46,13,30],['glint',66,28,15,450],['glint',81,44,16,810],
    ['glint',25,27,7,890],['glint',73,41,9,1200],
  ],
  news: [
    ['glint',54,38,16,40],['glint',61,32,12,560],['glint',72,42,11,950],
    ['glint',57,31,9,880],['glint',82,28,8,1190],
  ],
};
const layers = document.querySelectorAll<HTMLElement>('.gc-art-fx[data-gc-art]');
const visible = new Set<HTMLElement>();

function syncArt() {
  layers.forEach((layer) => {
    layer.classList.toggle('gc-art-run', !motion.matches && visible.has(layer));
  });
}

const observer = typeof IntersectionObserver === 'undefined' ? undefined :
  new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) visible.add(target as HTMLElement);
      else visible.delete(target as HTMLElement);
    });
    syncArt();
  }, { threshold: .12 });

layers.forEach((layer) => {
  for (const [kind, x, y, size, delay] of effects[layer.dataset.gcArt || ''] || []) {
    const particle = document.createElement('i');
    particle.className = 'gc-art-' + kind;
    particle.style.cssText = `--x:${x}%;--y:${y}%;--size:${size}px;--delay:${delay}ms`;
    layer.append(particle);
  }
  if (observer) observer.observe(layer);
  else visible.add(layer);
});
syncArt();
motion.addEventListener('change', syncArt);
