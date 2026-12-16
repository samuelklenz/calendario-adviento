// Mi Entreno — muñeco animado que muestra cómo se hace cada ejercicio
// Vista lateral (mirando a la derecha) o frontal. Cada animación es una lista de posturas.
(function () {
  const L = { tr: 42, th: 32, sh: 32, ua: 24, fa: 22 }; // torso, muslo, pierna, brazo, antebrazo
  const FLOOR = 150;
  const rad = d => d * Math.PI / 180;
  const dir = d => [Math.cos(rad(d)), Math.sin(rad(d))];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpP = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

  // dos segmentos que llegan a un punto (rodilla / codo), doblando hacia "pref"
  function ik(S, T, l1, l2, pref) {
    let dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy);
    const max = l1 + l2 - 0.01, min = Math.abs(l1 - l2) + 0.01;
    if (d > max) { T = add(S, [dx / d, dy / d], max); d = max; }
    if (d < min) d = min;
    const base = Math.atan2(dy, dx);
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const j1 = add(S, [Math.cos(base + a), Math.sin(base + a)], l1);
    const j2 = add(S, [Math.cos(base - a), Math.sin(base - a)], l1);
    const p = pref || [1, 0];
    const mid = lerpP(S, T, 0.5);
    const s1 = (j1[0] - mid[0]) * p[0] + (j1[1] - mid[1]) * p[1];
    const s2 = (j2[0] - mid[0]) * p[0] + (j2[1] - mid[1]) * p[1];
    return { j: s1 >= s2 ? j1 : j2, end: T };
  }

  // un objetivo puede ser [x,y] absoluto, {s:[dx,dy]} relativo al hombro o {h:[dx,dy]} relativo a la cadera
  function resolve(tg, P) {
    if (Array.isArray(tg)) return tg;
    if (tg.s) return add(P.S, tg.s);
    if (tg.h) return add(P.H, tg.h);
    return P.S;
  }
  function lerpT(a, b, t) {
    if (Array.isArray(a) && Array.isArray(b)) return lerpP(a, b, t);
    if (a.s && b.s) return { s: lerpP(a.s, b.s, t) };
    if (a.h && b.h) return { h: lerpP(a.h, b.h, t) };
    return null; // tipos distintos: se mezclan ya resueltos
  }
  function two(v) { // devuelve [v0,v1]
    if (v == null) return [null, null];
    if (Array.isArray(v) && v.length === 2 && (Array.isArray(v[0]) || (v[0] && typeof v[0] === 'object')) && (Array.isArray(v[1]) || (v[1] && typeof v[1] === 'object'))) return [v[0], v[1]];
    return [v, v];
  }

  const fd2 = v => Array.isArray(v) ? v : [v, v];
  // calcula todas las articulaciones de una postura
  function solve(p) {
    const P = { v: p.v || 's' };
    P.H = p.h;
    const tl = p.tl || L.tr;
    P.S = add(p.h, dir(p.t), tl);
    P.Hd = add(P.S, dir(p.hd != null ? p.hd : p.t), 13 * (p.tl ? Math.max(0.7, p.tl / L.tr) : 1));
    const front = P.v === 'f';
    const perp = [-Math.sin(rad(p.t)), Math.cos(rad(p.t))]; // perpendicular al torso
    // en vista frontal: miembro 0 = izquierda de la pantalla, 1 = derecha
    const sOff = front ? [add(P.S, perp, 14), add(P.S, perp, -14)] : [P.S, P.S];
    const hOff = front ? [add(P.H, perp, 8), add(P.H, perp, -8)] : [P.H, P.H];
    if (front && perp[0] > 0) { sOff.reverse(); hOff.reverse(); }
    P.Sh = sOff; P.Hp = hOff;
    const fs = two(p.f), as = two(p.a), kp = two(p.kp), ep = two(p.ep);
    P.legs = [0, 1].map(i => {
      const T = resolve(fs[i], P);
      const pref = kp[i] || (front ? [i ? 1 : -1, -0.2] : [1, 0]);
      const r = ik(hOff[i], T, L.th, L.sh, pref);
      return { a: hOff[i], b: r.j, c: r.end };
    });
    P.arms = [0, 1].map(i => {
      const T = resolve(as[i], P);
      const pref = ep[i] || (front ? [i ? 1 : -1, 0.6] : [-0.3, 1]);
      const r = ik(sOff[i], T, L.ua, L.fa, pref);
      return { a: sOff[i], b: r.j, c: r.end };
    });
    P.fd = fd2(p.fd != null ? p.fd : (front ? 90 : 0));
    return P;
  }

  function blend(a, b, t) {
    const o = { v: a.v || 's' };
    o.h = lerpP(a.h, b.h, t);
    let dt = b.t - a.t; if (dt > 180) dt -= 360; if (dt < -180) dt += 360;
    o.t = a.t + dt * t;
    if (a.hd != null || b.hd != null) o.hd = lerp(a.hd != null ? a.hd : a.t, b.hd != null ? b.hd : b.t, t);
    if (a.tl || b.tl) o.tl = lerp(a.tl || L.tr, b.tl || L.tr, t);
    const sa = solve(a), sb = solve(b);
    const mix = (key, A, B) => {
      const x = two(A), y = two(B);
      return [0, 1].map(i => {
        const m = lerpT(x[i], y[i], t);
        if (m) return m;
        const ra = key === 'f' ? sa.legs[i].c : sa.arms[i].c;
        const rb = key === 'f' ? sb.legs[i].c : sb.arms[i].c;
        return lerpP(ra, rb, t);
      });
    };
    o.f = mix('f', a.f, b.f);
    o.a = mix('a', a.a, b.a);
    o.kp = t < 0.5 ? (a.kp || b.kp) : (b.kp || a.kp);
    o.ep = t < 0.5 ? (a.ep || b.ep) : (b.ep || a.ep);
    const fa = fd2(a.fd != null ? a.fd : (o.v === 'f' ? 90 : 0)), fb = fd2(b.fd != null ? b.fd : (o.v === 'f' ? 90 : 0));
    o.fd = [lerp(fa[0], fb[0], t), lerp(fa[1], fb[1], t)];
    return o;
  }

  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  // ---------- dibujo ----------
  const C = { body: '#f2f4f8', far: '#8a93a6', eq: '#5b6478', eq2: '#3a4152', acc: 'var(--acc,#ff7a1a)', cab: '#9aa4b8' };
  const ln = (a, b, w, c, extra = '') => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;
  const circ = (p, r, fill, extra = '') => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r}" fill="${fill}" ${extra}/>`;

  function pointOf(ref, P) {
    if (Array.isArray(ref)) return ref;
    const [k, off] = typeof ref === 'string' ? [ref, [0, 0]] : [ref.at, ref.o || [0, 0]];
    let b = P.S;
    if (k === 'a0') b = P.arms[0].c; else if (k === 'a1') b = P.arms[1].c;
    else if (k === 'f0') b = P.legs[0].c; else if (k === 'f1') b = P.legs[1].c;
    else if (k === 'k0') b = P.legs[0].b; else if (k === 'k1') b = P.legs[1].b;
    else if (k === 'h') b = P.H; else if (k === 's') b = P.S; else if (k === 'hd') b = P.Hd;
    else if (k === 'am') b = lerpP(P.arms[0].c, P.arms[1].c, 0.5);
    return add(b, off);
  }

  function drawProps(list, P, layer) {
    let o = '';
    for (const it of list || []) {
      if ((it.z || 'back') !== layer) continue;
      const c = it.c || C.eq;
      switch (it.k) {
        case 'rect': o += `<rect x="${it.r[0]}" y="${it.r[1]}" width="${it.r[2]}" height="${it.r[3]}" rx="${it.rx != null ? it.rx : 2}" fill="${c}" ${it.rot ? `transform="rotate(${it.rot} ${it.r[0]} ${it.r[1]})"` : ''}/>`; break;
        case 'line': { const p = it.l; for (let i = 0; i + 3 < p.length; i += 2) o += ln([p[i], p[i + 1]], [p[i + 2], p[i + 3]], it.w || 4, c); break; }
        case 'circle': o += circ(it.p, it.r, it.fill || 'none', `stroke="${c}" stroke-width="${it.w || 3}"`); break;
        case 'bb': { const p = pointOf(it.at, P); o += ln(add(p, [-16, 0]), add(p, [16, 0]), 3, C.cab) + circ(p, 12, C.eq2, `stroke="${C.eq}" stroke-width="3"`) + circ(p, 3, C.cab); break; }
        case 'db': { const p = pointOf(it.at, P); o += `<rect x="${(p[0] - 8).toFixed(1)}" y="${(p[1] - 4).toFixed(1)}" width="16" height="8" rx="3" fill="${C.eq}"/>` + circ(p, 2.5, C.cab); break; }
        case 'kb': { const p = pointOf(it.at, P); o += circ(add(p, [0, 8]), 7, C.eq) + `<path d="M${(p[0] - 4).toFixed(1)} ${(p[1] + 3).toFixed(1)} Q${p[0].toFixed(1)} ${(p[1] - 5).toFixed(1)} ${(p[0] + 4).toFixed(1)} ${(p[1] + 3).toFixed(1)}" stroke="${C.eq}" stroke-width="2.5" fill="none"/>`; break; }
        case 'bag': { const p = pointOf(it.at, P); o += `<rect x="${(p[0] - 8).toFixed(1)}" y="${(p[1] - 3).toFixed(1)}" width="16" height="18" rx="5" fill="#3f7d5a"/><rect x="${(p[0] - 5).toFixed(1)}" y="${(p[1] + 6).toFixed(1)}" width="10" height="6" rx="2" fill="#2f5f44"/>`; break; }
        case 'bottle': { const p = pointOf(it.at, P); o += `<rect x="${(p[0] - 3).toFixed(1)}" y="${(p[1] - 7).toFixed(1)}" width="6" height="14" rx="2" fill="#4aa3d8"/>`; break; }
        case 'cable': { const a = pointOf(it.from, P), b = pointOf(it.to, P); o += ln(a, b, it.w || 1.6, it.c || C.cab, it.band ? 'stroke-dasharray="0"' : '') + (it.band ? '' : circ(a, 3, C.eq)); break; }
        case 'band': { const a = pointOf(it.from, P), b = pointOf(it.to, P); o += ln(a, b, 3, '#e5484d'); break; }
        case 'pad': { const p = pointOf(it.at, P); o += circ(p, it.r || 5, C.eq); break; }
        case 'plat': { const p = pointOf(it.at, P); const d = dir(it.ang || -45); o += ln(add(p, d, -15), add(p, d, 15), 5, C.eq); break; }
        case 'rope': { const a = P.arms[0].c, top = it.up; const y = top ? P.Hd[1] - 22 : FLOOR + 2; o += `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${(P.H[0] - 34).toFixed(1)} ${y} ${P.H[0].toFixed(1)} ${y} Q${(P.H[0] + 34).toFixed(1)} ${y} ${a[0].toFixed(1)} ${a[1].toFixed(1)}" stroke="#e5484d" stroke-width="2" fill="none"/>`; break; }
        case 'wheel': { const p = pointOf(it.at, P); o += circ(p, it.r || 8, 'none', `stroke="${C.eq}" stroke-width="4"`) + circ(p, 2, C.cab); break; }
        case 'towel': { const p = pointOf(it.at, P); o += `<rect x="${(p[0] - 10).toFixed(1)}" y="${(p[1] + 2).toFixed(1)}" width="20" height="4" rx="2" fill="#d9c46b"/>`; break; }
      }
    }
    return o;
  }

  function drawBody(P, p) {
    const W = 6.5, front = P.v === 'f';
    let o = '';
    const foot = (leg, d, col, w) => ln(leg.c, add(leg.c, dir(d), 8), w - 1, col);
    const limb = (s, col, w) => ln(s.a, s.b, w, col) + ln(s.b, s.c, w, col);
    if (!front) { // miembros del fondo
      o += limb(P.legs[1], C.far, W) + foot(P.legs[1], P.fd[1], C.far, W);
      o += limb(P.arms[1], C.far, W - 1);
    }
    o += ln(P.H, P.S, W + 2.5, C.body);
    if (front) o += ln(P.Sh[0], P.Sh[1], W + 1, C.body) + ln(P.Hp[0], P.Hp[1], W + 1, C.body);
    o += limb(P.legs[0], C.body, W) + foot(P.legs[0], P.fd[0], C.body, W);
    if (front) o += limb(P.legs[1], C.body, W) + foot(P.legs[1], P.fd[1], C.body, W);
    o += circ(P.Hd, 9, C.body);
    o += limb(P.arms[0], C.body, W - 1);
    if (front) o += limb(P.arms[1], C.body, W - 1);
    return o;
  }

  function frame(an, t) {
    const ks = an.k, n = ks.length;
    if (n === 1) return ks[0];
    const seg = an.loop ? n : n - 1;
    // ida y vuelta para 2 posturas: A → B → A
    const order = n === 2 && !an.loop ? [0, 1, 0] : (an.loop ? [...ks.keys(), 0] : [...ks.keys(), ...[...ks.keys()].reverse().slice(1)]);
    const steps = order.length - 1;
    const hold = an.hold != null ? an.hold : 0.22;
    const per = 1 / steps;
    const i = Math.max(0, Math.min(steps - 1, Math.floor(t / per)));
    let f = (t - i * per) / per;
    f = f < hold ? 0 : (f - hold) / (1 - hold);
    return blend(ks[order[i]], ks[order[i + 1]], ease(Math.min(1, f)));
  }

  // encuadre automático: busca el espacio que ocupan el muñeco y los aparatos en toda la animación
  function fit(an, aspect) {
    const ck = '_vb' + aspect;
    if (an[ck]) return an[ck];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const pt = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
    for (let i = 0; i <= 20; i++) {
      const P = solve(frame(an, i / 20));
      pt(...P.Hd, 10); pt(...P.H); pt(...P.S);
      [...P.legs, ...P.arms].forEach(l => { pt(...l.b, 4); pt(...l.c, 9); });
    }
    for (const it of an.props || []) {
      if (it.k === 'rect') { pt(it.r[0], it.r[1]); pt(it.r[0] + it.r[2], it.r[1] + it.r[3]); }
      else if (it.k === 'line') for (let i = 0; i + 1 < it.l.length; i += 2) pt(it.l[i], it.l[i + 1]);
      else if (it.k === 'circle') pt(...it.p, it.r);
    }
    if (!an.nofloor) pt(x0, FLOOR + 5);
    x0 -= 10; x1 += 10; y0 -= 10; y1 += 4;
    let w = x1 - x0, h = y1 - y0;
    if (w / h < aspect) { const nw = h * aspect; x0 -= (nw - w) / 2; w = nw; }
    else { const nh = w / aspect; y0 -= (nh - h) * 0.6; h = nh; }
    return (an[ck] = [x0, y0, w, h]);
  }

  function svg(an, t, opts = {}) {
    const p = frame(an, t);
    const P = solve(p);
    const vb = opts.aspect ? fit(an, opts.aspect) : [0, -14, 200, 172];
    const floor = an.nofloor ? '' : ln([vb[0] - 5, FLOOR + 3], [vb[0] + vb[2] + 5, FLOOR + 3], 2, '#2c3242');
    const props = an.props || [];
    return `<svg viewBox="${vb.map(v => v.toFixed(1)).join(' ')}" xmlns="http://www.w3.org/2000/svg" class="${opts.cls || ''}" role="img" aria-label="${opts.label || ''}">${floor}${drawProps(props, P, 'back')}${drawBody(P, p)}${drawProps(props, P, 'front')}</svg>`;
  }

  // ---------- reproductor ----------
  const players = new Set();
  let raf = 0;
  function tick(now) {
    for (const pl of players) {
      if (!pl.el.isConnected) { players.delete(pl); continue; }
      if (pl.paused) continue;
      const dur = (pl.an.dur || (pl.an.k.length === 2 ? 2.8 : pl.an.k.length * 1.1)) * 1000 / pl.speed;
      const t = (((now - pl.t0) % dur) + dur) % dur / dur;
      pl.el.innerHTML = svg(pl.an, t, pl.opts);
    }
    raf = players.size ? requestAnimationFrame(tick) : 0;
  }
  function play(el, an, opts = {}) {
    const pl = { el, an, opts, t0: performance.now(), speed: 1, paused: false };
    players.add(pl);
    if (!raf) raf = requestAnimationFrame(tick);
    return pl;
  }
  function stopAll() { players.clear(); }

  window.Muneco = { svg, play, stopAll, frame, solve, fit };
})();
