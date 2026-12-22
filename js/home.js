/* Home: dish-switcher hero + live filters and recipe grid. */
(function () {
  'use strict';
  const PP = window.PP;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  /* ===================== HERO ===================== */
  const heroSlugs = window.PP_DATA.hero;
  const heroRecipes = heroSlugs.map(s => PP.bySlug[s]);
  const hero = $('#hero'), word = $('#hero-word'), turn = $('#dish-turn');
  let cur = -1, busy = false, queued = null;
  const pad = n => String(n).padStart(2, '0');

  const fitWord = () => {
    // giant word spans ~96% of the hero width (Volta rule); measured on the real face once it has loaded
    const span = word.firstElementChild;
    const stage = $('#hero-stage');
    word.style.top = (stage.offsetParent.offsetTop + stage.offsetTop + stage.offsetHeight / 2) + 'px';
    word.style.fontSize = '100px';
    const w = span.getBoundingClientRect().width || 1;
    const target = hero.clientWidth * 0.96;
    const size = Math.min(100 * target / w, hero.clientHeight * 0.92);
    word.style.fontSize = size + 'px';
  };

  const renderDots = () => {
    $('#hero-dots').innerHTML = heroRecipes.map((r, i) => `<li><button type="button" class="dot" data-i="${i}" aria-pressed="${i === cur}"
      aria-label="${pad(i + 1)} ${PP.esc(PP.L(r).title)}"><span class="n" aria-hidden="true">${pad(i + 1)}</span><span class="nm" aria-hidden="true">${PP.esc(PP.L(r).word.charAt(0) + PP.L(r).word.slice(1).toLowerCase())}</span></button></li>`).join('');
  };

  const setText = r => {
    const L = PP.L(r);
    $('#hero-title').textContent = L.title;
    $('#hero-line').textContent = L.line;
    $('#hero-cta').href = 'recipe.html?slug=' + r.slug;
    word.firstElementChild.textContent = L.word;
    fitWord();
    // re-fit once the glyphs of the new word are surely loaded (umlauts can come from another subset)
    requestAnimationFrame(fitWord);
    if (document.fonts) document.fonts.load('400 100px Anton', L.word).then(fitWord).catch(() => {});
  };

  const show = (i, first) => {
    if (i === cur) return;
    if (busy) { queued = i; return; }
    const r = heroRecipes[i];
    const prev = cur; cur = i;
    $('#hero-num').textContent = pad(i + 1);
    $$('#hero-dots .dot').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    // whole-page recolour: tokens are registered @property colours, so they tween 650ms in-out
    PP.applyTheme(document.body, r);
    const m = PP.M(r);
    const dur = first ? 0 : 900;
    PP.countTo($('#m-kcal'), m.kcal || 0, { dur });
    PP.countTo($('#m-p'), m.protein_g || 0, { dur, dec: 1 });
    PP.countTo($('#m-c'), m.carbs_g || 0, { dur, dec: 1 });
    PP.countTo($('#m-f'), m.fat_g || 0, { dur, dec: 1 });

    const layer = document.createElement('div');
    layer.className = 'dish-layer';
    layer.innerHTML = PP.dish(r, { eager: true, sizes: '(max-width: 820px) 98vw, 560px' });
    if (first || PP.reduced) {
      turn.innerHTML = ''; turn.appendChild(layer); setText(r); return;
    }
    busy = true;
    hero.classList.add('is-swapping');
    word.classList.add('is-out');
    const old = turn.querySelector('.dish-layer');
    layer.classList.add('is-entering');
    turn.appendChild(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (old) old.classList.add('is-leaving');
      layer.classList.remove('is-entering');
    }));
    setTimeout(() => { setText(r); hero.classList.remove('is-swapping'); word.classList.remove('is-out'); }, 300);
    setTimeout(() => {
      if (old) old.remove();
      busy = false;
      if (queued != null) { const q = queued; queued = null; show(q); }
    }, 700);
  };

  $('#hero-dots').addEventListener('click', e => { const b = e.target.closest('.dot'); if (b) show(+b.dataset.i); });
  $('#hero-dots').addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    const n = (cur + (e.key === 'ArrowRight' ? 1 : -1) + heroRecipes.length) % heroRecipes.length;
    show(n); $$('#hero-dots .dot')[n].focus();
  });
  $('#hero-total').textContent = pad(heroRecipes.length);
  renderDots();
  show(0, true);
  // steam starts once the page has loaded (pure decoration)
  if (document.readyState === 'complete') PP.steam($('#steam')); else window.addEventListener('load', () => PP.steam($('#steam')), { once: true });
  window.addEventListener('resize', fitWord);
  if (document.fonts) document.fonts.load('400 100px Anton').then(fitWord).catch(() => {});

  /* ===================== FILTERS ===================== */
  const KMAX = 1000, PMAX = 100, PAGE = 24;
  let shown = PAGE;
  const TIMES = [0, 10, 20, 30, 45];
  const SORTS = ['popular', 'protein', 'kcal', 'ratio', 'time'];
  const st = { q: '', kmin: 0, kmax: KMAX, pmin: 0, tmax: 0, cats: new Set(), sort: 'popular' };

  // pre-set from the macro calculator link (?kmax=…&pmin=…)
  const qs = new URLSearchParams(location.search);
  if (qs.has('kmax')) st.kmax = Math.min(KMAX, Math.max(0, Math.ceil(+qs.get('kmax') / 10) * 10));
  if (qs.has('kmin')) st.kmin = Math.max(0, Math.floor(+qs.get('kmin') / 10) * 10);
  if (qs.has('pmin')) st.pmin = Math.min(PMAX, Math.max(0, Math.floor(+qs.get('pmin'))));
  if (qs.has('cat') && PP.CATS.includes(qs.get('cat'))) st.cats.add(qs.get('cat'));

  const kmin = $('#kmin'), kmax = $('#kmax'), pmin = $('#pmin'), q = $('#q'), tmax = $('#tmax');

  const fillSelects = () => {
    tmax.innerHTML = TIMES.map(t => `<option value="${t}">${t ? '≤ ' + t + ' ' + PP.t('f.min') : PP.t('f.timeAny')}</option>`).join('');
    tmax.value = st.tmax;
    $$('.sort-sel').forEach(s => { s.innerHTML = SORTS.map(k => `<option value="${k}">${PP.esc(PP.t('s.' + k))}</option>`).join(''); s.value = st.sort; });
    $('#chips').innerHTML = `<button type="button" class="chip" data-cat="" aria-pressed="${st.cats.size === 0}">${PP.esc(PP.t('f.all'))}</button>` +
      PP.CATS.map(c => `<button type="button" class="chip" data-cat="${c}" aria-pressed="${st.cats.has(c)}">${PP.esc(PP.t('cat.' + c))}</button>`).join('');
  };

  const haystack = r => ['en', 'de'].filter(l => r[l]).map(l => r[l].title + ' ' + r[l].ing).join(' ').toLowerCase();
  const HAY = Object.fromEntries(PP.recipes.map(r => [r.slug, haystack(r)]));
  const matches = r => {
    const m = PP.M(r);
    const filtering = st.kmin > 0 || st.kmax < KMAX || st.pmin > 0;
    if (filtering && !PP.hasM(r)) return false;
    if (PP.hasM(r)) {
      if (m.kcal < st.kmin || (st.kmax < KMAX && m.kcal > st.kmax)) return false;
      if ((m.protein_g || 0) < st.pmin) return false;
    }
    if (st.tmax && PP.totalMin(r) > st.tmax) return false;
    if (st.cats.size && !(st.cats.has(r.category) || r.tags.some(t => st.cats.has(t)))) return false;
    if (st.q) { const words = st.q.toLowerCase().split(/\s+/).filter(Boolean); if (!words.every(w => HAY[r.slug].includes(w))) return false; }
    return true;
  };
  const sorters = {
    popular: (a, b) => (b.pop || 0) - (a.pop || 0),
    protein: (a, b) => (PP.M(b).protein_g ?? -1) - (PP.M(a).protein_g ?? -1),
    kcal: (a, b) => (PP.M(a).kcal ?? 1e9) - (PP.M(b).kcal ?? 1e9),
    ratio: (a, b) => PP.ratio(b) - PP.ratio(a),
    time: (a, b) => PP.totalMin(a) - PP.totalMin(b)
  };

  let lastKey = '';
  const render = (force, more) => {
    // controls → UI
    kmin.value = st.kmin; kmax.value = st.kmax; pmin.value = st.pmin;
    $('#kcal-range').style.setProperty('--lo', (st.kmin / KMAX * 100) + '%');
    $('#kcal-range').style.setProperty('--hi', (st.kmax / KMAX * 100) + '%');
    $('#p-range').style.setProperty('--lo', '0%');
    $('#p-range').style.setProperty('--hi', (st.pmin / PMAX * 100) + '%');
    $('#kcal-o').textContent = `${st.kmin}–${st.kmax}${st.kmax === KMAX ? '+' : ''} kcal`;
    $('#pmin-o').textContent = `${st.pmin} g`;
    kmin.setAttribute('aria-valuetext', st.kmin + ' kcal'); kmax.setAttribute('aria-valuetext', st.kmax + ' kcal'); pmin.setAttribute('aria-valuetext', st.pmin + ' g');
    $$('.chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.cat === '' ? st.cats.size === 0 : st.cats.has(c.dataset.cat))));
    $$('.sort-sel').forEach(s => { s.value = st.sort; });

    const list = PP.recipes.filter(matches).sort(sorters[st.sort]);
    const n = list.length;
    $$('.count-n').forEach(e => { e.textContent = n; });
    $$('.count-w').forEach(e => { e.textContent = n === 1 ? PP.t('f.count1').replace(/^1\s*/, '') : PP.t('f.countN', { n: '' }).trim(); });
    $('#show-n').textContent = PP.t('f.show', { n });
    const active = (st.kmin > 0) + (st.kmax < KMAX) + (st.pmin > 0) + (st.tmax > 0) + st.cats.size + (st.q ? 1 : 0);
    $('#active-n').textContent = active ? `(${active})` : '';

    const key = list.map(r => r.slug).join('|') + PP.lang;
    if (key === lastKey && !force && !more) return;
    if (key !== lastKey) shown = PAGE;
    lastKey = key;
    const grid = $('#grid');
    const page = list.slice(0, shown);
    $('#more-wrap').hidden = n <= shown;
    $('#more-n').textContent = PP.t('f.more', { n: Math.min(PAGE, n - shown), left: n - shown });
    grid.innerHTML = n ? page.map(PP.card).join('') :
      `<div class="empty"><p class="h-sm">${PP.esc(PP.t('f.none'))}</p><p>${PP.esc(PP.t('f.noneHint'))}</p><button type="button" class="btn btn-ink reset" style="margin-top:12px">${PP.esc(PP.t('f.reset'))}</button></div>`;
    // cards rise 18px over 600ms, 70ms stagger
    grid.querySelectorAll('.card').forEach((c, i) => { if (more && i < shown - PAGE) return; c.style.setProperty('--i', more ? i - (shown - PAGE) : i); c.classList.add('rise'); });
  };

  $('#more-btn').addEventListener('click', () => { shown += PAGE; render(false, true); });
  kmin.addEventListener('input', () => { st.kmin = Math.min(+kmin.value, st.kmax - 50); render(); });
  kmax.addEventListener('input', () => { st.kmax = Math.max(+kmax.value, st.kmin + 50); render(); });
  pmin.addEventListener('input', () => { st.pmin = +pmin.value; render(); });
  let qT; q.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { st.q = q.value.trim(); render(); }, 120); });
  tmax.addEventListener('change', () => { st.tmax = +tmax.value; render(); });
  $$('.sort-sel').forEach(s => s.addEventListener('change', () => { st.sort = s.value; render(true); }));
  $('#chips').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    if (!c.dataset.cat) st.cats.clear();
    else st.cats.has(c.dataset.cat) ? st.cats.delete(c.dataset.cat) : st.cats.add(c.dataset.cat);
    render();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.reset')) return;
    Object.assign(st, { q: '', kmin: 0, kmax: KMAX, pmin: 0, tmax: 0, sort: 'popular' }); st.cats.clear();
    q.value = ''; tmax.value = 0; render(true);
  });

  // phone bottom sheet
  const filters = $('#filters'), openBtn = $('#open-filters');
  const openSheet = () => { filters.classList.add('is-open'); openBtn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; setTimeout(() => filters.querySelector('.sheet [data-close]').focus(), 50); };
  const closeSheet = () => { filters.classList.remove('is-open'); openBtn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; };
  openBtn.addEventListener('click', openSheet);
  filters.addEventListener('click', e => { if (e.target.closest('[data-close]')) { closeSheet(); if (e.target.id === 'show-n') $('#recipes').scrollIntoView({ block: 'start' }); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && filters.classList.contains('is-open')) { closeSheet(); openBtn.focus(); } });

  fillSelects();
  q.value = st.q;
  // the grid sits below the hero: build it after the first paint so it never delays LCP
  const boot = () => { render(true); if (qs.has('kmax') || qs.has('pmin')) setTimeout(() => $('#recipes').scrollIntoView({ block: 'start' }), 60); };
  if (qs.has('kmax') || qs.has('pmin')) boot(); else requestAnimationFrame(() => setTimeout(boot, 0));

  PP.onLang(() => { renderDots(); setText(heroRecipes[cur]); $$('#hero-dots .dot').forEach((b, k) => b.setAttribute('aria-pressed', String(k === cur))); fillSelects(); render(true); });
})();
