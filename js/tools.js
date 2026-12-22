/* Tools: macro calculator, 7-day meal planner, merged shopping list. Visit-only state (sessionStorage). */
(function () {
  'use strict';
  const PP = window.PP;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const SS = window.sessionStorage;
  const DEFAULT_TARGET = { kcal: 2200, protein: 150, carbs: 240, fat: 61, mine: false };

  /* ===================== TABS ===================== */
  const tabs = $$('.tab');
  const select = (id, focus) => {
    tabs.forEach(t => {
      const on = t.getAttribute('aria-controls') === id;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) t.focus();
    });
    if (id === 'plan') renderPlan();
    if (id === 'list') renderList();
    history.replaceState(null, '', '#' + id);
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t.getAttribute('aria-controls')));
    t.addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      select(tabs[n].getAttribute('aria-controls'), true);
    });
  });

  /* ===================== a) MACRO CALCULATOR ===================== */
  const form = $('#calc-form');
  const LIMITS = { age: [15, 90], height: [130, 230], weight: [35, 250] };
  const calc = ({ sex, age, height, weight, activity, goal }) => {
    const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === 'm' ? 5 : -161);   // Mifflin-St Jeor
    const tdee = bmr * activity;
    const kcal = tdee * ({ lose: 0.8, maintain: 1, gain: 1.1 }[goal]);
    const protein = weight * (goal === 'maintain' ? 1.8 : 2.0);
    const fat = kcal * 0.25 / 9;
    const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
    return { bmr, tdee, kcal: Math.round(kcal / 10) * 10, protein: Math.round(protein), fat: Math.round(fat), carbs: Math.round(carbs) };
  };
  const readForm = () => {
    const fd = new FormData(form);
    const v = { sex: fd.get('sex'), goal: fd.get('goal'), activity: +fd.get('activity') };
    let ok = true;
    for (const k of ['age', 'height', 'weight']) {
      const raw = String(fd.get(k) || '').replace(',', '.');
      const n = parseFloat(raw), [lo, hi] = LIMITS[k];
      const bad = !(n >= lo && n <= hi);
      document.getElementById(k).setAttribute('aria-invalid', String(bad));
      document.getElementById(k + '-err').hidden = !bad;
      if (bad) ok = false; else v[k] = n;
    }
    return ok ? v : null;
  };
  const C = { p: '#0B7A72', c: '#F5A524', f: '#C9331F' };
  let lastRes = null;
  const renderResult = (res, animate) => {
    lastRes = res;
    const R = 96, CIRC = 2 * Math.PI * R;
    const pk = res.protein * 4, ck = res.carbs * 4, fk = res.fat * 9, tot = pk + ck + fk;
    const seg = (k, off) => `stroke-dasharray="${(k / tot) * CIRC} ${CIRC}" stroke-dashoffset="${-off / tot * CIRC}"`;
    const meal = { kcal: Math.round(res.kcal / 3), protein: Math.round(res.protein / 3) };
    $('#calc-out').innerHTML = `
      <p class="label" style="margin:0 0 14px">${PP.esc(PP.t('c.daily'))}</p>
      <div class="result">
        <div class="ring">
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r="${R}" stroke="#EFE6D8"></circle>
            <circle cx="120" cy="120" r="${R}" stroke="${C.p}" ${seg(pk, 0)}></circle>
            <circle cx="120" cy="120" r="${R}" stroke="${C.c}" ${seg(ck, pk)}></circle>
            <circle cx="120" cy="120" r="${R}" stroke="${C.f}" ${seg(fk, pk + ck)}></circle>
          </svg>
          <div class="ring-center"><b id="r-kcal" data-v="0">${PP.num(res.kcal)}</b><span class="label">${PP.esc(PP.t('c.perDay'))}</span></div>
        </div>
        <div class="res-macros">
          <div class="res-macro"><i style="background:${C.p}"></i><span>${PP.esc(PP.t('macro.protein'))}</span><b><span id="r-p">${res.protein}</span> g</b></div>
          <div class="res-macro"><i style="background:${C.c}"></i><span>${PP.esc(PP.t('macro.carbs'))}</span><b><span id="r-c">${res.carbs}</span> g</b></div>
          <div class="res-macro"><i style="background:${C.f}"></i><span>${PP.esc(PP.t('macro.fat'))}</span><b><span id="r-f">${res.fat}</span> g</b></div>
          <p class="mono" style="margin:4px 0 0;color:var(--ink-soft)">${PP.esc(PP.t('c.bmr'))} ${PP.num(Math.round(res.bmr))} kcal · ${PP.esc(PP.t('c.tdee'))} ${PP.num(Math.round(res.tdee))} kcal</p>
        </div>
      </div>
      <div class="per-meal"><span class="label">${PP.esc(PP.t('c.perMeal'))}</span><b>${PP.num(meal.kcal)} kcal</b><b>${meal.protein} g ${PP.esc(PP.t('macro.protein'))}</b></div>
      <div class="res-actions">
        <a class="btn btn-brand" id="fit-link" href="index.html?kmax=${meal.kcal}&pmin=${meal.protein}#recipes">${PP.esc(PP.t('c.fit'))} →</a>
        <button type="button" class="btn btn-ghost" id="to-plan">${PP.esc(PP.t('c.toPlan'))}</button>
      </div>`;
    if (animate) {
      PP.countTo($('#r-kcal'), res.kcal, { from: 0 });
      PP.countTo($('#r-p'), res.protein, { from: 0 });
      PP.countTo($('#r-c'), res.carbs, { from: 0 });
      PP.countTo($('#r-f'), res.fat, { from: 0 });
    }
  };
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = readForm(); if (!v) { form.querySelector('[aria-invalid="true"]').focus(); return; }
    const res = calc(v);
    SS.setItem('pp-calc', JSON.stringify(v));
    PP.target.set({ kcal: res.kcal, protein: res.protein, carbs: res.carbs, fat: res.fat, mine: true });
    renderResult(res, true);
  });
  $('#calc-out').addEventListener('click', e => { if (e.target.closest('#to-plan')) select('plan'); });
  // restore this visit's inputs
  try {
    const v = JSON.parse(SS.getItem('pp-calc') || 'null');
    if (v) {
      form.querySelector(`[name=sex][value="${v.sex}"]`).checked = true;
      form.querySelector(`[name=goal][value="${v.goal}"]`).checked = true;
      form.activity.value = String(v.activity);
      ['age', 'height', 'weight'].forEach(k => { form[k].value = v[k]; });
      renderResult(calc(v), false);
    }
  } catch { /* ignore */ }

  /* ===================== b) MEAL PLANNER ===================== */
  const target = () => PP.target.get() || DEFAULT_TARGET;
  const dayTotals = entries => {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    entries.forEach(({ r }) => { const m = PP.M(r); t.kcal += m.kcal || 0; t.protein += m.protein_g || 0; t.carbs += m.carbs_g || 0; t.fat += m.fat_g || 0; });
    return t;
  };
  const bar = (cls, label, v, goal, unit) => {
    const pct = goal ? Math.min(100, v / goal * 100) : 0;
    return `<div class="bar ${cls} ${v > goal * 1.05 ? 'is-over' : ''}"><div class="bl"><span>${PP.esc(label)}</span><span>${PP.num(Math.round(v))} / ${PP.num(goal)}${unit}</span></div>
      <div class="bt" role="img" aria-label="${PP.esc(label)} ${Math.round(v)} ${PP.esc(PP.t('p.of'))} ${goal}${unit}"><div class="bf" style="width:${pct}%"></div></div></div>`;
  };
  const renderPlan = () => {
    const T = target(), all = PP.plan.entries();
    $('#plan-target').innerHTML = `<span class="label">${PP.esc(PP.t('p.target'))}</span>
      <span class="pt-vals"><b>${PP.num(T.kcal)} kcal</b><b>${T.protein} g ${PP.esc(PP.t('macro.protein'))}</b></span>
      <span class="note">${PP.esc(PP.t(T.mine ? 'p.targetYours' : 'p.targetDefault'))}</span>`;
    let html = `<div class="ph"></div>${PP.SLOTS.map(s => `<div class="ph">${PP.esc(PP.t('slot.' + s))}</div>`).join('')}<div class="ph">${PP.esc(PP.t('p.total'))}</div>`;
    for (let d = 0; d < 7; d++) {
      const de = all.filter(e => e.day === d);
      html += `<div class="pd">${PP.esc(PP.t(window.innerWidth <= 820 ? 'day.' + d : 'dayS.' + d))}</div>`;
      for (const s of PP.SLOTS) {
        const e = de.find(x => x.slot === s);
        const lbl = PP.t('slot.' + s);
        if (e) {
          const L = PP.L(e.r), m = PP.M(e.r);
          html += `<div class="pslot" data-slot="${PP.esc(lbl)}"><div class="meal" style="--mc:${e.r.color};--mf:${PP.onColor(e.r.color)}">
            <div><a href="recipe.html?slug=${e.r.slug}">${PP.esc(L.title)}</a><span class="mono meal-m"><b>${PP.fmtM(m.kcal)} kcal</b><b>${PP.fmtM(m.protein_g, 1)} g protein</b></span></div>
            <button type="button" data-remove="${d}:${s}" aria-label="${PP.esc(PP.t('p.remove', { name: L.title }))}">×</button></div></div>`;
        } else {
          html += `<div class="pslot" data-slot="${PP.esc(lbl)}"><button type="button" class="slot-add" data-add="${d}:${s}" aria-label="${PP.esc(PP.t('p.addTo', { day: PP.t('day.' + d), slot: lbl }))}">+ ${PP.esc(PP.t('p.add'))}</button></div>`;
        }
      }
      const t = dayTotals(de);
      html += `<div class="daytot">${bar('k', 'kcal', t.kcal, T.kcal, '')}${bar('p', PP.t('macro.protein'), t.protein, T.protein, ' g')}</div>`;
    }
    $('#plan-grid').innerHTML = html;
    const days = [...new Set(all.map(e => e.day))];
    const wk = dayTotals(all), nd = days.length || 1;
    $('#week').innerHTML = all.length
      ? `<div><h3 class="h-sm">${PP.esc(PP.t('p.week'))}</h3><span class="label">${days.length} · ${PP.esc(PP.t('p.days'))}</span></div>
         ${bar('k', 'kcal', wk.kcal / nd, T.kcal, '')}${bar('p', PP.t('macro.protein'), wk.protein / nd, T.protein, ' g')}`
      : `<p style="grid-column:1/-1;margin:0">${PP.esc(PP.t('p.empty'))}</p>`;
  };
  $('#plan-grid').addEventListener('click', e => {
    const rm = e.target.closest('[data-remove]'), add = e.target.closest('[data-add]');
    if (rm) { const [d, s] = rm.dataset.remove.split(':'); PP.plan.remove(+d, s); renderPlan(); const b = $(`[data-add="${d}:${s}"]`); if (b) b.focus(); }
    if (add) { const [d, s] = add.dataset.add.split(':'); openPicker(+d, s); }
  });
  $('#plan-print').addEventListener('click', () => window.print());
  $('#plan-clear').addEventListener('click', () => { PP.plan.clear(); renderPlan(); });

  /* picker: search + category + protein min */
  const picker = $('#picker');
  let pick = null;
  const openPicker = (day, slot) => {
    pick = { day, slot, q: '', cat: slot === 'breakfast' ? 'breakfast' : slot === 'snack' ? 'snacks' : '', pmin: 0 };
    picker.innerHTML = `<div class="dlg">
      <div style="display:flex;justify-content:space-between;align-items:start;gap:12px"><div><h2 class="h-sm" id="picker-h">${PP.esc(PP.t('p.pick'))}</h2>
        <p class="dlg-sub" style="margin:4px 0 0">${PP.esc(PP.t('p.pickFor', { day: PP.t('day.' + day), slot: PP.t('slot.' + slot) }))}</p></div>
        <button type="button" class="icon-btn" id="pk-close" aria-label="${PP.esc(PP.t('add.cancel'))}">×</button></div>
      <div class="picker-row">
        <div class="field"><label for="pk-q">${PP.esc(PP.t('f.search'))}</label><input class="input" id="pk-q" type="search" placeholder="${PP.esc(PP.t('f.searchPh'))}"></div>
        <div class="field"><label for="pk-cat">${PP.esc(PP.t('f.category'))}</label><select id="pk-cat"><option value="">${PP.esc(PP.t('f.all'))}</option>
          ${PP.CATS.map(c => `<option value="${c}" ${c === pick.cat ? 'selected' : ''}>${PP.esc(PP.t('cat.' + c))}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="pk-p"><span>${PP.esc(PP.t('f.protein'))}</span><output id="pk-po">0 g</output></label>
        <div class="range" id="pk-range"><input type="range" id="pk-p" min="0" max="70" value="0"></div></div>
      <ul class="picker-list" id="pk-list"></ul>
    </div>`;
    const draw = () => {
      const words = pick.q.toLowerCase().split(/\s+/).filter(Boolean);
      const list = PP.recipes.filter(r => (!pick.cat || r.category === pick.cat || r.tags.includes(pick.cat)) && (pick.pmin === 0 || (PP.M(r).protein_g || 0) >= pick.pmin) &&
        words.every(w => (PP.L(r).title + ' ' + PP.L(r).ing).toLowerCase().includes(w)))
        .sort((a, b) => (b.pop || 0) - (a.pop || 0));
      $('#pk-po').textContent = pick.pmin + ' g';
      $('#pk-range').style.setProperty('--lo-n', 0); $('#pk-range').style.setProperty('--hi-n', pick.pmin / 70);
      $('#pk-list').innerHTML = list.length ? list.map(r => `<li><button type="button" data-pick="${r.slug}">
        <span class="sw" style="background:${r.color}">${r.image ? PP.dish(r) : PP.dish(r)}</span>
        <span><b>${PP.esc(PP.L(r).title)}</b><span class="mono" style="color:var(--ink-soft)">${PP.esc(PP.t('cat.' + r.category))}</span></span>
        <span class="pk-m"><b>${PP.fmtM(PP.M(r).kcal)}</b> kcal<br><b>${PP.fmtM(PP.M(r).protein_g, 1)} g</b> protein</span></button></li>`).join('')
        : `<li class="empty"><p>${PP.esc(PP.t('f.none'))}</p></li>`;
    };
    picker.querySelector('#pk-q').addEventListener('input', e => { pick.q = e.target.value; draw(); });
    picker.querySelector('#pk-cat').addEventListener('change', e => { pick.cat = e.target.value; draw(); });
    picker.querySelector('#pk-p').addEventListener('input', e => { pick.pmin = +e.target.value; draw(); });
    picker.querySelector('#pk-close').addEventListener('click', () => picker.close());
    picker.querySelector('#pk-list').addEventListener('click', e => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      PP.plan.put(pick.day, pick.slot, b.dataset.pick); picker.close(); renderPlan();
      const m = $(`[data-remove="${pick.day}:${pick.slot}"]`); if (m) m.focus();
    });
    draw();
    picker.showModal();
    picker.querySelector('#pk-q').focus();
  };

  /* ===================== c) SHOPPING LIST ===================== */
  const AISLES = ['meat', 'dairy', 'produce', 'bakery', 'pantry', 'spices', 'frozen', 'other'];
  const RULES = [
    ['other', /\b(water|ice|ice cubes|pasta (cooking )?water)\b/],
    ['frozen', /\bfrozen\b/],
    ['spices', /\b(salt|pepper|peppercorns?|paprika|cumin|chilli (powder|flakes)|chili (powder|flakes)|cayenne|cinnamon|nutmeg|turmeric|garam masala|curry powder|five spice|allspice|cloves? ground|ground (ginger|coriander|cloves)|(garlic|onion|ginger|mustard|coriander|chilli|chili) powder|garlic salt|onion salt|chicken salt|celery salt|oregano|thyme|rosemary|dried (parsley|basil|dill|herbs?)|parsley flakes|italian (herb )?seasoning|mixed herbs|herbs de provence|seasoning|rub|bay leaves?|sesame seeds|everything bagel)\b/],
    ['pantry', /\b(stock|broth|bouillon|stock powder|stock cubes?|sauce|ketchup|mustard|mayonnaise|mayo|aioli|vinegar|soy|hoisin|sriracha|salsa|relish|honey|maple|syrup|jam|nut butter|peanut butter|powdered peanut|tahini|oil|spray|flour|cornflour|corn flour|cornstarch|potato starch|starch|baking (powder|soda)|yeast|sugar|sweetener|stevia|erythritol|monk fruit|cocoa|chocolate|choc|vanilla extract|extract|essence|gelatin|xanthan|oats?|oat bran|rice|pasta|penne|fusilli|spaghetti|fettuccine|macaroni|noodles?|lasagna|lasagne|couscous|quinoa|lentils?|chickpeas|beans|tinned|canned|tin|passata|chopped tomatoes|diced tomatoes|crushed tomatoes|tomato paste|coconut (milk|cream|flour)|protein powder|whey|casein|collagen|cornflakes|corn flakes|cereal|rice puffs|puffed|crisps|chips|crackers|pretzels|popcorn|rice cakes?|corn cakes?|nuts?|almonds|peanuts|cashews|walnuts|pecans|seeds|chia|flaxseed|raisins|dates|dried|coffee|espresso|tea|jelly|pudding|marshmallows?|sprinkles|biscuits?|cookies?|wafers?|pickles?|jalapeños? \(pickled\)|olives|capers|curry paste|paste)\b/],
    ['meat', /\b(chicken|turkey|beef|steak|pork|ham|bacon|prosciutto|salami|pepperoni|chorizo|sausages?|mince|lamb|veal|salmon|tuna|cod|basa|barramundi|fish|prawns?|shrimp|seafood|crab|deli)\b/],
    ['dairy', /\b(milk|quark|yoghurt|yogurt|skyr|kefir|cheese|cheddar|mozzarella|bocconcini|feta|halloumi|parmesan|ricotta|mascarpone|cream|sour cream|creme|butter|spread|egg|eggs|egg whites?|custard)\b/],
    ['bakery', /\b(bread|sourdough|wholemeal|brioche|buns?|rolls?|bagels?|muffins?|english muffins?|crumpets?|wraps?|tortillas?|pita|pitta|flatbreads?|naan|bao|taco shells?|sandwich thins?|croissants?)\b/],
    ['produce', /\b(onions?|shallots?|garlic|ginger|chillies|chilli|chili|jalapeños?|capsicum|bell peppers?|tomato(es)?|potato(es)?|sweet potato|carrots?|celery|cucumber|zucchini|courgette|eggplant|aubergine|mushrooms?|broccoli|cauliflower|cabbage|lettuce|spinach|kale|rocket|arugula|salad|greens|leaves|beetroot|corn|sweetcorn|peas|beans? sprouts|pumpkin|squash|avocado|lemons?|limes?|zest|juice|oranges?|apples?|bananas?|berries|strawberries|blueberries|raspberries|mango|pineapple|grapes|kiwi|peach|pear|watermelon|coriander|cilantro|parsley|basil|mint|dill|chives|spring onions?|scallions?|herbs|lemongrass)\b/]
  ];
  const FORCE = { 'tomato paste': 'pantry', 'garlic and herb tomato paste': 'pantry', 'tomato passata': 'pantry', 'diced tomatoes': 'pantry', 'chopped tomatoes': 'pantry',
    'cauliflower rice': 'produce', 'corn flour': 'pantry', 'cornflour': 'pantry', 'crushed corn flakes': 'pantry', 'cocoa powder': 'pantry', 'lemon juice': 'produce', 'lime juice': 'produce',
    'peanut butter': 'pantry', 'powdered peanut butter': 'pantry', 'cashew nut butter': 'pantry', 'light butter': 'dairy', 'light spread': 'dairy', 'butter': 'dairy',
    'nacho cheese sauce': 'dairy', 'light mayonnaise': 'pantry', 'protein powder': 'pantry', 'vanilla protein powder': 'pantry', 'chocolate protein powder': 'pantry',
    'garlic peri-peri sauce': 'pantry', 'reduced-salt soy sauce': 'pantry', 'salt-reduced soy sauce': 'pantry', 'reduced-salt tomato sauce': 'pantry', 'salt-reduced chicken stock powder': 'pantry',
    'red capsicum (bell pepper)': 'produce', 'green capsicum (bell pepper)': 'produce', 'yellow capsicum (bell pepper)': 'produce', 'chopped green herbs': 'produce',
    'fresh parsley': 'produce', 'fresh coriander': 'produce', 'fresh basil': 'produce', 'minced garlic': 'produce', 'minced ginger': 'produce', 'black pepper': 'spices',
    'coconut milk': 'pantry', 'almond milk': 'dairy', 'unsweetened almond milk': 'dairy', 'oat milk': 'dairy', 'ice': 'other', 'water': 'other', 'ice cubes': 'other' };
  const aisleOf = en => { const n = en.toLowerCase().trim(); if (FORCE[n]) return FORCE[n]; for (const [a, re] of RULES) if (re.test(n)) return a; return 'other'; };
  const nice = (v, unit) => {
    if (unit === 'pcs' || unit === 'clove') return Math.ceil(v * 2) / 2;
    if (v >= 100) return Math.round(v / 5) * 5;
    if (v >= 10) return Math.round(v);
    return Math.round(v * 4) / 4;
  };
  const buildList = () => {
    const map = new Map();
    PP.plan.entries().forEach(({ r }) => {
      const k = 1 / r.servings; // one planned meal = one serving
      r.en.ingredients.forEach((g, gi) => g.items.forEach((it, ii) => {
        const key = it.name.toLowerCase() + '|' + it.unit;
        const loc = (r[PP.lang] || r.en).ingredients[gi].items[ii];
        if (!map.has(key)) map.set(key, { key, en: it.name, name: loc.name, unit: it.unit, amount: 0, recipes: new Set(), aisle: aisleOf(it.name) });
        const e = map.get(key); if (it.amount == null) e.taste = true; else e.amount += it.amount * k; e.recipes.add(r.slug);
      }));
    });
    return [...map.values()];
  };
  const listTicks = new Set();
  let listRun = 0;
  const renderList = () => {
    const run = ++listRun;
    const slugs = PP.plan.entries().map(e => e.r.slug);
    if (slugs.some(s => !PP.bySlug[s].full)) {
      $('#list-out').setAttribute('aria-busy', 'true');
      PP.loadFull(slugs).then(() => { if (run === listRun) drawList(); }, () => {
        if (run !== listRun) return;
        $('#list-out').removeAttribute('aria-busy');
        $('#list-out').innerHTML = `<div class="calc-empty" role="alert">${PP.esc(PP.t('l.loadFail'))}</div>`;
      });
      return;
    }
    drawList();
  };
  const drawList = () => {
    $('#list-out').removeAttribute('aria-busy');
    const items = buildList();
    if (!items.length) { $('#list-out').innerHTML = `<div class="calc-empty">${PP.esc(PP.t('l.empty'))} <a href="#plan" id="go-plan">${PP.esc(PP.t('t.plan'))} →</a></div>`; return; }
    $('#list-out').innerHTML = `<div class="aisles">${AISLES.map(a => {
      const its = items.filter(i => i.aisle === a).sort((x, y) => x.name.localeCompare(y.name, PP.lang));
      if (!its.length) return '';
      return `<section class="aisle"><h3 class="h-sm">${PP.esc(PP.t('aisle.' + a))}</h3><ul class="shop">${its.map(i => {
        const id = 'sl-' + i.key.replace(/[^a-z0-9]+/g, '-');
        const qty = (i.unit === 'pinch' || (i.taste && !i.amount)) ? PP.t('l.toTaste') : `${PP.frac(nice(i.amount, i.unit))} ${PP.unit(i.unit)}`.trim();
        const from = i.recipes.size === 1 ? PP.t('l.from1') : PP.t('l.from', { n: i.recipes.size });
        return `<li data-key="${PP.esc(i.key)}" data-n="${i.recipes.size}"><label for="${id}"><input type="checkbox" id="${id}" data-key="${PP.esc(i.key)}" ${listTicks.has(i.key) ? 'checked' : ''}>
          <span>${PP.esc(i.name)}<small>${PP.esc(from)}</small></span><span class="qty">${PP.esc(qty)}</span></label></li>`;
      }).join('')}</ul></section>`;
    }).join('')}</div>`;
  };
  $('#list-out').addEventListener('change', e => { const c = e.target.closest('[data-key]'); if (c) c.checked ? listTicks.add(c.dataset.key) : listTicks.delete(c.dataset.key); });
  $('#list-out').addEventListener('click', e => { if (e.target.closest('#go-plan')) { e.preventDefault(); select('plan', true); } });
  $('#list-print').addEventListener('click', () => window.print());

  /* ===================== boot ===================== */
  const start = (location.hash || '#calc').slice(1);
  select(['calc', 'plan', 'list'].includes(start) ? start : 'calc');
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['calc', 'plan', 'list'].includes(h)) select(h); });
  let lastW = window.innerWidth;
  window.addEventListener('resize', () => { if ((lastW <= 820) !== (window.innerWidth <= 820) && !$('#plan').hidden) renderPlan(); lastW = window.innerWidth; });
  PP.onLang(() => {
    if (lastRes) renderResult(lastRes, false);
    if (!$('#plan').hidden) renderPlan();
    if (!$('#list').hidden) renderList();
  });
})();
