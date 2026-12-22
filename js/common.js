/* ProteinPlate shared runtime: language, data, colour, plan state, small UI helpers.
   Classic script (no modules) so the prototype also opens by double-click (file://). */
(function () {
  'use strict';
  const PP = (window.PP = {});
  const SS = window.sessionStorage; // visit-only state; never localStorage
  const DATA = window.PP_DATA;
  PP.recipes = DATA.recipes;
  PP.bySlug = Object.fromEntries(PP.recipes.map(r => [r.slug, r]));
  const fullWait = {};
  const mergeFull = slug => {
    const f = (window.PP_FULL || {})[slug], r = PP.bySlug[slug];
    if (!f || !r) return false;
    for (const l in f) if (r[l]) Object.assign(r[l], f[l]);
    r.full = true;
    return true;
  };
  PP.loadFull = slugs => Promise.all([...new Set(slugs)].filter(s => PP.bySlug[s] && !PP.bySlug[s].full).map(s => fullWait[s] || (fullWait[s] = new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = 'data/r/' + encodeURIComponent(s) + '.js';
    el.onload = () => (mergeFull(s) ? ok() : fail(new Error('recipe data missing: ' + s)));
    el.onerror = () => { delete fullWait[s]; el.remove(); fail(new Error('recipe data failed: ' + s)); };
    document.head.appendChild(el);
  }))));
  PP.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  PP.CATS = ['breakfast', 'lunch-dinner', 'meal-prep', 'snacks', 'desserts', 'drinks'];
  PP.SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];
  PP.INK = '#1F1A17';
  PP.CREAM = '#FFF8EE';

  /* ---------- language ---------- */
  PP.lang = 'en';
  const listeners = [];
  PP.onLang = fn => listeners.push(fn);
  PP.t = (key, vars) => {
    let s = (window.PP_I18N[PP.lang] || {})[key];
    if (s == null) s = window.PP_I18N.en[key] ?? key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  };
  PP.L = r => r[PP.lang] || r.en; // localised recipe content
  PP.num = (n, d = 0) => Number(n).toLocaleString(PP.lang === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  PP.applyI18n = (root = document) => {
    root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = PP.t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-attr]').forEach(el => {
      el.dataset.i18nAttr.split(';').forEach(pair => {
        const [attr, key] = pair.split(':');
        if (attr && key) el.setAttribute(attr.trim(), PP.t(key.trim()));
      });
    });
  };
  PP.setLang = lang => {
    PP.lang = lang;
    SS.setItem('pp-lang', lang);
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    PP.applyI18n();
    const tk = document.body.dataset.titleKey;
    if (tk) document.title = PP.t(tk);
    listeners.forEach(fn => fn(lang));
  };

  /* ---------- colour ---------- */
  const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  PP.lum = hex => {
    const h = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  PP.contrast = (a, b) => { const x = PP.lum(a), y = PP.lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  PP.onColor = bg => (PP.contrast(bg, PP.INK) >= PP.contrast(bg, PP.CREAM) ? PP.INK : PP.CREAM);
  const mix = (a, b, t) => {
    const p = h => [0, 2, 4].map(i => parseInt(h.replace('#', '').slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  PP.mix = mix;
  /* Theme tokens for one recipe colour. Text colour is chosen by luminance so every pair passes AA. */
  PP.theme = r => {
    const bg = r.color, fg = PP.onColor(bg);
    const dark = fg === PP.CREAM;
    return {
      '--bg': bg,
      '--fg': fg,
      '--fg-soft': PP.contrast(mix(fg, bg, 0.18), bg) >= 4.5 ? mix(fg, bg, 0.18) : fg,
      '--word': dark ? mix(bg, '#FFFFFF', 0.13) : mix(bg, PP.INK, 0.13),
      '--glow': dark ? mix(bg, '#FFFFFF', 0.22) : mix(bg, '#FFFFFF', 0.35),
      '--accent': r.accent,
      '--on-accent': PP.onColor(r.accent),
      '--line': mix(bg, fg, 0.35)
    };
  };
  PP.applyTheme = (el, r) => { const t = PP.theme(r); for (const k in t) el.style.setProperty(k, t[k]); };

  /* ---------- recipe helpers ---------- */
  PP.totalMin = r => (r.prep_minutes || 0) + (r.cook_minutes || 0);
  PP.M = r => r.macros_per_serving || { kcal: null, protein_g: null, carbs_g: null, fat_g: null };
  PP.hasM = r => !!(r.macros_per_serving && r.macros_per_serving.kcal != null);
  PP.ratio = r => PP.hasM(r) && r.macros_per_serving.kcal ? (r.macros_per_serving.protein_g / r.macros_per_serving.kcal) * 100 : 0;
  PP.fmtM = (v, d = 0) => (v == null ? '–' : PP.num(v, d));
  PP.frac = v => { const w = Math.floor(v + 1e-9), r = v - w; const hit = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']].find(([x]) => Math.abs(r - x) < 0.02); if (!hit) return PP.num(v, 2); return (w ? w : '') + hit[1]; };
  PP.unit = u => { if (!u || u === 'pcs') return ''; const k = 'unit.' + u; const s = PP.t(k); return s === k ? u : s; };
  PP.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Dish visual: our generated photo, or a designed CSS plate with the recipe colour + initial. */
  PP.dish = (r, { eager = false, cls = '', sizes = '' } = {}) => {
    const title = PP.esc(PP.L(r).title);
    if (r.image && r.image_kind === 'photo' && r.image.indexOf('img/r/') === 0) {
      const sm = r.image.replace('.webp', '-480.webp');
      return `<img class="dish-img is-photo ${cls}" src="${r.image}" alt="${title}" srcset="${sm} 480w, ${r.image} 800w"
        sizes="${sizes || '(max-width: 820px) 92vw, 380px'}" width="800" height="800" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
    }
    if (r.image) {
      const small = r.image.replace('.webp', r.image_kind === 'photo' ? '-480.webp' : '-600.webp');
      const big = r.image_kind === 'photo' ? 800 : 1000, sm = r.image_kind === 'photo' ? 480 : 600;
      return `<img class="dish-img ${r.image_kind === 'photo' ? 'is-photo' : 'is-cutout'} ${cls}" src="${r.image}" alt="${title}"
        srcset="${small} ${sm}w, ${r.image_kind === 'photo' ? '' : r.image.replace('.webp', '-800.webp') + ' 800w, '}${r.image} ${big}w" sizes="${sizes || '(max-width: 820px) 60vw, 380px'}"
        width="${r.image_kind === 'photo' ? 800 : 1000}" height="${r.image_kind === 'photo' ? 800 : 1000}"
        ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
    }
    const letter = PP.esc(PP.L(r).title.trim()[0]);
    return `<div class="plate ${cls}" role="img" aria-label="${title}" style="--pc:${r.color};--pa:${r.accent};--pf:${PP.onColor(r.color)}">
      <span class="plate-rim"></span><span class="plate-food"><span class="plate-letter" aria-hidden="true">${letter}</span></span></div>`;
  };
  PP.card = r => {
    const L = PP.L(r), m = PP.M(r);
    const fg = PP.onColor(r.color);
    return `<a class="card" href="recipe.html?slug=${r.slug}" data-slug="${r.slug}" style="--cc:${r.color};--cf:${fg};--ca:${r.accent};--caf:${PP.onColor(r.accent)}">
      <div class="card-media ${r.image_kind === 'photo' ? 'has-photo' : ''}">${PP.dish(r)}</div>
      <div class="card-body">
        <p class="label card-cat">${PP.esc(PP.t('cat.' + r.category))}</p>
        <h3 class="card-title">${PP.esc(L.title)}</h3>
        <div class="card-meta">
          ${m.protein_g != null ? `<span class="badge">${PP.esc(PP.t('card.protein', { n: PP.num(m.protein_g, 1) }))}</span>` : ''}
          ${m.kcal != null ? `<span class="mono">${PP.num(m.kcal)} kcal</span>` : ''}
          <span class="mono">${PP.esc(PP.t('card.time', { n: PP.totalMin(r) }))}</span>
        </div>
      </div></a>`;
  };

  /* ---------- plan state (sessionStorage, this visit only) ---------- */
  PP.plan = {
    get() { try { return JSON.parse(SS.getItem('pp-plan') || '{}'); } catch { return {}; } },
    set(p) { SS.setItem('pp-plan', JSON.stringify(p)); },
    put(day, slot, slug) { const p = this.get(); p[day + ':' + slot] = slug; this.set(p); },
    remove(day, slot) { const p = this.get(); delete p[day + ':' + slot]; this.set(p); },
    clear() { SS.removeItem('pp-plan'); },
    entries() { return Object.entries(this.get()).filter(([, s]) => PP.bySlug[s]).map(([k, s]) => { const [d, sl] = k.split(':'); return { day: +d, slot: sl, r: PP.bySlug[s] }; }); }
  };
  PP.target = {
    get() { try { return JSON.parse(SS.getItem('pp-target') || 'null'); } catch { return null; } },
    set(t) { SS.setItem('pp-target', JSON.stringify(t)); }
  };

  /* ---------- motion helpers ---------- */
  const easeOutCubic = t => 1 - (1 - t) ** 3;
  PP.countTo = (el, to, { dur = 1200, dec = 0, from } = {}) => {
    const start = from != null ? from : parseFloat(el.dataset.v || '0') || 0;
    el.dataset.v = to;
    if (PP.reduced || dur === 0 || start === to) { el.textContent = PP.num(to, dec); return; }
    const t0 = performance.now();
    cancelAnimationFrame(el._raf);
    const tick = now => {
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = PP.num(start + (to - start) * easeOutCubic(k), k < 1 ? 0 : dec);
      if (k < 1) el._raf = requestAnimationFrame(tick);
    };
    el._raf = requestAnimationFrame(tick);
  };
  PP.toast = (html, ms = 4200) => {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = html; el.classList.add('is-on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('is-on'), ms);
  };
  /* Reveal on scroll: rise 16px over 600ms, once (IntersectionObserver .15, -8% bottom). */
  PP.reveal = (root = document) => {
    const els = root.querySelectorAll('[data-reveal]:not(.is-in)');
    if (PP.reduced || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('is-in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }),
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    els.forEach(e => io.observe(e));
  };

  /* ---------- steam: soft canvas particles rising off the dish ---------- */
  PP.steam = canvas => {
    if (PP.reduced || !canvas) return { stop() {} };
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, raf = 0, running = true, visible = true;
    const dpr = 1; // steam is a blur: 1x is enough and 4x cheaper
    const size = () => { const b = canvas.getBoundingClientRect(); w = b.width; h = b.height; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); window.addEventListener('resize', size);
    const puff = document.createElement('canvas'); puff.width = puff.height = 128;
    { const p = puff.getContext('2d'), g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); p.fillStyle = g; p.fillRect(0, 0, 128, 128); }
    const N = 18, P = [];
    const spawn = (p, initial) => {
      p.x = w * (0.32 + Math.random() * 0.36); p.y = h * (0.55 + Math.random() * 0.1);
      p.r = w * (0.05 + Math.random() * 0.06); p.life = 0; p.max = 4200 + Math.random() * 2600;
      p.vy = h * (0.00006 + Math.random() * 0.00004); p.ph = Math.random() * 6.28;
      if (initial) p.life = Math.random() * p.max;
      return p;
    };
    for (let i = 0; i < N; i++) P.push(spawn({}, true));
    let last = performance.now();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(canvas);
    const loop = now => {
      const dt = Math.min(50, now - last); last = now;
      if (visible && !document.hidden) {
        ctx.clearRect(0, 0, w, h);
        for (const p of P) {
          p.life += dt; if (p.life > p.max) spawn(p);
          const k = p.life / p.max;
          const y = p.y - p.vy * p.life * 1.0;
          const x = p.x + Math.sin(p.ph + k * 3.2) * w * 0.035;
          const a = Math.sin(Math.PI * k) * 0.16;
          const r = p.r * (0.7 + k * 1.1);
          ctx.globalAlpha = a; ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
        }
      }
      if (running) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return { stop() { running = false; cancelAnimationFrame(raf); io.disconnect(); } };
  };

  /* ---------- add-to-plan dialog (recipe page + anywhere) ---------- */
  PP.addDialog = slug => {
    let dlg = document.getElementById('add-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'add-dialog'; dlg.className = 'sheet-dialog';
      document.body.appendChild(dlg);
    }
    const r = PP.bySlug[slug];
    const days = [0, 1, 2, 3, 4, 5, 6].map(d => `<option value="${d}">${PP.esc(PP.t('day.' + d))}</option>`).join('');
    const defSlot = r.category === 'breakfast' ? 'breakfast' : ['snacks', 'desserts', 'drinks'].includes(r.category) ? 'snack' : 'dinner';
    const slots = PP.SLOTS.map(s => `<option value="${s}" ${s === defSlot ? 'selected' : ''}>${PP.esc(PP.t('slot.' + s))}</option>`).join('');
    dlg.innerHTML = `<form method="dialog" class="dlg">
      <h2 class="h-sm">${PP.esc(PP.t('add.title'))}</h2>
      <p class="dlg-sub">${PP.esc(PP.L(r).title)}</p>
      <div class="field"><label for="add-day">${PP.esc(PP.t('add.day'))}</label><select id="add-day">${days}</select></div>
      <div class="field"><label for="add-slot">${PP.esc(PP.t('add.slot'))}</label><select id="add-slot">${slots}</select></div>
      <div class="dlg-actions"><button class="btn btn-ghost" value="cancel">${PP.esc(PP.t('add.cancel'))}</button>
      <button class="btn btn-ink" value="ok" id="add-ok">${PP.esc(PP.t('add.go'))}</button></div></form>`;
    dlg.querySelector('form').addEventListener('submit', e => {
      if (e.submitter && e.submitter.value === 'ok') {
        const d = +dlg.querySelector('#add-day').value, s = dlg.querySelector('#add-slot').value;
        PP.plan.put(d, s, slug);
        PP.toast(`${PP.esc(PP.t('add.ok', { day: PP.t('day.' + d), slot: PP.t('slot.' + s) }))} <a href="tools.html#plan">${PP.esc(PP.t('add.open'))} →</a>`);
      }
    });
    dlg.showModal();
  };

  /* ---------- shell: language switch, active nav ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => PP.setLang(b.dataset.lang)));
    PP.setLang(PP.lang);
  });
})();
