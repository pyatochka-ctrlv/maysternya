/*
 * Пласка графіка: плями-«blob», силует героя, абстрактна картина під сірим шаром, банка.
 */
(function () {
  'use strict';
  const ART = (window.ART = {});
  const GREY = '#C9CCD6';
  const CRACK = '#B2B6C3';

  ART.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  ART.hash = (s) => {
    let h = 2166136261;
    for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  /* --- пляма: замкнена крива Катмулла-Рома через нерівне коло --- */
  ART.blobPts = (cx, cy, r, seed, n = 9, irr = 0.18) => {
    const rnd = ART.rng(seed);
    const off = rnd() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const rr = r * (1 - irr + rnd() * irr * 2);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    return pts;
  };
  function segs(pts) {
    const n = pts.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      out.push([
        p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
        p2[0], p2[1]
      ]);
    }
    return out;
  }
  ART.blobD = (cx, cy, r, seed, n, irr) => {
    const pts = ART.blobPts(cx, cy, r, seed, n, irr);
    const f = (v) => v.toFixed(1);
    return 'M' + f(pts[0][0]) + ',' + f(pts[0][1]) +
      segs(pts).map((s) => 'C' + s.map(f).join(',')).join('') + 'Z';
  };
  ART.blobCtx = (ctx, cx, cy, r, seed, n, irr) => {
    const pts = ART.blobPts(cx, cy, r, seed, n, irr);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    segs(pts).forEach((s) => ctx.bezierCurveTo(s[0], s[1], s[2], s[3], s[4], s[5]));
    ctx.closePath();
  };

  /* --- тріщинки на сірому шарі --- */
  function cracksPath(w, h, seed, count) {
    const rnd = ART.rng(seed);
    const lines = [];
    for (let i = 0; i < count; i++) {
      let x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI * 2;
      const pts = [[x, y]];
      const steps = 3 + Math.floor(rnd() * 4);
      for (let k = 0; k < steps; k++) {
        a += (rnd() - 0.5) * 1.4;
        const len = 10 + rnd() * 26;
        x += Math.cos(a) * len; y += Math.sin(a) * len;
        pts.push([x, y]);
        if (rnd() < 0.3) {
          const b = a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6);
          lines.push([[x, y], [x + Math.cos(b) * (8 + rnd() * 14), y + Math.sin(b) * (8 + rnd() * 14)]]);
        }
      }
      lines.push(pts);
    }
    return lines;
  }
  ART.cracksD = (w, h, seed, count) => cracksPath(w, h, seed, count)
    .map((l) => 'M' + l.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')).join('');

  /* --- силует героя (нейтральний, без ознак статі) --- */
  ART.SIL = {
    w: 300, h: 380,
    shapes: '<circle cx="150" cy="94" r="64"/><path d="M128,140h44v70h-44z"/>' +
      '<path d="M28,380C28,262 76,196 150,196C224,196 272,262 272,380Z"/>',
    // місця для плям: y рознесені, щоб підписи не накладались
    slots: [[150, 96], [116, 228], [184, 292], [120, 350], [180, 162], [196, 236], [104, 300], [150, 130]]
  };
  ART.blobR = (size) => 26 + size * 14;

  /** SVG силуету з плямами. paints: [{color, size, seed}] */
  ART.silhouette = (uid, paints) => {
    const S = ART.SIL;
    const blobs = paints.map((p, i) => {
      const [x, y] = S.slots[i % S.slots.length];
      return '<path class="blob" style="--d:' + (i * 0) + 'ms" fill="' + p.color + '" d="' +
        ART.blobD(x, y, ART.blobR(p.size), p.seed, 9, 0.2) + '"/>';
    }).join('');
    return '<svg class="sil" viewBox="0 0 300 380" aria-hidden="true">' +
      '<defs><clipPath id="clip-' + uid + '">' + S.shapes + '</clipPath></defs>' +
      '<g fill="#fff" stroke="#fff" stroke-width="12" stroke-linejoin="round">' + S.shapes + '</g>' +
      '<g fill="' + GREY + '">' + S.shapes + '</g>' +
      '<g clip-path="url(#clip-' + uid + ')">' +
      '<path d="' + ART.cracksD(300, 380, 5, 14) + '" stroke="' + CRACK + '" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      blobs + '</g></svg>';
  };

  /* --- абстрактна картина (розминка) --- */
  ART.drawPainting = (ctx, w, h, colors) => {
    const rnd = ART.rng(20251208);
    ctx.fillStyle = '#FFF6E6';
    ctx.fillRect(0, 0, w, h);
    const pick = (i) => colors[i % colors.length];
    // великі плями
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = pick(i * 5 + 1);
      ART.blobCtx(ctx, rnd() * w, rnd() * h, 50 + rnd() * 90, 100 + i, 10, 0.25);
      ctx.fill();
    }
    // широкі мазки
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = pick(i * 3 + 2);
      ctx.lineWidth = 16 + rnd() * 20;
      ctx.beginPath();
      const x = rnd() * w, y = rnd() * h;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 320, y + (rnd() - 0.5) * 220, x + (rnd() - 0.5) * 420, y + (rnd() - 0.5) * 160);
      ctx.stroke();
    }
    // крапки
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = i % 4 === 0 ? '#FFFFFF' : pick(i * 7);
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 6 + rnd() * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  ART.drawGrey = (ctx, w, h) => {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = GREY;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = CRACK;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    cracksPath(w, h, 77, Math.round((w * h) / 9000)).forEach((l) => {
      ctx.beginPath();
      ctx.moveTo(l[0][0], l[0][1]);
      l.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
      ctx.stroke();
    });
  };

  ART.erase = (ctx, x, y, r, seed) => {
    ctx.globalCompositeOperation = 'destination-out';
    ART.blobCtx(ctx, x, y, r, seed, 10, 0.22);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  };
  ART.eraseAnimated = (ctx, x, y, r, seed, ms = 700, delay = 0) => {
    const t0 = performance.now() + delay;
    const tick = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / ms));
      const e = 1 - Math.pow(1 - t, 3);
      if (t > 0) ART.erase(ctx, x, y, Math.max(1, r * e), seed);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /* --- місця плям на картині розминки (сітка 5×4 у розкиданому порядку, потім проміжки, потім вільно) --- */
  ART.warmSpot = (slot, w, h) => {
    const cols = 5, rows = 4;
    const cw = w / cols, chh = h / rows;
    const rnd = ART.rng(900 + slot);
    const order = [7, 13, 1, 18, 10, 4, 16, 2, 11, 19, 5, 8, 14, 0, 17, 9, 3, 12, 6, 15];
    if (slot < 20) {
      const k = order[slot];
      const c = k % cols, r = Math.floor(k / cols);
      return { x: (c + 0.5) * cw + (rnd() - 0.5) * cw * 0.25, y: (r + 0.5) * chh + (rnd() - 0.5) * chh * 0.2, r: 74 };
    }
    if (slot < 32) {
      const k = slot - 20; // 4×3 проміжки між клітинками
      const c = (k * 5) % 4, r = Math.floor(k / 4);
      return { x: (c + 1) * cw, y: (r + 1) * chh, r: 64 };
    }
    return { x: 40 + rnd() * (w - 80), y: 30 + rnd() * (h - 60), r: 56 };
  };

  /* --- банка з шарами --- */
  ART.jar = (layers) => {
    // layers: [{color, size}] знизу вгору
    const bottom = 372, top = 92, cap = bottom - top;
    let total = layers.reduce((s, l) => s + l.size * 34, 0);
    const k = total > cap ? cap / total : 1;
    const bands = [];
    let y = bottom;
    layers.forEach((l) => {
      const hgt = l.size * 34 * k;
      bands.push({ color: l.color, y0: y, y1: y - hgt });
      y -= hgt;
    });
    const fillTop = y;
    let stops = '';
    const pct = (v) => (((bottom - v) / cap) * 100).toFixed(2) + '%';
    bands.forEach((b) => {
      const blend = Math.min(9, (b.y0 - b.y1) / 3);
      stops += '<stop offset="' + pct(b.y0 - blend) + '" stop-color="' + b.color + '"/>';
      stops += '<stop offset="' + pct(b.y1 + blend) + '" stop-color="' + b.color + '"/>';
    });
    // хвиляста поверхня
    let wave = '';
    if (bands.length) {
      wave = 'M40,' + bottom + 'L40,' + fillTop.toFixed(1);
      for (let x = 40; x <= 260; x += 20) {
        const yy = (x / 20) % 2 ? fillTop - 5 : fillTop + 5;
        wave += 'Q' + (x + 10) + ',' + yy.toFixed(1) + ' ' + (x + 20) + ',' + fillTop.toFixed(1);
      }
      wave += 'L260,' + bottom + 'Z';
    }
    const svg = '<svg class="jar-svg" viewBox="0 0 300 400" aria-hidden="true">' +
      '<defs><linearGradient id="jarg" gradientUnits="userSpaceOnUse" x1="0" y1="' + bottom + '" x2="0" y2="' + top + '">' + stops + '</linearGradient>' +
      '<clipPath id="jarclip"><rect x="34" y="70" width="232" height="310" rx="40"/></clipPath></defs>' +
      '<rect x="78" y="22" width="144" height="34" rx="10" fill="#14161F"/>' +
      '<rect x="66" y="50" width="168" height="22" rx="8" fill="#FFFFFF" stroke="#14161F" stroke-width="4"/>' +
      '<rect x="30" y="66" width="240" height="318" rx="44" fill="#FFFFFF" stroke="#14161F" stroke-width="5"/>' +
      '<g clip-path="url(#jarclip)">' + (bands.length ? '<path d="' + wave + '" fill="url(#jarg)"/>' : '') + '</g>' +
      '<path d="M58,110 L58,250" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="12" stroke-linecap="round"/>' +
      '<path d="M58,280 L58,300" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="12" stroke-linecap="round"/>' +
      '</svg>';
    return { svg, bands };
  };
})();
