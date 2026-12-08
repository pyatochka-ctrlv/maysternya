/*
 * Пульт учительки (pult.html). Діти його не бачать.
 * Усі зміни миттєво йдуть на екран через BroadcastChannel і зберігаються в localStorage.
 */
(function () {
  'use strict';
  const esc = M.esc;
  const A = M.A;
  const $ = (s) => document.querySelector(s);
  const app = $('#app');

  app.innerHTML =
    '<header class="top">' +
    '<div class="brand"><span class="tag">Пульт</span><b>Реставраційна майстерня</b></div>' +
    '<a class="status" id="status" href="index.html" target="maysternya-screen">…</a>' +
    '<div class="top-btns"><button class="btn" id="undo">↶ Скасувати останню дію</button></div>' +
    '</header>' +
    '<nav class="ptabs" id="tabs"></nav>' +
    '<section id="panel" class="panel"></section>' +
    '<div class="bottom"><button class="link-quiet" id="newLesson">Новий урок</button></div>';

  /* ---------- статус екрана ---------- */
  function status() {
    const on = M.alive('screen');
    const el = $('#status');
    el.className = 'status ' + (on ? 'ok' : 'off');
    el.textContent = on ? '● Екран відкрито' : '○ Екран не відкрито — натисніть, щоб відкрити';
  }

  /* ---------- збереження введеного тексту між перемальовуваннями ---------- */
  function keepInputs(fn) {
    const vals = {};
    let focus = null, selS = 0, selE = 0;
    app.querySelectorAll('[data-k]').forEach((i) => { vals[i.dataset.k] = i.value; });
    const a = document.activeElement;
    if (a && a.dataset && a.dataset.k) { focus = a.dataset.k; selS = a.selectionStart; selE = a.selectionEnd; }
    fn();
    app.querySelectorAll('[data-k]').forEach((i) => {
      if (vals[i.dataset.k] !== undefined && !i.hasAttribute('data-fresh')) i.value = vals[i.dataset.k];
    });
    if (focus) {
      const f = app.querySelector('[data-k="' + focus + '"]');
      if (f) { f.focus(); try { f.setSelectionRange(selS, selE); } catch (e) { /* ignore */ } }
    }
  }

  /* ---------- шматки розмітки ---------- */
  const btn = (act, label, cls, extra) => '<button class="btn ' + (cls || '') + '" data-a="' + act + '"' + (extra || '') + '>' + label + '</button>';
  const sec = (title, body, cls) => '<div class="sec ' + (cls || '') + '">' + (title ? '<h3>' + title + '</h3>' : '') + body + '</div>';
  const field = (key, ph, act, label) =>
    '<form class="field" data-f="' + act + '"><input data-k="' + key + '" placeholder="' + esc(ph) + '" autocomplete="off">' +
    '<button class="btn primary" type="submit">' + (label || 'Додати') + '</button></form>';
  const dot = (c) => '<i class="dot" style="background:' + c + '"></i>';

  function palette(S, act) {
    const groups = M.P.groups.map((g) => {
      const ps = M.allPaints(S).filter((p) => (p.group || 'own') === g.id);
      if (!ps.length) return '';
      return '<div class="pal-g"><span class="pal-h">' + esc(g.name) + '</span><div class="pal">' + ps.map((p) =>
        '<button class="paint" data-a="' + act + '" data-p="' + p.id + '" style="background:' + p.color + ';color:' + M.ink(p.color) + '">' + esc(p.name) + '</button>').join('') +
        '</div></div>';
    }).join('');
    return '<div class="palette">' + groups + '</div>';
  }
  function paintRows(S, list, pre) {
    if (!list.length) return '<p class="muted">Поки порожньо.</p>';
    return '<div class="rows">' + list.map((l, i) => {
      const p = M.paint(S, l.pid);
      return '<div class="row">' + dot(p.color) + '<span class="grow">' + esc(p.name) + '</span>' +
        '<span class="size">розмір ' + l.size + '</span>' +
        btn(pre + 'minus', '− менше', 'sm', ' data-i="' + i + '"') +
        btn(pre + 'plus', '+ більше', 'sm', ' data-i="' + i + '"') +
        btn(pre + 'del', '× прибрати', 'sm ghost', ' data-i="' + i + '"') + '</div>';
    }).join('') + '</div>';
  }

  /* ---------- вкладки ---------- */
  function renderTabs(S) {
    $('#tabs').innerHTML = M.data.tabs.map((t, i) =>
      '<button class="ptab' + (S.tab === i ? ' on' : '') + '" data-tab="' + i + '"><span>' + i + '</span>' + esc(t) + '</button>').join('');
  }

  /* ---------- панелі ---------- */
  function panelWarm(S) {
    const base = S.words.filter((w) => !w.late).length;
    const left = M.timeLeft(S);
    const running = !!S.timer.endsAt && left > 0;
    return sec('Слова-емоції від дітей',
      field('word', 'Напишіть слово і натисніть Enter', 'word') +
      '<p class="hint" id="wordHint">Повтори не рахуються. Слова з інших вкладок (фарби) теж потрапляють сюди.</p>' +
      (S.words.length ? '<div class="chips">' + S.words.slice().reverse().map((w) =>
        '<span class="chip' + (w.late ? ' late' : '') + '">' + (w.color ? dot(w.color) : '') + esc(w.text) +
        '<button data-a="wdel" data-i="' + w.id + '" title="Прибрати">×</button></span>').join('') + '</div>' : '')) +
      '<div class="two">' +
      sec('Таймер',
        '<div class="timer"><span class="big" id="ptime">' + (left <= 0 ? 'Час!' : M.fmt(left)) + '</span>' +
        (running ? btn('tpause', 'Пауза', 'primary') : btn('tstart', left <= 0 ? 'Ще раз' : 'Старт', 'primary')) +
        btn('treset', 'Скинути') + '</div>') +
      sec('Лічильник',
        '<div class="stats"><div><span class="big">' + S.words.length + '</span>усього слів</div>' +
        (S.warmDone ? '<div><span class="big">' + base + '</span>після розминки</div>' : '') + '</div>' +
        (S.warmDone ? '' : '<p class="hint">Коли перейдете на іншу вкладку, розминка вважатиметься завершеною: усі наступні слова в фіналі будуть підсвічені як нові. ' +
          btn('endwarm', 'Завершити розминку зараз', 'sm') + '</p>')) +
      '</div>' +
      sec('Фінал (в кінці уроку)',
        (S.finale
          ? '<p>Зараз на екрані фінал. ' + btn('unfinale', '← Повернутися до розминки') + '</p>'
          : '<p class="hint">Картина повністю розчиститься, а на екрані буде «Після розминки» і «Зараз». Нові слова підсвічені жовтим.</p>' + btn('finale', '🎉 Фінал', 'primary big-btn')));
  }

  function panelEmotion(S, tab) {
    const e = M.emotion(tab);
    const es = M.emoState(S, tab);
    const view = es.view === 'case' && es.caseId ? 'case' : es.view === 'choose' ? 'choose' : 'card';
    const seg = '<div class="seg">' +
      btn('vcard', '① Картка емоції', view === 'card' ? 'on' : '') +
      btn('vchoose', '② Вибір кейсу', view === 'choose' ? 'on' : '') +
      btn('vcase', '③ Кейс', view === 'case' ? 'on' : '', es.caseId ? '' : ' disabled title="Спершу оберіть кейс"') + '</div>';

    const caseBtns = '<div class="cases">' + e.cases.map((c, i) => {
      const f = M.data.formats[c.format];
      return '<button class="case-btn' + (es.caseId === c.id && view === 'case' ? ' on' : '') + '" data-a="pick" data-c="' + c.id + '">' +
        '<b>' + 'АБВГД'[i] + '. ' + esc(c.title) + '</b><span>' + f.icon + ' ' + esc(f.name) + ' · ' + esc(c.hero) + '</span></button>';
    }).join('') + '</div>';

    let body = '';
    if (view === 'card') {
      body = sec('На екрані: картка «' + esc(e.name) + '»',
        e.card.mini
          ? '<p>' + esc(e.card.intro) + '</p><ul>' + e.card.mini.map((m) => '<li><b>' + esc(M.paint(S, m.paint).name) + ':</b> ' + esc(m.text) + '</li>').join('') + '</ul>'
          : '<p><b>Як може виглядати ззовні:</b> ' + e.card.outside.map(esc).join('; ') + '.</p>' +
            '<p><b>Про що може говорити:</b> ' + esc(e.card.says) + '</p><p><b>З чим плутають:</b> ' + esc(e.card.confused) + '</p>') +
        '<p class="hint">Коли поговорили про емоцію — оберіть кейс:</p>' + caseBtns;
    } else if (view === 'choose') {
      body = sec('На екрані: вибір кейсу', '<p class="hint">Оберіть одну історію залежно від часу.</p>' + caseBtns);
    } else {
      body = panelCase(S, e, es.caseId) + sec('Інший кейс', caseBtns, 'quiet');
    }
    return seg + body;
  }

  function panelCase(S, e, id) {
    const { c } = M.findCase(id);
    const st = M.caseState(S, id);
    const f = M.data.formats[c.format];
    const q = M.question(e, c, st.step);
    let out = '<div class="case-top"><h2>' + f.icon + ' ' + esc(c.title) + ' <small>' + esc(f.name) + ' · ' + esc(c.hero) + '</small></h2>' +
      btn('clearcase', 'Очистити кейс', 'ghost') + '</div>' +
      (c.format === 'comic'
        ? '<ol class="story frames">' + c.frames.map((fr) => '<li>' + esc(fr.text) + '</li>').join('') + '</ol>'
        : '<div class="story">' + esc(c.summary) + '</div>');
    out += '<div class="stepbar">' + M.data.steps.map((s, i) =>
      '<button class="stepbtn' + (st.step === i + 1 ? ' on' : '') + (i === 2 ? ' s3' : '') + '" data-a="step" data-n="' + (i + 1) + '"><span>' + (i + 1) + '</span>' + esc(s) + '</button>').join('<span class="arr">→</span>') + '</div>';
    out += '<div class="ask-kids"><span class="lbl">Питання для дітей (на екрані)</span>' + esc(q) + '</div>';

    if (st.step === 1) {
      out += sec('Можливі фарби <span class="secret">дітям не видно</span>',
        '<div class="pal">' + c.paints.map((n) => {
          const p = M.paintByName(S, n);
          const col = p ? p.color : '#FFFFFF';
          return '<button class="paint' + (p ? '' : ' new') + '" data-a="cpname" data-n="' + esc(n) + '" style="background:' + col + ';color:' + M.ink(col) + '">' + esc(n) + '</button>';
        }).join('') + '</div>' + (c.note ? '<p class="hint">' + esc(c.note) + '</p>' : '') +
        '<p class="hint">Натисніть фарбу, яку назвали діти, — вона з’явиться в силуеті. Фарби з рамкою ще немає в палітрі: вона створиться сама.</p>');
      out += sec('Фарби в силуеті', paintRows(S, st.paints, 'cp'));
      out += sec('Уся палітра', palette(S, 'cpaint') + field('ownpaint', 'Своя фарба: напр. «ревнощі»', 'ownpaint', 'Додати фарбу'));
    } else {
      const n = st.step;
      const pre = (n === 2 ? c.hints : c.ideas) || [];
      const shown = st['h' + n];
      out += sec(n === 2 ? 'Що сказали діти' : 'Ідеї дітей',
        field('st' + n, n === 2 ? 'Що підказує ця фарба? (Enter)' : 'Що можна зробити? (Enter)', 'sticker') +
        (st['s' + n].length ? '<div class="rows">' + st['s' + n].map((t, i) =>
          '<div class="row"><span class="grow">' + esc(t) + '</span>' + btn('sdel', '× прибрати', 'sm ghost', ' data-i="' + i + '"') + '</div>').join('') + '</div>' : ''));
      out += sec((n === 2 ? 'Можливі підказки' : 'Можливі ідеї') + ' <span class="secret">' + (shown ? 'видно на екрані' : 'дітям не видно') + '</span>',
        '<ul>' + pre.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
        btn('hints', shown ? 'Сховати з екрана' : (n === 2 ? 'Показати підказки' : 'Показати ідеї'), shown ? '' : 'yellow'));
      out += sec('Фарби в силуеті', st.paints.length
        ? '<div class="chips">' + st.paints.map((p) => { const pp = M.paint(S, p.pid); return '<span class="chip">' + dot(pp.color) + esc(pp.name) + '</span>'; }).join('') + '</div>'
        : '<p class="muted">Фарб ще немає — їх додають на кроці 1.</p>', 'quiet');
    }
    return out;
  }

  function panelJar(S) {
    const sits = M.situations();
    const sit = M.jarSituation(S);
    const inJar = (name) => { const p = M.paintByName(S, name); return p && S.jar.layers.some((l) => l.pid === p.id); };

    const layers = S.jar.layers.length ? '<div class="rows">' + S.jar.layers.map((l, i) => {
      const p = M.paint(S, l.pid);
      const hint = M.jarHint(S, l.pid);
      return '<div class="jl">' +
        '<div class="row">' + dot(p.color) + '<span class="grow">' + esc(p.name) + '</span>' +
        btn('jminus', '−', 'sm', ' data-i="' + i + '" title="Менший шар"') + btn('jplus', '+', 'sm', ' data-i="' + i + '" title="Більший шар"') +
        (hint ? btn('jhint', 'Підказка', 'sm' + (l.because === hint ? ' on' : ' yellow'), ' data-i="' + i + '"') : '') +
        btn('jdel', '× прибрати', 'sm ghost', ' data-i="' + i + '"') + '</div>' +
        '<form class="field" data-f="jb" data-i="' + i + '"><input data-k="jb-' + l.pid + '" placeholder="' + esc(p.name) + ' — бо… (Enter)" autocomplete="off">' +
        '<button class="btn primary" type="submit">Показати</button></form>' +
        (l.because ? '<p class="hint">На екрані: «бо ' + esc(l.because) + '» ' + btn('jbclear', 'Стерти', 'sm ghost', ' data-i="' + i + '"') + '</p>' : '') +
        '</div>';
    }).join('') + '</div>' : '<p class="muted">Банка порожня. Додайте фарби, які називають діти.</p>';

    const possible = sit && sit.hints.length
      ? sec('Можливі фарби для цієї ситуації <span class="secret">дітям не видно</span>',
        '<div class="rows">' + sit.hints.map((h) => {
          const p = M.paintByName(S, h.paint);
          const col = p ? p.color : '#FFFFFF';
          const has = inJar(h.paint);
          return '<div class="row"><button class="paint' + (p ? '' : ' new') + '" data-a="jhname" data-n="' + esc(h.paint) + '"' + (has ? ' disabled title="Вже в банці"' : '') +
            ' style="background:' + col + ';color:' + M.ink(col) + (has ? ';opacity:.45' : '') + '">' + esc(h.paint) + '</button>' +
            '<span class="grow" style="font-weight:400">бо ' + esc(h.because) + '</span></div>';
        }).join('') + '</div>' +
        '<p class="hint">Натисніть фарбу, щоб додати її в банку. Фарби з рамкою ще немає в палітрі: вона створиться сама.</p>')
      : '';

    return sec('Ситуація',
      '<div class="list">' + sits.map((t, i) =>
        '<button class="li' + (S.jar.sit === i ? ' on' : '') + '" data-a="sit" data-i="' + i + '">' + esc(t.text) + '</button>').join('') + '</div>' +
      field('jarsit', 'Своя ситуація…', 'jarsit', 'Показати') +
      (S.jar.sit === -1 && S.jar.custom ? '<p class="hint">Зараз: «' + esc(S.jar.custom) + '»</p>' : '') +
      '<p class="hint">Коли ви обираєте іншу ситуацію, банка очищується.</p>') +
      sec('Фарби в банці', layers + btn('jarclear', 'Очистити банку', 'ghost')) +
      possible +
      sec('Додати фарбу', palette(S, 'jpaint') + field('jarown', 'Своя фарба…', 'jarown', 'Додати фарбу'));
  }

  function panelAsk(S) {
    const K = M.data.ask;
    const sc = K.scenarios[S.ask.sc] || K.scenarios[0];
    const ch = S.ask.chosen;
    const re = (r) => r.system ? '<i>' + esc(r.system) + '</i>' : '«' + esc(r.text) + '»';
    return '<div class="seg">' + K.scenarios.map((s, i) => btn('scen', 'Сценарій ' + 'АБВ'[i] + ' · ' + esc(s.label), S.ask.sc === i ? 'on' : '', ' data-i="' + i + '"')).join('') + '</div>' +
      '<div class="story">' + esc(sc.intro) + '</div>' +
      sec('Варіанти відповіді — оберіть той, що запропонували діти',
        '<div class="list">' + sc.options.map((o, i) =>
          '<button class="li opt' + (ch === i ? ' on' : '') + '" data-a="opt" data-i="' + i + '"><b>' + (i + 1) + '. ' + esc(o.text) + '</b>' +
          '<span class="react ' + o.mood + '">друг: ' + re(o.reaction) + '</span></button>').join('') + '</div>') +
      sec('Свій варіант дітей',
        '<form class="field" data-f="none"><input data-k="askown" placeholder="Що напишемо другу?" autocomplete="off"></form>' +
        '<div class="line">' + btn('askclose', 'Друг закривається', '') + btn('askopen', 'Друг відкривається', '') + '</div>' +
        '<p class="hint">Закривається: ' + re(sc.custom.close) + ' · Відкривається: ' + re(sc.custom.open) + '</p>') +
      (ch !== null && ch !== undefined ? btn('askreset', '↺ Спробувати інакше', 'primary big-btn') : '');
  }

  function render(S) {
    renderTabs(S);
    keepInputs(() => {
      let h;
      if (S.tab === 0) h = panelWarm(S);
      else if (S.tab <= 5) h = panelEmotion(S, S.tab);
      else if (S.tab === 6) h = panelJar(S);
      else h = panelAsk(S);
      $('#panel').innerHTML = h;
    });
    $('#undo').disabled = !M.canUndo();
    status();
  }

  /* ---------- події ---------- */
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) A.tab(+b.dataset.tab);
  });
  $('#undo').addEventListener('click', () => M.undo());
  $('#newLesson').addEventListener('click', () => confirmBox(
    'Почати новий урок?',
    'Усі слова, фарби, стікери, банка і відповіді зітруться на екрані й на пульті. Скасувати це буде неможливо.',
    'Так, почати новий урок', () => M.reset()));

  function curCase(S) {
    const es = M.emoState(S, S.tab);
    return es.caseId;
  }

  app.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target.closest('[data-f]');
    const inp = f.querySelector('input');
    const v = inp.value;
    const S = M.S;
    const act = f.dataset.f;
    let ok = true;
    if (act === 'word') {
      ok = A.word(v);
      if (!ok && M.norm(v)) { const h = $('#wordHint'); if (h) { h.textContent = '«' + v.trim() + '» вже є на картині.'; h.classList.add('warn'); } }
    }
    if (act === 'ownpaint') A.casePaintName(curCase(S), v);
    if (act === 'sticker') { const id = curCase(S); A.sticker(id, M.caseState(S, id).step, v); }
    if (act === 'jarsit') A.jarCustom(v);
    if (act === 'jarown') A.jarAddName(v);
    if (act === 'jb') A.jarBecause(+f.dataset.i, v);
    if (act === 'none') return;
    if (ok || act !== 'word') {
      const k = inp.dataset.k;
      const n = app.querySelector('[data-k="' + k + '"]');
      if (n) { n.value = ''; n.focus(); }
    }
  });

  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const S = M.S;
    const a = b.dataset.a;
    const i = +b.dataset.i;
    const tab = S.tab;
    const id = curCase(S);
    const st = id ? M.caseState(S, id) : null;
    const askInp = () => (app.querySelector('[data-k="askown"]') || {}).value || '';
    switch (a) {
      case 'wdel': A.removeWord(i); break;
      case 'tstart': A.timerStart(); break;
      case 'tpause': A.timerPause(); break;
      case 'treset': A.timerReset(); break;
      case 'endwarm': A.endWarmup(); break;
      case 'finale': A.finale(true); break;
      case 'unfinale': A.finale(false); break;
      case 'vcard': A.view(tab, 'card'); break;
      case 'vchoose': A.view(tab, 'choose'); break;
      case 'vcase': if (id) A.view(tab, 'case'); break;
      case 'pick': A.view(tab, 'case', b.dataset.c); break;
      case 'clearcase': A.clearCase(id); break;
      case 'step': A.step(id, +b.dataset.n); break;
      case 'cpname': A.casePaintName(id, b.dataset.n); break;
      case 'cpaint': A.casePaint(id, b.dataset.p); break;
      case 'cpminus': A.casePaintSize(id, i, -1); break;
      case 'cpplus': A.casePaintSize(id, i, 1); break;
      case 'cpdel': A.casePaintRemove(id, i); break;
      case 'sdel': A.stickerRemove(id, st.step, i); break;
      case 'hints': A.hints(id, st.step, !st['h' + st.step]); break;
      case 'sit': A.jarSit(i); break;
      case 'jpaint': A.jarAdd(b.dataset.p); break;
      case 'jminus': A.jarSize(i, -1); break;
      case 'jplus': A.jarSize(i, 1); break;
      case 'jdel': A.jarRemove(i); break;
      case 'jarclear': A.jarClear(); break;
      case 'jbclear': A.jarBecause(i, ''); break;
      case 'jhint': A.jarHint(i); break;
      case 'jhname': A.jarAddName(b.dataset.n); break;
      case 'scen': A.askScenario(i); break;
      case 'opt': if (S.ask.chosen === i) A.askReset(); else A.askChoose(i); break;
      case 'askclose': if (askInp().trim()) A.askCustom(askInp(), 'close'); else nudge('askown'); break;
      case 'askopen': if (askInp().trim()) A.askCustom(askInp(), 'open'); else nudge('askown'); break;
      case 'askreset': A.askReset(); break;
    }
  });
  function nudge(k) {
    const n = app.querySelector('[data-k="' + k + '"]');
    if (n) { n.focus(); n.classList.add('need'); setTimeout(() => n.classList.remove('need'), 900); }
  }

  /* ---------- вікно підтвердження (не confirm() браузера) ---------- */
  function confirmBox(title, text, okLabel, onOk) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' +
      '<div class="row"><button class="btn" data-x>Ні, залишити</button><button class="btn danger" data-ok>' + esc(okLabel) + '</button></div></div>';
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('click', (e) => {
      if (e.target === back || e.target.hasAttribute('data-x')) close();
      if (e.target.hasAttribute('data-ok')) { close(); onOk(); }
    });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    back.querySelector('[data-x]').focus();
  }

  /* ---------- старт ---------- */
  M.ready.then(() => {
    render(M.S);
    M.on(render);
    M.onPeer = status;
    let wasOver = M.timeLeft(M.S) <= 0;
    setInterval(() => {
      const left = M.timeLeft(M.S);
      const over = left <= 0;
      const t = $('#ptime');
      if (t) t.textContent = over ? 'Час!' : M.fmt(left);
      if (over !== wasOver) { wasOver = over; if (M.S.tab === 0) render(M.S); }
    }, 250);
  }).catch((err) => { console.error(err); M.loadError($('#panel')); });
})();
