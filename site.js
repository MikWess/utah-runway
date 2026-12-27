(() => {
  'use strict';
  const D = window.RUNWAY;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  document.querySelectorAll('[data-link]').forEach((a) => {
    a.href = D[a.dataset.link + 'Url'];
    a.target = '_blank';
    a.rel = 'noopener';
  });

  // Photo wall: stays hidden until data.js lists real photos.
  const wall = document.querySelector('[data-photos]');
  if (wall && D.photos.length) {
    wall.closest('section').hidden = false;
    D.photos.forEach((p) => {
      const fig = el('figure', 'photo'), img = el('img');
      img.src = p.src; img.alt = p.caption || ''; img.loading = 'lazy';
      fig.append(img);
      if (p.caption) fig.append(el('figcaption', '', p.caption));
      wall.append(fig);
    });
  }

  // Partner grids: confirmed partners, then one open slot.
  document.querySelectorAll('[data-partners]').forEach((grid) => {
    const list = D.partners[grid.dataset.partners] || [];
    list.forEach((p) => {
      const a = el('a', 'partner');
      a.href = p.url || '#'; a.target = '_blank'; a.rel = 'noopener';
      if (p.logo) { const img = el('img'); img.src = p.logo; img.alt = p.name; a.append(img); }
      else a.textContent = p.name;
      grid.append(a);
    });
    const open = el('a', 'partner partner--open', list.length ? '+ your logo here' : 'Open — be the first');
    open.href = D.partnerUrl; open.target = '_blank'; open.rel = 'noopener';
    grid.append(open);
  });

  // Scroll story: scene.js reports progress; we fade the copy beats (the story is daylight throughout).
  const story = document.querySelector('[data-story]');
  if (story) {
    const root = document.documentElement, nav = document.querySelector('.nav');
    const beats = [...story.querySelectorAll('.beat')].map((n) => ({ n, a: +n.dataset.a, b: +n.dataset.b }));
    const hint = story.querySelector('.hint');
    const fade = 0.025;
    const apply = (p) => {
      for (const { n, a, b } of beats) {
        const o = Math.max(0, Math.min(1, (p - a) / fade, (b - p) / fade));
        n.style.opacity = o;
        n.style.transform = `translateY(${(1 - o) * 14}px)`;
        n.classList.toggle('on', o > 0.5);
      }
      const past = story.getBoundingClientRect().bottom < 70;
      root.dataset.sky = 'day';
      nav.classList.toggle('nav--solid', past);
    };
    story.addEventListener('story', (e) => apply(e.detail));
    addEventListener('scroll', () => {
      if (window.__P != null) return;
      const r = story.getBoundingClientRect();
      apply(Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - innerHeight))) * (+story.dataset.pmax || 1));
    }, { passive: true });
    apply(0);

    // Dev aid: ?p=0.5 freezes the story at that point without scrolling (used for screenshots).
    const q = new URLSearchParams(location.search).get('p');
    if (q != null) { window.__P = +q; apply(+q); }
  }
  // Dev aid: ?below hides the story so the rest of the page can be captured in one tall screenshot.
  if (new URLSearchParams(location.search).has('below') && story) { story.style.display = 'none'; document.documentElement.dataset.sky = 'day'; document.querySelector('.nav').classList.add('nav--solid'); }
})();
