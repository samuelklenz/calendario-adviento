// Mapa del cuerpo (delante y detrás) con los músculos que trabaja cada ejercicio
(function () {
  const ES = { chest: 'Pecho', shoulders: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', forearms: 'Antebrazos', abdominals: 'Abdomen',
    quadriceps: 'Cuádriceps', hamstrings: 'Femorales', glutes: 'Glúteos', calves: 'Gemelos', lats: 'Dorsales', 'middle back': 'Espalda media',
    'lower back': 'Lumbares', traps: 'Trapecios', adductors: 'Aductores', abductors: 'Abductores', neck: 'Cuello' };
  const e = (cx, cy, rx, ry, k, rot = 0) => ({ t: 'e', cx, cy, rx, ry, k, rot });
  const p = (d, k) => ({ t: 'p', d, k });
  // figura de frente centrada en x=55 y de espaldas en x=165 (viewBox 220 x 200)
  function zonas(cx, back) {
    const m = s => cx + s; // espejo
    const Z = [];
    const both = (f) => { Z.push(f(-1)); Z.push(f(1)); };
    if (!back) {
      both(s => e(m(s * 17), 44, 8, 6.5, 'shoulders', s * 20));
      Z.push(p(`M${cx - 6} 33 L${cx - 13} 38 L${cx - 6} 39Z M${cx + 6} 33 L${cx + 13} 38 L${cx + 6} 39Z`, 'traps'));
      both(s => e(m(s * 7.5), 50, 8.5, 6.5, 'chest'));
      both(s => e(m(s * 23), 61, 4.6, 9, 'biceps', s * -8));
      both(s => e(m(s * 27), 82, 4, 10, 'forearms', s * -10));
      Z.push(p(`M${cx - 7} 59 h14 v29 q-7 5 -14 0z`, 'abdominals'));
      both(s => e(m(s * 11), 72, 3.4, 10, 'abdominals', s * -6));
      both(s => e(m(s * 9), 116, 6.8, 18, 'quadriceps', s * -4));
      both(s => e(m(s * 3.6), 108, 2.6, 10, 'adductors'));
      both(s => e(m(s * 9), 155, 4, 13, 'calves'));
    } else {
      Z.push(p(`M${cx} 31 L${cx + 15} 42 L${cx} 62 L${cx - 15} 42Z`, 'traps'));
      both(s => e(m(s * 17), 44, 8, 6.5, 'shoulders', s * 20));
      both(s => e(m(s * 23), 61, 4.6, 9, 'triceps', s * -8));
      both(s => e(m(s * 27), 82, 4, 10, 'forearms', s * -10));
      both(s => e(m(s * 11), 62, 6, 13, 'lats', s * 12));
      Z.push(e(cx, 58, 4.5, 7, 'middle back'));
      Z.push(e(cx, 80, 7, 6, 'lower back'));
      both(s => e(m(s * 7.5), 97, 8, 7.5, 'glutes'));
      both(s => e(m(s * 9), 121, 6.5, 15, 'hamstrings', s * -3));
      both(s => e(m(s * 9), 153, 5, 12, 'calves'));
    }
    return Z;
  }
  function silueta(cx) {
    const c = '#262c3a';
    const cap = (x1, y1, x2, y2, w) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
    return `<circle cx="${cx}" cy="20" r="10" fill="${c}"/>` + cap(cx, 28, cx, 36, 8) +
      `<path d="M${cx - 21} 39 Q${cx} 33 ${cx + 21} 39 L${cx + 16} 70 L${cx + 14} 92 L${cx - 14} 92 L${cx - 16} 70Z" fill="${c}"/>` +
      cap(cx - 20, 42, cx - 25, 70, 10) + cap(cx - 25, 70, cx - 28, 96, 8) + cap(cx + 20, 42, cx + 25, 70, 10) + cap(cx + 25, 70, cx + 28, 96, 8) +
      `<path d="M${cx - 15} 88 L${cx + 15} 88 L${cx + 16} 104 L${cx - 16} 104Z" fill="${c}"/>` +
      cap(cx - 9, 100, cx - 9, 138, 14) + cap(cx - 9, 138, cx - 9, 176, 9) + cap(cx + 9, 100, cx + 9, 138, 14) + cap(cx + 9, 138, cx + 9, 176, 9) +
      cap(cx - 9, 178, cx - 13, 182, 5) + cap(cx + 9, 178, cx + 13, 182, 5);
  }
  function dibujo(prim, sec) {
    const P = new Set(prim || []), S = new Set(sec || []);
    const col = k => P.has(k) ? '#ff2d3d' : S.has(k) ? '#ff9a3d' : '#3a4256';
    const draw = z => z.t === 'e'
      ? `<ellipse cx="${z.cx}" cy="${z.cy}" rx="${z.rx}" ry="${z.ry}" transform="rotate(${z.rot} ${z.cx} ${z.cy})" fill="${col(z.k)}"/>`
      : `<path d="${z.d}" fill="${col(z.k)}"/>`;
    return `<svg viewBox="0 0 220 196" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa de músculos">
      ${silueta(55)}${zonas(55, false).map(draw).join('')}
      ${silueta(165)}${zonas(165, true).map(draw).join('')}
      <text x="55" y="194" text-anchor="middle" font-size="9" fill="#8b93a7">Delante</text>
      <text x="165" y="194" text-anchor="middle" font-size="9" fill="#8b93a7">Detrás</text></svg>`;
  }
  window.MapaMusculos = { dibujo, ES };
})();
