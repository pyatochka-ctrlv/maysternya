/*
 * Спільне ядро екрана і пульта: стан уроку, збереження в localStorage,
 * синхронізація через BroadcastChannel, дії (A.*) і допоміжні функції.
 */
(function () {
  'use strict';

  const KEY = 'maysternya.state.v1';
  const UKEY = 'maysternya.undo.v1';
  const CHANNEL = 'maysternya';
  const UNDO_MAX = 50;

  const P = window.PALETTE;
  const M = (window.M = { P, data: null, peers: {} });
  const listeners = [];

  /* ---------- стан ---------- */

  M.fresh = () => ({
    rev: 0,
    tab: 0,
    seq: 1,          // лічильник id
    wslot: 0,        // лічильник місць для плям на картині розминки
    words: [],       // {id, slot, text, key, color, late}
    warmDone: false, // розминку завершено: нові слова позначаються як «нові»
    finale: false,
    timer: { endsAt: null, left: 60 },
    custom: [],      // свої фарби {id, name, color}
    emo: {},         // tab -> {view: card|choose|case, caseId}
    cases: {},       // caseId -> {step, paints:[{pid,size}], s2:[], s3:[], h2, h3, frame}
    jar: { sit: 0, custom: '', layers: [] }, // layers: [{pid, size, because}]
    ask: { sc: 0, chosen: null, customText: '', customMood: null }
  });

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.words)) return migrate(Object.assign(M.fresh(), s));
    } catch (e) { /* пошкоджений стан — починаємо заново */ }
    return M.fresh();
  }
  /** Старий збережений стан: одне спільне «бо…» на всю банку → «бо…» окремо для кожної фарби. */
  function migrate(s) {
    const j = s.jar && typeof s.jar === 'object' ? s.jar : {};
    s.jar = {
      sit: typeof j.sit === 'number' ? j.sit : 0,
      custom: typeof j.custom === 'string' ? j.custom : '',
      layers: (Array.isArray(j.layers) ? j.layers : []).filter((l) => l && l.pid)
        .map((l) => ({ pid: l.pid, size: l.size || 2, because: typeof l.because === 'string' ? l.because : '' }))
    };
    return s;
  }
  M.S = load();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(M.S)); } catch (e) { /* немає місця */ }
  }

  /* ---------- синхронізація ---------- */

  let ch = null;
  try { ch = new BroadcastChannel(CHANNEL); } catch (e) { ch = null; }
  const post = (msg) => { if (ch) ch.postMessage(msg); };

  M.role = document.body.dataset.role || 'screen';
  M.on = (fn) => listeners.push(fn);
  const emit = (info) => listeners.forEach((fn) => fn(M.S, info || {}));

  function accept(state) {
    if (!state || typeof state.rev !== 'number') return;
    if (state.rev < M.S.rev) return;
    if (state.rev === M.S.rev && JSON.stringify(state) === JSON.stringify(M.S)) return;
    M.S = migrate(Object.assign(M.fresh(), state));
    emit({ remote: true });
  }

  if (ch) {
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'state') accept(m.state);
      else if (m.type === 'ping') {
        const was = M.alive(m.role);
        M.peers[m.role] = Date.now();
        if (m.ask) post({ type: 'ping', role: M.role });
        if (!was && M.onPeer) M.onPeer();
      }
    };
  }
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) {
      try { accept(JSON.parse(e.newValue)); } catch (err) { /* ignore */ }
    }
  });

  M.alive = (role) => Date.now() - (M.peers[role] || 0) < 5000;
  post({ type: 'ping', role: M.role, ask: true });
  setInterval(() => {
    post({ type: 'ping', role: M.role });
    if (M.onPeer) M.onPeer();
  }, 2000);

  /* ---------- зміна стану і скасування ---------- */

  function readUndo() {
    try { return JSON.parse(localStorage.getItem(UKEY)) || []; } catch (e) { return []; }
  }
  function writeUndo(u) {
    try { localStorage.setItem(UKEY, JSON.stringify(u)); } catch (e) { /* ignore */ }
  }

  /** Змінити стан. undo=false для навігації (вкладки, кроки), щоб «Скасувати» не стрибало сторінками. */
  M.do = (fn, undo = true) => {
    if (undo) {
      const u = readUndo();
      u.push(JSON.stringify(M.S));
      while (u.length > UNDO_MAX) u.shift();
      writeUndo(u);
    }
    fn(M.S);
    M.S.rev++;
    save();
    post({ type: 'state', state: M.S });
    emit({ local: true });
  };

  M.canUndo = () => readUndo().length > 0;

  M.undo = () => {
    const u = readUndo();
    if (!u.length) return false;
    const prev = Object.assign(M.fresh(), JSON.parse(u.pop()));
    writeUndo(u);
    // навігацію лишаємо поточною — скасовується лише зміст
    prev.tab = M.S.tab;
    prev.finale = M.S.finale;
    prev.emo = M.S.emo;
    Object.keys(M.S.cases).forEach((id) => {
      if (prev.cases[id]) prev.cases[id].step = M.S.cases[id].step;
    });
    prev.rev = M.S.rev + 1;
    M.S = prev;
    save();
    post({ type: 'state', state: M.S });
    emit({ local: true, undo: true });
    return true;
  };

  M.reset = () => {
    const rev = M.S.rev + 1;
    M.S = M.fresh();
    M.S.rev = rev;
    writeUndo([]);
    save();
    post({ type: 'state', state: M.S });
    emit({ local: true, reset: true });
  };

  /* ---------- дані ---------- */

  M.ready = fetch('data/cases.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((d) => { M.data = d; return d; });

  M.emotion = (tab) => (M.data.emotions || []).find((e) => e.tab === tab);
  M.findCase = (id) => {
    for (const e of M.data.emotions) {
      const c = e.cases.find((x) => x.id === id);
      if (c) return { emo: e, c };
    }
    return null;
  };
  M.question = (emo, c, step) => {
    const t = (emo.questionTemplates || M.data.questionTemplates)[step - 1] || '';
    if (c.questions && c.questions[step - 1]) return c.questions[step - 1];
    return t.replace(/\{hero\}/g, c.hero || '').replace(/\{dat\}/g, c.dat || c.hero || '');
  };
  /** Ситуації для банки: підтримує і старий формат (рядки), і новий ({text, hints}). */
  M.situations = () => ((M.data.jar && M.data.jar.situations) || []).map((x) =>
    typeof x === 'string' ? { text: x, hints: [] } : { text: x.text || '', hints: Array.isArray(x.hints) ? x.hints : [] });
  M.jarSituation = (S) => (S.jar.sit >= 0 ? M.situations()[S.jar.sit] || null : (S.jar.custom ? { text: S.jar.custom, hints: [] } : null));
  /** Заготовлене «бо…» для фарби в поточній ситуації (або null). */
  M.jarHint = (S, pid) => {
    const sit = M.jarSituation(S);
    if (!sit) return null;
    const k = M.norm(M.paint(S, pid).name);
    const h = sit.hints.find((x) => M.norm(x.paint) === k);
    return h ? h.because : null;
  };
  M.emoState = (S, tab) => S.emo[tab] || { view: 'card', caseId: null };
  M.caseState = (S, id) => S.cases[id] || { step: 1, paints: [], s2: [], s3: [], h2: false, h3: false, frame: 1 };
  function cs(S, id) {
    if (!S.cases[id]) S.cases[id] = M.caseState(S, id);
    return S.cases[id];
  }

  /* ---------- фарби і слова ---------- */

  M.norm = (s) => String(s || '')
    .toLowerCase()
    .replace(/[’'`ʼ]/g, "'")
    .replace(/[.,!?;:«»"()…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  M.clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60);

  M.allPaints = (S) => P.paints.concat(S.custom.map((c) => Object.assign({ group: 'own' }, c)));
  M.paint = (S, id) => M.allPaints(S).find((p) => p.id === id) || { id, name: '?', color: '#999999', group: 'own' };
  M.paintByName = (S, name) => {
    const k = M.norm(name);
    return M.allPaints(S).find((p) => M.norm(p.name) === k) || null;
  };
  /** Знахідний відмінок для речення в банці: «відчувати образу / тривогу / надію». */
  M.acc = (p) => {
    if (p.acc) return p.acc;
    const n = p.name;
    if (/(нн|тт|лл|сс|чч|жж|цц)я$/i.test(n)) return n;
    if (/а$/i.test(n)) return n.replace(/а$/i, 'у');
    if (/я$/i.test(n)) return n.replace(/я$/i, 'ю');
    return n;
  };
  /** Колір тексту поверх кольорової плями: чорнильний чи білий. */
  M.ink = (hex) => {
    const h = hex.replace('#', '');
    const v = [0, 2, 4].map((i) => {
      const c = parseInt(h.substr(i, 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    return L > 0.33 ? '#14161F' : '#FFFFFF';
  };

  function nextColor(S) {
    const used = new Set(M.allPaints(S).map((p) => p.color.toUpperCase()));
    const free = P.extra.find((c) => !used.has(c.toUpperCase()));
    if (free) return free;
    const h = Math.round((S.custom.length * 137.508) % 360);
    return hslHex(h, 62, 52);
  }
  function hslHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }

  function ensurePaint(S, name) {
    const ex = M.paintByName(S, name);
    if (ex) return ex.id;
    const id = 'c' + S.seq++;
    S.custom.push({ id, name: M.clean(name).toLowerCase(), color: nextColor(S) });
    return id;
  }

  function addWord(S, text, color) {
    text = M.clean(text);
    const key = M.norm(text);
    if (!key) return false;
    if (S.tab !== 0) S.warmDone = true;
    if (S.words.some((w) => w.key === key)) return false;
    const p = M.paintByName(S, text);
    S.words.push({ id: S.seq++, slot: S.wslot++, text: text.toLowerCase(), key, color: color || (p && p.color) || null, late: !!S.warmDone });
    return true;
  }

  M.hasWord = (S, text) => S.words.some((w) => w.key === M.norm(text));

  /* ---------- таймер ---------- */

  M.timeLeft = (S) => {
    const t = S.timer;
    if (t.endsAt) return Math.max(0, (t.endsAt - Date.now()) / 1000);
    return t.left;
  };
  M.fmt = (sec) => {
    sec = Math.ceil(sec);
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  };

  /* ---------- дії ---------- */

  const A = (M.A = {});

  A.tab = (t) => M.do((S) => {
    if (S.tab === 0 && t !== 0 && S.words.length) S.warmDone = true;
    S.tab = t;
    if (t !== 0) S.finale = false;
  }, false);

  // розминка
  A.word = (text) => {
    if (!M.norm(text) || M.hasWord(M.S, text)) return false;
    M.do((S) => addWord(S, text));
    return true;
  };
  A.removeWord = (id) => M.do((S) => { S.words = S.words.filter((w) => w.id !== id); });
  A.timerStart = () => M.do((S) => {
    if (S.timer.left <= 0) S.timer.left = (M.data && M.data.warmup.seconds) || 60;
    S.timer.endsAt = Date.now() + S.timer.left * 1000;
  }, false);
  A.timerPause = () => M.do((S) => { S.timer.left = M.timeLeft(S); S.timer.endsAt = null; }, false);
  A.timerReset = () => M.do((S) => { S.timer = { endsAt: null, left: (M.data && M.data.warmup.seconds) || 60 }; }, false);
  A.endWarmup = () => M.do((S) => { S.warmDone = true; });
  A.finale = (on) => M.do((S) => {
    S.finale = !!on;
    if (on) { S.tab = 0; S.warmDone = true; }
  }, false);

  // вкладки емоцій
  A.view = (tab, view, caseId) => M.do((S) => {
    const e = Object.assign({}, M.emoState(S, tab));
    e.view = view;
    if (caseId !== undefined) e.caseId = caseId;
    S.emo[tab] = e;
    if (S.tab !== tab) S.tab = tab;
    if (e.caseId) cs(S, e.caseId);
  }, false);
  A.step = (id, n) => M.do((S) => { cs(S, id).step = n; }, false);
  A.frame = (id, n) => M.do((S) => { cs(S, id).frame = n; }, false);

  A.casePaint = (id, pid) => M.do((S) => {
    const c = cs(S, id);
    const ex = c.paints.find((p) => p.pid === pid);
    if (ex) ex.size = Math.min(5, ex.size + 1);
    else c.paints.push({ pid, size: 2 });
    const p = M.paint(S, pid);
    addWord(S, p.name, p.color);
  });
  A.casePaintName = (id, name) => {
    if (!M.norm(name)) return;
    M.do((S) => {
      const pid = ensurePaint(S, name);
      const c = cs(S, id);
      if (!c.paints.some((p) => p.pid === pid)) c.paints.push({ pid, size: 2 });
      const p = M.paint(S, pid);
      addWord(S, p.name, p.color);
    });
  };
  A.casePaintSize = (id, i, d) => M.do((S) => {
    const p = cs(S, id).paints[i];
    if (p) p.size = Math.max(1, Math.min(5, p.size + d));
  });
  A.casePaintRemove = (id, i) => M.do((S) => { cs(S, id).paints.splice(i, 1); });
  A.sticker = (id, step, text) => {
    text = M.clean(text);
    if (!text) return;
    M.do((S) => { cs(S, id)['s' + step].push(text); });
  };
  A.stickerRemove = (id, step, i) => M.do((S) => { cs(S, id)['s' + step].splice(i, 1); });
  A.hints = (id, step, on) => M.do((S) => { cs(S, id)['h' + step] = on; });
  A.clearCase = (id) => M.do((S) => {
    const step = cs(S, id).step;
    S.cases[id] = M.caseState({ cases: {} }, id);
    S.cases[id].step = step;
  });

  // банка
  // нова ситуація — порожня банка
  A.jarSit = (i) => M.do((S) => { S.jar.sit = i; S.jar.custom = ''; S.jar.layers = []; });
  A.jarCustom = (text) => M.do((S) => { S.jar.custom = M.clean(text); S.jar.sit = -1; S.jar.layers = []; });
  A.jarAdd = (pid) => M.do((S) => {
    const ex = S.jar.layers.find((l) => l.pid === pid);
    if (ex) ex.size = Math.min(5, ex.size + 1);
    else S.jar.layers.push({ pid, size: 2, because: '' });
    const p = M.paint(S, pid);
    addWord(S, p.name, p.color);
  });
  A.jarAddName = (name) => {
    if (!M.norm(name)) return;
    M.do((S) => {
      const pid = ensurePaint(S, name);
      if (!S.jar.layers.some((l) => l.pid === pid)) S.jar.layers.push({ pid, size: 2, because: '' });
      const p = M.paint(S, pid);
      addWord(S, p.name, p.color);
    });
  };
  A.jarSize = (i, d) => M.do((S) => {
    const l = S.jar.layers[i];
    if (l) l.size = Math.max(1, Math.min(5, l.size + d));
  });
  A.jarRemove = (i) => M.do((S) => { S.jar.layers.splice(i, 1); });
  /** «бо…» для конкретної фарби в банці (i — номер шару). */
  A.jarBecause = (i, text) => M.do((S) => {
    const l = S.jar.layers[i];
    if (l) l.because = String(text || '').replace(/\s+/g, ' ').replace(/^бо\s+/i, '').trim().slice(0, 120);
  });
  /** Підказка: вставити заготовлене «бо…»; повторне натискання прибирає. */
  A.jarHint = (i) => M.do((S) => {
    const l = S.jar.layers[i];
    if (!l) return;
    const h = M.jarHint(S, l.pid);
    if (h) l.because = l.because === h ? '' : h;
  });
  A.jarClear = () => M.do((S) => { S.jar.layers = []; });

  // як спитати
  A.askScenario = (i) => M.do((S) => { S.ask = { sc: i, chosen: null, customText: '', customMood: null }; }, false);
  A.askChoose = (i) => M.do((S) => { S.ask.chosen = i; }, false);
  A.askCustom = (text, mood) => {
    text = M.clean(text);
    if (!text) return;
    M.do((S) => { S.ask.chosen = 'custom'; S.ask.customText = text; S.ask.customMood = mood; });
  };
  A.askReset = () => M.do((S) => { S.ask.chosen = null; S.ask.customText = ''; S.ask.customMood = null; }, false);

  // своя фарба без цілі (лише в палітру)
  A.customPaint = (name) => {
    if (!M.norm(name)) return null;
    let id = null;
    M.do((S) => { id = ensurePaint(S, name); });
    return id;
  };

  /* ---------- дрібниці ---------- */

  M.esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  M.loadError = (el) => {
    el.innerHTML = '<div class="load-error"><b>Не вдалося завантажити data/cases.json.</b><br>' +
      'Відкрийте інструмент через GitHub Pages (або локальний сервер), а не подвійним кліком по файлу. ' +
      'Якщо ви редагували cases.json — перевірте, чи не загубилася кома або лапка.</div>';
  };
})();
