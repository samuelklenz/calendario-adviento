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
    const sOff = front ? [add(P.S, perp, 12), add(P.S, perp, -12)] : [P.S, P.S];
    const hOff = front ? [add(P.H, perp, 9), add(P.H, perp, -9)] : [P.H, P.H];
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

  // ---------- cuerpo con volumen ----------
  const K = {
    skin: '#eab792', skin2: '#bf8a67', top: 'var(--acc,#ff7a1a)', top2: 'color-mix(in srgb,var(--acc,#ff7a1a) 62%,#000)',
    leg: '#3a2f5e', leg2: '#271f42', shoe: '#f4f6fa', shoe2: '#a9b1c2', sole: '#ff7aa8', hair: '#4a2c1a', hair2: '#3a2214', musc: '#ff2d3d', lip: '#c2575f'
  };
  const f1 = v => v.toFixed(1);
  const nrmz = v => { const d = Math.hypot(v[0], v[1]) || 1; return [v[0] / d, v[1] / d]; };
  // forma de "cápsula" entre dos puntos con grosores distintos (muslo, brazo...)
  function cap(A, B, rA, rB, fill, extra = '') {
    const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 0.001;
    const n = [-dy / d, dx / d];
    const a1 = add(A, n, rA), b1 = add(B, n, rB), b2 = add(B, n, -rB), a2 = add(A, n, -rA);
    return `<path d="M${f1(a1[0])} ${f1(a1[1])}L${f1(b1[0])} ${f1(b1[1])}A${rB} ${rB} 0 0 0 ${f1(b2[0])} ${f1(b2[1])}L${f1(a2[0])} ${f1(a2[1])}A${rA} ${rA} 0 0 0 ${f1(a1[0])} ${f1(a1[1])}Z" fill="${fill}" ${extra}/>`;
  }
  const ell = (c, rx, ry, ang, fill, extra = '') => `<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${rx}" ry="${ry}" transform="rotate(${f1(ang)} ${f1(c[0])} ${f1(c[1])})" fill="${fill}" ${extra}/>`;

  // pierna con mallas largas y zapatilla
  function leg(L, far, fd, hl) {
    const lg = far ? K.leg2 : K.leg;
    const fdv = dir(fd), toe = add(L.c, fdv, 9.5), heel = add(L.c, fdv, -2.5);
    let nrm = [-fdv[1], fdv[0]]; if (nrm[1] < 0) nrm = [-nrm[0], -nrm[1]];
    let o = cap(L.b, L.c, 4.7, 3.1, lg) + cap(L.a, L.b, 8, 5, lg);
    o += circ(add(L.c, nrmz([L.b[0] - L.c[0], L.b[1] - L.c[1]]), 2.5), 2.6, far ? K.skin2 : K.skin);
    if (hl && hl.thigh) o += cap(L.a, L.b, 7.8, 5, K.musc, 'class="mus"');
    if (hl && hl.shin) o += cap(L.b, L.c, 4.6, 3.1, K.musc, 'class="mus"');
    o += cap(heel, toe, 3.5, 2.9, far ? K.shoe2 : K.shoe);
    o += cap(add(heel, nrm, 2.5), add(toe, nrm, 2.1), 1.1, 0.9, K.sole);
    return o;
  }
  // brazo al aire (top de tirantes)
  function arm(A, far, hl) {
    const sk = far ? K.skin2 : K.skin;
    let o = cap(A.b, A.c, 3.3, 2.5, sk) + cap(A.a, A.b, 4.6, 3.4, sk);
    if (hl && hl.upper) o += cap(A.a, A.b, 4.6, 3.4, K.musc, 'class="mus"');
    o += circ(A.c, 3, sk);
    return o;
  }
  // cabeza con coleta que cuelga hacia atrás
  function head(P, fwdAng, front, up) {
    const c = P.Hd, chico = window.Muneco && Muneco.sexo === 'h';
    let o = cap(P.S, lerpP(P.S, c, 0.55), 3, 2.8, K.skin);
    if (front && up > 0) {
      // inclinada hacia delante: se ve la coronilla y un poco de la cara
      o += circ(c, 9, K.hair);
      o += ell([c[0], c[1] + 4.5], 6.2, 4.2, 0, K.skin);
      o += circ([c[0] - 2.6, c[1] + 3.6], 0.95, '#2a2a2a') + circ([c[0] + 2.6, c[1] + 3.6], 0.95, '#2a2a2a');
      if (!chico) o += cap([c[0], c[1] - 8], [c[0], c[1] - 15], 3, 1.6, K.hair2) + circ([c[0], c[1] - 8.5], 2, K.top);
    } else if (front) {
      if (!chico) o += cap(add(c, [-7, -2]), add(c, [-8.5, 11]), 3.2, 2.2, K.hair2) + cap(add(c, [7, -2]), add(c, [8.5, 11]), 3.2, 2.2, K.hair2);
      o += circ(c, 9, K.skin);
      o += `<path d="M${f1(c[0] - 9.4)} ${f1(c[1] + 1)}A9.4 9.4 0 0 1 ${f1(c[0] + 9.4)} ${f1(c[1] + 1)}Q${f1(c[0] + 3)} ${f1(c[1] - 6)} ${f1(c[0])} ${f1(c[1] - 4)}Q${f1(c[0] - 3)} ${f1(c[1] - 6)} ${f1(c[0] - 9.4)} ${f1(c[1] + 1)}Z" fill="${K.hair}"/>`;
      o += circ([c[0] - 3.1, c[1] + 1.2], 1.05, '#2a2a2a') + circ([c[0] + 3.1, c[1] + 1.2], 1.05, '#2a2a2a');
      o += ell([c[0], c[1] + 5], 1.8, 0.8, 0, chico ? K.skin2 : K.lip);
    } else {
      const back = dir(fwdAng + 180), upv = dir(up);
      const anchor = add(add(c, back, 7), upv, 3.5);
      const pdir = nrmz(add([back[0] * 0.55, back[1] * 0.55], [0, 1], 0.9));
      const end = add(anchor, pdir, 16);
      if (!chico) o += cap(anchor, lerpP(anchor, end, 0.5), 3.6, 3.1, K.hair2) + cap(lerpP(anchor, end, 0.5), end, 3.1, 1.4, K.hair2);
      o += circ(c, 9, K.skin);
      const a0 = rad(up - 120), a1 = rad(up + 60), r = 9.6;
      const p0 = add(c, [Math.cos(a0), Math.sin(a0)], r), p1 = add(c, [Math.cos(a1), Math.sin(a1)], r);
      const inner = add(c, dir(up), 2);
      o += `<path d="M${f1(p0[0])} ${f1(p0[1])}A${r} ${r} 0 0 1 ${f1(p1[0])} ${f1(p1[1])}Q${f1(inner[0])} ${f1(inner[1])} ${f1(p0[0])} ${f1(p0[1])}Z" fill="${K.hair}"/>`;
      if (!chico) o += circ(anchor, 2.1, K.top);
      const eye = add(add(c, dir(fwdAng), 4.4), upv, 1.4);
      o += circ(eye, 1.05, '#2a2a2a') + ln(add(eye, upv, 1.2), add(add(eye, upv, 2), dir(fwdAng), 1.6), 0.7, '#2a2a2a');
      o += circ(add(add(c, dir(fwdAng), 7.6), upv, -4.2), 1, chico ? K.skin2 : K.lip);
    }
    return o;
  }
  // zonas a marcar en rojo según el músculo que trabaja
  const MUSC = {
    cuad: ['thigh'], cuadU: ['thigh', 'glute'], cuadA: ['thigh'], hinge: ['thigh', 'glute'], glute: ['glute'], femA: ['thigh'], gem: ['shin'],
    pecho: ['chest', 'upper'], pechoI: ['chest', 'shoulder'], pechoA: ['chest'], espV: ['back', 'upper'], espR: ['back'],
    hombro: ['shoulder', 'upper'], lateral: ['shoulder'], post: ['shoulder', 'back'], bic: ['upper'], tri: ['upper'], core: ['abs'], cardio: []
  };

  function drawBody(P, p, opts = {}) {
    const front = P.v === 'f';
    const hl = {}; (opts.musc || []).forEach(k => { hl[k] = true; });
    const fwdAng = p.t + 90;
    const fwd = dir(fwdAng), up = dir(p.t);
    const tl = Math.hypot(P.S[0] - P.H[0], P.S[1] - P.H[1]) || 1;
    const at = f => lerpP(P.H, P.S, f);
    const chico = Muneco.sexo === 'h';
    let o = '';
    if (!front) {
      o += leg(P.legs[1], true, P.fd[1], null);
      o += arm(P.arms[1], true, null);
      // tronco: cadera ancha, cintura estrecha, hombros finos
      const W = at(0.42);
      o += cap(P.H, W, 8.6, 6.4, K.skin) + cap(W, P.S, 6.4, 7.2, K.skin);
      // top deportivo
      if (chico) o += cap(at(0.1), P.S, 8, 7.8, K.top);
      else { o += cap(at(0.58), P.S, 6.8, 7.4, K.top); o += ell(add(at(0.72), fwd, 3.2), 5.4, 5, p.t + 90, K.top); }
      if (hl.chest) o += ell(add(at(0.72), fwd, 3.6), 4.8, 4.4, p.t + 90, K.musc, 'class="mus"');
      if (hl.back) o += ell(add(at(0.66), fwd, -3.5), 8, 3.4, p.t, K.musc, 'class="mus"');
      if (hl.abs) o += ell(add(at(0.33), fwd, 3.6), 6, 3.2, p.t, K.musc, 'class="mus"');
      // mallas de tiro alto y glúteo
      o += cap(add(P.H, up, -3), add(P.H, up, 8), 9, 7.4, K.leg);
      o += circ(add(add(P.H, fwd, -4), up, -1), 6.6, K.leg);
      if (hl.glute) o += circ(add(add(P.H, fwd, -4), up, -1), 6.4, K.musc, 'class="mus"');
      o += head(P, fwdAng + ((p.hd != null ? p.hd : p.t) - p.t), false, p.hd != null ? p.hd : p.t);
      o += leg(P.legs[0], false, P.fd[0], hl);
      if (hl.shoulder) o += circ(P.S, 5.6, K.musc, 'class="mus"');
      o += arm(P.arms[0], false, hl);
      if (hl.shoulder) o += circ(P.S, 4.8, K.musc, 'class="mus" opacity=".55"');
    } else {
      const [s0, s1] = P.Sh, [h0, h1] = P.Hp;
      const mid = at(0.45), wx = 8;
      o += leg(P.legs[0], false, P.fd[0], hl) + leg(P.legs[1], false, P.fd[1], hl);
      // silueta en reloj de arena: hombros, cintura, cadera
      o += `<path d="M${f1(s0[0] + 2)} ${f1(s0[1] - 2)}L${f1(s1[0] - 2)} ${f1(s1[1] - 2)}Q${f1(mid[0] + wx + 3)} ${f1(mid[1] - 8)} ${f1(mid[0] + wx)} ${f1(mid[1])}Q${f1(h1[0] + 6)} ${f1(h1[1] - 4)} ${f1(h1[0] + 5)} ${f1(h1[1] + 2)}L${f1(h0[0] - 5)} ${f1(h0[1] + 2)}Q${f1(h0[0] - 6)} ${f1(h0[1] - 4)} ${f1(mid[0] - wx)} ${f1(mid[1])}Q${f1(mid[0] - wx - 3)} ${f1(mid[1] - 8)} ${f1(s0[0] + 2)} ${f1(s0[1] - 2)}Z" fill="${K.skin}" stroke="${K.skin}" stroke-width="5" stroke-linejoin="round"/>`;
      const tb = at(chico ? 0.12 : 0.6);
      o += `<path d="M${f1(s0[0] + 3)} ${f1(s0[1])}L${f1(s1[0] - 3)} ${f1(s1[1])}L${f1(tb[0] + wx + 1)} ${f1(tb[1])}L${f1(tb[0] - wx - 1)} ${f1(tb[1])}Z" fill="${K.top}" stroke="${K.top}" stroke-width="4" stroke-linejoin="round"/>`;
      if (hl.chest) o += ell(add(at(0.74), [-5, 0]), 4.5, 3.6, 0, K.musc, 'class="mus"') + ell(add(at(0.74), [5, 0]), 4.5, 3.6, 0, K.musc, 'class="mus"');
      if (hl.abs || hl.back) o += ell(at(0.35), 5, 7, 0, K.musc, 'class="mus"');
      o += `<path d="M${f1(h0[0] - 5)} ${f1(h0[1] - 6)}L${f1(h1[0] + 5)} ${f1(h1[1] - 6)}L${f1(h1[0] + 6)} ${f1(h1[1] + 9)}L${f1(h0[0] - 6)} ${f1(h0[1] + 9)}Z" fill="${K.leg}" stroke="${K.leg}" stroke-width="3" stroke-linejoin="round"/>`;
      o += head(P, fwdAng, true, p.t);
      if (hl.shoulder) o += circ(s0, 5.6, K.musc, 'class="mus"') + circ(s1, 5.6, K.musc, 'class="mus"');
      o += arm(P.arms[0], false, hl) + arm(P.arms[1], false, hl);
    }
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
      const big = (an.props || []).some(it => it.k === 'bb') ? 15 : (an.props || []).some(it => ['kb', 'bag', 'db', 'bottle'].includes(it.k)) ? 12 : 9;
      P.legs.forEach(l => { pt(...l.b, 7); pt(...l.c, 10); });
      P.arms.forEach(l => { pt(...l.b, 6); pt(...l.c, big); });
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
    const X0 = vb[0] - 5, X1 = vb[0] + vb[2] + 5;
    const floor = an.nofloor ? '' : `<rect x="${f1(X0)}" y="${FLOOR + 3}" width="${f1(X1 - X0)}" height="${f1(vb[1] + vb[3] - FLOOR)}" fill="#171b24"/>` + ln([X0, FLOOR + 3], [X1, FLOOR + 3], 1.5, '#2f3647');
    const shadow = an.nofloor ? '' : ell([P.H[0] + 6, FLOOR + 4], Math.max(18, Math.min(40, Math.abs(P.legs[0].c[0] - P.arms[0].c[0]) / 2 + 16)), 3.2, 0, '#000', 'opacity=".35"');
    const props = an.props || [];
    let ghost = '';
    if (opts.ghost && an.k.length >= 2) {
      // en gris, el otro extremo del movimiento (el que está más lejos de la postura actual)
      const cands = [an.k[0], an.k[an.k.length === 2 ? 1 : Math.floor(an.k.length / 2)]];
      const sc = cands.map(k => { const g = solve(k); return Math.hypot(g.arms[0].c[0] - P.arms[0].c[0], g.arms[0].c[1] - P.arms[0].c[1]) + Math.hypot(g.legs[0].c[0] - P.legs[0].c[0], g.legs[0].c[1] - P.legs[0].c[1]) + Math.hypot(g.Hd[0] - P.Hd[0], g.Hd[1] - P.Hd[1]); });
      const k = sc[0] > sc[1] ? cands[0] : cands[1];
      if (Math.max(...sc) > 12) ghost = `<g opacity=".22" style="filter:grayscale(1) brightness(1.4)">${drawBody(solve(k), k, {})}</g>`;
    }
    return `<svg viewBox="${vb.map(v => f1(v)).join(' ')}" xmlns="http://www.w3.org/2000/svg" class="${opts.cls || ''}" role="img" aria-label="${opts.label || ''}">${floor}${shadow}${drawProps(props, P, 'back')}${ghost}${opts.trace ? trace(an) : ''}${drawBody(P, p, opts)}${drawProps(props, P, 'front')}</svg>`;
  }

  // recorrido: la parte del cuerpo que más se mueve, como línea de puntos
  function trace(an) {
    if (an._tr !== undefined) return an._tr;
    const N = 32, pick = P => [P.arms[0].c, P.legs[0].c, P.Hd, P.H, P.legs[0].b];
    const pts = [];
    for (let i = 0; i <= N; i++) pts.push(pick(solve(frame(an, i / N))));
    let best = -1, len = 0;
    for (let j = 0; j < 5; j++) {
      let L2 = 0; for (let i = 1; i <= N; i++) L2 += Math.hypot(pts[i][j][0] - pts[i - 1][j][0], pts[i][j][1] - pts[i - 1][j][1]);
      if (L2 > len) { len = L2; best = j; }
    }
    if (len < 20) return (an._tr = '');
    const d = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[best][0]) + ' ' + f1(p[best][1])).join('');
    return (an._tr = `<path d="${d}" fill="none" stroke="var(--acc,#ff7a1a)" stroke-width="1.6" stroke-dasharray="1.5 3.5" stroke-linecap="round" opacity=".75"/>`);
  }

  window.MUSC = MUSC;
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

  window.Muneco = { svg, play, stopAll, frame, solve, fit, sexo: 'm' };
})();
