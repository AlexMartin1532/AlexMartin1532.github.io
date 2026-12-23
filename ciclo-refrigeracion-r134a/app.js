{
const W = R134a;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const K = 273.15;
const FP = { kPa: 1e-3, bar: 0.1, MPa: 1 };
const PARES = {
  pT: { n: 'p y T', a: 'p', b: 'T' },
  px: { n: 'p y x', a: 'p', b: 'x' },
  Tx: { n: 'T y x', a: 'T', b: 'x' },
  ph: { n: 'p y h', a: 'p', b: 'h' },
  ps: { n: 'p y s', a: 'p', b: 's' },
  Ts: { n: 'T y s', a: 'T', b: 's' },
  // El segundo dato sale de otro estado: r.b es su número y, en pis, r.c el rendimiento isoentrópico en %
  pse: { n: 'p, misma s', a: 'p', b: 's', base: 'ps' },
  phe: { n: 'p, misma h', a: 'p', b: 'h', base: 'ph' },
  pis: { n: 'p, rend. ηs', a: 'p', b: 'h', base: 'ph' },
};
const NOMBRE_EC = 'la ecuación de Tillner-Roth y Baehr';

// ---------- formato de números ----------
function fmt(x, d) {
  if (!isFinite(x)) return '—';
  let s = x.toFixed(d);
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return s.replace('.', ',');
}
function fsig(x, n) {
  if (!isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a === 0) return '0';
  return fmt(x, Math.min(8, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
}
const limpio = (x) => String(parseFloat(x.toPrecision(5))).replace('.', ',');
let state;
const guardar = () => { try { localStorage.setItem('r134a-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
const valida = (d) => !!(d && Array.isArray(d.rows) && FP[d.unit] && d.rows.every((r) => r && PARES[r.par]) && (!d.tipos || Array.isArray(d.tipos)));
// Último trabajo guardado en este navegador, o null si no hay o no es válido
function guardado() {
  try {
    const d = JSON.parse(localStorage.getItem('r134a-v1') || 'null');
    return valida(d) ? d : null;
  } catch (e) { return null; }
}
const U = () => state.unit;
const pU = (pMPa) => pMPa / FP[U()];
const F = {
  T: (T) => fmt(T - K, 2), p: (p) => fsig(pU(p), 5).replace(/(,\d*?)0+$/, '$1').replace(/,$/, ''), v: (v) => fsig(v, 5), u: (u) => fmt(u, 2), h: (h) => fmt(h, 2), s: (s) => fmt(s, 4), x: (x) => fmt(x, 4),
};
const UN = { T: '°C', v: 'm³/kg', u: 'kJ/kg', h: 'kJ/kg', s: 'kJ/(kg·K)', x: '' };
const unidad = (k) => (k === 'p' ? U() : UN[k]);
const LX = (s) => s.replace(/,/g, '{,}');
const LU = { T: '\\,{}^{\\circ}\\mathrm{C}', v: '\\,\\mathrm{m^3/kg}', u: '\\,\\mathrm{kJ/kg}', h: '\\,\\mathrm{kJ/kg}', s: '\\,\\mathrm{kJ/(kg\\,K)}', x: '' };
const lu = (k) => (k === 'p' ? '\\,\\mathrm{' + U() + '}' : LU[k]);
const L = (k, x) => LX(F[k](x));
const LV = (k, x) => L(k, x) + lu(k);
const dec = (x, d) => x.toFixed(d).replace('.', ',');

// ---------- estado de la página ----------
const DEF = () => ({ unit: 'kPa', ref: 'ASHRAE', rows: [], vista: 'full', unir: 'ciclo', op: { T: true, s: true, x: true, v: false }, ver: 0, ej: 'ideal', tipos: [], mtipo: 'm', mdot: '' });

function ejemplo(nombre) {
  const kp = (pkPa) => limpio(pkPa / (FP[state.unit] * 1000));
  if (nombre === 'ideal') {
    return { rows: [['px', kp(140), '1'], ['pse', kp(800), '1'], ['px', kp(800), '0'], ['phe', kp(140), '3']], unir: 'ciclo', tipos: [], mtipo: 'm', mdot: '0,05', nota: 'Ejemplo (Çengel, ejemplo 11-1): frigorífico ideal de compresión de vapor entre 0,14 y 0,8 MPa con ṁ = 0,05 kg/s. 1 vapor saturado a la entrada del compresor, 1→2 compresión isoentrópica, 2→3 condensador hasta líquido saturado, 3→4 válvula (h constante) y 4→1 evaporador.' };
  }
  if (nombre === 'real') {
    return { rows: [['pT', kp(140), '-10'], ['pT', kp(800), '50'], ['pT', kp(720), '26'], ['phe', kp(150), '3']], unir: 'ciclo', tipos: ['adiab', 'calor', 'valv', 'calor'], mtipo: 'm', mdot: '0,05', nota: 'Ejemplo (Çengel, ejemplo 11-2): ciclo real con ṁ = 0,05 kg/s. El vapor entra al compresor recalentado a 0,14 MPa y −10 °C y sale a 0,8 MPa y 50 °C; sale del condensador a 0,72 MPa y 26 °C (subenfriado) y se estrangula hasta 0,15 MPa. Como hay caídas de presión en las tuberías, los tipos de equipo se han elegido a mano en la tabla del balance.' };
  }
  if (nombre === 'subenf') {
    const pL = W.psat(-10 + K), pH = W.psat(40 + K);
    return { rows: [['pT', kp(pL * 1000), '-5'], ['pis', kp(pH * 1000), '1', '80'], ['pT', kp(pH * 1000), '35'], ['phe', kp(pL * 1000), '3']], unir: 'ciclo', tipos: [], mtipo: 'QL', mdot: '10', nota: 'Ejemplo: evaporación a −10 °C y condensación a 40 °C (las presiones son las de saturación), 5 K de recalentamiento a la entrada del compresor, 5 K de subenfriamiento a la salida del condensador y compresor de rendimiento isoentrópico 80 %. Se pide una potencia frigorífica de 10 kW: fíjate en el caudal que sale.' };
  }
  if (nombre === 'bomba') {
    return { rows: [['px', kp(200), '1'], ['pse', kp(1200), '1'], ['px', kp(1200), '0'], ['phe', kp(200), '3']], unir: 'ciclo', tipos: [], mtipo: 'QH', mdot: '12', nota: 'Ejemplo: bomba de calor ideal que evapora a 200 kPa (unos −10 °C, calor tomado del aire exterior) y condensa a 1,2 MPa (unos 46 °C) para dar 12 kW de calefacción. Lo útil es el calor cedido en el condensador: mira el COP de bomba de calor.' };
  }
  return { rows: [['px', kp(800), '0'], ['phe', kp(140), '1']], unir: 'orden', tipos: [], mtipo: 'm', mdot: '', nota: 'Ejemplo: líquido saturado a 0,8 MPa que atraviesa la válvula de expansión hasta 0,14 MPa. La entalpía se conserva (1→2 es una vertical en el diagrama p-h) y parte del líquido se evapora: el título a la salida es el vapor «flash» que no sirve para enfriar.' };
}
const filasDe = (e) => e.rows.map(([par, a, b, c]) => (c ? { par, a, b, c } : { par, a, b }));
function cargarEjemplo(nombre) {
  const e = ejemplo(nombre);
  state.rows = filasDe(e);
  state.unir = e.unir; state.ver = 0; state.ej = nombre; state.tipos = e.tipos.slice(); state.mtipo = e.mtipo; state.mdot = e.mdot;
}

// ---------- resolver un estado ----------
function resolver(r) {
  const a = num(r.a), b = num(r.b);
  if (!isFinite(a) || !isFinite(b)) return { err: 'Faltan datos.' };
  const P = PARES[r.par];
  const p = P.a === 'p' ? a * FP[U()] : NaN, T = P.a === 'T' ? a + K : (P.b === 'T' ? b + K : NaN);
  if (P.a === 'p' && !(p > 0 && p <= W.pmax)) return { err: `La presión debe estar entre 0 y ${limpio(pU(W.pmax))} ${U()}.` };
  if (!isNaN(T) && !(T >= W.Tmin - 1e-9 && T <= W.Tmax + 1e-9)) return { err: 'La temperatura debe estar entre −100 °C y 180 °C.' };
  let o;
  if (r.par === 'pT') {
    if (p < W.pc && Math.abs(T - W.Tsat(p)) < 1e-6) return { err: 'Con p y T de saturación el estado no queda definido: usa el título x.' };
    o = W.pt(T, p);
  } else if (r.par === 'px' || r.par === 'Tx') {
    if (!(b >= 0 && b <= 1)) return { err: 'El título x debe estar entre 0 y 1.' };
    const pmin = W.psat(W.Tmin);
    if (r.par === 'px' && (p < pmin * 0.999999 || p > W.pc)) return { err: `Para una mezcla, p debe estar entre ${limpio(pU(pmin))} y ${limpio(pU(W.pc))} ${U()}.` };
    if (r.par === 'Tx' && T > W.Tc) return { err: 'Para una mezcla, T no puede pasar de 101,03 °C (punto crítico).' };
    const sat = r.par === 'px' ? W.satP(Math.max(p, pmin)) : W.satT(T);
    o = W.mezcla(sat, b);
  } else if (r.par === 'ph' || r.par === 'ps') {
    o = W.pY(p, P.b, b);
  } else {
    o = W.Ts(T, b);
  }
  if (!o || o.err) return { err: 'Estado fuera del rango de la calculadora' + (o && o.err ? ': ' + o.err + '.' : '.') };
  return { o };
}
// Resuelve todas las filas; las que se apoyan en otro estado esperan a que ese esté resuelto
function resolverTodo() {
  const res = [], pila = [];
  const fila = (k) => {
    if (res[k]) return res[k];
    const r = state.rows[k], P = PARES[r.par];
    if (!P.base) { try { res[k] = resolver(r); } catch (e) { res[k] = { err: 'No se pudo calcular este estado.' }; } return res[k]; }
    if (pila.includes(k)) return { err: 'Estos estados se apoyan unos en otros en círculo: define uno de ellos con sus propios datos.' };
    pila.push(k);
    let x;
    try { x = conReferencia(r, k, fila); } catch (e) { x = { err: 'No se pudo calcular este estado.' }; }
    pila.pop();
    return (res[k] = x);
  };
  return state.rows.map((_, k) => fila(k));
}
function conReferencia(r, k, fila) {
  const j = num(r.b) - 1, P = PARES[r.par];
  if (!state.rows[j]) return { err: 'Elige de qué estado sale el segundo dato.' };
  if (j === k) return { err: 'Un estado no puede apoyarse en sí mismo.' };
  const e = fila(j);
  if (!e.o) return { err: /círculo/.test(e.err) ? e.err : `Depende del estado ${j + 1}, que no está resuelto.` };
  if (r.par !== 'pis') { const x = resolver({ par: P.base, a: r.a, b: e.o[P.b] }); return x.o ? { o: x.o, ref: { j, e: e.o } } : x; }
  const n = num(r.c);
  if (!isFinite(n)) return { err: 'Falta el rendimiento isoentrópico η_s, en %.' };
  if (!(n > 1 && n <= 100)) return { err: 'Escribe η_s en %, mayor que 1 y hasta 100 (por ejemplo, 85).' };
  const id = resolver({ par: 'ps', a: r.a, b: e.o.s });
  if (!id.o) return id;
  if (Math.abs(id.o.p - e.o.p) < 1e-6 * e.o.p) return { err: `La presión debe ser distinta de la del estado ${j + 1}.` };
  const sube = id.o.p > e.o.p, dh = id.o.h - e.o.h, h = e.o.h + (sube ? dh / (n / 100) : dh * (n / 100));
  const x = resolver({ par: 'ph', a: r.a, b: h });
  return x.o ? { o: x.o, ref: { j, e: e.o, id: id.o, eta: n / 100, sube } } : x;
}
function faseTxt(o) {
  if (o.reg === 4) return o.x <= 0 ? 'Líquido saturado' : o.x >= 1 ? 'Vapor saturado' : 'Mezcla';
  if (o.T >= W.Tc && o.p >= W.pc) return 'Supercrítico';
  if (o.p >= W.pc) return 'Líquido subenfriado';
  if (o.T >= W.Tc) return 'Vapor recalentado';
  return o.T < W.Tsat(o.p) ? 'Líquido subenfriado' : 'Vapor recalentado';
}
const esLiq = (o) => (o.reg === 4 ? o.x <= 0 : faseTxt(o) === 'Líquido subenfriado');
// grados de recalentamiento o subenfriamiento
function gradosTxt(o) {
  if (o.reg === 4 || o.p >= W.pc) return '';
  const d = o.T - W.Tsat(o.p);
  return d > 0 ? `${fmt(d, 1)} K de recalentamiento` : `${fmt(-d, 1)} K de subenfriamiento`;
}

// ---------- datos del diagrama ----------
const D = { listo: false };
const PMIN = 0.005, PMAX = 20;
const hRef = () => W.satT(273.15).L.h - 200; // h de la referencia actual menos h IIR
const sRef = () => W.satT(273.15).L.s - 1;
const T_VER = [-60, -40, -20, 0, 20, 40, 60, 80, 100, 120, 140, 160, 180];
const V_VER = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];
function logGrid(a, b, n) { const g = []; for (let i = 0; i <= n; i++) g.push(a * (b / a) ** (i / n)); return g; }
function isoterma(t) {
  const T = t + K, pts = [], add = (o) => pts.push({ h: o.h, p: o.p });
  const pg = logGrid(PMIN, PMAX, 90);
  if (T < W.Tc) {
    const s = W.satT(T);
    for (const p of pg) if (p < s.p * (1 - 1e-9)) add(W.pt(T, p));
    add(s.V); add(s.L);
    for (const p of pg) if (p > s.p * (1 + 1e-9)) add(W.pt(T, p));
  } else for (const p of pg) add(W.pt(T, p));
  return pts;
}
function precalcular() {
  D.domo = [];
  const N = 140, T0 = 183.15;
  for (let i = 0; i <= N; i++) { const T = W.Tc - (W.Tc - T0) * (1 - i / N) ** 3; const s = W.satT(Math.min(T, W.Tc)); D.domo.push({ T: s.T, p: s.p, hL: s.L.h, hV: s.V.h }); }
  D.isoT = T_VER.map((t) => ({ c: t, pts: isoterma(t) }));
  // isoentrópicas: valores redondos en la referencia actual
  const sr = sRef(), s0 = Math.ceil((1.70 + sr) / 0.05 - 1e-9) * 0.05, pg = logGrid(PMIN, PMAX, 70);
  D.isoS = [];
  for (let sv = s0; sv <= 2.35 + sr + 1e-9; sv += 0.05) {
    const pts = [];
    for (const p of pg) { const o = W.pY(p, 's', sv); if (!o.err) pts.push({ h: o.h, p }); }
    D.isoS.push({ c: sv, pts });
  }
  // isócoras: con ρ fija se recorre T; dentro de la campana, mezcla
  D.isoV = V_VER.map((v) => {
    const pts = [];
    for (let T = 183.15; T <= W.Tmax + 1e-9; T += 1.5) {
      let o;
      if (T < W.Tc) {
        const s = W.satT(T);
        if (v > s.L.v && v < s.V.v) { o = W.mezcla(s, (v - s.L.v) / (s.V.v - s.L.v)); pts.push({ h: o.h, p: o.p }); continue; }
      }
      o = W.props(1 / v, T);
      if (o.p > 0) pts.push({ h: o.h, p: o.p });
    }
    return { c: v, pts };
  });
  D.ref = state.ref;
  D.listo = true;
}

// ---------- dibujo ----------
const svg = $('sv');
let geo = null, resueltos = [], pin = null;
const cacheProc = new Map();
function proceso(a, b) {
  const key = [a.p, a.s, a.h, b.p, b.s, b.h].join('|');
  if (cacheProc.has(key)) return cacheProc.get(key);
  let pts;
  if (Math.abs(a.s - b.s) < 5e-4 && Math.abs(a.p - b.p) > 1e-7 * b.p) {
    pts = [];
    const l1 = Math.log(a.p), l2 = Math.log(b.p), N = 40;
    for (let i = 0; i <= N; i++) { const p = Math.exp(l1 + (l2 - l1) * i / N), o = W.pY(p, 's', a.s); if (!o.err) pts.push({ h: o.h, p }); }
  } else pts = [{ h: a.h, p: a.p }, { h: b.h, p: b.p }];
  if (cacheProc.size > 200) cacheProc.clear();
  cacheProc.set(key, pts);
  return pts;
}
function limites() {
  const hr = hRef();
  if (state.vista === 'ciclo') {
    const ok = resueltos.filter((r) => r.o).map((r) => r.o);
    if (ok.length) {
      let h1 = Math.min(...ok.map((o) => o.h)), h2 = Math.max(...ok.map((o) => o.h)), p1 = Math.min(...ok.map((o) => o.p)), p2 = Math.max(...ok.map((o) => o.p));
      const dh = Math.max(h2 - h1, 60);
      h1 -= 0.18 * dh; h2 += 0.18 * dh;
      const r = Math.max(p2 / p1, 3);
      p1 /= r ** 0.25; p2 *= r ** 0.25;
      return { hmin: h1, hmax: h2, pmin: Math.max(p1, PMIN), pmax: Math.min(p2, PMAX) };
    }
  }
  const hmin = Math.round((100 + hr) / 50) * 50;
  return { hmin, hmax: hmin + 450, pmin: 0.02, pmax: 8 };
}
function ticksP(pmin, pmax) {
  const t = [];
  for (let e = -4; e <= 2; e++) for (const m of [1, 2, 5]) { const p = m * 10 ** e; if (p >= pmin * 0.999 && p <= pmax * 1.001) t.push(p); }
  if (t.length < 4) { t.length = 0; for (let e = -4; e <= 2; e++) for (const m of [1, 1.5, 2, 3, 4, 5, 6, 7, 8]) { const p = m * 10 ** e; if (p >= pmin * 0.999 && p <= pmax * 1.001) t.push(p); } }
  return t;
}
function pasoH(span) { for (const d of [10, 20, 25, 50, 100]) if (span / d <= 10) return d; return 200; }
function dibujar() {
  const w = svg.clientWidth || 600, h = Math.round(Math.max(320, Math.min(620, w * 0.72)));
  svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const m = { l: 56, r: 14, t: 26, b: 42 }, lim = limites();
  const lp1 = Math.log(lim.pmin), lp2 = Math.log(lim.pmax);
  const X = (hh) => m.l + (hh - lim.hmin) / (lim.hmax - lim.hmin) * (w - m.l - m.r), Y = (p) => h - m.b - (Math.log(p) - lp1) / (lp2 - lp1) * (h - m.t - m.b);
  geo = { m, w, h, lim, X, Y, lp1, lp2 };
  const dentro = (q) => q.h >= lim.hmin && q.h <= lim.hmax && q.p >= lim.pmin && q.p <= lim.pmax;
  const path = (pts) => pts.length ? 'M' + pts.map((q) => X(q.h).toFixed(1) + ' ' + Y(q.p).toFixed(1)).join('L') : '';
  const puestas = [];
  const etiqueta = (pts, txt, color, horiz) => {
    let i = pts.length - 1;
    while (i > 0 && !dentro(pts[i])) i--;
    if (i < 1 || !dentro(pts[i])) return '';
    let j = i - 1;
    while (j > 0 && Math.hypot(X(pts[i].h) - X(pts[j].h), Y(pts[i].p) - Y(pts[j].p)) < 12) j--;
    const x = X(pts[i].h), y = Y(pts[i].p);
    if (y > h - m.b - 14) return '';
    if (puestas.some(([a, b]) => Math.abs(a - x) < 26 && Math.abs(b - y) < 26)) return '';
    puestas.push([x, y]);
    if (horiz) return `<text x="${(x + 3).toFixed(1)}" y="${(y + 12).toFixed(1)}" style="fill:${color};font-size:11px;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${esc(txt)}</text>`;
    let ang = Math.atan2(y - Y(pts[j].p), x - X(pts[j].h)) * 180 / Math.PI;
    let anchor = 'end';
    if (ang > 90 || ang < -90) { ang += 180; anchor = 'start'; }
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" dy="-4" text-anchor="${anchor}" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" style="fill:${color};font-size:11px;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${esc(txt)}</text>`;
  };
  let s = `<defs><clipPath id="cp"><rect x="${m.l}" y="${m.t}" width="${w - m.l - m.r}" height="${h - m.t - m.b}"/></clipPath></defs>`;
  // rejilla
  for (const p of ticksP(lim.pmin, lim.pmax)) s += `<line x1="${m.l}" x2="${w - m.r}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(p) + 4}" text-anchor="end">${limpio(pU(p))}</text>`;
  const dH = pasoH(lim.hmax - lim.hmin);
  for (let hh = Math.ceil(lim.hmin / dH) * dH; hh <= lim.hmax; hh += dH) s += `<line y1="${m.t}" y2="${h - m.b}" x1="${X(hh)}" x2="${X(hh)}" stroke="var(--line)"/><text x="${X(hh)}" y="${h - m.b + 16}" text-anchor="middle">${hh}</text>`;
  s += `<text x="${w - m.r}" y="${h - 6}" text-anchor="end" style="fill:var(--grey)">h (kJ/kg) · referencia ${state.ref}</text><text x="${m.l - 6}" y="${m.t - 12}" text-anchor="start" style="fill:var(--grey)">p (${U()})</text>`;
  if (D.listo) {
    const domoL = D.domo.map((q) => ({ h: q.hL, p: q.p })), domoV = D.domo.map((q) => ({ h: q.hV, p: q.p })).reverse();
    s += `<g clip-path="url(#cp)"><path d="${path(domoL.concat(domoV))}Z" fill="var(--dome)" stroke="none"/>`;
    if (state.op.x) for (let k = 1; k <= 9; k++) { const pts = D.domo.map((q) => ({ h: q.hL + k / 10 * (q.hV - q.hL), p: q.p })); s += `<path d="${path(pts)}" fill="none" stroke="var(--grey)" stroke-width="0.8" stroke-dasharray="2 3"/>`; }
    if (state.op.v) for (const l of D.isoV) s += `<path d="${path(l.pts)}" fill="none" stroke="var(--teal)" stroke-width="1" stroke-dasharray="6 3"/>`;
    if (state.op.s) for (const l of D.isoS) s += `<path d="${path(l.pts)}" fill="none" stroke="var(--ora)" stroke-width="1.1"/>`;
    if (state.op.T) for (const l of D.isoT) s += `<path d="${path(l.pts)}" fill="none" stroke="var(--blue)" stroke-width="1.1"/>`;
    s += `<path d="${path(domoL.concat(domoV))}" fill="none" stroke="var(--ink)" stroke-width="2.4"/></g>`;
    if (state.op.x) {
      const pl = Math.exp(lp1 + 0.06 * (lp2 - lp1));
      const q = D.domo.find((d) => d.p >= pl);
      if (q) s += [1, 3, 5, 7, 9].map((k) => { const x = X(q.hL + k / 10 * (q.hV - q.hL)); return x > m.l && x < w - m.r ? `<text x="${x}" y="${Y(q.p) - 4}" text-anchor="middle" style="fill:var(--grey);font-size:11px">${k === 1 ? 'x = 0,1' : '0,' + k}</text>` : ''; }).join('');
    }
    if (state.op.T) for (const l of D.isoT) s += etiqueta(l.pts, l.c + ' °C', 'var(--blue)', true);
    if (state.op.s) for (const l of D.isoS) s += etiqueta(l.pts, fmt(l.c, 2), 'var(--ora)');
    if (state.op.v) for (const l of D.isoV) s += etiqueta(l.pts, limpio(l.c), 'var(--teal)');
    const c = D.domo[D.domo.length - 1];
    if (dentro({ h: c.hL, p: c.p })) s += `<circle cx="${X(c.hL)}" cy="${Y(c.p)}" r="4" fill="var(--ink)"/><text x="${X(c.hL)}" y="${Y(c.p) - 10}" text-anchor="middle" style="font-size:11px;paint-order:stroke;stroke:var(--bg);stroke-width:3px">Punto crítico</text>`;
    // procesos
    const ok = resueltos.map((r) => r.o || null);
    if (state.unir !== 'no' && ok.length > 1) {
      const pares = [];
      for (let i = 0; i < ok.length - 1; i++) pares.push([ok[i], ok[i + 1]]);
      if (state.unir === 'ciclo' && ok.length > 2) pares.push([ok[ok.length - 1], ok[0]]);
      s += '<g clip-path="url(#cp)">';
      for (const [a, b] of pares) if (a && b) s += `<path d="${path(proceso(a, b))}" fill="none" stroke="var(--red)" stroke-width="2.6" stroke-linejoin="round"/>`;
      s += '</g>';
    }
    ok.forEach((o, i) => {
      if (!o) return;
      const x = X(o.h), y = Y(o.p);
      if (x < m.l - 1 || x > w - m.r + 1 || y < m.t - 1 || y > h - m.b + 1) return;
      const sel = i === state.ver;
      s += `<circle cx="${x}" cy="${y}" r="${sel ? 7 : 5.5}" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/><text x="${x + 9}" y="${y - 7}" style="font-weight:800;font-size:14px;fill:var(--red);paint-order:stroke;stroke:var(--bg);stroke-width:3px">${i + 1}</text>`;
    });
  }
  s += '<g id="hov" pointer-events="none"></g>';
  svg.innerHTML = s;
  if (pin) marcar(pin.h, pin.p);
}
const ro = new ResizeObserver(() => dibujar());
ro.observe(svg);

// ---------- lectura del diagrama ----------
const lect = $('lect');
function aDatos(ev) {
  if (!geo) return null;
  const r = svg.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, { m, w, h, lim, lp1, lp2 } = geo;
  if (x < m.l || x > w - m.r || y < m.t || y > h - m.b) return null;
  return { h: lim.hmin + (x - m.l) / (w - m.l - m.r) * (lim.hmax - lim.hmin), p: Math.exp(lp1 + (h - m.b - y) / (h - m.t - m.b) * (lp2 - lp1)) };
}
function marcar(hh, p) {
  const g = $('hov'); if (!g || !geo) return;
  const { X, Y, m, w, h } = geo, x = X(hh), y = Y(p);
  g.innerHTML = `<line x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><line x1="${x}" x2="${x}" y1="${m.t}" y2="${h - m.b}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><circle cx="${x}" cy="${y}" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
}
function leer(q, fijo) {
  marcar(q.h, q.p);
  const o = W.pY(q.p, 'h', q.h);
  let html;
  if (o.err) html = `<b>p = ${F.p(q.p)} ${U()} · h = ${fmt(q.h, 1)}</b><br>Fuera del rango (${esc(o.err)}).`;
  else {
    const g = gradosTxt(o);
    html = `<b>${faseTxt(o)}</b><br>p = ${F.p(o.p)} ${U()}<br>T = ${fmt(o.T - K, 1)} °C<br>h = ${fmt(o.h, 1)} kJ/kg<br>s = ${fmt(o.s, 4)} kJ/(kg·K)<br>v = ${fsig(o.v, 4)} m³/kg` + (o.reg === 4 ? `<br>x = ${fmt(o.x, 3)}` : '') + (g ? `<br>${g}` : '');
    if (fijo) html += `<button class="btn" type="button" id="pin-add">Añadir como estado</button>`;
  }
  if (fijo) html += `<button class="x" type="button" id="pin-x" aria-label="Cerrar lectura">×</button>`;
  lect.innerHTML = html; lect.hidden = false; lect.classList.toggle('fijo', !!fijo);
}
let raf = 0, ultimoEv = null;
svg.addEventListener('pointermove', (ev) => {
  if (pin || ev.pointerType === 'touch') return;
  ultimoEv = ev;
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; const q = aDatos(ultimoEv); if (q && D.listo) leer(q, false); else { lect.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; } });
});
svg.addEventListener('pointerleave', () => { if (!pin) { lect.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; } });
svg.addEventListener('click', (ev) => {
  const q = aDatos(ev); if (!q || !D.listo) return;
  pin = q; leer(q, true);
});
lect.addEventListener('click', (ev) => {
  if (ev.target.id === 'pin-x') { pin = null; lect.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; }
  if (ev.target.id === 'pin-add' && pin) {
    state.rows.push({ par: 'ph', a: limpio(pU(pin.p)), b: dec(pin.h, 2) });
    state.ver = state.rows.length - 1; pin = null; lect.hidden = true;
    pintarTabla(); calcular();
  }
});

// ---------- tablas ----------
const celRef = (r, i) => `<td><label for="r${i}-b">${r.par === 'pis' ? 'desde estado' : r.par === 'pse' ? 's del estado' : 'h del estado'}</label><select id="r${i}-b" data-i="${i}" data-c="b"><option value="">—</option>${state.rows.map((_, j) => (j === i ? '' : `<option value="${j + 1}"${num(r.b) === j + 1 ? ' selected' : ''}>${j + 1}</option>`)).join('')}</select>${r.par === 'pis' ? `<label for="r${i}-c" style="margin-top:6px">η<sub>s</sub> (%)</label><input id="r${i}-c" data-i="${i}" data-c="c" type="text" inputmode="decimal" value="${esc(r.c || '')}">` : ''}</td>`;
function pintarTabla() {
  const ops = Object.entries(PARES).map(([k, p]) => `<option value="${k}">${p.n}</option>`).join('');
  const cel = (k, i, c, v) => `<td><label for="r${i}-${c}">${k}${unidad(k) ? ' (' + unidad(k) + ')' : ''}</label><input id="r${i}-${c}" data-i="${i}" data-c="${c}" type="text" inputmode="decimal" value="${esc(v)}"></td>`;
  $('ted').innerHTML = '<tr><th>Nº</th><th>Datos</th><th>Dato 1</th><th>Dato 2</th><th><span class="oculto">Quitar</span></th></tr>' + state.rows.map((r, i) => {
    const P = PARES[r.par];
    return `<tr><td>${i + 1}</td><td class="par"><label for="r${i}-par">Par</label><select id="r${i}-par" data-i="${i}" data-c="par">${ops.replace(`value="${r.par}"`, `value="${r.par}" selected`)}</select></td>${cel(P.a, i, 'a', r.a)}${P.base ? celRef(r, i) : cel(P.b, i, 'b', r.b)}<td><button class="del" type="button" data-del="${i}" aria-label="Quitar estado ${i + 1}">×</button></td></tr><tr class="rerr" id="err${i}" hidden><td></td><td colspan="4"></td></tr>`;
  }).join('');
}
function pintarResultados() {
  const cols = ['T', 'p', 'v', 'u', 'h', 's', 'x'];
  $('tres').innerHTML = '<tr><th>Nº</th><th>Fase</th>' + cols.map((k) => `<th>${k}${unidad(k) ? ' (' + unidad(k) + ')' : ''}</th>`).join('') + '</tr>' + resueltos.map((r, i) => {
    if (!r.o) return `<tr data-ver="${i}"${i === state.ver ? ' class="sel"' : ''}><td>${i + 1}</td><td colspan="8" style="text-align:left;color:var(--red)">${esc(r.err)}</td></tr>`;
    const o = r.o, g = gradosTxt(o);
    return `<tr data-ver="${i}"${i === state.ver ? ' class="sel"' : ''}><td>${i + 1}</td><td>${faseTxt(o)}${g ? `<br><small style="color:var(--grey)">${g}</small>` : ''}</td>${cols.map((k) => `<td>${k === 'x' ? (o.reg === 4 ? F.x(o.x) : '—') : F[k](o[k])}</td>`).join('')}</tr>`;
  }).join('');
  resueltos.forEach((r, i) => { const e = $('err' + i); if (e) { e.hidden = !r.err; e.cells[1].textContent = r.err || ''; } });
  $('ver').innerHTML = resueltos.map((r, i) => `<option value="${i}"${i === state.ver ? ' selected' : ''}>Estado ${i + 1}</option>`).join('');
}
function calcular() {
  if (state.ver >= state.rows.length) state.ver = Math.max(0, state.rows.length - 1);
  resueltos = resolverTodo();
  pintarResultados();
  pintarPasos();
  pintarBalance();
  dibujar();
}

// ---------- resolución paso a paso ----------
// presiones de la tabla de vapor recalentado de R134a de Çengel (MPa)
const P_TABLA = [0.06, 0.1, 0.14, 0.18, 0.2, 0.24, 0.28, 0.32, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.4, 1.6];
function filasVapor(p) {
  const f = [];
  if (p < W.pc) {
    const Ts = W.Tsat(p), sat = W.satP(p);
    f.push({ T: Ts, o: sat.V, sat: true });
    for (let t = Math.floor((Ts - K) / 10 + 1) * 10; t + K <= W.Tmax + 1e-9; t += 10) if (t + K > Ts + 1e-6) f.push({ T: t + K, o: W.pt(t + K, p) });
  } else for (let t = -40; t + K <= W.Tmax + 1e-9; t += 10) f.push({ T: t + K, o: W.pt(t + K, p) });
  return f;
}
function filasSatLiq() { // tabla de saturación por temperaturas, cada 2 °C
  const f = [];
  for (let t = -100; t + K < W.Tc - 0.5; t += 2) { const s = W.satT(t + K); f.push({ T: s.T, p: s.p, o: s.L }); }
  return f;
}
function filasP(T) {
  const f = [];
  if (T < W.Tc) { const sat = W.satT(T); for (const p of P_TABLA) if (p < sat.p * (1 - 1e-9)) f.push({ p, o: W.pt(T, p) }); f.push({ p: sat.p, o: sat.V, sat: true }); }
  else for (const p of P_TABLA) f.push({ p, o: W.pt(T, p) });
  return f;
}
function tramo(filas, get, val) {
  for (let i = 0; i < filas.length; i++) if (Math.abs(get(filas[i]) - val) <= 1e-9 * Math.max(1, Math.abs(val))) return { i, j: i };
  for (let i = 0; i < filas.length - 1; i++) { const a = get(filas[i]), b = get(filas[i + 1]); if ((a - val) * (b - val) <= 0) return { i, j: i + 1 }; }
  return null;
}
const PROPS = ['v', 'u', 'h', 's'];
function tablaFilas(filas, col, lab, props = PROPS) {
  const nom = { v: 'v\\ (\\mathrm{m^3/kg})', u: 'u\\ (\\mathrm{kJ/kg})', h: 'h\\ (\\mathrm{kJ/kg})', s: 's\\ (\\mathrm{kJ/(kg\\,K)})' };
  const cab = `${col}\\ (${lu(col).replace('\\,', '')}) & ${props.map((k) => nom[k]).join(' & ')}`;
  return `\\begin{array}{r|${'r'.repeat(props.length)}}${cab}\\\\ \\hline ${filas.map((f) => `${lab(f)}${f.sat ? '\\ (\\text{sat.})' : ''} & ${props.map((k) => L(k, f.o[k])).join(' & ')}`).join('\\\\ ')}\\end{array}`;
}
function tablaSat(sat) {
  const fila = (n, g) => `${n} & ${PROPS.map((k) => LX(F[k](g(k)))).join(' & ')}`;
  return `\\begin{array}{l|rrrr} & v\\ (\\mathrm{m^3/kg}) & u\\ (\\mathrm{kJ/kg}) & h\\ (\\mathrm{kJ/kg}) & s\\ (\\mathrm{kJ/(kg\\,K)})\\\\ \\hline ${fila('f', (k) => sat.L[k])}\\\\ ${fila('g', (k) => sat.V[k])}\\\\ ${fila('fg', (k) => sat.V[k] - sat.L[k])}\\end{array}`;
}
function mezclaEqs(sat, o, omit) {
  return '\\begin{aligned}' + PROPS.filter((k) => k !== omit).map((k) => `${k} &= ${k}_f + x\\,(${k}_g - ${k}_f) = ${L(k, sat.L[k])} + ${L('x', o.x)}\\cdot(${L(k, sat.V[k])} - ${L(k, sat.L[k])}) = ${LV(k, o[k])}`).join('\\\\ ') + '\\end{aligned}';
}
function errPct(a, b) { return Math.abs(a - b) / Math.abs(b) * 100; }
function interpT(B, filas, t, o, dado) {
  const a = filas[t.i], b = filas[t.j], labT = (f) => L('T', f.T);
  B.e(tablaFilas(t.i === t.j ? [a] : [a, b], 'T', labT));
  if (t.i === t.j) { B.p('El dato coincide con una fila de la tabla, así que se lee directamente.'); return; }
  const interp = {};
  if (dado === 'T') {
    const f = (o.T - a.T) / (b.T - a.T);
    B.p('Se interpola linealmente entre las dos filas:');
    B.e(`f = \\frac{T - T_1}{T_2 - T_1} = \\frac{${L('T', o.T)} - ${L('T', a.T)}}{${L('T', b.T)} - ${L('T', a.T)}} = ${LX(fmt(f, 4))}`);
    for (const k of PROPS) interp[k] = a.o[k] + f * (b.o[k] - a.o[k]);
    B.e('\\begin{aligned}' + PROPS.map((k) => `${k} &\\approx ${k}_1 + f\\,(${k}_2 - ${k}_1) = ${L(k, a.o[k])} + ${LX(fmt(f, 4))}\\cdot(${L(k, b.o[k])} - ${L(k, a.o[k])}) = ${LV(k, interp[k])}`).join('\\\\ ') + '\\end{aligned}');
    const e = Math.max(...['v', 'h', 's'].map((k) => errPct(interp[k], o[k])));
    B.p(`Con ${NOMBRE_EC} directamente: ${['v', 'h', 's'].map((k) => `$${k} = ${LV(k, o[k])}$`).join(', ')}. ` + (e < 0.05 ? 'La interpolación lineal coincide en las cifras que importan.' : `La interpolación lineal se aleja como mucho un ${fmt(e, e < 1 ? 2 : 1)} %${e > 2 ? ', porque cerca de la saturación las propiedades no varían de forma lineal' : ''}.`));
  } else {
    const f = (o[dado] - a.o[dado]) / (b.o[dado] - a.o[dado]);
    B.p(`El valor de ${dado} cae entre estas dos filas. La fracción del intervalo es:`);
    B.e(`f = \\frac{${dado} - ${dado}_1}{${dado}_2 - ${dado}_1} = \\frac{${L(dado, o[dado])} - ${L(dado, a.o[dado])}}{${L(dado, b.o[dado])} - ${L(dado, a.o[dado])}} = ${LX(fmt(f, 4))}`);
    interp.T = a.T + f * (b.T - a.T);
    const otras = PROPS.filter((k) => k !== dado);
    for (const k of otras) interp[k] = a.o[k] + f * (b.o[k] - a.o[k]);
    B.e('\\begin{aligned}' + `T &\\approx T_1 + f\\,(T_2 - T_1) = ${L('T', a.T)} + ${LX(fmt(f, 4))}\\cdot(${L('T', b.T)} - ${L('T', a.T)}) = ${LV('T', interp.T)}\\\\ ` + otras.map((k) => `${k} &\\approx ${k}_1 + f\\,(${k}_2 - ${k}_1) = ${L(k, interp[k])}${lu(k)}`).join('\\\\ ') + '\\end{aligned}');
    const e = Math.abs(interp.T - o.T);
    B.p(`Con ${NOMBRE_EC} (resolviendo sin interpolar): $T = ${LV('T', o.T)}$, ${otras.filter((k) => k !== 'u').map((k) => `$${k} = ${LV(k, o[k])}$`).join(', ')}. ` + (e < 0.05 ? 'La interpolación da prácticamente lo mismo.' : `La interpolación se desvía ${fmt(e, e < 1 ? 2 : 1)} °C en la temperatura.`));
  }
}
function interpP(B, filas, t, o) {
  const a = filas[t.i], b = filas[t.j], labP = (f) => L('p', f.p);
  B.e(tablaFilas(t.i === t.j ? [a] : [a, b], 'p', labP));
  if (t.i === t.j) { B.p('El dato coincide con una de las tablas, así que se lee directamente.'); return; }
  const f = (o.s - a.o.s) / (b.o.s - a.o.s);
  B.p('La presión se obtiene interpolando con la entropía:');
  B.e(`f = \\frac{s - s_1}{s_2 - s_1} = \\frac{${L('s', o.s)} - ${L('s', a.o.s)}}{${L('s', b.o.s)} - ${L('s', a.o.s)}} = ${LX(fmt(f, 4))}`);
  const ip = a.p + f * (b.p - a.p), ih = a.o.h + f * (b.o.h - a.o.h), iv = a.o.v + f * (b.o.v - a.o.v);
  B.e(`\\begin{aligned}p &\\approx p_1 + f\\,(p_2 - p_1) = ${L('p', a.p)} + ${LX(fmt(f, 4))}\\cdot(${L('p', b.p)} - ${L('p', a.p)}) = ${LV('p', ip)}\\\\ h &\\approx ${LV('h', ih)}\\\\ v &\\approx ${LV('v', iv)}\\end{aligned}`);
  const e = errPct(ip, o.p);
  B.p(`Resolviendo con ${NOMBRE_EC} sin interpolar: $p = ${LV('p', o.p)}$, $h = ${LV('h', o.h)}$, $v = ${LV('v', o.v)}$. ` + (e < 0.1 ? 'La interpolación coincide.' : `La presión interpolada se desvía un ${fmt(e, 1)} %: entre tablas de presión las propiedades no varían linealmente.`));
}
// líquido subenfriado con T conocida: líquido saturado a la misma T
function liquidoT(B, o) {
  const sat = W.satT(o.T), vf = sat.L.v, hf = sat.L.h, ps = sat.p;
  const h1 = hf + vf * (o.p - ps) * 1000;
  B.p(`Las tablas del R134a no traen líquido comprimido, así que se aproxima con el líquido saturado a la misma temperatura (de la tabla de saturación, $p_{sat}(${LV('T', o.T)}) = ${LV('p', ps)}$):`);
  B.e(`\\begin{aligned}v &\\approx v_f(T) = ${LV('v', vf)}\\\\ h &\\approx h_f(T) = ${LV('h', hf)}\\\\ s &\\approx s_f(T) = ${LV('s', sat.L.s)}\\end{aligned}`);
  B.p(`Hay libros que añaden una corrección por presión: $h \\approx h_f + v_f\\,(p - p_{sat}) = ${L('h', hf)} + ${L('v', vf)}\\cdot(${LX(fsig(o.p * 1000, 6))} - ${LX(fsig(ps * 1000, 6))})\\,\\mathrm{kPa} = ${LV('h', h1)}$.`);
  B.p(`Valor exacto con ${NOMBRE_EC}: $h = ${LV('h', o.h)}$, $s = ${LV('s', o.s)}$, $v = ${LV('v', o.v)}$. El error de $h \\approx h_f(T)$ es de ${fmt(Math.abs(hf - o.h), 2)} kJ/kg (${fmt(errPct(hf, o.h), 2)} %) y con la corrección, de ${fmt(Math.abs(h1 - o.h), 2)} kJ/kg${Math.abs(h1 - o.h) > Math.abs(hf - o.h) ? ': en el R134a la corrección no mejora, porque el líquido se dilata mucho con la temperatura' : ''}.`);
}
// líquido subenfriado con h o s conocida: se busca la T de la tabla de saturación con h_f = h
function liquidoY(B, o, k) {
  const filas = filasSatLiq(), t = tramo(filas, (f) => f.o[k], o[k]);
  B.p(`Las tablas del R134a no traen líquido comprimido. Como en el líquido ${k} casi no depende de la presión, se busca en la tabla de saturación la temperatura a la que $${k}_f = ${k}$:`);
  if (!t) { B.p('El valor queda fuera de la tabla de saturación.'); return; }
  const a = filas[t.i], b = filas[t.j];
  B.e(tablaFilas(t.i === t.j ? [a] : [a, b], 'T', (f) => L('T', f.T), ['v', 'h', 's']));
  const f = t.i === t.j ? 0 : (o[k] - a.o[k]) / (b.o[k] - a.o[k]);
  const it = a.T + f * (b.T - a.T), otra = k === 'h' ? 's' : 'h';
  const io = a.o[otra] + f * (b.o[otra] - a.o[otra]), iv = a.o.v + f * (b.o.v - a.o.v);
  if (t.i !== t.j) B.e(`f = \\frac{${k} - ${k}_1}{${k}_2 - ${k}_1} = \\frac{${L(k, o[k])} - ${L(k, a.o[k])}}{${L(k, b.o[k])} - ${L(k, a.o[k])}} = ${LX(fmt(f, 4))}`);
  B.e(`\\begin{aligned}T &\\approx ${LV('T', it)}\\\\ ${otra} &\\approx ${otra}_f = ${LV(otra, io)}\\\\ v &\\approx v_f = ${LV('v', iv)}\\end{aligned}`);
  B.p(`Valor exacto con ${NOMBRE_EC}: $T = ${LV('T', o.T)}$, $${otra} = ${LV(otra, o[otra])}$, $v = ${LV('v', o.v)}$. La aproximación se desvía ${fmt(Math.abs(it - o.T), 2)} °C en la temperatura.`);
}
// Fase, tabla e interpolación según el par de datos conocido
function pasosPar(B, par, o) {
  const P = PARES[par];
  const pcL = `p_c = ${LV('p', W.pc)}`, TcL = `T_c = 101{,}03\\,{}^{\\circ}\\mathrm{C}`;
  if (par === 'px' || par === 'Tx') {
    const sat = par === 'px' ? W.satP(o.p) : W.satT(o.T);
    B.h('Fase');
    B.p(`Al dar el título, el estado está en la campana de saturación (${o.x <= 0 ? 'x = 0: líquido saturado' : o.x >= 1 ? 'x = 1: vapor saturado' : 'mezcla líquido-vapor'}). ` + (par === 'px' ? 'La temperatura es la de saturación a esa presión:' : 'La presión es la de saturación a esa temperatura:'));
    B.e(par === 'px' ? `T = T_{sat}(${LV('p', o.p)}) = ${LV('T', sat.T)}` : `p = p_{sat}(${LV('T', o.T)}) = ${LV('p', sat.p)}`);
    B.h(par === 'px' ? 'Tabla de saturación (por presiones)' : 'Tabla de saturación (por temperaturas)');
    B.e(tablaSat(sat));
    B.h('Propiedades de la mezcla');
    B.e(mezclaEqs(sat, o));
  } else if (par === 'pT') {
    B.h('Fase');
    if (o.p < W.pc) {
      const Ts = W.Tsat(o.p), liq = o.T < Ts;
      B.p('Se compara la temperatura con la de saturación a esa presión:');
      B.e(`T_{sat}(${LV('p', o.p)}) = ${LV('T', Ts)}`);
      if (liq) {
        B.p(`Como $T < T_{sat}$, es <b>líquido subenfriado</b> con ${fmt(Ts - o.T, 1)} K de subenfriamiento.`);
        B.h('Aproximación del líquido saturado');
        liquidoT(B, o);
      } else {
        B.p(`Como $T > T_{sat}$, es <b>vapor recalentado</b> con ${fmt(o.T - Ts, 1)} K de recalentamiento. Se usa la tabla de vapor recalentado a esa presión:`);
        const filas = filasVapor(o.p), t = tramo(filas, (f) => f.T, o.T);
        B.h('Tabla de vapor recalentado');
        if (t) interpT(B, filas, t, o, 'T');
      }
    } else {
      B.p(`Como $p \\ge ${pcL}$, no hay cambio de fase: ` + (o.T >= W.Tc ? `con $T \\ge ${TcL}$ el R134a es un <b>fluido supercrítico</b>.` : `con $T < ${TcL}$ se comporta como <b>líquido</b>.`));
      const filas = filasVapor(o.p), t = tramo(filas, (f) => f.T, o.T);
      B.h('Tabla a esa presión');
      if (t) interpT(B, filas, t, o, 'T');
    }
  } else if (par === 'ph' || par === 'ps') {
    const k = P.b, val = o[k];
    B.h('Fase');
    if (o.p < W.pc) {
      const sat = W.satP(o.p);
      B.p(`Se compara ${k} con los valores de saturación a esa presión, $T_{sat} = ${LV('T', sat.T)}$:`);
      B.e(`${k}_f = ${LV(k, sat.L[k])} \\qquad ${k}_g = ${LV(k, sat.V[k])}`);
      if (o.reg === 4) {
        B.p(`Como $${k}_f \\le ${k} \\le ${k}_g$, es una <b>mezcla</b> líquido-vapor a $T = T_{sat}$.`);
        B.h('Tabla de saturación');
        B.e(tablaSat(sat));
        B.h('Título y propiedades');
        B.e(`x = \\frac{${k} - ${k}_f}{${k}_{fg}} = \\frac{${L(k, val)} - ${L(k, sat.L[k])}}{${L(k, sat.V[k] - sat.L[k])}} = ${L('x', o.x)}`);
        B.e(mezclaEqs(sat, o, k));
      } else if (val < sat.L[k]) {
        B.p(`Como $${k} < ${k}_f$, es <b>líquido subenfriado</b>.`);
        B.h('Aproximación del líquido saturado');
        liquidoY(B, o, k);
      } else {
        B.p(`Como $${k} > ${k}_g$, es <b>vapor recalentado</b>.`);
        const filas = filasVapor(o.p), t = tramo(filas, (f) => f.o[k], val);
        B.h('Tabla de vapor recalentado');
        if (t) interpT(B, filas, t, o, k); else B.p('El valor queda fuera de las filas de la tabla.');
      }
    } else {
      B.p(`Como $p \\ge ${pcL}$, no hay cambio de fase y se busca directamente en la tabla a esa presión.`);
      const filas = filasVapor(o.p), t = tramo(filas, (f) => f.o[k], val);
      B.h('Tabla a esa presión');
      if (t) interpT(B, filas, t, o, k);
    }
  } else if (par === 'Ts') {
    B.h('Fase');
    if (o.T < W.Tc) {
      const sat = W.satT(o.T);
      B.p(`Se compara s con los valores de saturación a esa temperatura, $p_{sat} = ${LV('p', sat.p)}$:`);
      B.e(`s_f = ${LV('s', sat.L.s)} \\qquad s_g = ${LV('s', sat.V.s)}`);
      if (o.reg === 4) {
        B.p('Como $s_f \\le s \\le s_g$, es una <b>mezcla</b> líquido-vapor a $p = p_{sat}$.');
        B.h('Tabla de saturación');
        B.e(tablaSat(sat));
        B.h('Título y propiedades');
        B.e(`x = \\frac{s - s_f}{s_{fg}} = \\frac{${L('s', o.s)} - ${L('s', sat.L.s)}}{${L('s', sat.V.s - sat.L.s)}} = ${L('x', o.x)}`);
        B.e(mezclaEqs(sat, o, 's'));
      } else if (o.s < sat.L.s) {
        B.p('Como $s < s_f$, es <b>líquido subenfriado</b>. En el líquido la entropía apenas depende de la presión, así que con las tablas no se puede fijar p: hace falta la ecuación de estado.');
      } else {
        B.p('Como $s > s_g$, es <b>vapor recalentado</b>: se busca la presión a la que, a esa T, la entropía vale s.');
        B.h('Interpolación entre tablas de presión');
        const filas = filasP(o.T), t = tramo(filas, (f) => f.o.s, o.s);
        if (t) interpP(B, filas, t, o); else B.p('El valor queda fuera de las presiones de la tabla (0,06 a 1,6 MPa).');
      }
    } else {
      B.p(`Como $T \\ge ${TcL}$, no hay cambio de fase: se busca la presión a la que la entropía vale s.`);
      B.h('Interpolación entre tablas de presión');
      const filas = filasP(o.T), t = tramo(filas, (f) => f.o.s, o.s);
      if (t) interpP(B, filas, t, o); else B.p('El valor queda fuera de las presiones de la tabla.');
    }
  }
}
function construirPasos(i) {
  const bl = [];
  const B = { h: (s) => bl.push({ t: 'h', s }), p: (s) => bl.push({ t: 'p', s }), e: (s) => bl.push({ t: 'e', s }) };
  const row = state.rows[i], r = resueltos[i];
  if (!row || !r || !r.o) return bl;
  const o = r.o, P = PARES[row.par];
  const dato = (k) => (k === 'p' ? `p = ${LV('p', o.p)}` : k === 'T' ? `T = ${LV('T', o.T)}` : `${k} = ${LV(k, P.base ? o[k] : num(k === P.a ? row.a : row.b))}`);
  B.h(`Estado ${i + 1}: datos`);
  B.p((!r.ref ? `Se conocen $${dato(P.a)}$ y $${dato(P.b)}$.` : r.ref.id ? `Se conocen $${dato('p')}$, el estado de entrada ${r.ref.j + 1} y el rendimiento isoentrópico, $\\eta_s = ${LX(limpio(r.ref.eta * 100))}\\,\\%$.` : `Se conoce $${dato('p')}$ y que ${P.b === 's' ? 'la entropía' : 'la entalpía'} es la misma que en el estado ${r.ref.j + 1} (${P.b === 's' ? 'proceso isoentrópico' : 'estrangulamiento'}):`) + ` Entalpía y entropía con la referencia ${state.ref === 'IIR' ? 'IIR (h = 200 kJ/kg y s = 1 kJ/(kg·K) en el líquido saturado a 0 °C)' : 'ASHRAE (h = 0 y s = 0 en el líquido saturado a −40 °C, como en las tablas de Çengel)'}.`);
  if (r.ref && !r.ref.id) B.e(`${P.b}_{${i + 1}} = ${P.b}_{${r.ref.j + 1}} = ${LV(P.b, o[P.b])}`);
  if (r.ref && r.ref.id) {
    const { e, id, eta, sube } = r.ref, n = r.ref.j + 1, m = i + 1, lh = (x) => L('h', x), et = LX(fmt(eta, 4).replace(/0+$/, '').replace(/,$/, ''));
    B.h(`Estado ideal ${m}s: misma entropía que el estado ${n}`);
    B.p(`Con rendimiento isoentrópico, primero se calcula la salida ideal: el estado ${m}s, a $p = ${LV('p', o.p)}$ y con la entropía de la entrada.`);
    B.e(`s_{${m}s} = s_{${n}} = ${LV('s', e.s)}`);
    pasosPar(B, 'ps', id);
    B.h('Entalpía real a la salida');
    B.p(sube ? `La presión sube (${n}→${m}), así que es una bomba o un compresor: el trabajo real es mayor que el ideal.` : `La presión baja (${n}→${m}), así que es una turbina: el trabajo real es menor que el ideal.`);
    B.e(sube ? `\\eta_s = \\frac{h_{${m}s} - h_{${n}}}{h_{${m}} - h_{${n}}} \\;\\Rightarrow\\; h_{${m}} = h_{${n}} + \\frac{h_{${m}s} - h_{${n}}}{\\eta_s} = ${lh(e.h)} + \\frac{${lh(id.h)} - ${lh(e.h)}}{${et}} = ${LV('h', o.h)}`
      : `\\eta_s = \\frac{h_{${n}} - h_{${m}}}{h_{${n}} - h_{${m}s}} \\;\\Rightarrow\\; h_{${m}} = h_{${n}} - \\eta_s\\,(h_{${n}} - h_{${m}s}) = ${lh(e.h)} - ${et}\\cdot(${lh(e.h)} - ${lh(id.h)}) = ${LV('h', o.h)}`);
    B.p(`Con $p$ y $h_{${m}}$ se busca el estado real.`);
  }
  pasosPar(B, P.base || row.par, o);
  B.h('Resultado');
  B.e(`\\begin{aligned}T &= ${LV('T', o.T)} & p &= ${LV('p', o.p)}\\\\ v &= ${LV('v', o.v)} & u &= ${LV('u', o.u)}\\\\ h &= ${LV('h', o.h)} & s &= ${LV('s', o.s)}` + (o.reg === 4 ? `\\\\ x &= ${L('x', o.x)}` : '') + '\\end{aligned}');
  B.p(`Comprobación: $u = h - p\\,v = ${L('h', o.h)} - ${LX(fsig(o.p * 1000, 6))}\\cdot ${L('v', o.v)} = ${LV('u', o.u)}$ (con p en kPa). Valores exactos de ${NOMBRE_EC}.`);
  return bl;
}
let texSrc = '';
function inline(s) {
  return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : seg)).join('');
}
const htmlBloques = (bl) => bl.map((b) => b.t === 'h' ? `<h4>${esc(b.s)}</h4>` : b.t === 'p' ? `<p>${inline(b.s)}</p>` : `<div class="eq">${window.katex ? katex.renderToString(b.s, { displayMode: true, throwOnError: false }) : esc(b.s)}</div>`).join('');
const texBloques = (bl) => bl.map((b) => b.t === 'h' ? `\\subsection*{${b.s.replace(/→/g, '$\\to$').replace(/η_s/g, '$\\eta_s$')}}` : b.t === 'p' ? b.s.replace(/<\/?b>/g, '').split('$').map((seg, k) => (k % 2 ? seg : seg.replace(/%/g, '\\%').replace(/·/g, '$\\cdot$'))).join('$') : `\\[\n${b.s}\n\\]`).join('\n\n');
function pintarPasos() {
  const i = state.ver, r = resueltos[i], o = r && r.o;
  $('kpis').innerHTML = o ? [['Fase', faseTxt(o), ''], ['T', F.T(o.T), '°C'], ['p', F.p(o.p), U()], ['h', fmt(o.h, 1), 'kJ/kg'], ['s', fmt(o.s, 4), 'kJ/(kg·K)'], ['v', F.v(o.v), 'm³/kg']].concat(o.reg === 4 ? [['x', F.x(o.x), '']] : []).map(([k, v, u]) => `<div class="kpi"><small>${k}</small><b>${v}${u ? ` <i>${u}</i>` : ''}</b></div>`).join('') : '';
  const bl = construirPasos(i);
  if (!bl.length) { $('pasos').innerHTML = `<p class="hint">${state.rows.length ? 'Este estado no tiene solución: revisa sus datos.' : 'Añade un estado para ver su resolución.'}</p>`; texSrc = ''; return; }
  $('pasos').innerHTML = htmlBloques(bl);
  texSrc = texBloques(bl);
  $('tex-src').value = texSrc;
}

// ---------- balance del ciclo ----------
const TIPOS = { auto: 'Auto', adiab: 'Compresor', calor: 'Intercambiador', valv: 'Válvula' };
let texBal = '';
function procesos() {
  const n = resueltos.length, out = [];
  if (state.unir === 'no' || n < 2) return out;
  const m = state.unir === 'ciclo' && n > 2 ? n : n - 1;
  for (let k = 0; k < m; k++) {
    const i = k, j = (k + 1) % n, a = resueltos[i].o, b = resueltos[j].o;
    if (!a || !b) { out.push({ i, j, err: true }); continue; }
    const elegido = state.tipos[k] || 'auto';
    let tipo = elegido;
    if (tipo === 'auto') tipo = Math.abs(a.p - b.p) <= 1e-4 * b.p ? 'calor' : Math.abs(a.h - b.h) < 0.01 ? 'valv' : 'adiab';
    const dh = b.h - a.h;
    let q = 0, w = 0, nombre, etas = null, hs = null;
    if (tipo === 'calor') {
      q = dh;
      if (q >= 0) nombre = esLiq(a) || a.reg === 4 ? 'Evaporador' : 'Recalentador';
      else nombre = esLiq(b) || b.reg === 4 ? 'Condensador' : 'Enfriador de vapor';
    } else if (tipo === 'adiab') {
      w = -dh;
      nombre = w <= 0 ? (esLiq(a) ? 'Bomba' : 'Compresor') : 'Expansor';
      const id = W.pY(b.p, 's', a.s);
      if (!id.err) {
        hs = id.h;
        etas = Math.abs(b.s - a.s) < 5e-4 ? 1 : w >= 0 ? (a.h - b.h) / (a.h - hs) : (hs - a.h) / (b.h - a.h);
      }
    } else nombre = 'Válvula';
    out.push({ k, i, j, a, b, tipo, elegido, nombre, q, w, dh, etas, hs });
  }
  return out;
}
const MLAB = { m: 'Caudal másico ṁ (kg/s)', QL: 'Potencia frigorífica Q̇L (kW)', QH: 'Calor cedido Q̇H (kW)', W: 'Potencia del compresor Ẇc (kW)' };
function pintarBalance() {
  guardar();
  const pr = procesos(), dato = num(state.mdot);
  const ok = pr.filter((p) => !p.err), cerrado = state.unir === 'ciclo' && resueltos.length > 2;
  $('mdot-lab').textContent = MLAB[state.mtipo];
  $('bal-hint').textContent = state.unir === 'no' ? 'Elige «Unir estados: en orden y cerrar ciclo» para tratar los estados como un ciclo, o «en orden» para una serie de procesos.' : 'Cada proceso es un equipo en régimen estacionario: q − w = h(salida) − h(entrada), en kJ/kg. q > 0 entra calor al refrigerante, w > 0 sale trabajo (en el compresor w < 0).';
  if (!pr.length) { $('tbal').innerHTML = ''; $('bal-kpis').innerHTML = ''; $('bal-aviso').textContent = ''; $('pasos-bal').innerHTML = ''; texBal = ''; return; }
  const qL = ok.reduce((t, p) => t + Math.max(0, p.q), 0), qH = ok.reduce((t, p) => t + Math.max(0, -p.q), 0);
  const wOut = ok.reduce((t, p) => t + Math.max(0, p.w), 0), wIn = ok.reduce((t, p) => t + Math.max(0, -p.w), 0);
  const wc = wIn - wOut; // trabajo neto consumido
  // caudal
  let md = NaN;
  if (isFinite(dato) && dato > 0) {
    if (state.mtipo === 'm') md = dato;
    else if (state.mtipo === 'QL' && qL > 0) md = dato / qL;
    else if (state.mtipo === 'QH' && qH > 0) md = dato / qH;
    else if (state.mtipo === 'W' && wc > 0) md = dato / wc;
  }
  const conM = isFinite(md) && md > 0;
  const kw = (x) => fmt(x * md, Math.abs(x * md) < 10 ? 3 : 2) + ' kW';
  $('tbal').innerHTML = `<tr><th>Proceso</th><th>Tipo</th><th>Equipo</th><th>q (kJ/kg)</th><th>w (kJ/kg)</th>${conM ? '<th>Q̇</th><th>Ẇ</th>' : ''}<th>η<sub>s</sub></th></tr>` + pr.map((p, k) => {
    if (p.err) return `<tr><td>${p.i + 1}→${p.j + 1}</td><td colspan="${conM ? 7 : 5}" style="text-align:left;color:var(--red)">Falta algún estado válido.</td></tr>`;
    const sel = `<select data-k="${k}" aria-label="Tipo del proceso ${p.i + 1} a ${p.j + 1}">${Object.entries(TIPOS).map(([v, l]) => `<option value="${v}"${p.elegido === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const eta = p.etas == null ? '—' : p.etas === 1 ? 'ideal' : fmt(p.etas * 100, 1) + ' %';
    return `<tr><td>${p.i + 1}→${p.j + 1}</td><td>${sel}</td><td>${p.nombre}</td><td>${fmt(p.q, 2)}</td><td>${fmt(p.w, 2)}</td>${conM ? `<td>${p.q ? kw(p.q) : '—'}</td><td>${p.w ? kw(p.w) : '—'}</td>` : ''}<td>${eta}</td></tr>`;
  }).join('');
  const frig = cerrado && wc > 0 && qL > 0;
  // temperaturas de evaporación y condensación
  const ps = resueltos.filter((r) => r.o).map((r) => r.o.p), pLo = Math.min(...ps), pHi = Math.max(...ps);
  const TL = W.Tsat(pLo), TH = pHi < W.pc ? W.Tsat(pHi) : NaN;
  const copR = qL / wc, copBC = qH / wc, copC = TL / (TH - TL);
  const cierre = (qL - qH) + wc;
  const avisos = [];
  if (pr.some((p) => p.err)) avisos.push('Hay procesos con estados sin resolver: el balance no está completo.');
  if (ok.some((p) => p.tipo === 'valv' && Math.abs(p.dh) > 0.05)) avisos.push('Algún proceso marcado como válvula cambia de entalpía: en una válvula h se conserva, revisa sus estados.');
  if (ok.some((p) => p.etas != null && p.etas > 1.0005)) avisos.push('Algún equipo adiabático tiene un rendimiento isoentrópico mayor del 100 %: su entropía disminuye, lo que es imposible sin quitar calor.');
  if (cerrado && Math.abs(cierre) > 0.05) avisos.push(`Σq − Σw = ${fmt(cierre, 2)} kJ/kg: no cierra porque hay válvulas con Δh ≠ 0.`);
  if (!cerrado) avisos.push('Los procesos no forman un ciclo cerrado: se suman q y w, pero el COP solo tiene sentido en un ciclo.');
  if (isFinite(dato) && dato > 0 && !conM) avisos.push('No se puede calcular el caudal con ese dato: el ciclo no tiene ese calor o ese trabajo.');
  if (ok.some((p) => p.nombre === 'Compresor' && p.a.reg === 4 && p.a.x < 0.999)) avisos.push('El refrigerante entra húmedo al compresor: en la práctica se evita porque las gotas de líquido lo dañan.');
  $('bal-aviso').textContent = avisos.join(' ');
  const K2 = [];
  if (frig) {
    K2.push(['COP frigorífico', fmt(copR, 2), '', 'ac'], ['COP bomba de calor', fmt(copBC, 2), '', '']);
    if (isFinite(copC) && copC > 0) K2.push(['COP de Carnot (frig.)', fmt(copC, 2), '', '']);
  }
  K2.push(['q_L evaporador', fmt(qL, 1), 'kJ/kg', ''], ['q_H condensador', fmt(qH, 1), 'kJ/kg', ''], ['w compresor', fmt(wc, 1), 'kJ/kg', '']);
  if (frig) K2.push(['Relación de compresión', fmt(pHi / pLo, 2), '', '']);
  if (conM) {
    K2.push(['Caudal ṁ', fsig(md, 4), 'kg/s', state.mtipo !== 'm' ? 'ac' : ''], ['Q̇_L', fmt(qL * md, 2), 'kW', ''], ['Q̇_L', fmt(qL * md / 3.517, 2), 'TR', ''], ['Ẇ compresor', fmt(wc * md, 2), 'kW', '']);
    const c1 = ok.find((p) => p.nombre === 'Compresor');
    if (c1) K2.push(['Caudal volumétrico de aspiración', fmt(md * c1.a.v * 3600, 2), 'm³/h', '']);
  }
  $('bal-kpis').innerHTML = K2.map(([k, v, u, c]) => `<div class="kpi ${c}"><small>${k.replace(/_([LH])/g, '<sub>$1</sub>')}</small><b>${v}${u ? ` <i>${u}</i>` : ''}</b></div>`).join('');
  // paso a paso
  const bl = [], B = { h: (x) => bl.push({ t: 'h', s: x }), p: (x) => bl.push({ t: 'p', s: x }), e: (x) => bl.push({ t: 'e', s: x }) };
  const lh = (x) => LX(fmt(x, 2)), U1 = '\\,\\mathrm{kJ/kg}', lmd = LX(fsig(md, 4));
  const lkw = (x) => LX(fmt(x, 2)) + '\\,\\mathrm{kW}';
  B.h('Primer principio en cada equipo');
  B.p('Régimen estacionario, una entrada y una salida, por unidad de masa y despreciando las energías cinética y potencial:');
  B.e('q - w = h_{s} - h_{e}');
  for (const p of ok) {
    const e = p.i + 1, sa = p.j + 1;
    B.h(`Proceso ${e}→${sa}: ${p.nombre.toLowerCase()}`);
    if (p.tipo === 'calor') {
      B.p(`Intercambio de calor sin trabajo de eje ($w = 0$)${Math.abs(p.a.p - p.b.p) > 1e-4 * p.b.p ? ', con una caída de presión que no afecta al balance' : ', a presión constante'}${p.q >= 0 ? '. El refrigerante absorbe calor' : '. El signo negativo indica que el calor sale del refrigerante'}:`);
      B.e(`q_{${e}${sa}} = h_{${sa}} - h_{${e}} = ${lh(p.b.h)} - ${lh(p.a.h)} = ${lh(p.q)}${U1}`);
    } else if (p.tipo === 'adiab') {
      B.p(`Equipo adiabático ($q = 0$)${p.w < 0 ? '. El trabajo es negativo porque se consume' : ''}:`);
      B.e(`w_{${e}${sa}} = h_{${e}} - h_{${sa}} = ${lh(p.a.h)} - ${lh(p.b.h)} = ${lh(p.w)}${U1}`);
      if (p.etas === 1) B.p(`Como $s_{${sa}} = s_{${e}}$, la compresión es isoentrópica (ideal).`);
      else if (p.etas != null) {
        B.p(`La entropía cambia ($s_{${e}} = ${L('s', p.a.s)}$, $s_{${sa}} = ${L('s', p.b.s)}$), así que no es ideal. El estado isoentrópico ${sa}s está a $p_{${sa}}$ con $s = s_{${e}}$, y $h_{${sa}s} = ${lh(p.hs)}${U1}$:`);
        B.e(p.w >= 0 ? `\\eta_s = \\frac{h_{${e}} - h_{${sa}}}{h_{${e}} - h_{${sa}s}} = \\frac{${lh(p.a.h)} - ${lh(p.b.h)}}{${lh(p.a.h)} - ${lh(p.hs)}} = ${LX(fmt(p.etas * 100, 1))}\\,\\%` : `\\eta_s = \\frac{h_{${sa}s} - h_{${e}}}{h_{${sa}} - h_{${e}}} = \\frac{${lh(p.hs)} - ${lh(p.a.h)}}{${lh(p.b.h)} - ${lh(p.a.h)}} = ${LX(fmt(p.etas * 100, 1))}\\,\\%`);
      }
    } else {
      B.p('Estrangulamiento en la válvula de expansión: sin calor ni trabajo, así que la entalpía se conserva:');
      B.e(`h_{${sa}} = h_{${e}} = ${lh(p.a.h)}${U1}, \\qquad q = w = 0`);
      if (p.b.reg === 4) B.p(`A la salida es una mezcla con título $x_{${sa}} = ${L('x', p.b.x)}$: el ${fmt(p.b.x * 100, 1)} % del refrigerante se ha evaporado en la válvula y ya no enfría en el evaporador.`);
    }
  }
  B.h('Totales');
  const qs = ok.filter((p) => p.q > 0), qo = ok.filter((p) => p.q < 0), cs = ok.filter((p) => p.w < 0), es = ok.filter((p) => p.w > 0);
  const suma = (arr, f) => arr.length ? arr.map((p) => lh(Math.abs(f(p)))).join(' + ') : '0';
  const igual = (arr, f, tot) => (arr.length > 1 ? suma(arr, f) + ' = ' : '') + lh(tot);
  B.e(`\\begin{aligned}q_L &= ${igual(qs, (p) => p.q, qL)}${U1}\\\\ q_H &= ${igual(qo, (p) => p.q, qH)}${U1}\\\\ w_c &= ${es.length ? suma(cs, (p) => p.w) + ' - (' + suma(es, (p) => p.w) + ') = ' + lh(wc) : igual(cs, (p) => p.w, wc)}${U1}\\end{aligned}`);
  if (cerrado) B.p(`Comprobación: en un ciclo $q_H = q_L + w_c = ${lh(qL)} + ${lh(wc)} = ${lh(qL + wc)}${U1}$.`);
  if (frig) {
    B.h('Coeficientes de operación');
    B.e(`\\begin{aligned}COP_R &= \\frac{q_L}{w_c} = \\frac{${lh(qL)}}{${lh(wc)}} = ${LX(fmt(copR, 2))}\\\\ COP_{BC} &= \\frac{q_H}{w_c} = \\frac{${lh(qH)}}{${lh(wc)}} = ${LX(fmt(copBC, 2))}\\end{aligned}`);
    if (isFinite(copC) && copC > 0) {
      B.p(`Para comparar, un ciclo de Carnot inverso entre la temperatura de evaporación, $T_L = T_{sat}(${LV('p', pLo)}) = ${LV('T', TL)}$, y la de condensación, $T_H = T_{sat}(${LV('p', pHi)}) = ${LV('T', TH)}$:`);
      B.e(`COP_{R,Carnot} = \\frac{T_L}{T_H - T_L} = \\frac{${LX(fmt(TL, 2))}\\,\\mathrm{K}}{${LX(fmt(TH, 2))} - ${LX(fmt(TL, 2))}\\,\\mathrm{K}} = ${LX(fmt(copC, 2))}`);
      B.p(`El ciclo alcanza el ${fmt(copR / copC * 100, 0)} % del COP de Carnot: se pierde en la válvula (estrangulamiento irreversible) y en la compresión del vapor recalentado${ok.some((p) => p.etas != null && p.etas < 0.9995) ? ', además de las irreversibilidades del compresor real' : ''}.`);
    }
  }
  if (conM) {
    B.h('Potencias');
    if (state.mtipo !== 'm') {
      const [Qs, qs2, v] = state.mtipo === 'QL' ? ['\\dot Q_L', 'q_L', qL] : state.mtipo === 'QH' ? ['\\dot Q_H', 'q_H', qH] : ['\\dot W_c', 'w_c', wc];
      B.p('El caudal se obtiene del dato de potencia:');
      B.e(`\\dot m = \\frac{${Qs}}{${qs2}} = \\frac{${LX(fmt(dato, 3).replace(/,?0+$/, ''))}\\,\\mathrm{kW}}{${lh(v)}${U1}} = ${lmd}\\,\\mathrm{kg/s}`);
    }
    B.e(`\\begin{aligned}\\dot Q_L &= \\dot m\\,q_L = ${lmd}\\cdot ${lh(qL)} = ${lkw(qL * md)} = ${LX(fmt(qL * md / 3.517, 2))}\\,\\mathrm{TR}\\\\ \\dot Q_H &= \\dot m\\,q_H = ${lmd}\\cdot ${lh(qH)} = ${lkw(qH * md)}\\\\ \\dot W_c &= \\dot m\\,w_c = ${lmd}\\cdot ${lh(wc)} = ${lkw(wc * md)}\\end{aligned}`);
    const c1 = ok.find((p) => p.nombre === 'Compresor');
    if (c1) B.p(`Caudal volumétrico a la entrada del compresor: $\\dot V = \\dot m\\,v_{${c1.i + 1}} = ${lmd}\\cdot ${L('v', c1.a.v)} = ${LX(fsig(md * c1.a.v, 4))}\\,\\mathrm{m^3/s} = ${LX(fmt(md * c1.a.v * 3600, 2))}\\,\\mathrm{m^3/h}$.`);
  }
  $('pasos-bal').innerHTML = htmlBloques(bl);
  texBal = texBloques(bl);
  $('tex-bal').value = texBal;
}
$('tbal').addEventListener('change', (ev) => { const k = ev.target.dataset.k; if (k == null) return; state.tipos[+k] = ev.target.value; pintarBalance(); });
$('mdot').addEventListener('input', (ev) => { state.mdot = ev.target.value; pintarBalance(); });
$('mtipo').addEventListener('change', (ev) => { state.mtipo = ev.target.value; pintarBalance(); });
async function copiar(b, txt, area) {
  try { await navigator.clipboard.writeText(txt); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $(area); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
}
$('copiar-bal').addEventListener('click', (ev) => copiar(ev.currentTarget, texBal, 'tex-bal'));

// ---------- eventos ----------
$('ted').addEventListener('input', (ev) => {
  const t = ev.target, i = +t.dataset.i, c = t.dataset.c;
  if (!state.rows[i] || !c) return;
  const r = state.rows[i], antes = PARES[r.par];
  r[c] = t.value;
  if (c === 'par') {
    const P = PARES[r.par], o = resueltos[i] && resueltos[i].o;
    // al pasar a un par con referencia se propone el estado anterior; al volver, el valor que tenía
    if (P.base && !antes.base) r.b = i > 0 ? String(i) : '';
    if (!P.base && antes.base) r.b = o ? limpio(P.b === 'T' ? o.T - K : P.b === 'x' ? (o.reg === 4 ? o.x : 1) : o[P.b]) : '';
    if (r.par === 'pis') r.c ||= '85'; else delete r.c;
  }
  if (c === 'par') { pintarTabla(); const nx = $(`r${i}-a`); if (nx) nx.focus(); }
  state.ver = i;
  calcular();
});
$('ted').addEventListener('click', (ev) => {
  const d = ev.target.closest('[data-del]'); if (!d) return;
  const q = +d.dataset.del + 1;
  state.rows.splice(q - 1, 1);
  for (const r of state.rows) if (PARES[r.par].base) { const n = num(r.b); if (n === q) r.b = ''; else if (n > q) r.b = String(n - 1); }
  state.tipos = [];
  if (state.ver >= state.rows.length) state.ver = Math.max(0, state.rows.length - 1);
  pintarTabla(); calcular();
});
$('add').addEventListener('click', () => {
  const last = state.rows[state.rows.length - 1];
  state.rows.push(last ? { ...last } : { par: 'pT', a: limpio(pU(0.2)), b: '0' });
  state.ver = state.rows.length - 1; pintarTabla(); calcular();
  const nx = $(`r${state.ver}-a`); if (nx) nx.focus();
});
$('vaciar').addEventListener('click', () => { state.rows = []; state.tipos = []; state.ver = 0; pintarTabla(); calcular(); });
$('tres').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-ver]'); if (!tr) return; state.ver = +tr.dataset.ver; guardar(); pintarResultados(); pintarPasos(); dibujar(); });
$('ver').addEventListener('change', (ev) => { state.ver = +ev.target.value; guardar(); pintarResultados(); pintarPasos(); dibujar(); });
$('up').addEventListener('change', (ev) => {
  const viejo = U(), nuevo = ev.target.value, f = FP[viejo] / FP[nuevo];
  for (const r of state.rows) { const P = PARES[r.par]; if (P.a === 'p') { const v = num(r.a); if (isFinite(v)) r.a = limpio(v * f); } }
  state.unit = nuevo; pintarTabla(); calcular();
});
function aplicarRef(nueva, convertir) {
  const L0 = W.satT(273.15).L, h0 = L0.h, s0 = L0.s;
  W.setRef(nueva);
  const L1 = W.satT(273.15).L, dh = L1.h - h0, ds = L1.s - s0;
  if (convertir) for (const r of state.rows) {
    if (r.par === 'ph') { const v = num(r.b); if (isFinite(v)) r.b = dec(v + dh, 3); }
    if (r.par === 'ps' || r.par === 'Ts') { const v = num(r.b); if (isFinite(v)) r.b = dec(v + ds, 5); }
  }
  state.ref = nueva;
}
$('ref').addEventListener('change', (ev) => {
  aplicarRef(ev.target.value, true);
  cacheProc.clear(); pin = null; lect.hidden = true;
  pintarTabla();
  $('cargando').textContent = 'Recalculando las líneas del diagrama…';
  setTimeout(() => { precalcular(); $('cargando').textContent = ''; calcular(); }, 20);
});
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { cargarEjemplo(n); sincronizar(); pintarTabla(); calcular(); }, true); ev.target.value = ''; });
$('vista').addEventListener('change', (ev) => { state.vista = ev.target.value; guardar(); pin = null; lect.hidden = true; dibujar(); });
$('unir').addEventListener('change', (ev) => { state.unir = ev.target.value; pintarBalance(); dibujar(); });
for (const k of ['T', 's', 'x', 'v']) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujar(); });
$('copiar-tex').addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); copiar(ev.currentTarget, texSrc, 'tex-src'); });
function sincronizar() {
  $('up').value = state.unit; $('ref').value = state.ref; $('vista').value = state.vista; $('unir').value = state.unir;
  for (const k of ['T', 's', 'x', 'v']) $('o-' + k).checked = !!state.op[k];
  $('mtipo').value = state.mtipo; $('mdot').value = state.mdot || '';
  $('nota-ej').textContent = state.ej && ['ideal', 'real', 'subenf', 'bomba', 'valv'].includes(state.ej) ? ejemplo(state.ej).nota : '';
}

// ---------- informe en PDF, enlace y copia de los datos ----------
function descripcion(r) {
  const P = PARES[r.par], u = (k) => (unidad(k) ? ' ' + unidad(k) : ''), c = (v) => esc(String(v).replace('.', ','));
  const a = `${P.a} = ${c(r.a)}${u(P.a)}`;
  if (r.par === 'pis') return `${a}; desde el estado ${c(r.b)} con η<sub>s</sub> = ${c(r.c)} %`;
  if (P.base) return `${a}; misma ${P.b} que el estado ${c(r.b)}`;
  return `${a}; ${P.b} = ${c(r.b)}${u(P.b)}`;
}
Informe.boton($('acciones'), () => {
  if (!D.listo) return 'Espera a que termine el cálculo.';
  if (!resueltos.some((r) => r.o)) return 'Añade al menos un estado válido antes de exportar.';
  const pasos = document.createElement('div');
  // solo los estados resueltos, uno detrás de otro
  pasos.innerHTML = resueltos.map((_, i) => htmlBloques(construirPasos(i))).join('');
  const md = num(state.mdot), bal = $('pasos-bal').childElementCount > 0;
  return {
    titulo: 'Ciclo de R134a', nombre: 'r134a', pie: 'la calculadora de R134a',
    filas: [['Referencia de h y s', state.ref], ['Estados', state.rows.map((r, i) => `${i + 1}. ${descripcion(r)}`).join('<br>')]].concat(md > 0 ? [['Dato', `${MLAB[state.mtipo]}: ${esc(state.mdot)}`]] : []),
    figuras: [[svg, 'Diagrama presión-entalpía']], tituloFiguras: 'Diagrama',
    tablas: [['Propiedades de los estados', $('tres')]].concat(bal ? [['Balance', $('tbal')]] : []),
    kpis: bal ? [$('bal-kpis')] : [$('kpis')],
    pasos: [['Balance paso a paso', $('pasos-bal')], ['Resolución de cada estado', pasos]],
  };
});
const X = Extras.iniciar({
  clave: 'r134a-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => { cacheProc.clear(); pin = null; lect.hidden = true; start(d); },
  huella: (d) => ({ rows: d.rows, unit: d.unit, unir: d.unir, tipos: d.tipos, mdot: d.mdot }), vacio: (d) => !d.rows.length,
});

function start(d) {
  state = DEF();
  if (!d || !Array.isArray(d.rows)) d = guardado();
  if (d && Array.isArray(d.rows)) Object.assign(state, d, { op: { ...state.op, ...(d.op || {}) }, tipos: Array.isArray(d.tipos) ? d.tipos : [] });
  if (state.ref !== 'IIR') state.ref = 'ASHRAE';
  if (!MLAB[state.mtipo]) state.mtipo = 'm';
  W.setRef(state.ref);
  if (!(d && Array.isArray(d.rows))) cargarEjemplo('ideal');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  if (state.ej && JSON.stringify(state.rows) === JSON.stringify(filasDe(ejemplo(state.ej)))) X.marcarEjemplo();
  sincronizar(); pintarTabla();
  resueltos = state.rows.map(() => ({ err: '…' }));
  dibujar();
  setTimeout(() => {
    precalcular();
    $('cargando').textContent = '';
    calcular();
  }, 30);
}
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'ideal'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
