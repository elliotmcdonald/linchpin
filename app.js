/* Linchpin — vanilla JS, hash router, localStorage state */
(function () {
  'use strict';

  // ===== State =====
  const LS_KEY = 'linchpin.v1';
  const defaultState = {
    user: 'elliot',
    week: 1,
    shoppingChecked: {},   // { itemKey: true }
    sessionsDone: {},      // { 'elliot.mon.<isoWeek>': { date, name, type, duration } }
    stepsDone: {},         // { 'recipe-slug.idx': true }
    ingredientsHave: {},   // { 'recipe-slug.idx': true }
    serving: {},           // { recipeSlug: int }
    sync: false,
    log: [],               // [{user, day, name, type, duration, date}]
  };
  const state = Object.assign({}, defaultState, loadState());
  function loadState() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; } }
  function save() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
  function setState(patch) { Object.assign(state, patch); save(); render(); }

  // ===== Data =====
  let DATA = { recipes: [], plans: null, elliot: null, kayla: null, projects: null };
  const dataReady = (async () => {
    const fetchJ = (p) => fetch(p, { cache: 'no-cache' }).then(r => r.json());
    const [recipes, plans, elliot, kayla, projects] = await Promise.all([
      fetchJ('data/recipes.json'),
      fetchJ('data/meal_plans.json'),
      fetchJ('data/climbing_elliot.json'),
      fetchJ('data/climbing_kayla.json'),
      fetchJ('data/projects.json'),
    ]);
    DATA = { recipes, plans, elliot, kayla, projects };
  })();

  // ===== Utilities =====
  const DAYS = ['mon','tue','wed','thu','fri','sat','sun'];
  const DAY_LABELS = { mon:'Mon', tue:'Tue', wed:'Wed', thu:'Thu', fri:'Fri', sat:'Sat', sun:'Sun' };
  const DAY_FULL = { mon:'Monday', tue:'Tuesday', wed:'Wednesday', thu:'Thursday', fri:'Friday', sat:'Saturday', sun:'Sunday' };
  function todayKey() {
    const d = new Date().getDay();
    return ['sun','mon','tue','wed','thu','fri','sat'][d];
  }
  function isoWeek() {
    const d = new Date();
    const onejan = new Date(d.getFullYear(),0,1);
    return Math.ceil((((d - onejan) / 86400000) + onejan.getDay() + 1) / 7);
  }
  function userName() { return state.user === 'elliot' ? 'Elliot' : 'Kayla'; }
  function partnerName() { return state.user === 'elliot' ? 'Kayla' : 'Elliot'; }
  function recipeBySlug(s) { return DATA.recipes.find(r => r.slug === s); }
  function getSchedule() { return state.user === 'elliot' ? DATA.elliot : DATA.kayla; }
  function getWeekPlan() { return DATA.plans.weeks.find(w => w.week === state.week); }
  function escapeHtml(s) { return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function pluralize(n, s, p) { return n === 1 ? s : (p || s + 's'); }
  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  // ===== Router =====
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '') || 'today';
    const parts = h.split('/');
    return { tab: parts[0] || 'today', view: parts[1] || null, id: parts[2] || null };
  }
  function go(h) { location.hash = h.startsWith('#') ? h : ('#/' + h); }
  window.addEventListener('hashchange', render);

  // ===== Templates =====
  function header() {
    const { tab } = parseHash();
    const showToggle = (tab === 'train' || tab === 'progress' || tab === 'today');
    return `
      <header class="hdr">
        <div class="hdr-mark">linchpin<span class="dot">.</span></div>
        ${showToggle ? `
          <div class="utog" role="tablist" aria-label="user">
            <button class="${state.user==='elliot'?'active':''}" data-act="user" data-v="elliot" aria-label="Elliot">E</button>
            <button class="${state.user==='kayla'?'active':''}" data-act="user" data-v="kayla" aria-label="Kayla">K</button>
          </div>
        ` : `<div class="hdr-meta">${tab.toUpperCase()}</div>`}
      </header>
    `;
  }

  function tabs() {
    const { tab } = parseHash();
    const items = [
      ['today', 'T', 'Today'],
      ['meals', 'M', 'Meals'],
      ['train', 'X', 'Train'],
      ['progress', 'P', 'Progress'],
      ['more', '•', 'More'],
    ];
    return `
      <nav class="tabs"><div class="tabs-inner">
        ${items.map(([k, g, l]) => `
          <button class="tab ${tab === k ? 'active' : ''}" data-act="tab" data-v="${k}">
            <div class="glyph">${g}</div>
            <div>${l}</div>
          </button>
        `).join('')}
      </div></nav>
    `;
  }

  // ----- TODAY -----
  const HEROES = [
    'Pull <em>hard</em>, eat <em>well</em>.',
    'Quiet feet. <em>Loud mind.</em>',
    'One <em>good</em> rep is the whole day.',
    'Rest is <em>training</em>.',
    'Strong fingers, <em>soft</em> heart.',
    'The crux is <em>focus</em>.',
    'Climb <em>slow</em>, eat <em>real</em>.',
    'Send <em>tomorrow</em>. Recover <em>today</em>.',
  ];

  function viewToday() {
    const day = todayKey();
    const wp = getWeekPlan();
    const sched = getSchedule();
    const session = sched.week.find(s => s.day === day);
    const meals = wp.days[day];

    const hour = new Date().getHours();
    const greet = hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const heroIdx = (new Date().getDate() + (state.user === 'elliot' ? 0 : 3)) % HEROES.length;

    // weekly counts
    const weeklySessions = sched.week.filter(s => s.type !== 'Rest').length;
    const completedThisWeek = state.log.filter(l => l.user === state.user && l.isoWeek === isoWeek()).length;
    const mealsCookedKey = `meals.${state.user}.${state.week}.${isoWeek()}`;
    const mealsCooked = Object.keys(state.stepsDone).filter(k => k.startsWith('cooked.')).length; // proxy: count "marked cooked"
    const projectsActive = (DATA.projects[state.user] || []).filter(p => p.status === 'working').length;

    const dateStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

    return `
      <section class="screen">
        <div class="greet">
          <div class="smallcaps">${greet}, ${userName()}</div>
          <div class="smallcaps">${escapeHtml(dateStr)}</div>
        </div>
        <h1 class="hero">${HEROES[heroIdx]}<span class="small">Week ${state.week} · ${escapeHtml(wp.title)}</span></h1>

        <div class="section-h">
          <h3>Today's Session</h3>
          <span class="meta">${escapeHtml(sched.block)}</span>
        </div>
        ${renderSessionCard(session)}

        <div class="section-h">
          <h3>Today's Meals</h3>
          <span class="meta">${escapeHtml(DAY_FULL[day])}</span>
        </div>
        <div class="card flat" style="padding:0;">
          ${['breakfast','lunch','dinner'].map(s => mealRow(s, meals[s])).join('')}
        </div>

        <div class="section-h">
          <h3>This Week</h3>
          <span class="meta">${userName()}</span>
        </div>
        <div class="stats">
          <div class="item">
            <div class="n">${completedThisWeek}<span class="of">/${weeklySessions}</span></div>
            <div class="l">Sessions</div>
          </div>
          <div class="item">
            <div class="n">${21}</div>
            <div class="l">Meals planned</div>
          </div>
          <div class="item">
            <div class="n">${projectsActive}</div>
            <div class="l">Projects open</div>
          </div>
        </div>

        <div style="height:24px;"></div>
      </section>
    `;
  }

  function mealRow(slot, slug) {
    const r = recipeBySlug(slug);
    if (!r) return '';
    return `
      <button class="meal-row" data-act="recipe" data-v="${r.slug}" data-from="today">
        <div class="slot">${slot.toUpperCase()}</div>
        <div>
          <div class="name">${escapeHtml(r.name)}</div>
          <div class="sub"><span>${r.time} min</span><span class="dot-sep">·</span><span>${escapeHtml(r.cuisine)}</span><span class="dot-sep">·</span><span>${r.calories} kcal</span></div>
        </div>
        <div class="arrow">›</div>
      </button>
    `;
  }

  function renderSessionCard(session) {
    if (!session) return '';
    const isRest = session.type === 'Rest';
    return `
      <button class="session-card ${isRest ? 'rest' : ''}" data-act="session" data-v="${session.day}">
        <div class="accent"></div>
        <div>
          <div class="top">
            <span class="chip ${isRest ? 'muted' : 'lime'}">${escapeHtml(session.type)}</span>
            <span class="smallcaps">${DAY_LABELS[session.day]}</span>
          </div>
          <div class="title">${escapeHtml(session.name)}</div>
          <div class="focus">${escapeHtml(session.focus)}</div>
          <div class="row">
            <div>
              <div class="bignum ${isRest ? '' : 'lime'}">${session.duration_min}<span style="font-size:14px;color:var(--text-3); font-family:var(--mono); margin-left:4px;">MIN</span></div>
              <div class="biglabel">Duration</div>
            </div>
            <div>
              <div class="bignum">${escapeHtml(session.intensity)}</div>
              <div class="biglabel">Intensity</div>
            </div>
          </div>
        </div>
      </button>
    `;
  }

  // ----- MEALS -----
  function viewMeals() {
    const sub = parseHash().view || 'plan';
    const wp = getWeekPlan();
    return `
      <section class="screen">
        <div class="greet" style="padding-top:16px;">
          <div>
            <div class="smallcaps">Meal plan</div>
            <div class="week-title">${escapeHtml(wp.title)}</div>
            <div class="week-sub">Week ${state.week} of 4 · 21 meals · 2 servings</div>
          </div>
        </div>

        <div class="week-tabs" style="margin-top:18px;">
          ${[1,2,3,4].map(w => `
            <button class="week-tab ${state.week===w?'active':''}" data-act="week" data-v="${w}">
              W${w} · ${escapeHtml(DATA.plans.weeks[w-1].title)}
            </button>
          `).join('')}
        </div>

        <div class="subnav">
          <button class="${sub==='plan'?'active':''}" data-act="msub" data-v="plan">Week</button>
          <button class="${sub==='recipes'?'active':''}" data-act="msub" data-v="recipes">Recipes</button>
          <button class="${sub==='shopping'?'active':''}" data-act="msub" data-v="shopping">Shopping</button>
        </div>

        ${sub === 'plan' ? viewMealsPlan() : sub === 'recipes' ? viewRecipeLibrary() : viewShoppingList()}
      </section>
    `;
  }

  function viewMealsPlan() {
    const wp = getWeekPlan();
    const today = todayKey();
    return `
      <div style="padding-top: 6px;">
        ${DAYS.map(d => {
          const meals = wp.days[d];
          const isToday = d === today;
          return `
            <div class="day-block ${isToday ? 'today' : ''}">
              <div class="day-head">
                <div class="dname">${DAY_FULL[d]}<span class="num">${wpDayCalories(meals)} kcal</span></div>
                ${isToday ? '<div class="today-pill">Today</div>' : ''}
              </div>
              ${['breakfast','lunch','dinner'].map(s => mealRow(s, meals[s])).join('')}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
  function wpDayCalories(meals) {
    return ['breakfast','lunch','dinner'].reduce((acc, s) => acc + (recipeBySlug(meals[s])?.calories || 0), 0);
  }

  function viewRecipeLibrary() {
    const filter = state._cuisineFilter || 'all';
    const cuisines = ['all', ...new Set(DATA.recipes.map(r => r.cuisine))];
    const list = filter === 'all' ? DATA.recipes : DATA.recipes.filter(r => r.cuisine === filter);
    return `
      <div class="cuisine-filters">
        ${cuisines.map(c => `<button class="${filter===c?'active':''}" data-act="cfilter" data-v="${c}">${c==='all'?'All':escapeHtml(c)}</button>`).join('')}
      </div>
      <div class="rgrid">
        ${list.map(r => `
          <button class="rcard" data-act="recipe" data-v="${r.slug}" data-from="recipes">
            <div class="ctop">
              <span class="chip">${escapeHtml(r.cuisine)}</span>
            </div>
            <div class="rname">${escapeHtml(r.name)}</div>
            <div class="rstats">
              <span class="s"><b>${r.time}</b>min</span>
              <span class="s"><b>${r.calories}</b>kcal</span>
              <span class="s"><b>${escapeHtml(r.difficulty[0])}</b></span>
            </div>
          </button>
        `).join('')}
      </div>
    `;
  }

  function buildShoppingList() {
    const wp = getWeekPlan();
    const map = {}; // category -> Map(itemKey -> {item, amounts:[]})
    DAYS.forEach(d => {
      ['breakfast','lunch','dinner'].forEach(s => {
        const r = recipeBySlug(wp.days[d][s]);
        if (!r) return;
        r.ingredients.forEach((ing, idx) => {
          const cat = ing.cat || 'pantry';
          map[cat] = map[cat] || {};
          const key = ing.item.toLowerCase();
          if (!map[cat][key]) map[cat][key] = { item: ing.item, key, parts: [] };
          map[cat][key].parts.push({ amount: ing.amount, unit: ing.unit, recipe: r.slug });
        });
      });
    });
    return map;
  }
  function viewShoppingList() {
    const list = buildShoppingList();
    const cats = ['produce','protein','dairy','pantry'];
    const total = Object.values(list).reduce((a, c) => a + Object.keys(c).length, 0);
    const checked = Object.keys(state.shoppingChecked).filter(k => state.shoppingChecked[k]).length;
    return `
      <div class="row-between" style="margin: 18px 0 4px;">
        <div class="smallcaps">${checked} / ${total} picked up</div>
        <button class="smallcaps" data-act="reset-shop" style="color: var(--lime);">Reset</button>
      </div>
      ${cats.map(cat => {
        const items = list[cat];
        if (!items) return '';
        const arr = Object.values(items);
        return `
          <div class="cat-h">
            <div class="n">${cat}</div>
            <div class="c">${arr.length} ${pluralize(arr.length, 'item')}</div>
          </div>
          <div>
            ${arr.map(({ item, parts, key }) => {
              const k = `${cat}.${key}`;
              const done = !!state.shoppingChecked[k];
              const summary = summarizeAmounts(parts);
              return `
                <button class="shop-row ${done ? 'done' : ''}" data-act="shop-toggle" data-v="${k}">
                  <div class="ck">✓</div>
                  <div class="it">${escapeHtml(item)}</div>
                  <div class="qt">${escapeHtml(summary)}</div>
                </button>
              `;
            }).join('')}
          </div>
        `;
      }).join('')}
      <div style="height:30px;"></div>
    `;
  }
  function summarizeAmounts(parts) {
    // Group by unit & sum if numeric
    const byUnit = {};
    parts.forEach(p => {
      const u = p.unit || '';
      byUnit[u] = byUnit[u] || 0;
      const n = Number(p.amount);
      byUnit[u] += isFinite(n) ? n : 0;
    });
    return Object.entries(byUnit).map(([u, n]) => n ? `${trim(n)}${u ? ' ' + u : ''}` : (u || '')).filter(Boolean).join(' + ');
  }
  function trim(n) { return Number(n.toFixed(2)).toString(); }

  // ----- RECIPE DETAIL -----
  function viewRecipe(slug) {
    const r = recipeBySlug(slug);
    if (!r) return `<section class="screen"><div class="empty">Recipe not found</div></section>`;

    const servings = state.serving[slug] || r.servings;
    const mult = servings / r.servings;
    const cals = Math.round(r.calories);
    const m = r.macros;
    const total = m.protein + m.carbs + m.fat;
    const segs = [
      { key: 'protein', val: m.protein, color: 'var(--lime)', label: 'Protein' },
      { key: 'carbs',   val: m.carbs,   color: '#7E9650',     label: 'Carbs' },
      { key: 'fat',     val: m.fat,     color: '#3F4C2A',     label: 'Fat' },
    ];

    return `
      <section class="screen">
        <button class="detail-back" data-act="back">← Back</button>
        <span class="chip">${escapeHtml(r.cuisine)}</span>
        <h1 class="detail-title">${escapeHtml(r.name)}</h1>
        <p class="detail-desc">${escapeHtml(r.description)}</p>

        <div class="macros">
          <div class="donut-wrap">
            ${donut(segs, total, 100, 14)}
            <div class="center">
              <div>
                <div class="kcal">${cals}</div>
                <div class="kcal-l">kcal · per serving</div>
              </div>
            </div>
          </div>
          <div class="macros-legend">
            ${segs.map(s => `
              <div class="row">
                <div class="swatch" style="background:${s.color}"></div>
                <div class="lbl">${s.label}</div>
                <div class="pct">${Math.round(s.val/total*100)}%</div>
                <div class="g">${s.val}g</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="qstats">
          <div>
            <div class="n">${r.time}<span style="font-family:var(--mono); font-size:12px; color:var(--text-3); margin-left:3px;">MIN</span></div>
            <div class="l">Time</div>
          </div>
          <div>
            <div class="n">${servings}</div>
            <div class="l">Servings</div>
          </div>
          <div>
            <div class="n">${escapeHtml(r.difficulty)}</div>
            <div class="l">Difficulty</div>
          </div>
        </div>

        <div class="subhead">
          <h4>Ingredients</h4>
          <div class="serving">
            <button data-act="serv" data-v="-" data-slug="${slug}">−</button>
            <div class="v">${servings} ${pluralize(servings,'serving')}</div>
            <button data-act="serv" data-v="+" data-slug="${slug}">+</button>
          </div>
        </div>
        <div>
          ${r.ingredients.map((ing, i) => {
            const k = `${slug}.${i}`;
            const have = !!state.ingredientsHave[k];
            const amt = ing.amount && isFinite(Number(ing.amount)) ? trim(Number(ing.amount) * mult) : (ing.amount || '');
            return `
              <button class="ing ${have ? 'done' : ''}" data-act="ing" data-v="${k}">
                <div class="check">✓</div>
                <div class="name">${escapeHtml(ing.item)}</div>
                <div class="amt">${escapeHtml(amt)}${ing.unit ? ' ' + escapeHtml(ing.unit) : ''}</div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="subhead"><h4>Method</h4><div class="smallcaps">Tap to mark done</div></div>
        <div>
          ${r.steps.map((st, i) => {
            const k = `${slug}.${i}`;
            const done = !!state.stepsDone[k];
            return `
              <button class="step ${done ? 'done' : ''}" data-act="step" data-v="${k}">
                <div class="nb">${String(i+1).padStart(2,'0')}</div>
                <div class="txt">${escapeHtml(st)}</div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="bottom-stick">
          <button class="cta" data-act="add-shop" data-v="${slug}">Add to shopping list</button>
        </div>
      </section>
    `;
  }

  function donut(segs, total, r=100, sw=14) {
    const cx = 110, cy = 110;
    const C = 2 * Math.PI * r;
    let acc = 0;
    const ringBg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-2)" stroke-width="${sw}"/>`;
    const arcs = segs.map(s => {
      const frac = s.val / total;
      const len = C * frac;
      const off = -acc * C;
      acc += frac;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}" stroke-dasharray="${len-2} ${C}" stroke-dashoffset="${off}" stroke-linecap="butt"/>`;
    }).join('');
    return `<svg viewBox="0 0 220 220" aria-hidden="true">${ringBg}${arcs}</svg>`;
  }

  // ----- TRAIN -----
  function viewTrain() {
    const view = parseHash().view;
    if (view) return viewSession(view);
    const sched = getSchedule();
    const today = todayKey();
    const total = sched.week.filter(s => s.type !== 'Rest').length;
    const completed = state.log.filter(l => l.user === state.user && l.isoWeek === isoWeek()).length;

    return `
      <section class="screen">
        <div class="user-toggle">
          <button class="${state.user==='elliot'?'active':''}" data-act="user" data-v="elliot">
            Elliot <span class="blk">V7 Projecting</span>
          </button>
          <button class="${state.user==='kayla'?'active':''}" data-act="user" data-v="kayla">
            Kayla <span class="blk">V3 Progression</span>
          </button>
        </div>

        <div class="greet" style="padding-top:24px;">
          <div>
            <div class="smallcaps">${escapeHtml(sched.block)}</div>
            <div class="week-title" style="font-size:32px; margin-top:6px;">Week ${isoWeek()}</div>
          </div>
          <div style="text-align:right;">
            <div class="bignum">${completed}<span class="of" style="color:var(--text-3); font-size:18px;">/${total}</span></div>
            <div class="biglabel">Sessions</div>
          </div>
        </div>

        <p style="color:var(--text-2); font-size:15px; line-height:1.55; margin: 14px 0 12px; text-wrap: balance;">${escapeHtml(sched.goal)}</p>

        <div class="section-h">
          <h3>This Week</h3>
          <span class="meta">${total} sessions · 1 rest</span>
        </div>

        <div>
          ${sched.week.map(s => {
            const isToday = s.day === today;
            const cls = s.type.toLowerCase();
            const dur = s.duration_min;
            return `
              <button class="train-row ${cls} ${isToday ? 'today' : ''}" data-act="session" data-v="${s.day}">
                <div class="acc"></div>
                <div class="day">${DAY_LABELS[s.day]}${isToday ? '<div class="biglabel" style="font-size:9px; color:var(--lime); margin-top:4px;">TODAY</div>' : ''}</div>
                <div class="info">
                  <div class="nm">${escapeHtml(s.name)}</div>
                  <div class="meta">
                    <span class="chip ${s.type==='Climbing' ? 'lime' : s.type==='Rest' ? 'muted' : ''}">${escapeHtml(s.type)}</span>
                    <span class="smallcaps">${escapeHtml(s.intensity)}</span>
                  </div>
                </div>
                <div class="dur">${dur || '—'}<span class="u">${dur ? 'min' : 'rest'}</span></div>
              </button>
            `;
          }).join('')}
        </div>
        <div style="height:30px;"></div>
      </section>
    `;
  }

  function viewSession(day) {
    const sched = getSchedule();
    const s = sched.week.find(x => x.day === day);
    if (!s) return `<section class="screen"><div class="empty">Session not found</div></section>`;
    const isRest = s.type === 'Rest';
    const completedKey = `${state.user}.${day}.${isoWeek()}`;
    const isComplete = state.log.some(l => l.key === completedKey);

    return `
      <section class="screen">
        <button class="detail-back" data-act="back">← Back to week</button>
        <div class="flex-row gap-12" style="margin-bottom: 12px;">
          <span class="chip ${s.type==='Climbing' ? 'lime' : s.type==='Rest' ? 'muted' : ''}">${escapeHtml(s.type)}</span>
          <span class="smallcaps">${DAY_FULL[s.day]} · ${userName()}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(s.name)}</h1>

        <div class="qstats" style="margin-top: 18px;">
          <div>
            <div class="n">${s.duration_min || '—'}<span style="font-family:var(--mono); font-size:12px; color:var(--text-3); margin-left:3px;">${s.duration_min ? 'MIN' : ''}</span></div>
            <div class="l">Duration</div>
          </div>
          <div>
            <div class="n">${escapeHtml(s.intensity)}</div>
            <div class="l">Intensity</div>
          </div>
          <div>
            <div class="n">${escapeHtml(s.type)}</div>
            <div class="l">Type</div>
          </div>
        </div>

        <p style="font-size:18px; line-height:1.5; color:var(--text); margin: 22px 0 8px; font-weight: 500; text-wrap: balance;">"${escapeHtml(s.focus)}"</p>

        ${s.warmup.length ? `
          <div class="sd-block">
            <h5>Warm-up</h5>
            <ul>${s.warmup.map(x => `<li><span>${escapeHtml(x)}</span></li>`).join('')}</ul>
          </div>
        ` : ''}

        ${s.main.length ? `
          <div class="sd-block">
            <h5>Main</h5>
            <ul>${s.main.map(x => `<li><span>${escapeHtml(x)}</span></li>`).join('')}</ul>
          </div>
        ` : ''}

        ${s.cooldown.length ? `
          <div class="sd-block">
            <h5>Cool-down</h5>
            <ul>${s.cooldown.map(x => `<li><span>${escapeHtml(x)}</span></li>`).join('')}</ul>
          </div>
        ` : ''}

        ${isComplete ? `
          <div class="completed-stamp">Logged ${fmtDate(state.log.find(l=>l.key===completedKey)?.date)}</div>
          <button class="cta dim" data-act="unlog" data-v="${completedKey}">Unmark complete</button>
        ` : isRest ? `
          <div class="bottom-stick">
            <button class="cta dim" data-act="log-rest" data-v="${day}">Log rest day</button>
          </div>
        ` : `
          <div class="bottom-stick">
            <button class="cta" data-act="log" data-v="${day}">Mark Complete</button>
          </div>
        `}
      </section>
    `;
  }

  // ----- PROGRESS -----
  function viewProgress() {
    const view = parseHash().view || 'log';
    return `
      <section class="screen">
        <div class="greet" style="padding-top:16px;">
          <div>
            <div class="smallcaps">Progress</div>
            <div class="week-title">${userName()}'s ${view==='projects'?'projects':'log'}</div>
            <div class="week-sub">${view==='projects' ? 'V-grade send tracker' : 'Last 30 days of training'}</div>
          </div>
        </div>

        <div class="subnav">
          <button class="${view==='log'?'active':''}" data-act="psub" data-v="log">Log</button>
          <button class="${view==='projects'?'active':''}" data-act="psub" data-v="projects">Projects</button>
          <button class="${view==='stats'?'active':''}" data-act="psub" data-v="stats">Stats</button>
        </div>
        ${view === 'log' ? viewLog() : view === 'projects' ? viewProjects() : viewStats()}
      </section>
    `;
  }

  function viewLog() {
    const log = (state.log || []).filter(l => l.user === state.user).slice().sort((a,b)=> b.date.localeCompare(a.date));
    if (!log.length) {
      return `<div class="empty">No sessions logged yet.<br/>Mark a session complete from Train.</div>`;
    }
    return `
      <div style="margin-top: 12px;">
        ${log.map(l => `
          <div class="log-row">
            <div class="d">${fmtDate(l.date)}</div>
            <div class="t">${escapeHtml(l.name)}<span class="meta">${escapeHtml(l.type)} · ${escapeHtml(DAY_LABELS[l.day]||l.day)}</span></div>
            <div class="min">${l.duration || 0}<span style="font-family:var(--mono); font-size:10px; color:var(--text-3); margin-left:2px; letter-spacing: 0.1em;">MIN</span></div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function viewProjects() {
    const list = DATA.projects[state.user] || [];
    return `
      <div style="margin-top: 12px;">
        ${list.map(p => `
          <div class="proj">
            <div>
              <div class="pn">${escapeHtml(p.name)} <span class="grade">${escapeHtml(p.grade)}</span></div>
              <div class="ploc">${escapeHtml(p.location)}</div>
              <div class="pnotes">${escapeHtml(p.notes || '')}</div>
            </div>
            <div class="ps ${p.status==='sent'?'sent':''}">
              ${p.status === 'sent' ? `Sent<br/><span style="color:var(--text-3); font-size:9px;">${fmtDate(p.sent_date)}</span>` : `${p.sessions || 0} sessions`}
              <br/><span style="color:var(--text-3); font-size:9px; margin-top:6px; display:inline-block;">${escapeHtml(p.status)}</span>
            </div>
          </div>
        `).join('')}
        ${list.length === 0 ? `<div class="empty">No projects logged.</div>` : ''}
        <button class="cta ghost" style="margin-top: 24px;" data-act="add-project">+ Add project</button>
      </div>
    `;
  }

  function viewStats() {
    const log = (state.log || []).filter(l => l.user === state.user);
    const thisWeek = log.filter(l => l.isoWeek === isoWeek());
    const climbing = thisWeek.filter(l => l.type === 'Climbing').length;
    const sched = getSchedule();
    const total = sched.week.filter(s => s.type !== 'Rest').length;
    const minutes = thisWeek.reduce((a,c)=>a+(c.duration||0),0);
    const projects = (DATA.projects[state.user] || []);
    const sent = projects.filter(p => p.status === 'sent').length;
    const working = projects.filter(p => p.status === 'working').length;

    return `
      <div style="margin-top: 16px;">
        <div class="stats" style="margin-bottom: 12px;">
          <div class="item"><div class="n">${thisWeek.length}<span class="of">/${total}</span></div><div class="l">This week</div></div>
          <div class="item"><div class="n">${minutes}</div><div class="l">Minutes</div></div>
          <div class="item"><div class="n">${climbing}</div><div class="l">Climbing</div></div>
        </div>
        <div class="stats">
          <div class="item"><div class="n">${log.length}</div><div class="l">All time</div></div>
          <div class="item"><div class="n">${sent}</div><div class="l">Projects sent</div></div>
          <div class="item"><div class="n">${working}</div><div class="l">In progress</div></div>
        </div>
        <div class="section-h"><h3>Streak</h3><span class="meta">3+ climbing days/week</span></div>
        <div class="card">
          <div class="bignum" style="font-size:64px; color:var(--lime);">${calcStreak()}<span style="font-family:var(--mono); font-size:14px; color:var(--text-3); margin-left:6px; letter-spacing:0.1em;">WEEKS</span></div>
          <div class="biglabel" style="margin-top:12px;">Consecutive weeks hitting 3+ climbing sessions</div>
        </div>
      </div>
    `;
  }
  function calcStreak() {
    // Count back from current iso week
    const log = (state.log || []).filter(l => l.user === state.user && l.type === 'Climbing');
    const byWeek = {};
    log.forEach(l => { byWeek[l.isoWeek] = (byWeek[l.isoWeek]||0)+1; });
    let streak = 0;
    let w = isoWeek();
    while ((byWeek[w] || 0) >= 3) { streak++; w--; }
    return streak;
  }

  // ----- MORE -----
  function viewMore() {
    return `
      <section class="screen">
        <div class="greet" style="padding-top:16px;">
          <div>
            <div class="smallcaps">Settings</div>
            <div class="week-title">More</div>
            <div class="week-sub">Built for E & K · v1.0</div>
          </div>
        </div>

        <div class="section-h" style="margin-top: 30px;"><h3>Plan</h3></div>
        <div>
          ${[1,2,3,4].map(w => {
            const wk = DATA.plans.weeks[w-1];
            const active = w === state.week;
            return `
              <button class="set-row" data-act="week" data-v="${w}">
                <div>
                  <div class="lab">Week ${w} · ${escapeHtml(wk.title)}</div>
                  <div class="sub">${21} meals · ${active ? 'Currently active' : 'Tap to switch'}</div>
                </div>
                <div class="${active ? 'switch on' : 'switch'}"></div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="section-h"><h3>Sync</h3></div>
        <button class="set-row" data-act="toggle-sync">
          <div>
            <div class="lab">iCloud sync</div>
            <div class="sub">Coming soon — placeholder</div>
          </div>
          <div class="${state.sync ? 'switch on' : 'switch'}"></div>
        </button>

        <div class="section-h"><h3>Reset</h3></div>
        <button class="set-row" data-act="reset-shop">
          <div>
            <div class="lab">Reset shopping list</div>
            <div class="sub">${Object.values(state.shoppingChecked).filter(Boolean).length} items checked</div>
          </div>
          <span class="smallcaps" style="color:var(--warn);">Reset</span>
        </button>
        <button class="set-row" data-act="reset-cooking">
          <div>
            <div class="lab">Reset cooking progress</div>
            <div class="sub">Step & ingredient checks</div>
          </div>
          <span class="smallcaps" style="color:var(--warn);">Reset</span>
        </button>
        <button class="set-row" data-act="reset-all">
          <div>
            <div class="lab">Reset everything</div>
            <div class="sub">Wipe all local data</div>
          </div>
          <span class="smallcaps" style="color:var(--warn);">Reset</span>
        </button>

        <div class="section-h"><h3>Data</h3></div>
        <button class="set-row" data-act="raw">
          <div>
            <div class="lab">View raw data</div>
            <div class="sub">JSON dump for editing</div>
          </div>
          <span class="arrow muted">›</span>
        </button>

        <p style="font-family: var(--mono); font-size: 11px; color: var(--text-3); letter-spacing: 0.08em; text-align:center; margin: 50px 0 20px;">
          Built for E & K · No accounts · No tracking · Just us.
        </p>
      </section>
    `;
  }

  // ===== Render =====
  function render() {
    const root = document.getElementById('app');
    if (!DATA.recipes.length) {
      root.innerHTML = `<div style="display:grid;place-items:center;height:100dvh;color:var(--text-3); font-family:var(--mono); font-size:11px; letter-spacing:0.18em;">LOADING.</div>`;
      return;
    }
    const { tab, view, id } = parseHash();
    let body = '';
    if (tab === 'today') body = viewToday();
    else if (tab === 'meals') {
      if (view === 'recipe' && id) body = `<section class="screen" style="padding-top:18px;">${viewRecipe(id)}</section>`;
      else body = viewMeals();
    }
    else if (tab === 'train') body = viewTrain();
    else if (tab === 'progress') body = viewProgress();
    else if (tab === 'more') body = viewMore();
    else body = viewToday();

    root.innerHTML = `${header()}<main>${body}</main>${tabs()}`;
    bindEvents(root);
    // scroll to top on view change
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function bindEvents(root) {
    root.querySelectorAll('[data-act]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = el.getAttribute('data-act');
        const v = el.getAttribute('data-v');
        handleAction(act, v, el);
      });
    });
  }

  function handleAction(act, v, el) {
    switch (act) {
      case 'tab': go(v); break;
      case 'user': setState({ user: v }); break;
      case 'week': setState({ week: parseInt(v, 10) }); break;
      case 'msub': go('meals' + (v === 'plan' ? '' : '/' + v)); break;
      case 'psub': go('progress' + (v === 'log' ? '' : '/' + v)); break;
      case 'recipe': go('meals/recipe/' + v); break;
      case 'session': go('train/' + v); break;
      case 'back': history.back(); break;
      case 'cfilter': state._cuisineFilter = v; render(); break;
      case 'serv': {
        const slug = el.getAttribute('data-slug');
        const r = recipeBySlug(slug);
        const cur = state.serving[slug] || r.servings;
        const next = Math.max(1, Math.min(8, cur + (v === '+' ? 1 : -1)));
        state.serving[slug] = next; save(); render();
        break;
      }
      case 'ing': {
        state.ingredientsHave[v] = !state.ingredientsHave[v];
        save(); 
        // soft toggle without re-render to keep scroll
        const btn = el;
        btn.classList.toggle('done');
        break;
      }
      case 'step': {
        state.stepsDone[v] = !state.stepsDone[v];
        save();
        el.classList.toggle('done');
        break;
      }
      case 'shop-toggle': {
        state.shoppingChecked[v] = !state.shoppingChecked[v];
        save();
        el.classList.toggle('done');
        break;
      }
      case 'reset-shop':
        state.shoppingChecked = {}; save(); render(); break;
      case 'reset-cooking':
        state.stepsDone = {}; state.ingredientsHave = {}; save(); render(); break;
      case 'reset-all':
        if (confirm('Reset all data?')) { localStorage.removeItem(LS_KEY); location.reload(); }
        break;
      case 'toggle-sync': setState({ sync: !state.sync }); break;
      case 'log': case 'log-rest': {
        const sched = getSchedule();
        const s = sched.week.find(x => x.day === v);
        const entry = {
          key: `${state.user}.${v}.${isoWeek()}`,
          user: state.user, day: v, name: s.name, type: s.type,
          duration: s.duration_min, date: new Date().toISOString().slice(0,10),
          isoWeek: isoWeek(),
        };
        state.log = state.log.filter(l => l.key !== entry.key).concat(entry);
        save(); render();
        break;
      }
      case 'unlog': {
        state.log = state.log.filter(l => l.key !== v);
        save(); render();
        break;
      }
      case 'add-shop': {
        const slug = v;
        const r = recipeBySlug(slug);
        // Mark all ingredients into shopping list as un-checked items already present (auto-included from week plan).
        // For UX feedback, just go to shopping
        go('meals/shopping');
        break;
      }
      case 'add-project': {
        const name = prompt('Project name?');
        if (!name) break;
        const grade = prompt('Grade (e.g. V4)?') || '?';
        const location = prompt('Where? (gym / area)') || '';
        const notes = prompt('Notes?') || '';
        const id = 'p' + Date.now();
        DATA.projects[state.user] = (DATA.projects[state.user] || []).concat({
          id, name, grade, location, status: 'working', sessions: 0, notes,
        });
        // persist into state.log (since we can't write JSON file)
        state._projectsExtra = state._projectsExtra || { elliot: [], kayla: [] };
        save(); render();
        break;
      }
      case 'raw': {
        alert(JSON.stringify({
          user: state.user, week: state.week, log: state.log,
          shopping: Object.keys(state.shoppingChecked).filter(k=>state.shoppingChecked[k]),
        }, null, 2));
        break;
      }
    }
  }

  // ===== Init =====
  dataReady.then(() => {
    if (!location.hash) location.hash = '#/today';
    render();
  }).catch(err => {
    document.getElementById('app').innerHTML = `<div class="empty" style="padding:60px 20px;">Couldn't load data.<br/>${escapeHtml(err.message)}</div>`;
  });

  // First paint placeholder
  render();
})();
