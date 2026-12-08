/*
 * Екран для дітей (index.html). Показується через «Показати вкладку» в Google Meet.
 * Сцена має фіксований розмір 1366×640 і масштабується під вікно,
 * тож на ноутбуці 1366×768 текст для дітей ≈ 28–30 px.
 */
(function () {
  'use strict';
  const W = 1366, H = 640;
  const esc = M.esc;
  const A = M.A;
  const stage = document.getElementById('stage');

  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = 'translate(' + (innerWidth - W * s) / 2 + 'px,' + (innerHeight - H * s) / 2 + 'px) scale(' + s + ')';
  }
  addEventListener('resize', fit);
  fit();

  stage.innerHTML =
    '<nav class="tabs" id="tabs"></nav>' +
    '<main class="view" id="view"></main>' +
    '<footer class="footer" id="footer"></footer>' +
    '<div class="dock" id="dock"></div>' +
    '<div class="pop" id="pop" hidden></div>';
  const $tabs = stage.querySelector('#tabs');
  const $view = stage.querySelector('#view');
  const $footer = stage.querySelector('#footer');
  const $dock = stage.querySelector('#dock');
  const $pop = stage.querySelector('#pop');

  const mascot = (cls) => '<div class="mascot ' + (cls || '') + '"><img src="assets/mascot.png" alt="" onerror="this.remove()"></div>';
  const head = (tag, title) => '<div class="head"><span class="tag">' + esc(tag) + '</span><h1>' + title + '</h1></div>';
  const qbar = (text) => '<div class="qbar">' + esc(text) + '</div>';
  const blobSvg = (color, size, seed) =>
    '<svg class="swatch" viewBox="0 0 100 100" style="width:' + size + 'px;height:' + size + 'px" aria-hidden="true"><path fill="' + color + '" d="' +
    ART.blobD(50, 50, 42, seed || 3, 9, 0.16) + '"/></svg>';
  const tabName = (i) => M.data.tabs[i];

  /* ================= вкладки зверху ================= */
  function renderTabs(S) {
    $tabs.innerHTML = M.data.tabs.map((t, i) =>
      '<button class="tab' + (S.tab === i ? ' on' : '') + '" data-tab="' + i + '">' + i + '. ' + esc(t) + '</button>').join('');
  }
  $tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) A.tab(+b.dataset.tab);
  });

  /* ================= розминка і фінал ================= */
  const CW = 840, CH = 376;

  function warmView(final) {
    const v = {
      done: new Set(),
      mount(el, S) {
        const wu = M.data.warmup;
        el.innerHTML =
          head(final ? 'Вкладка 0 · Фінал розминки' : 'Вкладка 0 · Розминка',
            esc(final ? wu.finalTitle : wu.title) + ' ' + (final ? '🎉' : wu.emoji)) +
          '<div class="warm">' +
          '<div class="canvas-wrap" style="width:' + CW + 'px;height:' + CH + 'px">' +
          '<canvas class="cv-paint"></canvas><canvas class="cv-grey"></canvas><div class="wchips"></div></div>' +
          '<div class="warm-side">' +
          (final
            ? '<div class="stat"><div class="stat-l">Після розминки</div><div class="stat-n" data-n="base">0</div></div>' +
              '<div class="stat hot"><div class="stat-l">Зараз</div><div class="stat-n" data-n="all">0</div></div>' +
              '<div class="stat-plus" data-n="plus"></div>'
            : '<div class="stat"><div class="stat-l">Розчищено словами</div><div class="stat-n" data-n="all">0</div></div>' +
              '<div class="stat timer"><div class="stat-n time" data-n="time">1:00</div>' +
              '<button class="mini-btn" data-act="timer">Старт</button></div>') +
          mascot('side') +
          '</div></div>' +
          qbar(final ? wu.finalQuestion : wu.question);

        const dpr = 2;
        this.paint = el.querySelector('.cv-paint');
        this.grey = el.querySelector('.cv-grey');
        [this.paint, this.grey].forEach((c) => { c.width = CW * dpr; c.height = CH * dpr; });
        const pc = this.paint.getContext('2d');
        pc.scale(dpr, dpr);
        ART.drawPainting(pc, CW, CH, M.P.paints.map((p) => p.color));
        this.g = this.grey.getContext('2d');
        this.g.scale(dpr, dpr);
        this.redrawGrey(S);
        if (final) this.revealAll();
        this.chips = el.querySelector('.wchips');
        el.querySelector('[data-act="timer"]') && el.querySelector('[data-act="timer"]').addEventListener('click', () => {
          if (M.S.timer.endsAt && M.timeLeft(M.S) > 0) A.timerPause(); else A.timerStart();
        });
        this.el = el;
        this.update(S);
      },
      redrawGrey(S) {
        ART.drawGrey(this.g, CW, CH);
        this.done = new Set();
        S.words.forEach((w) => {
          const p = ART.warmSpot(w.slot, CW, CH);
          ART.erase(this.g, p.x, p.y, p.r, w.slot + 1);
          this.done.add(w.id);
        });
      },
      revealAll() {
        const rnd = ART.rng(42);
        const pts = [];
        for (let y = 0; y <= CH + 60; y += 90) for (let x = 0; x <= CW + 60; x += 110) pts.push([x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 30]);
        pts.sort(() => rnd() - 0.5);
        pts.forEach((p, i) => ART.eraseAnimated(this.g, p[0], p[1], 105, i + 7, 650, 300 + i * 45));
        setTimeout(() => { this.grey.style.transition = 'opacity .8s'; this.grey.style.opacity = '0'; }, 300 + pts.length * 45 + 500);
      },
      update(S) {
        const ids = new Set(S.words.map((w) => w.id));
        if ([...this.done].some((id) => !ids.has(id)) && !final) this.redrawGrey(S);
        S.words.forEach((w) => {
          if (this.done.has(w.id)) return;
          const p = ART.warmSpot(w.slot, CW, CH);
          ART.eraseAnimated(this.g, p.x, p.y, p.r, w.slot + 1);
          this.done.add(w.id);
        });
        this.chips.innerHTML = S.words.map((w) => {
          const p = ART.warmSpot(w.slot, CW, CH);
          const x = Math.max(100, Math.min(CW - 100, p.x)), y = Math.max(24, Math.min(CH - 24, p.y));
          return '<span class="wchip' + (final && w.late ? ' late' : '') + '" style="left:' + x + 'px;top:' + y + 'px">' +
            (w.color ? '<i style="background:' + w.color + '"></i>' : '') + esc(w.text) + '</span>';
        }).join('');
        const set = (n, v) => { const x = this.el.querySelector('[data-n="' + n + '"]'); if (x) x.textContent = v; };
        const base = S.words.filter((w) => !w.late).length;
        set('all', S.words.length);
        set('base', base);
        const plus = S.words.length - base;
        set('plus', plus > 0 ? '+' + plus + ' ' + plural(plus, 'нове слово', 'нові слова', 'нових слів') : '');
        this.tick(S);
      },
      tick(S) {
        const t = this.el.querySelector('[data-n="time"]');
        if (!t) return;
        const left = M.timeLeft(S);
        const running = !!S.timer.endsAt && left > 0;
        t.textContent = left <= 0 ? 'Час! ⏰' : M.fmt(left);
        t.parentNode.classList.toggle('over', left <= 0);
        const b = this.el.querySelector('[data-act="timer"]');
        b.textContent = running ? 'Пауза' : left <= 0 ? 'Ще раз' : 'Старт';
      }
    };
    return v;
  }
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
  }

  /* ================= картка емоції ================= */
  function cardView(tab) {
    return simple((el, S) => {
      const e = M.emotion(tab);
      const tag = 'Вкладка ' + tab + ' · ' + e.name;
      if (e.card.mini) {
        el.innerHTML =
          '<div class="head"><span class="tag">' + esc(tag) + '</span><h1 class="xl">' + esc(e.name) + ' ' + e.emoji + '</h1></div>' +
          '<p class="intro-big">' + esc(e.card.intro) + '</p>' +
          '<div class="mini4">' + e.card.mini.map((m, i) => {
            const p = M.paint(S, m.paint);
            return '<div class="card mini">' + blobSvg(p.color, 64, i + 11) +
              '<div class="mini-name">' + esc(cap(p.name)) + '</div><p>' + esc(m.text) + '</p></div>';
          }).join('') + '</div>' + mascot('corner');
        return;
      }
      const p = M.paint(S, e.paint);
      el.innerHTML =
        '<div class="head"><span class="tag">' + esc(tag) + '</span>' +
        '<h1 class="xl">' + esc(e.name.toUpperCase()) + blobSvg(p.color, 84, tab + 2) + '</h1></div>' +
        '<div class="cards3">' +
        '<div class="card"><div class="card-h"><span class="num">01</span>Як може виглядати ззовні</div>' +
        '<ul>' + e.card.outside.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
        '<div class="card"><div class="card-h"><span class="num">02</span>Про що може говорити</div><p>«' + esc(e.card.says) + '»</p></div>' +
        '<div class="card wide"><div class="card-h"><span class="num">03</span>З чим її плутають</div><p>' + esc(e.card.confused) + '</p></div>' +
        '</div>' + mascot('corner');
    });
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* ================= вибір кейсу ================= */
  function chooseView(tab) {
    return simple((el) => {
      const e = M.emotion(tab);
      el.innerHTML = head('Вкладка ' + tab + ' · ' + e.name, 'Оберіть історію') +
        '<div class="choose n' + e.cases.length + '">' + e.cases.map((c, i) => {
          const f = M.data.formats[c.format];
          return '<button class="card case-card" data-case="' + c.id + '">' +
            '<span class="cc-top"><span class="cc-icon">' + f.icon + '</span><span class="tag">' + esc(f.name) + '</span></span>' +
            '<span class="cc-title">' + esc(c.title) + '</span>' +
            '<span class="cc-hero">' + 'АБВГД'[i] + ' · ' + esc(c.hero) + '</span></button>';
        }).join('') + '</div>';
      el.querySelectorAll('[data-case]').forEach((b) => b.addEventListener('click', () => A.view(tab, 'case', b.dataset.case)));
    });
  }

  /* ================= кейс ================= */
  function caseView(tab, id) {
    let seen = null;
    return simple((el, S) => {
      const { emo, c } = M.findCase(id);
      const st = M.caseState(S, id);
      const f = M.data.formats[c.format];
      const steps = M.data.steps.map((label, i) => {
        const n = i + 1;
        const cls = n === st.step ? 'on' : n < st.step ? 'done' : '';
        return (i ? '<span class="arrow">→</span>' : '') +
          '<button class="step ' + cls + (n === 3 ? ' s3' : '') + '" data-step="' + n + '"><span class="num">' + (n < st.step ? '✓' : n) + '</span>' + esc(label) + '</button>';
      }).join('');

      const paints = st.paints.map((p) => {
        const pp = M.paint(S, p.pid);
        return { color: pp.color, size: p.size, seed: ART.hash(p.pid), name: pp.name, pid: p.pid };
      });
      const fresh = seen ? paints.filter((p) => !seen.has(p.pid)).map((p) => p.pid) : [];
      seen = new Set(paints.map((p) => p.pid));

      const chips = paints.map((p, i) => {
        const [x, y] = ART.SIL.slots[i % ART.SIL.slots.length];
        return '<span class="pchip" style="left:' + (x / 3) + '%;top:' + (y / 3.8) + '%;background:' + p.color + ';color:' + M.ink(p.color) + '">' + esc(p.name) + '</span>';
      }).join('');

      let board = '';
      if (st.step > 1) {
        const items = st['s' + st.step];
        const pre = st['h' + st.step] ? (st.step === 2 ? c.hints : c.ideas) || [] : [];
        board = '<div class="board s' + st.step + '">' +
          (items.length || pre.length
            ? items.map((t) => '<div class="sticker">' + esc(t) + '</div>').join('') +
              (pre.length ? '<div class="hint-label">' + (st.step === 2 ? 'Можливі підказки' : 'Можливі ідеї') + '</div>' +
                pre.map((t) => '<div class="sticker hint">' + esc(t) + '</div>').join('') : '')
            : '<div class="board-empty">' + (st.step === 2 ? 'Тут з’являться ваші думки' : 'Тут з’являться ваші ідеї') + '</div>') +
          '</div>';
      }

      el.innerHTML =
        '<div class="case-head"><div class="ch-title"><span class="tag">Кейс · ' + esc(f.name) + ' · ' + esc(emo.name) + '</span>' +
        '<h2>' + esc(c.title) + '</h2></div><div class="steps">' + steps + '</div></div>' +
        '<div class="case-main step' + st.step + '">' +
        '<div class="case-box">' + renderFormat(c, st) + '</div>' +
        '<div class="figure"><div class="sil-wrap">' + ART.silhouette(id, paints) + '<div class="pchips">' + chips + '</div></div>' +
        '<div class="hero-name">' + esc(c.hero) + '</div></div>' +
        board + '</div>' +
        qbar(M.question(emo, c, st.step));

      // нові плями «проявляються»
      const blobs = el.querySelectorAll('.sil .blob');
      paints.forEach((p, i) => { if (fresh.includes(p.pid) && blobs[i]) blobs[i].classList.add('pop'); });

      el.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => A.step(id, +b.dataset.step)));
      const nx = el.querySelector('[data-act="frame"]');
      if (nx) nx.addEventListener('click', () => A.frame(id, st.frame + 1));
      const play = el.querySelector('.play');
      if (play) play.addEventListener('click', () => {
        const w = el.querySelector('.voice');
        w.classList.remove('playing'); void w.offsetWidth; w.classList.add('playing');
      });
    });
  }

  function renderFormat(c, st) {
    if (c.format === 'chat') {
      return '<div class="phone"><div class="phone-label">' + esc(c.chat.label) + '</div><div class="msgs">' +
        c.chat.messages.map(msgHtml).join('') + '</div></div>';
    }
    if (c.format === 'comic') {
      const shown = Math.min(st.frame || 1, c.frames.length);
      return '<div class="comic">' + c.frames.map((fr, i) => i < shown
        ? '<div class="frame"><div class="art">' + fr.art + '</div><div class="cap">' + esc(fr.text) + '</div></div>'
        : '<div class="frame hidden"' + (i === shown ? ' data-act="frame"' : '') + '><div class="art">?</div><div class="cap">' + (i === shown ? 'Наступний кадр…' : '') + '</div></div>').join('') + '</div>';
    }
    if (c.format === 'voice') {
      const v = c.voice;
      const rnd = ART.rng(ART.hash(c.id));
      const bars = Array.from({ length: 34 }, (_, k) => '<i style="--i:' + k + ';height:' + Math.round(18 + rnd() * 82) + '%"></i>').join('');
      return '<div class="voice"><div class="v-top"><span class="ava">' + esc(v.from.charAt(0)) + '</span>' +
        '<span><b>' + esc(v.from) + '</b> → ' + esc(v.to) + '<br><small>голосове повідомлення</small></span></div>' +
        '<div class="player"><button class="play" aria-label="Відтворити">▶</button><div class="wave">' + bars + '</div><span class="dur">' + esc(v.duration) + '</span></div>' +
        '<div class="v-tr"><span class="tr-l">Розшифровка</span>' + esc(v.text) + '</div></div>';
    }
    if (c.format === 'diary') {
      const d = c.diary;
      return '<div class="diary"><div class="d-top"><span>' + esc(d.title) + '</span><span>' + esc(d.date) + '</span></div><p>' + esc(d.text) + '</p></div>';
    }
    return '';
  }
  function msgHtml(m) {
    if (m.system) return '<div class="sys">' + esc(m.system) + '</div>';
    if (m.note) return '<div class="note">' + esc(m.note) + '</div>';
    return '<div class="msg' + (m.own ? ' own' : '') + '">' + (m.from && !m.own ? '<span class="who">' + esc(m.from) + '</span>' : '') + esc(m.text) + '</div>';
  }

  /* ================= банка ================= */
  function jarView() {
    return simple((el, S) => {
      const J = M.data.jar;
      const layers = S.jar.layers.map((l) => { const p = M.paint(S, l.pid); return { color: p.color, size: l.size, p }; });
      const jar = ART.jar(layers);
      const labels = jar.bands.map((b, i) => {
        const mid = (b.y0 + b.y1) / 2;
        const p = layers[i].p;
        return '<span class="jlabel" style="top:' + (mid / 400 * 100) + '%"><i style="background:' + p.color + '"></i>' + esc(p.name) + '</span>';
      }).join('');
      const sit = S.jar.sit >= 0 ? J.situations[S.jar.sit] : S.jar.custom;
      const names = [];
      layers.forEach((l) => { if (!names.some((n) => n.p.id === l.p.id)) names.push(l); });
      const w = (l) => '<b class="w" style="--c:' + l.p.color + '">' + esc(M.acc(l.p)) + '</b>';
      let sentence;
      if (!names.length) sentence = '<span class="ph">Можна відчувати … і водночас …</span>';
      else if (names.length === 1) sentence = 'Можна відчувати ' + w(names[0]) + ' і водночас <span class="ph">…</span>';
      else sentence = 'Можна відчувати ' + names.slice(0, -1).map(w).join(', ') + ' і водночас ' + w(names[names.length - 1]) + '…';

      el.innerHTML = head('Вкладка 6 · Дві фарби', esc(J.title) + ' ' + J.emoji) +
        '<div class="jar-main"><div class="jar-box">' + jar.svg + '<div class="jlabels">' + labels + '</div></div>' +
        '<div class="jar-side"><div class="card sit"><span class="tag">Ситуація</span><p>' + esc(sit || 'Оберіть ситуацію на пульті') + '</p></div>' +
        '<div class="sentence">' + sentence +
        '<div class="because">бо ' + (S.jar.because ? esc(S.jar.because) : '<span class="ph">…</span>') + '</div></div></div></div>' +
        qbar(J.question);
    });
  }

  /* ================= як спитати ================= */
  function askView() {
    return simple((el, S) => {
      const K = M.data.ask;
      const sc = K.scenarios[S.ask.sc] || K.scenarios[0];
      const ch = S.ask.chosen;
      const msgs = sc.start.map((m) => Object.assign({}, m));
      let offline = false;
      if (ch !== null && ch !== undefined) {
        const own = ch === 'custom' ? S.ask.customText : sc.options[ch].text;
        const re = ch === 'custom' ? sc.custom[S.ask.customMood || 'open'] : sc.options[ch].reaction;
        msgs.push({ own: true, text: own });
        msgs.push(Object.assign({ late: true }, re));
        offline = !!(re.system && /мереж/i.test(re.system));
      }
      const opts = ch === 'custom' ? '<div class="opt on custom"><span class="num">✎</span><span>' + esc(S.ask.customText) + '</span></div>' : sc.options.map((o, i) =>
        '<button class="opt' + (ch === i ? ' on' : ch !== null && ch !== undefined ? ' dim' : '') + '" data-opt="' + i + '"><span class="num">0' + (i + 1) + '</span><span>' + esc(o.text) + '</span></button>').join('') +
        '';

      el.innerHTML = head('Вкладка 7 · Як спитати', esc(K.title) + ' ' + K.emoji) +
        '<div class="ask-main"><div class="ask-left"><p class="intro">' + esc(sc.intro) + '</p><div class="opts">' + opts + '</div></div>' +
        '<div class="phone ask-phone"><div class="ph-head"><span class="ava">' + esc(sc.friend.charAt(0)) + '</span><span><b>' + esc(sc.friend) + '</b><br><small>' + (offline ? 'не в мережі' : 'в мережі') + '</small></span></div>' +
        '<div class="msgs">' + msgs.map((m) => m.system ? '<div class="sys' + (m.late ? ' late' : '') + '">' + esc(m.system) + '</div>'
          : '<div class="msg' + (m.own ? ' own' : '') + (m.late ? ' late' : '') + '">' + esc(m.text) + '</div>').join('') + '</div></div></div>' +
        qbar(K.question);
      el.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
        if (M.S.ask.chosen === +b.dataset.opt) A.askReset(); else A.askChoose(+b.dataset.opt);
      }));
    });
  }

  /* ================= керування видами ================= */
  function simple(draw) { return { mount(el, S) { this.el = el; draw(el, S); }, update(S) { draw(this.el, S); } }; }

  function viewKey(S) {
    if (S.tab === 0) return S.finale ? 'final' : 'warm';
    if (S.tab >= 1 && S.tab <= 5) {
      const e = M.emoState(S, S.tab);
      if (e.view === 'case' && e.caseId && M.findCase(e.caseId)) return 'case:' + S.tab + ':' + e.caseId;
      if (e.view === 'choose') return 'choose:' + S.tab;
      return 'card:' + S.tab;
    }
    return S.tab === 6 ? 'jar' : 'ask';
  }
  function makeView(key) {
    const [k, a, b] = key.split(':');
    if (k === 'warm') return warmView(false);
    if (k === 'final') return warmView(true);
    if (k === 'card') return cardView(+a);
    if (k === 'choose') return chooseView(+a);
    if (k === 'case') return caseView(+a, b);
    if (k === 'jar') return jarView();
    return askView();
  }

  let curKey = null, cur = null;
  function render(S, info) {
    renderTabs(S);
    const key = viewKey(S);
    const blue = key === 'final' || key.startsWith('card:');
    stage.classList.toggle('on-blue', blue);
    document.body.classList.toggle('on-blue', blue);
    stage.dataset.view = key.split(':')[0];
    if (key !== curKey || (info && info.reset)) {
      curKey = key;
      cur = makeView(key);
      $view.innerHTML = '';
      cur.mount($view, S);
      closePop();
    } else {
      cur.update(S, info);
    }
    renderDock(S);
    if (!$pop.hidden) renderPop(S, true);
  }

  /* ================= маленька панель керування мишкою ================= */
  function ctx(S) {
    const key = viewKey(S);
    const [k, a, id] = key.split(':');
    return { key, k, tab: +a || S.tab, id };
  }
  function renderDock(S) {
    const c = ctx(S);
    const b = (act, label, title) => '<button data-d="' + act + '" title="' + esc(title || label) + '">' + label + '</button>';
    let mid = '';
    if (c.k === 'warm') mid = b('finale', 'Фінал', 'Показати фінал розминки');
    if (c.k === 'final') mid = b('unfinale', '← Розминка');
    if (c.k === 'card') mid = b('choose', 'Кейси →', 'Перейти до вибору кейсу');
    if (c.k === 'choose') mid = b('card', '← Картка');
    if (c.k === 'case') {
      const st = M.caseState(S, c.id);
      const { c: cc } = M.findCase(c.id);
      mid = b('choose', '← Кейси') +
        (cc.format === 'comic' && st.frame < cc.frames.length ? b('frame', 'Кадр →') : '') +
        (st.step > 1 ? b('hints', st['h' + st.step] ? 'Сховати ' + (st.step === 2 ? 'підказки' : 'ідеї') : 'Показати ' + (st.step === 2 ? 'підказки' : 'ідеї')) : '') +
        (st.step < 3 ? b('next', 'Крок →') : '');
    }
    if (c.k === 'jar') mid = b('sit', 'Ситуація →') + b('jarclear', 'Очистити банку');
    if (c.k === 'ask') mid = b('scen', 'Сценарій →') + (S.ask.chosen !== null ? b('askreset', 'Спробувати інакше') : '');
    const canEdit = !['card', 'choose'].includes(c.k);
    $dock.innerHTML = b('prev', '‹', 'Попередня вкладка') + b('nxt', '›', 'Наступна вкладка') + mid +
      (canEdit ? b('pop', '✎', 'Додати слова, фарби, ідеї') : '') + b('undo', '↶', 'Скасувати останню дію');
    $dock.classList.toggle('pult-on', M.alive('pult'));
  }
  $dock.addEventListener('click', (e) => {
    const t = e.target.closest('[data-d]');
    if (!t) return;
    const S = M.S, c = ctx(S), d = t.dataset.d;
    const st = c.id ? M.caseState(S, c.id) : null;
    if (d === 'prev') A.tab(Math.max(0, S.tab - 1));
    if (d === 'nxt') A.tab(Math.min(7, S.tab + 1));
    if (d === 'finale') A.finale(true);
    if (d === 'unfinale') A.finale(false);
    if (d === 'choose') A.view(c.tab, 'choose');
    if (d === 'card') A.view(c.tab, 'card');
    if (d === 'frame') A.frame(c.id, st.frame + 1);
    if (d === 'hints') A.hints(c.id, st.step, !st['h' + st.step]);
    if (d === 'next') A.step(c.id, st.step + 1);
    if (d === 'sit') A.jarSit((Math.max(-1, S.jar.sit) + 1) % M.data.jar.situations.length);
    if (d === 'jarclear') A.jarClear();
    if (d === 'scen') A.askScenario((S.ask.sc + 1) % M.data.ask.scenarios.length);
    if (d === 'askreset') A.askReset();
    if (d === 'undo') M.undo();
    if (d === 'pop') { if ($pop.hidden) { $pop.hidden = false; renderPop(S); } else closePop(); }
  });

  function closePop() { $pop.hidden = true; $pop.innerHTML = ''; }

  function paletteHtml(S) {
    return '<div class="pp-pal">' + M.allPaints(S).map((p) =>
      '<button data-p="' + p.id + '" style="background:' + p.color + ';color:' + M.ink(p.color) + '">' + esc(p.name) + '</button>').join('') + '</div>';
  }
  function listHtml(items) {
    return items.length ? '<div class="pp-list">' + items.map((it) =>
      '<div class="pp-row">' + (it.color ? '<i style="background:' + it.color + '"></i>' : '') + '<span>' + esc(it.name) + '</span>' +
      (it.size ? '<button data-l="minus" data-i="' + it.i + '">−</button><button data-l="plus" data-i="' + it.i + '">+</button>' : '') +
      '<button data-l="del" data-i="' + it.i + '">×</button></div>').join('') + '</div>' : '';
  }
  function renderPop(S, keepInput) {
    const c = ctx(S);
    const prev = $pop.querySelector('input');
    const val = keepInput && prev ? prev.value : '';
    let h = '';
    if (c.k === 'warm' || c.k === 'final') {
      h = '<b>Слово-емоція</b>' + input('Напр.: здивування') + listHtml(S.words.slice().reverse().map((w) => ({ name: w.text, color: w.color, i: w.id })));
    } else if (c.k === 'case') {
      const st = M.caseState(S, c.id);
      if (st.step === 1) {
        h = '<b>Фарби в силуеті</b>' + paletteHtml(S) + input('Своя фарба…') +
          listHtml(st.paints.map((p, i) => { const pp = M.paint(S, p.pid); return { name: pp.name, color: pp.color, size: p.size, i }; }));
      } else {
        h = '<b>' + (st.step === 2 ? 'Думки дітей' : 'Ідеї дітей') + '</b>' + input('Що сказали діти…') +
          listHtml(st['s' + st.step].map((t, i) => ({ name: t, i })));
      }
    } else if (c.k === 'jar') {
      h = '<b>Фарби в банці</b>' + paletteHtml(S) + input('Своя фарба…') +
        listHtml(S.jar.layers.map((l, i) => { const p = M.paint(S, l.pid); return { name: p.name, color: p.color, size: l.size, i }; })) +
        '<b>«бо…»</b><input class="pp-because" value="' + esc(S.jar.because) + '" placeholder="бо…">';
    } else if (c.k === 'ask') {
      h = '<b>Свій варіант дітей</b>' + input('Що напишемо?', true) +
        '<div class="pp-two"><button data-m="close">Друг закривається</button><button data-m="open">Друг відкривається</button></div>';
    }
    $pop.innerHTML = h + '<button class="pp-x" data-x>Закрити</button>';
    const inp = $pop.querySelector('input.pp-in');
    if (inp) { inp.value = val; inp.focus(); }
  }
  const input = (ph, noEnter) => '<input class="pp-in" placeholder="' + esc(ph) + '"' + (noEnter ? ' data-noenter' : '') + '>';

  $pop.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return closePop();
    if (e.key !== 'Enter') return;
    const S = M.S, c = ctx(S);
    if (e.target.classList.contains('pp-because')) { A.jarBecause(e.target.value); return; }
    if (!e.target.classList.contains('pp-in') || e.target.hasAttribute('data-noenter')) return;
    const v = e.target.value;
    e.target.value = '';
    if (c.k === 'warm' || c.k === 'final') A.word(v);
    else if (c.k === 'case') {
      const st = M.caseState(S, c.id);
      if (st.step === 1) A.casePaintName(c.id, v); else A.sticker(c.id, st.step, v);
    } else if (c.k === 'jar') A.jarAddName(v);
  });
  $pop.addEventListener('change', (e) => { if (e.target.classList.contains('pp-because')) A.jarBecause(e.target.value); });
  $pop.addEventListener('click', (e) => {
    const S = M.S, c = ctx(S);
    const t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-x')) return closePop();
    if (t.dataset.p) { if (c.k === 'case') A.casePaint(c.id, t.dataset.p); else if (c.k === 'jar') A.jarAdd(t.dataset.p); }
    if (t.dataset.m) { const inp = $pop.querySelector('.pp-in'); A.askCustom(inp.value, t.dataset.m); }
    if (t.dataset.l) {
      const i = +t.dataset.i, d = t.dataset.l;
      if (c.k === 'warm' || c.k === 'final') A.removeWord(i);
      else if (c.k === 'case') {
        const st = M.caseState(S, c.id);
        if (st.step === 1) { if (d === 'del') A.casePaintRemove(c.id, i); else A.casePaintSize(c.id, i, d === 'plus' ? 1 : -1); }
        else A.stickerRemove(c.id, st.step, i);
      } else if (c.k === 'jar') { if (d === 'del') A.jarRemove(i); else A.jarSize(i, d === 'plus' ? 1 : -1); }
    }
  });

  /* ================= старт ================= */
  M.ready.then(() => {
    $footer.textContent = M.data.lesson.footer;
    render(M.S, { reset: true });
    M.on(render);
    M.onPeer = () => $dock.classList.toggle('pult-on', M.alive('pult'));
    setInterval(() => { if (cur && cur.tick) cur.tick(M.S); }, 250);
  }).catch((err) => { console.error(err); M.loadError($view); });
})();
