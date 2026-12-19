// One visual indicator for each opt-in, single-selection group.
// The owning component still handles state, routing, and data fetching.
const groupSelector = '[data-sfl-glide]';
const selected = '.active,[aria-pressed="true"],[aria-current="page"]';

export function initSflGlide() {
  const groups = new Map<HTMLElement, Element | undefined>();
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  const resize = new ResizeObserver(schedule);

  function update() {
    frame = 0;
    for (const [group, previous] of groups) {
      if (!group.isConnected) {
        resize.unobserve(group);
        if (previous) resize.unobserve(previous);
        groups.delete(group);
        continue;
      }
      const active = [...group.children].find(el => el.matches(selected));
      if (previous !== active) {
        if (previous) resize.unobserve(previous);
        if (active) resize.observe(active);
        groups.set(group, active);
      }
      const box = active?.getBoundingClientRect();
      if (!box?.width || !box.height) {
        group.removeAttribute('data-glide-ready');
        continue;
      }
      const outer = group.getBoundingClientRect();
      const values = {
        x: box.left - outer.left - group.clientLeft + group.scrollLeft,
        y: box.top - outer.top - group.clientTop + group.scrollTop,
        w: box.width, h: box.height,
      };
      for (const [prop, value] of Object.entries(values)) {
        const key = `--glide-${prop}`, cssValue = `${value}px`;
        if (group.style.getPropertyValue(key) !== cssValue) group.style.setProperty(key, cssValue);
      }
      group.setAttribute('data-glide-ready', '');
    }
  }

  function discover(root: ParentNode) {
    if (root instanceof HTMLElement && root.matches(groupSelector) && !groups.has(root)) {
      groups.set(root, undefined);
      resize.observe(root);
    }
    root.querySelectorAll<HTMLElement>(groupSelector).forEach(group => {
      if (groups.has(group)) return;
      groups.set(group, undefined);
      resize.observe(group);
    });
  }

  discover(document);
  const changes = new MutationObserver(records => {
    let needsLayout = false;
    for (const record of records) {
      const inGroup = record.target instanceof Element && record.target.closest(groupSelector);
      if (inGroup || record.type === 'childList') needsLayout = true;
      if (record.type === 'childList') record.addedNodes.forEach(node => {
        if (node instanceof HTMLElement) discover(node);
      });
    }
    if (needsLayout) schedule();
  });
  changes.observe(document.body, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['class', 'aria-pressed', 'aria-current'],
  });
  document.fonts.ready.then(schedule);
  schedule();
}
