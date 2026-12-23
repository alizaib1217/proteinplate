/* Recipe page: per-recipe colour, live servings rescale, checkable ingredients/steps, add to plan, print. */
(function () {
  'use strict';
  const PP = window.PP;
  const root = document.getElementById('recipe-root');
  const qsSlug = new URLSearchParams(location.search).get('slug');
  if (!document.body.dataset.slug && qsSlug && PP.bySlug[qsSlug]) { location.replace(PP.href(qsSlug)); return; }
  const slug = document.body.dataset.slug || qsSlug || PP.recipes[0].slug;
  const r = PP.bySlug[slug];
  if (!r) { root.innerHTML = `<div class="wrap" style="padding:80px 0"><p class="h-md" data-i18n="r.notFound">${PP.t('r.notFound')}</p><p style="margin-top:16px"><a class="btn btn-ink" href="${PP.ROOT}index.html#recipes">${PP.esc(PP.t('r.back'))}</a></p></div>`; document.title = PP.t('r.notFound') + ' · ProteinPlate'; return; }

  PP.applyTheme(document.body, r);
  document.title = `${PP.L(r).title} · ProteinPlate`;
  PP.loadFull([slug]).then(start, () => {
    root.innerHTML = `<div class="wrap" style="padding:80px 0"><p class="h-md" role="alert">${PP.esc(PP.t('r.loadFail'))}</p><p style="margin-top:16px"><button type="button" class="btn btn-ink" onclick="location.reload()">${PP.esc(PP.t('r.retry'))}</button></p></div>`;
  });
  function start() {
  const st = { servings: r.servings, ticks: new Set(), done: new Set() };

  /* amounts: scale, then round to something a cook would weigh */
  const nice = v => {
    if (v >= 100) return Math.round(v / 5) * 5;
    if (v >= 20) return Math.round(v);
    if (v >= 2) return Math.round(v * 2) / 2;
    return Math.round(v * 4) / 4;
  };
  const fmtAmt = (it, k) => {
    if (it.amount == null || it.amount === '') return it.note && /taste|geschmack/i.test(it.note) ? '' : '';
    const v = nice(it.amount * k);
    const u = PP.unit(it.unit);
    const n = PP.frac(v);
    return (n + (u ? ' ' + u : '')).trim();
  };

  const render = () => {
    const L = PP.L(r), m = PP.M(r), k = st.servings / r.servings, hasM = PP.hasM(r);
    const est = f => (r.macros_estimated || []).includes(f) ? `<span class="approx" aria-label="${PP.esc(PP.t('macro.est'))}">≈</span>` : '';
    document.title = `${L.title} · ProteinPlate`;
    const pk = (m.protein_g || 0) * 4, ck = (m.carbs_g || 0) * 4, fk = (m.fat_g || 0) * 9, tot = (pk + ck + fk) || 1;
    const pct = x => (x / tot * 100).toFixed(1) + '%';
    const similar = PP.recipes.filter(x => x.slug !== r.slug)
      .map(x => ({ x, s: (x.category === r.category ? 3 : 0) + x.tags.filter(t => r.tags.includes(t) || t === r.category).length - Math.abs((PP.M(x).protein_g || 0) - (m.protein_g || 0)) / 40 }))
      .sort((a, b) => b.s - a.s).slice(0, 4).map(o => o.x);
    let n = 0;
    root.innerHTML = `
    <section class="r-hero">
      <div class="wrap">
        <div>
          <a class="crumb" href="${PP.ROOT}index.html#recipes"><span aria-hidden="true">←</span> ${PP.esc(PP.t('r.back'))}</a>
          <p class="label" style="margin:10px 0 0">${PP.esc(PP.t('cat.' + r.category))}</p>
          <h1 class="r-title">${PP.esc(L.title)}</h1>
          <p class="r-summary">${PP.esc(L.summary)}</p>
          <ul class="r-times">
            <li><span class="label">${PP.esc(PP.t('r.prep'))}</span><b>${r.prep_minutes} ${PP.esc(PP.t('f.min'))}</b></li>
            <li><span class="label">${PP.esc(PP.t('r.cook'))}</span><b>${r.cook_minutes} ${PP.esc(PP.t('f.min'))}</b></li>
            <li><span class="label">${PP.esc(PP.t('r.total'))}</span><b>${PP.totalMin(r)} ${PP.esc(PP.t('f.min'))}</b></li>
          </ul>
          <div class="r-actions">
            <button type="button" class="btn btn-accent" id="add-plan">+ ${PP.esc(PP.t('r.add'))}</button>
            <button type="button" class="btn btn-line" id="print">${PP.esc(PP.t('r.print'))}</button>
          </div>
        </div>
        <div class="r-media">
          ${r.image_kind === 'photo' ? `<div class="photo-frame">${PP.dish(r, { eager: true, sizes: '(max-width: 820px) 78vw, 560px' })}</div>`
            : `<div class="dish-shadow" aria-hidden="true"></div><div class="dish-turn">${PP.dish(r, { eager: true, sizes: '(max-width: 820px) 78vw, 560px' })}</div><canvas class="steam" id="steam" aria-hidden="true"></canvas>`}
        </div>
      </div>
    </section>
    <section class="macro-strip" aria-label="${PP.esc(PP.t('macro.perServing'))}">
      <div class="wrap">${hasM ? `<p class="ms-head label">${PP.esc(PP.t('macro.perServing'))}</p>
        <div class="ms-item"><span class="v">${est('kcal')}${PP.fmtM(m.kcal)}</span><span class="label">${PP.esc(PP.t('macro.kcal'))}<span class="per"> · ${PP.esc(PP.t('macro.perServing'))}</span></span></div>
        <div class="ms-item"><span class="v">${est('protein_g')}${PP.fmtM(m.protein_g, 1)} g</span><span class="label">${PP.esc(PP.t('macro.protein'))}</span></div>
        <div class="ms-item"><span class="v">${est('carbs_g')}${PP.fmtM(m.carbs_g, 1)} g</span><span class="label">${PP.esc(PP.t('macro.carbs'))}</span></div>
        <div class="ms-item"><span class="v">${est('fat_g')}${PP.fmtM(m.fat_g, 1)} g</span><span class="label">${PP.esc(PP.t('macro.fat'))}</span></div>${(r.macros_estimated || []).length ? `<p class="ms-note">${PP.esc(PP.t('macro.estNote'))}</p>` : ''}`
        : `<div class="ms-item"><span class="label">${PP.esc(PP.t('macro.none'))}</span></div>`}
        ${hasM && m.protein_g != null && m.carbs_g != null && m.fat_g != null ? `<div class="pcf">
          <div class="pcf-bar" role="img" aria-label="${PP.esc(PP.t('macro.protein'))} ${pct(pk)}, ${PP.esc(PP.t('macro.carbs'))} ${pct(ck)}, ${PP.esc(PP.t('macro.fat'))} ${pct(fk)}">
            <span class="p" style="width:${pct(pk)}"></span><span class="c" style="width:${pct(ck)}"></span><span class="f" style="width:${pct(fk)}"></span></div>
          <div class="pcf-legend label">
            <span><i style="background:var(--fg)"></i>${PP.esc(PP.t('macro.p'))} ${Math.round(pk / tot * 100)}%</span>
            <span><i style="background:color-mix(in srgb,var(--fg) 55%,var(--bg))"></i>${PP.esc(PP.t('macro.c'))} ${Math.round(ck / tot * 100)}%</span>
            <span><i style="background:var(--accent);box-shadow:0 0 0 1.5px var(--fg)"></i>${PP.esc(PP.t('macro.f'))} ${Math.round(fk / tot * 100)}%</span>
          </div>
        </div>` : ''}
      </div>
    </section>
    <section class="r-sheet">
      <div class="wrap">
        <div class="r-body">
          <aside class="r-ingredients" aria-labelledby="ing-h">
            <h2 class="h-md" id="ing-h">${PP.esc(PP.t('r.ingredients'))}</h2>
            <div class="servings">
              <button type="button" class="icon-btn" id="s-minus" aria-label="${PP.esc(PP.t('r.less'))}" ${st.servings <= 1 ? 'disabled' : ''}>−</button>
              <div style="text-align:center"><output id="s-out" aria-live="polite">${st.servings}</output><div class="label">${PP.esc(PP.t('r.servings'))}</div></div>
              <button type="button" class="icon-btn" id="s-plus" aria-label="${PP.esc(PP.t('r.more'))}" ${st.servings >= 24 ? 'disabled' : ''}>+</button>
            </div>
            <p class="note">${PP.esc(PP.t('r.macroNote'))}</p>
            ${L.ingredients.map((g, gi) => `<div class="ing-group"><h3 class="label">${PP.esc(g.group)}</h3><ul class="ing-list">
              ${g.items.map((it, ii) => { const id = `i${gi}-${ii}`; const a = fmtAmt(it, k); const shortNote = !a && it.note && it.note.length <= 16; return `<li><label for="${id}"><input type="checkbox" id="${id}" data-tick="${id}" ${st.ticks.has(id) ? 'checked' : ''}>
                <span class="ing-amt${shortNote ? ' is-note' : ''}">${PP.esc(shortNote ? it.note : a)}</span><span class="ing-name">${PP.esc(it.name)}${it.note && !shortNote ? `<small>${PP.esc(it.note)}</small>` : ''}</span></label></li>`; }).join('')}
            </ul></div>`).join('')}
          </aside>
          <div>
            <h2 class="h-md">${PP.esc(PP.t('r.steps'))}</h2>
            <p class="note">${PP.esc(PP.t('r.stepHint'))}</p>
            <ol class="steps">${L.steps.map((s, i) => `<li class="step"><button type="button" data-step="${i}" aria-pressed="${st.done.has(i)}"><span><span class="step-txt">${PP.esc(s)}</span><br><span class="done-tag label">✓ ${PP.esc(PP.t('r.done'))}</span></span></button></li>`).join('')}</ol>
            <div class="r-side">
              ${(L.tips || []).length ? `<div class="r-box"><h3 class="h-sm">${PP.esc(PP.t('r.tips'))}</h3><ul>${L.tips.map(t => `<li>${PP.esc(t)}</li>`).join('')}</ul></div>` : ''}
              ${(L.equipment || []).length ? `<div class="r-box"><h3 class="h-sm">${PP.esc(PP.t('r.equipment'))}</h3><ul>${L.equipment.map(t => `<li>${PP.esc(t)}</li>`).join('')}</ul></div>` : ''}
            </div>
          </div>
        </div>
        <section class="more" aria-labelledby="more-h">
          <h2 class="h-lg" id="more-h">${PP.esc(PP.t('r.more_like'))}</h2>
          <div class="grid">${similar.map(PP.card).join('')}</div>
        </section>
      </div>
    </section>`;
    // step numbers coloured by the recipe colour only where it passes on cream
    const sc = PP.contrast(r.color, PP.CREAM) >= 3 ? r.color : PP.INK;
    root.style.setProperty('--rc-text', sc);
    if (steamCtl) steamCtl.stop();
    steamCtl = PP.steam(document.getElementById('steam'));
  };
  let steamCtl = null;

  root.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('#s-minus')) { st.servings = Math.max(1, st.servings - 1); rerenderAmounts(); }
    else if (t.closest('#s-plus')) { st.servings = Math.min(24, st.servings + 1); rerenderAmounts(); }
    else if (t.closest('[data-step]')) { const b = t.closest('[data-step]'), i = +b.dataset.step; st.done.has(i) ? st.done.delete(i) : st.done.add(i); b.setAttribute('aria-pressed', String(st.done.has(i))); }
    else if (t.closest('#add-plan')) PP.addDialog(r.slug);
    else if (t.closest('#print')) window.print();
  });
  root.addEventListener('change', e => { const c = e.target.closest('[data-tick]'); if (c) c.checked ? st.ticks.add(c.dataset.tick) : st.ticks.delete(c.dataset.tick); });

  // servings change only rewrites the amounts (no full re-render, focus stays on the stepper)
  const rerenderAmounts = () => {
    const L = PP.L(r), k = st.servings / r.servings;
    document.getElementById('s-out').textContent = st.servings;
    document.getElementById('s-minus').disabled = st.servings <= 1;
    document.getElementById('s-plus').disabled = st.servings >= 24;
    const amts = root.querySelectorAll('.ing-amt');
    let i = 0;
    L.ingredients.forEach(g => g.items.forEach(it => { const el = amts[i++]; if (!el.classList.contains('is-note')) el.textContent = fmtAmt(it, k); }));
  };

  render();
  PP.onLang(render);
  }
})();
