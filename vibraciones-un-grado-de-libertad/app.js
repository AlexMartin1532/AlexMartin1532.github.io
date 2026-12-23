{
const V = Vibra, { N } = V;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const NS = 'http://www.w3.org/2000/svg', PI = Math.PI;

const TXT = ['lu', 'ku', 'wu', 'kt', 'ct', 'exc', 'fn'];
const NUM = ['m', 'k', 'dst', 'k1', 'k2', 'k3', 'E', 'I', 'L', 'c', 'z', 'x1', 'xn', 'n', 'F0', 'm0', 'e', 'Y', 'w', 'tr', 'x0', 'v0', 't', 'tf'];
const CAMPOS = [...TXT, ...NUM];
const BASE = {
  lu: 'mm', ku: 'N/m', wu: 'rad/s', kt: 'k', ct: 'c', exc: 'f', fn: 'cos',
  m: '10', k: '4000', dst: '5', k1: '2000', k2: '2000', k3: '', E: '210', I: '100', L: '2',
  c: '40', z: '0,1', x1: '20', xn: '5', n: '4', F0: '100', m0: '0,5', e: '40', Y: '10', w: '30', tr: '', x0: '0', v0: '0', t: '', tf: '',
};
const EJ = {
  fue: { modo: 'for', f: {}, nota: 'Masa de 10 kg con una fuerza de 100 N a 30 rad/s. Como r = 1,5, la amplitud es 19,4 mm, menor que los 25 mm de la deformación estática. Pulsa sobre la curva de resonancia en r = 1 para ver cómo crece.' },
  lib: { modo: 'lib', f: { m: '5', k: '2000', x0: '20', v0: '300' }, nota: 'Se separa la masa 20 mm y se suelta con 300 mm/s. Sale una amplitud de 25 mm y una fase de 36,87°.' },
  amo: { modo: 'amo', f: { m: '5', k: '2000', c: '20', x0: '20' }, nota: 'Con ζ = 0,1, cada máximo es el 53 % del anterior.' },
  dec: { modo: 'amo', f: { m: '5', k: '2000', ct: 'd', x0: '20' }, nota: 'En un registro, la amplitud baja de 20 a 5 mm en 4 ciclos. El decremento logarítmico da ζ = 0,055.' },
  crit: { modo: 'amo', f: { m: '5', k: '2000', c: '200', x0: '20' }, nota: 'c es igual al valor crítico, 200 N·s/m. La masa vuelve al equilibrio sin pasarse.' },
  sob: { modo: 'amo', f: { m: '5', k: '2000', c: '500', x0: '20' }, nota: 'ζ = 2,5. Tampoco oscila, pero tarda más que con el amortiguamiento crítico.' },
  res: { modo: 'for', f: { c: '0', w: '20', F0: '20' }, nota: 'Sin amortiguamiento y con ω = ωn, la amplitud crece en cada ciclo sin límite.' },
  bat: { modo: 'for', f: { c: '0', w: '22', F0: '20' }, nota: 'Sin amortiguamiento y con dos frecuencias muy próximas, 20 y 22 rad/s, la amplitud sube y baja cada 3,14 s.' },
  mot: { modo: 'for', f: { m: '120', kt: 'bi', E: '210', I: '450', L: '3', ct: 'z', z: '0,04', exc: 'd', m0: '0,8', e: '60', w: '1200', wu: 'rpm' }, nota: 'Motor de 120 kg en el centro de una viga biapoyada de 3 m. A 1200 rpm queda cerca de la resonancia: busca en la curva a qué velocidad convendría trabajar.' },
  cam: { modo: 'for', f: { lu: 'cm', m: '350', k: '30', ku: 'kN/m', ct: 'z', z: '0,3', exc: 'b', Y: '3', w: '2,5', wu: 'Hz', fn: 'sin' }, nota: 'Un cuarto de coche (350 kg) sobre ondulaciones de 3 cm. A 72 km/h con una onda cada 8 m, la frecuencia es 20/8 = 2,5 Hz.' },
  ais: { modo: 'for', f: { m: '200', k: '500', ku: 'kN/m', ct: 'z', z: '0,05', exc: 'd', m0: '1', e: '50', w: '1500', wu: 'rpm', tr: '10' }, nota: 'Una máquina de 200 kg gira a 1500 rpm. Al final de la resolución sale la rigidez de los apoyos para que al suelo llegue solo el 10 % de la fuerza.' },
};

let state, sol = null, texSrc = '';
let reloj = 0, andando = !matchMedia('(prefers-reduced-motion: reduce)').matches, ultimo = 0, visible = true, sis = null, gt = null, gf = null, datos = null;
const DEF = () => ({ modo: 'for', f: { ...BASE }, g: 0, curva: 0, vel: 0, ej: 'fue' });
const guardar = () => { try { localStorage.setItem('vibra-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
function cargarEjemplo(n) { const e = EJ[n]; state.modo = e.modo; state.f = { ...BASE, ...e.f }; state.ej = n; state.curva = 0; }
const ver = (id, si) => { $(id).parentElement.hidden = !si; };

// ---------- formulario ----------
// todo: escribe también en el campo con el foco (al deshacer, abrir un enlace o cargar un ejemplo)
function sincronizar(todo) {
  const f = state.f, u = f.lu;
  document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === state.modo)));
  document.querySelectorAll('[data-si]').forEach((e) => (e.hidden = !e.dataset.si.split(' ').includes(state.modo)));
  for (const k of CAMPOS) { const el = $(k); if (todo || document.activeElement !== el || el.tagName === 'SELECT') el.value = f[k] ?? ''; }
  const muelles = f.kt === 'par' || f.kt === 'ser', viga = f.kt === 'vol' || f.kt === 'bi';
  ver('k', f.kt === 'k'); ver('dst', f.kt === 'dst'); ver('ku', f.kt === 'k' || muelles);
  for (const k of ['k1', 'k2', 'k3']) ver(k, muelles);
  for (const k of ['E', 'I', 'L']) ver(k, viga);
  ver('c', f.ct === 'c'); ver('z', f.ct === 'z'); for (const k of ['x1', 'xn', 'n']) ver(k, f.ct === 'd');
  ver('F0', f.exc === 'f'); ver('m0', f.exc === 'd'); ver('e', f.exc === 'd'); ver('Y', f.exc === 'b');
  const lab = (k, t) => { $(k).previousElementSibling.textContent = t; };
  lab('dst', `Deflexión δst (${u})`); lab('x1', `Amplitud x₁ (${u})`); lab('Y', `Amplitud de la base Y (${u})`);
  lab('x0', `Desplazamiento x₀ (${u})`); lab('v0', `Velocidad v₀ (${u}/s)`);
  lab('w', f.wu === 'rpm' ? 'Velocidad de giro' : f.wu === 'Hz' ? 'Frecuencia f' : 'Frecuencia ω');
  $('vel').value = state.vel;
  $('nota-ej').textContent = EJ[state.ej] ? EJ[state.ej].nota : '';
}

function calcular() {
  const c = { modo: state.modo };
  for (const k of TXT) c[k] = state.f[k];
  let malo = '';
  for (const k of NUM) { c[k] = num(state.f[k]); if (state.f[k] !== '' && Number.isNaN(c[k]) && !$(k).closest('[hidden]')) malo = malo || $(k).previousElementSibling.textContent; }
  sol = malo ? { err: `«${malo.replace(/ \((?!%).*$/, '')}» debe ser un número.` } : V.resolver(c);
  $('error').hidden = !sol.err;
  if (sol.err) { $('error').textContent = sol.err; sol = null; }
  guardar();
  if (sol) muestrear();
  pintar();
}
function muestrear() {
  const n = sol.muestras, P = [];
  for (let i = 0; i <= n; i++) { const t = sol.tf * i / n; P.push([t, ...sol.f(t)]); }
  datos = P;
  reloj = Math.min(reloj, sol.tf);
}
function pintar() {
  $('figs').hidden = !sol;
  $('avisos').textContent = sol ? sol.avisos.join(' ') : '';
  pintarKpis(); pintarTabla(); pintarPasos(); pintarBotones(); dibujarTodo();
}

// ---------- resultados ----------
const F3 = (x) => N(x, 4);
const U = () => state.f.lu;
const enU = (x) => N(x / sol.lu, 4);
function pintarKpis() {
  if (!sol) { $('kpis').innerHTML = ''; return; }
  const k = (v, un, t, cl = '') => `<div class="kpi ${cl}"><b>${v}${un ? `<i> ${un}</i>` : ''}</b><small>${t}</small></div>`;
  const s = sol, u = esc(U());
  let h = k(F3(s.wn), 'rad/s', `ω<sub>n</sub> (${F3(s.fn)} Hz)`);
  if (state.modo === 'for') {
    h += k(F3(s.r), '', 'r = ω/ω<sub>n</sub>', !s.reso && s.r > 0.8 && s.r < 1.2 ? 'mal' : '') + k(F3(s.z), '', `ζ, ${s.regTxt.toLowerCase()}`);
    if (s.reso) h += k('∞', '', 'Amplitud X (resonancia)', 'mal') + k(enU(PI * s.Feq / s.k), u, 'Aumento por ciclo', 'mal');
    else {
      h += k(enU(s.X), u, 'Amplitud X permanente') + k(F3(s.fi * 180 / PI), '°', 'Desfase φ');
      h += k(F3(s.TR), '', state.f.exc === 'b' ? 'Transmisibilidad X/Y' : 'Transmisibilidad F<sub>T</sub>/F<sub>0</sub>') + k(F3(s.FT), 'N', state.f.exc === 'b' ? 'Fuerza sobre la masa' : 'Fuerza al suelo F<sub>T</sub>');
      if (state.f.exc === 'b') h += k(enU(s.Z), u, 'Recorrido relativo Z');
      if (s.ais) h += k(F3(s.ais.k / 1000), 'kN/m', `k para T<sub>R</sub> = ${N(s.ais.T * 100)} %`);
    }
  } else {
    h += k(F3(s.T), 's', 'Periodo T<sub>n</sub>');
    if (state.modo === 'amo') h += k(F3(s.z), '', `ζ, ${s.regTxt.toLowerCase()}`) + k(F3(s.cc), 'N·s/m', 'c crítico');
    if (s.reg === 'sin') h += k(enU(s.H.A), u, 'Amplitud X') + k(enU(s.vm), u + '/s', 'Velocidad máxima') + k(enU(s.am), u + '/s²', 'Aceleración máxima');
    if (s.reg === 'sub') h += k(F3(s.wd), 'rad/s', 'ω<sub>d</sub>') + k(F3(s.dl), '', 'Decremento δ') + k(F3(s.t5), 's', 'Tiempo hasta el 5 %');
  }
  if (s.inst) h += k(enU(s.inst.x), u, `x en t = ${N(s.inst.t)} s`);
  $('kpis').innerHTML = h;
}
const CURVAS = {
  f: [['M', 'X/δ₀', 'Factor de amplificación X/δ₀'], ['T', 'Fuerza al suelo', 'Transmisibilidad F_T/F₀']],
  d: [['R', 'mX/(m₀e)', 'Amplitud mX/(m₀e)'], ['T', 'Fuerza al suelo', 'Transmisibilidad F_T/F₀']],
  b: [['T', 'X/Y', 'Transmisibilidad X/Y'], ['R', 'Z/Y (relativo)', 'Movimiento relativo Z/Y']],
};
function pintarTabla() {
  const t = $('tab'), u = sol && esc(U());
  $('caja-tab').hidden = !sol || (state.modo !== 'for' && !(sol.picos && sol.picos.length));
  t.innerHTML = '';
  if ($('caja-tab').hidden) return;
  if (state.modo !== 'for') {
    $('t-tab').textContent = 'Máximos sucesivos';
    $('h-tab').textContent = 'El cociente entre dos máximos seguidos es siempre el mismo, e elevado a δ.' + (sol.picos[0].t === 0 ? '' : ' Se cuentan desde el primer máximo después de t = 0.');
    t.innerHTML = `<thead><tr><th>Máximo</th><th>t (s)</th><th>x (${u})</th><th>x anterior / x</th></tr></thead><tbody>` + sol.picos.map((p, i) => `<tr><td>${i + 1}</td><td>${F3(p.t)}</td><td>${enU(p.x)}</td><td>${i ? F3(sol.picos[i - 1].x / p.x) : '—'}</td></tr>`).join('') + '</tbody>';
    return;
  }
  const b = state.f.exc === 'b', tp = CURVAS[state.f.exc][0][0], ref = b ? sol.Y : sol.reso ? (state.f.exc === 'd' ? num(state.f.m0) * num(state.f.e) * 1e-3 / sol.m : sol.Feq / sol.k) : sol.dst;
  const rs = [0.25, 0.5, 0.75, 1, Math.SQRT2, 2, 3];
  if (!rs.some((r) => Math.abs(r - sol.r) < 1e-6)) rs.push(sol.r);
  rs.sort((a, c) => a - c);
  $('t-tab').textContent = 'Qué pasa a otras velocidades';
  $('h-tab').textContent = 'Régimen permanente con el mismo sistema y otra frecuencia de excitación. La fila marcada es la tuya. Pulsa otra para pasar a esa frecuencia.';
  t.innerHTML = `<thead><tr><th>r</th><th>ω (rad/s)</th><th>rpm</th><th>X (${u})</th><th>φ (°)</th><th>${b ? 'X/Y' : 'F<sub>T</sub>/F<sub>0</sub>'}</th></tr></thead><tbody>` + rs.map((r) => {
    const w = r * sol.wn, inf = r === 1 && sol.reg === 'sin';
    return `<tr data-r="${r}" class="${Math.abs(r - sol.r) < 1e-6 ? 'sel' : ''}"><td>${r === Math.SQRT2 ? '√2' : N(r, 3)}</td><td>${F3(w)}</td><td>${N(w * 30 / PI, 4)}</td><td>${inf ? '∞' : enU(V.curva(tp, r, sol.z) * ref)}</td><td>${inf ? '—' : N(V.desfase(r, sol.z, b) * 180 / PI, 4)}</td><td>${inf ? '∞' : F3(V.curva('T', r, sol.z))}</td></tr>`;
  }).join('') + '</tbody>';
}
function inline(s) {
  return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : esc(seg))).join('');
}
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`).join('')).join('');
  texSrc = V.latex(sol, 'Vibraciones de un grado de libertad');
  $('tex-src').value = texSrc;
}
function pintarBotones() {
  const fz = state.modo === 'for';
  document.querySelectorAll('#mag button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.g === state.g)));
  $('fig-fr').hidden = $('fig-fa').hidden = !fz; $('fig-pf').hidden = fz;
  if (!sol) return;
  $('t-resp').textContent = ['Desplazamiento', 'Velocidad', 'Aceleración'][state.g];
  if (fz) {
    const C = CURVAS[state.f.exc];
    $('cual').innerHTML = C.map((c, i) => `<button type="button" data-c="${i}" aria-pressed="${i === state.curva}">${c[1]}</button>`).join('');
    $('t-fr').textContent = C[state.curva][2].replace('F_T', 'FT');
  }
  const L = ['<span class="lr">Respuesta ' + (fz ? 'total' : 'de la masa') + '</span>'];
  if (state.g === 0) {
    if (fz && !sol.reso) L.push('<span class="lb">Régimen permanente</span>');
    if (fz && state.f.exc === 'b') L.push('<span class="lt">Base y(t)</span>');
    if (!fz && sol.reg === 'sub') L.push('<span class="lg">Envolvente (discontinua)</span>');
  }
  $('leg').innerHTML = L.length > 1 ? L.join('') : '';
}

// ---------- SVG ----------
function el(tag, at, txt) {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (txt != null) e.textContent = txt;
  return e;
}
function ticks(lo, hi, n) {
  const span = hi - lo || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const st = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => span / s <= n) || 10 * p;
  const out = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + 1e-9 * st; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
  return out;
}
const texto = (g, x, y, s, at = {}) => { const t = el('text', { x, y, ...at }, s); g.append(t); return t; };
const etiqueta = (g, x, y, s, at = {}) => texto(g, x, y, s, { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', ...at });
const GR = 'fill:var(--grey);font-size:11px';

// Ejes con rejilla. Devuelve las funciones de escala
function ejes(svg, H, [x0, x1], [y0, y1], nx, ny, op = {}) {
  const W = Math.max(260, svg.clientWidth || 600);
  svg.innerHTML = ''; svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const ty = op.ty || ticks(y0, y1, Math.max(3, Math.floor(H / 48))).filter((v) => v >= y0 && v <= y1);
  const g = el('g', {}); svg.append(g);
  const izq = 14 + 6.4 * Math.max(...ty.map((v) => N(v, 3).length)), der = 14, arr = 26, aba = 34;
  const X = (v) => izq + (v - x0) / (x1 - x0) * (W - izq - der), Y = (v) => H - aba - (v - y0) / (y1 - y0) * (H - arr - aba);
  for (const v of ty) { g.append(el('line', { x1: izq, x2: W - der, y1: Y(v), y2: Y(v), stroke: v === 0 ? 'var(--grey)' : 'var(--line)' })); texto(g, izq - 6, Y(v) + 4, N(v, 3), { 'text-anchor': 'end', style: GR }); }
  for (const v of ticks(x0, x1, Math.max(3, Math.floor(W / 80)))) { g.append(el('line', { x1: X(v), x2: X(v), y1: arr, y2: H - aba, stroke: 'var(--line)' })); texto(g, X(v), H - aba + 15, N(v, 3), { 'text-anchor': 'middle', style: GR }); }
  texto(g, W - der, H - 5, nx, { 'text-anchor': 'end', style: 'font-weight:600' }); texto(g, 6, 15, ny, { style: 'font-weight:600' });
  return { g, X, Y, W, H, izq, der, arr, aba, inv: (px) => x0 + (px - izq) / (W - izq - der) * (x1 - x0) };
}
const linea = (e, pts, at) => { const p = el('path', { d: 'M' + pts.map(([a, b]) => e.X(a).toFixed(1) + ',' + e.Y(b).toFixed(1)).join('L'), fill: 'none', 'stroke-linejoin': 'round', ...at }); e.g.append(p); return p; };
function dibujarTodo() { if (!sol) return; dibujarT(); if (state.modo === 'for') { dibujarFr(); dibujarFa(); } else dibujarPf(); dibujarSistema(); mover(); }

function dibujarT() {
  const lu = sol.lu, k = state.g + 1, u = U() + ['', '/s', '/s²'][state.g], fz = state.modo === 'for';
  const pts = datos.map((d) => [d[0], d[k] / lu]), extra = [], v0 = state.g === 0;
  if (v0 && fz && !sol.reso) extra.push([datos.map((d) => [d[0], sol.perm(d[0])[0] / lu]), { stroke: 'var(--blue)', 'stroke-width': 1.5 }]);
  if (v0 && fz && state.f.exc === 'b') extra.push([datos.map((d) => [d[0], sol.base(d[0])[0] / lu]), { stroke: 'var(--teal)', 'stroke-width': 1.5 }]);
  if (v0 && !fz && sol.reg === 'sub') for (const sg of [1, -1]) extra.push([datos.map((d) => [d[0], sg * sol.H.A * Math.exp(-sol.H.sg * d[0]) / lu]), { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' }]);
  let mx = 0; for (const s of [pts, ...extra.map((e) => e[0])]) for (const p of s) mx = Math.max(mx, Math.abs(p[1]));
  mx = mx * 1.08 || 1;
  gt = ejes($('sv-t'), 290, [0, sol.tf], [-mx, mx], 't (s)', `${['x', 'v', 'a'][state.g]} (${u})`);
  for (const [p, at] of extra) linea(gt, p, at);
  linea(gt, pts, { stroke: 'var(--red)', 'stroke-width': 2 });
  if (sol.inst && sol.inst.t <= sol.tf) {
    const y = [sol.inst.x, sol.inst.v, sol.inst.a][state.g] / lu, x = gt.X(sol.inst.t);
    gt.g.append(el('circle', { cx: x, cy: gt.Y(y), r: 5, fill: 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 1.5 }));
    etiqueta(gt.g, x + (x > gt.W * 0.7 ? -8 : 8), gt.Y(y) - 8, `t = ${N(sol.inst.t)} s: ${N(y)}`, { 'text-anchor': x > gt.W * 0.7 ? 'end' : 'start', style: 'font-weight:600' });
  }
  const c = el('g', { 'data-no-informe': '' });
  c.append(el('line', { y1: gt.arr, y2: gt.H - gt.aba, stroke: 'var(--ink)', 'stroke-width': 1 }), el('circle', { r: 5, fill: 'var(--red)', stroke: 'var(--bg)', 'stroke-width': 2 }));
  gt.g.append(c); gt.cur = c;
}

// ---------- curvas en frecuencia ----------
function dibujarFr() {
  const tp = CURVAS[state.f.exc][state.curva], z = sol.z, rmax = Math.max(3, Math.min(sol.r * 1.25, 40));
  const pk = V.pico(tp[0], z), aqui = V.curva(tp[0], sol.r, z);
  const ymax = Math.min(12, Math.max(3, pk ? pk.v * 1.12 : 0, isFinite(aqui) ? aqui * 1.12 : 0));
  gf = ejes($('sv-fr'), 320, [0, rmax], [0, ymax], 'r = ω/ωn', tp[0] === 'T' && state.f.exc !== 'b' ? 'FT/F₀' : tp[1].replace(' (relativo)', ''));
  const id = 'rec-fr', cp = el('clipPath', { id });
  cp.append(el('rect', { x: gf.izq, y: gf.arr, width: gf.W - gf.izq - gf.der, height: gf.H - gf.arr - gf.aba }));
  gf.g.append(cp);
  const g0 = gf.g, cl = el('g', { 'clip-path': `url(#${id})` }); g0.append(cl);
  const n = 900, serie = (q) => { const p = []; for (let i = 0; i <= n; i++) { const r = rmax * i / n; p.push([r, Math.min(V.curva(tp[0], r, q), ymax * 3)]); } return p; };
  gf.g = cl;
  if (tp[0] === 'T') { linea(gf, [[Math.SQRT2, 0], [Math.SQRT2, ymax]], { stroke: 'var(--grey)', 'stroke-dasharray': '2 4' }); linea(gf, [[0, 1], [rmax, 1]], { stroke: 'var(--grey)', 'stroke-dasharray': '2 4' }); }
  const refs = [0.1, 0.2, 0.5, 1].filter((q) => Math.abs(q - z) > 0.02);
  for (const q of refs) linea(gf, serie(q), { stroke: 'var(--grey)', 'stroke-width': 1, opacity: 0.65 });
  linea(gf, serie(z), { stroke: 'var(--red)', 'stroke-width': 2.2 });
  gf.g = g0;
  // rótulos de las curvas de comparación, donde se separan: en su máximo
  let yAnt = -99;
  for (const q of refs) {
    const p = V.pico(tp[0], q), r = p && p.r < rmax ? p.r : 0.75, v = V.curva(tp[0], r, q);
    if (v > ymax * 0.97 || gf.Y(v) - yAnt < 13) continue;
    yAnt = gf.Y(v);
    etiqueta(g0, gf.X(r), yAnt - 3, `ζ = ${N(q)}`, { 'text-anchor': 'middle', style: GR });
  }
  if (tp[0] === 'T') etiqueta(g0, gf.X(Math.SQRT2) + 5, gf.arr + 12, 'r = √2', { style: GR });
  if (isFinite(aqui)) {
    const x = gf.X(sol.r), y = gf.Y(Math.min(aqui, ymax)), d = x > gf.W * 0.62;
    g0.append(el('line', { x1: x, x2: x, y1: y, y2: gf.H - gf.aba, stroke: 'var(--blue)', 'stroke-dasharray': '4 3' }));
    g0.append(el('circle', { cx: x, cy: y, r: 6, fill: 'var(--blue)', stroke: 'var(--bg)', 'stroke-width': 2 }));
    etiqueta(g0, x + (d ? -10 : 10), y - 8, `Tu caso: r = ${N(sol.r, 3)}, ${N(aqui, 3)}`, { 'text-anchor': d ? 'end' : 'start', style: 'font-weight:700' });
  }
  const h = el('g', { 'data-no-informe': '' }); g0.append(h); gf.hov = h; gf.tipo = tp;
}
function dibujarFa() {
  const b = state.f.exc === 'b', z = sol.z, rmax = Math.max(3, Math.min(sol.r * 1.25, 40));
  const e = ejes($('sv-fa'), 210, [0, rmax], [0, 180], 'r = ω/ωn', 'φ (°)', { ty: [0, 45, 90, 135, 180] });
  const serie = (q) => { const p = []; for (let i = 0; i <= 900; i++) { const r = rmax * i / 900; p.push([r, V.desfase(r, q, b) * 180 / PI]); } return p; };
  for (const q of [0.1, 0.2, 0.5, 1].filter((x) => Math.abs(x - z) > 0.02)) linea(e, serie(q), { stroke: 'var(--grey)', 'stroke-width': 1, opacity: 0.65 });
  linea(e, serie(z), { stroke: 'var(--red)', 'stroke-width': 2.2 });
  if (!sol.reso) {
    const v = sol.fi * 180 / PI, x = e.X(sol.r), d = x > e.W * 0.62;
    e.g.append(el('circle', { cx: x, cy: e.Y(v), r: 6, fill: 'var(--blue)', stroke: 'var(--bg)', 'stroke-width': 2 }));
    etiqueta(e.g, x + (d ? -10 : 10), e.Y(v) + (v > 90 ? 20 : -8), `φ = ${N(v)}°`, { 'text-anchor': d ? 'end' : 'start', style: 'font-weight:700' });
  }
}
function dibujarPf() {
  const lu = sol.lu, P = datos.map((d) => [d[1] / lu, d[2] / lu]);
  let mx = 0, my = 0; for (const p of P) { mx = Math.max(mx, Math.abs(p[0])); my = Math.max(my, Math.abs(p[1])); }
  mx = mx * 1.1 || 1; my = my * 1.1 || 1;
  const e = ejes($('sv-pf'), 290, [-mx, mx], [-my, my], `x (${U()})`, `v (${U()}/s)`);
  e.g.append(el('line', { x1: e.X(0), x2: e.X(0), y1: e.arr, y2: e.H - e.aba, stroke: 'var(--grey)' }));
  linea(e, P, { stroke: 'var(--red)', 'stroke-width': 2 });
  e.g.append(el('circle', { cx: e.X(P[0][0]), cy: e.Y(P[0][1]), r: 4.5, fill: 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 1.5 }));
  etiqueta(e.g, e.X(P[0][0]) - 8, e.Y(P[0][1]) - 8, 't = 0', { 'text-anchor': 'end', style: 'font-weight:600' });
  const c = el('circle', { r: 5, fill: 'var(--red)', stroke: 'var(--bg)', 'stroke-width': 2, 'data-no-informe': '' });
  e.g.append(c); gt.pf = { e, c };
}

// ---------- dibujo animado ----------
function dibujarSistema() {
  const svg = $('sv-sis'), W = Math.max(180, svg.clientWidth || 230), H = 322, cx = W / 2;
  svg.innerHTML = ''; svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const fz = state.modo === 'for', exc = fz ? state.f.exc : '', b = exc === 'b';
  let mx = 1e-12, rel = 1e-12;
  for (const d of datos) { const y = sol.base(d[0])[0]; mx = Math.max(mx, Math.abs(d[1]), Math.abs(y)); rel = Math.max(rel, Math.abs(d[1] - y)); }
  const esc = Math.min(34 / mx, 26 / rel), // el émbolo no debe salirse del cilindro
    y0 = 136, suelo = 272, h = 58, a = 116; // y0: centro de la masa en equilibrio
  const am = sol.c > 0, base = el('g', {}), masa = el('g', {}), muelle = el('path', { fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' });
  const xm = am ? cx - 30 : cx, xa = cx + 30;
  // suelo
  base.append(el('line', { x1: cx - 74, x2: cx + 74, y1: suelo, y2: suelo, stroke: 'var(--ink)', 'stroke-width': 2.5 }));
  for (let x = cx - 68; x <= cx + 74; x += 12) base.append(el('line', { x1: x, y1: suelo + 1, x2: x - 8, y2: suelo + 10, stroke: 'var(--grey)' }));
  // amortiguador: cilindro unido al suelo y vástago unido a la masa
  if (am) base.append(el('path', { d: `M${xa},${suelo} V${suelo - 14} M${xa - 11},${suelo - 74} V${suelo - 14} H${xa + 11} V${suelo - 74}`, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2 }));
  if (am) masa.append(el('path', { d: `M${xa},${y0 + h / 2} V${suelo - 44} M${xa - 9},${suelo - 44} H${xa + 9}`, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2 }));
  masa.append(el('rect', { x: cx - a / 2, y: y0 - h / 2, width: a, height: h, fill: 'var(--soft)', stroke: 'var(--ink)', 'stroke-width': 2 }));
  let giro = null, fl = null;
  if (exc === 'd') {
    masa.append(el('circle', { cx, cy: y0, r: 22, fill: 'var(--bg)', stroke: 'var(--ink)', 'stroke-width': 1.5 }));
    giro = el('g', {}); giro.append(el('line', { x1: 0, y1: 0, x2: 0, y2: -14, stroke: 'var(--blue)', 'stroke-width': 1.5 }), el('circle', { cx: 0, cy: -14, r: 5.5, fill: 'var(--blue)' }));
    masa.append(giro); texto(masa, cx - a / 2 + 7, y0 + 5, 'm', { style: 'font-weight:700;font-size:14px' });
  } else texto(masa, cx, y0 + 5, `m = ${N(sol.m)} kg`, { 'text-anchor': 'middle', style: 'font-weight:700;font-size:14px' });
  if (exc === 'f') { fl = el('path', { fill: 'none', stroke: 'var(--blue)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }); }
  // equilibrio
  svg.append(el('line', { x1: 8, x2: W - 8, y1: y0, y2: y0, stroke: 'var(--grey)', 'stroke-dasharray': '3 4' }));
  texto(svg, W - 6, y0 - 5, 'x = 0', { 'text-anchor': 'end', style: GR });
  svg.append(muelle, base, masa); if (fl) svg.append(fl);
  texto(base, xm - 18, suelo - 34, 'k', { 'text-anchor': 'end', style: 'font-weight:700;font-size:14px' });
  if (am) texto(base, xa + 18, suelo - 34, 'c', { style: 'font-weight:700;font-size:14px' });
  if (fl) texto(svg, cx + 10, 22, 'F(t)', { style: 'font-weight:700' });
  if (b) texto(base, cx + 56, suelo - 8, 'y(t)', { style: 'font-weight:700' });
  texto(svg, cx, H - 8, 'Movimiento no a escala', { 'text-anchor': 'middle', style: GR });
  sis = { esc, y0, suelo, h, cx, xm, muelle, base, masa, giro, fl };
}
function mover() {
  if (!sol || !sis || !gt) return;
  const t = reloj, d = sol.f(t), s = sis, x = d[0] * s.esc, y = sol.base(t)[0] * s.esc;
  s.masa.setAttribute('transform', `translate(0 ${-x})`); s.base.setAttribute('transform', `translate(0 ${-y})`);
  const a = s.y0 + s.h / 2 - x, b = s.suelo - y, n = 7, p = (b - a - 20) / (2 * n);
  let ruta = `M${s.xm},${a} V${a + 10}`;
  for (let i = 0; i < 2 * n; i++) ruta += ` L${s.xm + (i % 2 ? -11 : 11)},${a + 10 + p * (i + 0.5)}`;
  s.muelle.setAttribute('d', ruta + ` L${s.xm},${b - 10} V${b}`);
  if (s.giro) s.giro.setAttribute('transform', `translate(${s.cx} ${s.y0}) rotate(${(sol.w * t * 180 / PI + (sol.cos ? 0 : -90)) % 360})`);
  if (s.fl) {
    const q = sol.Feq ? sol.fuerza(t) / sol.Feq : 0, c = 40, y1 = c + 20 * q, y2 = c - 20 * q, g = q > 0 ? 6 : -6;
    s.fl.setAttribute('d', Math.abs(q) < 0.08 ? '' : `M${s.cx},${y1} V${y2} M${s.cx - 5},${y2 + g} L${s.cx},${y2} L${s.cx + 5},${y2 + g}`);
  }
  const X = gt.X(t), [li, ci] = gt.cur.children;
  li.setAttribute('x1', X); li.setAttribute('x2', X); ci.setAttribute('cx', X); ci.setAttribute('cy', gt.Y(d[state.g] / sol.lu));
  if (gt.pf && state.modo !== 'for') { gt.pf.c.setAttribute('cx', gt.pf.e.X(d[0] / sol.lu)); gt.pf.c.setAttribute('cy', gt.pf.e.Y(d[1] / sol.lu)); }
  const f = ritmo();
  $('reloj').textContent = `t = ${t.toFixed(sol.tf < 1 ? 3 : 2).replace('.', ',')} s · ${Math.abs(f - 1) < 0.02 ? 'tiempo real' : f < 1 ? 'cámara lenta ×' + N(f, 2) : 'acelerado ×' + N(f, 2)}`;
}
// Segundos simulados por segundo real: el ciclo más rápido dura 1,4 s con la barra en el centro
const ritmo = () => sol.wmax / (2 * PI) > 0 ? (2 * PI / sol.wmax) / 1.4 * Math.pow(2, state.vel) : 1;
function cuadro(ts) {
  const dt = Math.min(0.1, (ts - ultimo) / 1000 || 0); ultimo = ts;
  if (andando && visible && sol) { reloj += dt * ritmo(); if (reloj > sol.tf) reloj = 0; mover(); }
  if (andando && visible) requestAnimationFrame(cuadro); else cuadro.vivo = false;
}
function arrancar() { $('play').textContent = andando ? 'Pausa' : 'Reproducir'; if (andando && visible && !cuadro.vivo) { cuadro.vivo = true; ultimo = performance.now(); requestAnimationFrame(cuadro); } }

// ---------- lectura con el puntero ----------
const enSvg = (sv, ev, e) => { const r = sv.getBoundingClientRect(); return (ev.clientX - r.left) * e.W / r.width; };
function colocar(l, px, W) { l.hidden = false; l.style.right = px > W * 0.55 ? 'auto' : '8px'; l.style.left = px > W * 0.55 ? '60px' : 'auto'; }
$('sv-t').addEventListener('pointermove', (ev) => {
  if (!sol || !gt) return;
  const px = enSvg($('sv-t'), ev, gt), t = Math.max(0, Math.min(sol.tf, gt.inv(px))), d = sol.f(t), u = esc(U());
  $('lect-t').innerHTML = `<b>t = ${N(t, 3)} s</b><br>x = ${N(d[0] / sol.lu)} ${u}<br>v = ${N(d[1] / sol.lu)} ${u}/s<br>a = ${N(d[2] / sol.lu)} ${u}/s²`;
  colocar($('lect-t'), px, gt.W);
});
$('sv-t').addEventListener('pointerleave', () => { $('lect-t').hidden = true; });
$('sv-t').addEventListener('click', (ev) => { if (!sol) return; reloj = Math.max(0, Math.min(sol.tf, gt.inv(enSvg($('sv-t'), ev, gt)))); mover(); });
const rDe = (ev) => { const r = gf.inv(enSvg($('sv-fr'), ev, gf)); return Math.max(0.01, Math.abs(r - 1) < 0.015 ? 1 : r); };
$('sv-fr').addEventListener('pointermove', (ev) => {
  if (!sol || !gf) return;
  const r = rDe(ev), w = r * sol.wn, v = V.curva(gf.tipo[0], r, sol.z), x = gf.X(r), b = state.f.exc === 'b';
  gf.hov.innerHTML = '';
  gf.hov.append(el('line', { x1: x, x2: x, y1: gf.arr, y2: gf.H - gf.aba, stroke: 'var(--grey)' }));
  if (gf.Y(v) > gf.arr) gf.hov.append(el('circle', { cx: x, cy: gf.Y(v), r: 5, fill: 'var(--red)', stroke: 'var(--bg)', 'stroke-width': 2 }));
  $('lect-fr').innerHTML = `<b>r = ${N(r, 3)}</b><br>ω = ${N(w)} rad/s<br>${N(w * 30 / PI)} rpm<br>${esc(gf.tipo[1])}: ${N(v, 3)}<br>φ = ${N(V.desfase(r, sol.z, b) * 180 / PI, 3)}°`;
  colocar($('lect-fr'), x, gf.W);
});
$('sv-fr').addEventListener('pointerleave', () => { $('lect-fr').hidden = true; if (gf) gf.hov.innerHTML = ''; });
function fijarR(r) {
  const w = r * sol.wn / V.WU[state.f.wu];
  state.f.w = String(parseFloat(w.toPrecision(r === 1 ? 12 : 4))).replace('.', ','); state.ej = '';
  sincronizar(); calcular();
}
$('sv-fr').addEventListener('click', (ev) => { if (sol) fijarR(rDe(ev)); });
$('tab').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-r]'); if (tr) fijarR(+tr.dataset.r); });

// ---------- eventos ----------
document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
  state.modo = b.dataset.modo; state.ej = ''; reloj = 0;
  // sin condiciones iniciales, una vibración libre no se mueve
  if (state.modo !== 'for' && !num(state.f.x0) && !num(state.f.v0)) state.f.x0 = String(0.02 / V.LU[state.f.lu]).replace('.', ',');
  sincronizar(); calcular();
}));
for (const k of CAMPOS) {
  const e = $(k);
  e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', () => {
    state.f[k] = e.value; state.ej = '';
    if (k === 'exc') state.curva = 0;
    if (e.tagName === 'SELECT') sincronizar(); else $('nota-ej').textContent = '';
    calcular();
  });
}
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { cargarEjemplo(n); reloj = 0; sincronizar(); calcular(); }, true); ev.target.value = ''; });
$('mag').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; state.g = +b.dataset.g; guardar(); pintarBotones(); dibujarTodo(); });
$('cual').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; state.curva = +b.dataset.c; guardar(); pintarBotones(); dibujarFr(); });
$('play').addEventListener('click', () => { andando = !andando; arrancar(); });
$('vel').addEventListener('input', (ev) => { state.vel = +ev.target.value; guardar(); mover(); });
$('copiar-tex').addEventListener('click', async (ev) => {
  ev.preventDefault(); ev.stopPropagation();
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
let ancho = 0;
new ResizeObserver(() => { const w = $('sv-t').clientWidth; if (w && w !== ancho) { ancho = w; dibujarTodo(); } }).observe($('sv-t'));
new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; arrancar(); }).observe($('sv-sis'));

// ---------- informe en PDF, enlace y copia de los datos ----------
const OPC = { lu: V.LU, ku: V.KU, wu: V.WU, kt: { k: 1, dst: 1, par: 1, ser: 1, vol: 1, bi: 1 }, ct: { c: 1, z: 1, d: 1 }, exc: { f: 1, d: 1, b: 1 }, fn: { cos: 1, sin: 1 } };
const valida = (d) => !!(d && d.f && typeof d.f === 'object' && ['lib', 'amo', 'for'].includes(d.modo)
  && CAMPOS.every((k) => d.f[k] === undefined || (typeof d.f[k] === 'string' && (!OPC[k] || Object.hasOwn(OPC[k], d.f[k])))));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const f = state.f, u = esc(U()), v = (k) => esc(String(f[k]).replace('.', ',')), fz = state.modo === 'for', op = (k) => esc($(k).selectedOptions[0].text);
  const K = { k: `k = ${v('k')} ${f.ku}`, dst: `δ<sub>st</sub> = ${v('dst')} ${u}`, vol: `E = ${v('E')} GPa · I = ${v('I')} cm⁴ · L = ${v('L')} m`, par: `k₁ = ${v('k1')} · k₂ = ${v('k2')}${f.k3 ? ` · k₃ = ${v('k3')}` : ''} ${f.ku}` };
  const filas = [['Vibración', { lib: 'Libre sin amortiguar', amo: 'Libre amortiguada', for: 'Forzada' }[state.modo]], ['Masa', `m = ${v('m')} kg`],
    ['Rigidez', (f.kt === 'k' ? '' : op('kt') + ': ') + (K[f.kt] || (f.kt === 'ser' ? K.par : K.vol))]];
  if (state.modo !== 'lib') filas.push(['Amortiguamiento', f.ct === 'c' ? `c = ${v('c')} N·s/m` : f.ct === 'z' ? `ζ = ${v('z')}` : `De ${v('x1')} a ${v('xn')} ${u} en ${v('n')} ciclos`]);
  if (fz) filas.push(['Excitación', op('exc') + ': ' + { f: `F<sub>0</sub> = ${v('F0')} N`, d: `m<sub>0</sub> = ${v('m0')} kg · e = ${v('e')} mm`, b: `Y = ${v('Y')} ${u}` }[f.exc] + ` · ${v('w')} ${f.wu} (${f.fn === 'sin' ? 'seno' : 'coseno'})`]);
  filas.push(['Inicio', `x<sub>0</sub> = ${v('x0')} ${u} · v<sub>0</sub> = ${v('v0')} ${u}/s`]);
  return {
    titulo: 'Vibraciones de un grado de libertad', nombre: 'vibraciones', pie: 'la calculadora de vibraciones', filas,
    kpis: [$('kpis')], tablas: $('caja-tab').hidden ? [] : [[$('t-tab').textContent, $('tab')]],
    figuras: [[$('sv-sis'), 'Sistema', 230], [$('sv-t'), $('t-resp').textContent, 600]].concat(fz ? [[$('sv-fr'), $('t-fr').textContent, 600], [$('sv-fa'), 'Desfase', 600]] : [[$('sv-pf'), 'Plano de fases', 600]]), tituloFiguras: 'Gráficas',
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const X = Extras.iniciar({ clave: 'vibra-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => { reloj = 0; start(d); }, huella: (d) => ({ modo: d.modo, f: d.f }) });

function start(d) {
  state = DEF();
  if (!d || !d.f) { try { d = JSON.parse(localStorage.getItem('vibra-v1') || 'null'); } catch (e) { d = null; } if (!valida(d)) d = null; }
  if (d && d.f) Object.assign(state, { modo: d.modo, f: { ...BASE, ...d.f }, g: [0, 1, 2].includes(d.g) ? d.g : 0, curva: d.curva === 1 ? 1 : 0, vel: Math.max(-2, Math.min(2, +d.vel || 0)), ej: Object.hasOwn(EJ, d.ej) ? d.ej : '' });
  // un ejemplo guardado sin tocar no cuenta como datos propios
  const e = EJ[state.ej];
  if (e && e.modo === state.modo && JSON.stringify(state.f) === JSON.stringify({ ...BASE, ...e.f })) X.marcarEjemplo();
  sincronizar(true); calcular();
}
function probarEjemplo() { const e = $('ej'); e.value = 'fue'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
start({});
arrancar();
}
