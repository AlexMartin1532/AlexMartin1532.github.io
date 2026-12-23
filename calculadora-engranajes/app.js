{
const G = Engranajes;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s == null || String(s).trim() === '' ? NaN : Number(String(s).trim().replace(',', '.').replace('−', '-')));
const { N, F, fmt } = G;
const RAD = Math.PI / 180, PI = Math.PI, NS = 'http://www.w3.org/2000/svg';

// ---------- estado ----------
const CAMPOS = ['m', 'z1', 'z2', 'b', 'alfa', 'beta', 'x1', 'x2', 'modoP', 'pot', 'n1', 'eta', 'met', 'mat1', 'sf1', 'sh1', 'E1', 'mat2', 'sf2', 'sh2', 'E2', 'kv', 'kvn', 'ka', 'kb', 'sfm', 'shm'];
const BASE = {
  m: '3', z1: '20', z2: '60', b: '30', alfa: '20', beta: '0', x1: '0', x2: '0',
  modoP: 'P', pot: '5', n1: '1450', eta: '0,98',
  met: 'iso', mat1: 'cr300', sf1: '200', sh1: '600', E1: '206', mat2: 'cr300', sf2: '200', sh2: '600', E2: '206',
  kv: 'fresa', kvn: '1,2', ka: '1,25', kb: '1,2', sfm: '1,5', shm: '1,1',
};
const EJ = {
  recto: { f: {}, nota: 'Motor de 5 kW a 1450 rpm con reducción 3:1. Cumple con módulo 3 mm, y manda la presión superficial, no la flexión. Es lo habitual en aceros sin endurecer.' },
  helic: { f: { m: '2,5', z1: '23', z2: '69', beta: '20', b: '30', pot: '7,5' }, nota: 'Con hélice de 20° el recubrimiento total pasa de 2 y el engrane es más suave. A cambio aparece una fuerza axial que deben aguantar los rodamientos.' },
  soc: { f: { z1: '12', z2: '48', pot: '1,5', n1: '950' }, nota: 'Con 12 dientes la herramienta se come el pie del piñón. Compáralo con el ejemplo siguiente, el mismo piñón corregido.' },
  corr: { f: { z1: '12', z2: '48', x1: '0,35', x2: '0', pot: '1,5', n1: '950' }, nota: 'Con x₁ = 0,35 desaparece el socavado, el pie del diente es más ancho y la distancia entre ejes crece un poco.' },
  lewis: { f: { m: '4', z1: '18', z2: '45', b: '40', pot: '4', n1: '750', met: 'lewis', mat1: 'c45t', mat2: 'c45t' }, nota: 'Método clásico: factor de forma Y de tabla para la flexión y contacto de Hertz en el punto primitivo. Con módulo 4 mm no llega por poco a presión superficial: mira la tabla de módulos.' },
};
let state, sol = null, texSrc = '', giro = 0, girando = false;
const DEF = () => ({ f: { ...BASE }, vista: 'linea', ej: 'recto' });
const guardar = () => { try { localStorage.setItem('engranajes-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
function cargarEjemplo(n) { state.f = { ...BASE, ...EJ[n].f }; state.ej = n; }

// ---------- formulario ----------
$('mat1').innerHTML = $('mat2').innerHTML = Object.entries(G.MAT).map(([k, q]) => `<option value="${k}">${q.n}</option>`).join('') + '<option value="otro">Personalizado</option>';
$('kv').innerHTML = Object.entries(G.KV).map(([k, q]) => `<option value="${k}">${q.n}</option>`).join('') + '<option value="manual">Escribir Kv</option>';

function sincronizar() {
  const f = state.f;
  for (const k of CAMPOS) $(k).value = f[k] ?? '';
  $('pot').previousElementSibling.textContent = f.modoP === 'T' ? 'Par T₁ (N·m)' : 'Potencia (kW)';
  $('p1').hidden = f.mat1 !== 'otro'; $('p2').hidden = f.mat2 !== 'otro'; $('d-kvn').hidden = f.kv !== 'manual';
  $('nota-ej').textContent = state.ej && EJ[state.ej] ? EJ[state.ej].nota : '';
}

function datos() {
  const f = state.f, v = (k) => num(f[k]), o = (k) => (String(f[k]).trim() === '' ? 0 : v(k));
  const mat = (i) => (f['mat' + i] === 'otro' ? { n: 'personalizado', sf: v('sf' + i), sh: v('sh' + i), E: v('E' + i) * 1000 } : G.MAT[f['mat' + i]]);
  return { m: v('m'), z1: v('z1'), z2: v('z2'), b: v('b'), alfa: v('alfa'), beta: o('beta'), x1: o('x1'), x2: o('x2'), modoP: f.modoP, pot: v('pot'), n1: v('n1'), eta: v('eta'), met: f.met, mat: [mat(1), mat(2)], kv: f.kv, kvn: v('kvn'), ka: v('ka'), kb: v('kb'), sfm: v('sfm'), shm: v('shm') };
}
// un texto que no es un número no se puede confundir con un campo vacío
function ilegible() {
  const k = ['pot', 'n1', 'beta', 'x1', 'x2'].find((q) => String(state.f[q]).trim() !== '' && !isFinite(num(state.f[q])));
  return k ? `«${state.f[k]}» no es un número (${$(k).previousElementSibling.textContent}).` : '';
}
function calcular() {
  const c = datos(), mal = ilegible();
  sol = mal ? { err: mal } : G.par(c);
  $('error').hidden = !sol.err;
  if (sol.err) { $('error').textContent = sol.err; sol = null; }
  guardar();
  montar();
  pintar();
}
function pintar() {
  pintarKpis(); pintarTabla(); pintarPasos(); dibujar();
  const av = sol ? sol.avisos : [];
  $('avisos').hidden = !av.length; $('avisos').textContent = av.join(' ');
}

// ---------- resultados ----------
const RPM = '<i> rpm</i>', MM = '<i> mm</i>', NE = '<i> N</i>', NM = '<i> N·m</i>', MPA = '<i> MPa</i>';
const kpi = (v, t, mal) => `<div class="kpi${mal ? ' ko' : ''}"><b>${v}</b><small>${t}</small></div>`;
function pintarKpis() {
  let h = '';
  const s = sol;
  if (s) {
    h = kpi(N(s.u, 3), 'Relación i') + kpi(N(s.A, 2) + MM, 'Distancia entre ejes') + kpi(fmt(s.ea + (s.eb || 0), 2), s.eb ? 'Recubrimiento total ε' : 'Recubrimiento ε', s.ea + (s.eb || 0) < 1.2);
    if (s.T1) h += kpi(F(s.Ft) + NE, 'F<sub>t</sub>') + kpi(F(s.Fr) + NE, 'F<sub>r</sub>') + (s.an && s.Fa > 0 ? kpi(F(s.Fa) + NE, 'F<sub>a</sub>') : '') + kpi(F(s.T2) + NM, 'Par de salida')
      + kpi(fmt(Math.min(...s.SF), 2), 'S<sub>F</sub> a flexión', Math.min(...s.SF) < s.c.sfm) + kpi(fmt(Math.min(...s.SH), 2), 'S<sub>H</sub> a contacto', Math.min(...s.SH) < s.c.shm);
  }
  $('kpis').innerHTML = h;
}
const fila = (c, cl = '') => `<tr${cl && ` class="${cl}"`}>${c.map((q) => `<td>${q}</td>`).join('')}</tr>`;
const cab = (c) => `<thead><tr>${c.map((q) => `<th>${q}</th>`).join('')}</tr></thead>`;
const C1 = 'var(--red)', C2 = 'var(--blue)';
function pintarTabla() {
  const t = $('tab'), s = sol;
  $('d-mod').hidden = !(s && s.modulos);
  $('t-tab').hidden = !s;
  if (!s) { t.innerHTML = ''; $('tab-mod').innerHTML = ''; return; }
  const L = [['Dientes z', s.z.map(String)], ['Primitivo d (mm)', s.d], ['Base d<sub>b</sub> (mm)', s.db], ['Cabeza d<sub>a</sub> (mm)', s.da], ['Pie d<sub>f</sub> (mm)', s.df]];
  if (Math.abs(s.sx) > 1e-12) L.push(['Funcionamiento d<sub>w</sub> (mm)', s.dw]);
  L.push(['Espesor de cabeza s<sub>a</sub>', s.sa]);
  if (s.T1) L.push(['Velocidad (rpm)', s.n.map((q) => N(q, 2))], ['Par (N·m)', [F(s.T1), F(s.T2)]], ['Flexión σ<sub>F</sub> (MPa)', s.sF.map(F)], ['Seguridad S<sub>F</sub>', s.SF.map((q) => fmt(q, 2))], ['Contacto σ<sub>H</sub> (MPa)', [F(s.sH), F(s.sH)]], ['Seguridad S<sub>H</sub>', s.SH.map((q) => fmt(q, 2))]);
  t.innerHTML = cab(['Magnitud', 'Piñón', 'Rueda']) + '<tbody>' + L.map(([n, v]) => fila([n, ...v.map((q) => (typeof q === 'number' ? N(q, 3) : q))])).join('') + '</tbody>';
  if (s.modulos) $('tab-mod').innerHTML = cab(['m (mm)', 'b (mm)', 'd₁ (mm)', 'Ejes (mm)', 'S<sub>F</sub>', 'S<sub>H</sub>', 'Cumple']) + '<tbody>' + s.modulos.map((q) => fila([N(q.m, 2), N(q.b, 1), N(q.d1, 1), N(q.a, 1), fmt(q.SF, 2), fmt(q.SH, 2), q.ok ? '<span class="si">Sí</span>' : '<span class="no">No</span>'], s.mrec && s.mrec.m === q.m ? 'sel' : '')).join('') + '</tbody>';
}
const inline = (s) => s.split('$').map((q, k) => (k % 2 && window.katex ? katex.renderToString(q, { throwOnError: false }) : esc(q))).join('');
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => (b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`)).join('')).join('');
  texSrc = G.latex(sol, 'Par de engranajes');
  $('tex-src').value = texSrc;
}

// ---------- SVG ----------
function el(tag, at, txt) {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (txt != null) e.textContent = txt;
  return e;
}
function flecha(g, x1, y1, x2, y2, col, w = 2.4) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 3) return;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, a = Math.min(10, L * 0.45);
  g.append(el('line', { x1, y1, x2: x2 - ux * a * 0.6, y2: y2 - uy * a * 0.6, stroke: col, 'stroke-width': w }));
  g.append(el('path', { d: `M${x2},${y2} L${x2 - ux * a - uy * a * 0.45},${y2 - uy * a + ux * a * 0.45} L${x2 - ux * a + uy * a * 0.45},${y2 - uy * a - ux * a * 0.45} Z`, fill: col }));
}
const texto = (g, x, y, s, at = {}) => g.append(el('text', { x, y, ...at }, s));
const etiqueta = (g, x, y, s, at = {}) => texto(g, x, y, s, { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', ...at });
const camino = (p, k) => 'M' + p.map(([x, y]) => (x * k).toFixed(2) + ',' + (-y * k).toFixed(2)).join('L') + 'Z';
const circ = (r) => `M${-r},0A${r},${r} 0 1 0 ${r},0A${r},${r} 0 1 0 ${-r},0Z`;

// Cada pieza: centro (mm, y hacia arriba), giro φ0 + w·t, contorno. w es la velocidad relativa a la primera rueda.
let piezas = [], pinta2 = null;
const fase = (z, ang, u) => ang - 2 * PI * u / z; // giro para que en la dirección ang quede la fracción u de paso
function montar() {
  const s = sol; piezas = []; pinta2 = null;
  if (!s) return;
  const o = (i) => ({ at: s.at, rb: s.db[i] / 2, psi: s.psi[i], ra: s.da[i] / 2, rf: s.df[i] / 2 });
  piezas = [{ x: 0, y: 0, z: s.z[0], o: o(0), r: s.dw[0] / 2, phi: 0, w: 1, col: C1, n: 'Piñón z₁ = ' + s.z[0] },
    { x: s.A, y: 0, z: s.z[1], o: o(1), r: s.dw[1] / 2, phi: fase(s.z[1], PI, 0.5), w: -s.z[0] / s.z[1], col: C2, n: 'Rueda z₂ = ' + s.z[1] }];
}
const giroDe = (p, t) => (p.phi + p.w * t) / RAD;
const VUELTA = 2 * PI; // la barra da una vuelta de la pieza de referencia
const colocar = [];
function dibujar() { $('giro').value = (giro % VUELTA) / RAD; dibujarGeneral(); dibujarDetalle(); }
function dibujarGeneral() {
  const svg = $('sv-gen'); svg.innerHTML = ''; colocar.length = 0;
  if (!sol) { svg.setAttribute('height', 0); return; }
  const W = Math.max(280, svg.clientWidth || 600);
  const rx = (p) => p.o.ra;
  const x0 = Math.min(...piezas.map((p) => p.x - rx(p))), x1 = Math.max(...piezas.map((p) => p.x + rx(p))), ry = Math.max(...piezas.map(rx));
  const pie = 30, Hm = Math.max(300, Math.min(520, W * 0.95));
  const k = Math.min((W - 24) / (x1 - x0), (Hm - pie - 24) / (2 * ry));
  const H = Math.round(Math.max(170, 2 * ry * k + pie + 24));
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const ox = W / 2 - k * (x0 + x1) / 2, oy = 12 + (H - pie - 24) / 2;
  const X = (x) => ox + k * x, Y = (y) => oy - k * y;
  for (const p of piezas) {
    const g = el('g', {}), d = camino(G.contorno(p.z, p.o), k);
    const agujero = Math.min(p.o.rf * 0.45, p.o.rf * 0.22 + 4 / k) * k;
    g.append(el('path', { d: d + circ(agujero), fill: p.col, 'fill-opacity': 0.16, 'fill-rule': 'evenodd', stroke: p.col, 'stroke-width': Math.min(1.5, Math.max(0.6, k * sol.m * 0.12)), 'stroke-linejoin': 'round' }));
    g.append(el('line', { x1: agujero, x2: Math.max(agujero, p.o.rf * k * 0.82), y1: 0, y2: 0, stroke: p.col, 'stroke-width': 2 })); // marca para ver el giro
    svg.append(g);
    colocar.push((t) => g.setAttribute('transform', `translate(${X(p.x).toFixed(2)} ${Y(p.y).toFixed(2)}) rotate(${(-giroDe(p, t)).toFixed(3)})`));
    svg.append(el('circle', { cx: X(p.x), cy: Y(p.y), r: p.r * k, fill: 'none', stroke: p.col, 'stroke-width': 1, 'stroke-dasharray': '7 3 2 3', opacity: 0.75 }));
  }
  svg.append(el('line', { x1: X(0), x2: X(sol.A), y1: Y(0), y2: Y(0), stroke: 'var(--grey)', 'stroke-dasharray': '7 3 2 3' }));
  texto(svg, 10, H - 9, piezas[0].n, { style: `fill:${C1};font-weight:700` });
  texto(svg, W - 10, H - 9, piezas[1].n, { style: `fill:${C2};font-weight:700`, 'text-anchor': 'end' });
  etiqueta(svg, W / 2, H - 9, `${Math.abs(sol.sx) > 1e-12 ? 'aw' : 'a'} = ${N(sol.A, 2)} mm`, { 'text-anchor': 'middle' });
  girarTodo();
}

// ---------- detalle: línea de engrane o fuerzas ----------

function dibujarDetalle() {
  const svg = $('sv-det'); svg.innerHTML = ''; pinta2 = null;
  $('f-det').hidden = !sol;
  if (!sol) return;
  const conF = !!sol.T1, v = conF ? state.vista : 'linea';
  $('vista').hidden = !conF;
  $('vista').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  $('t-det').textContent = v === 'linea' ? 'Línea de engrane' + (sol.c.beta > 0 ? ' (plano transversal)' : '') : 'Fuerzas sobre cada rueda';
  const W = Math.max(280, svg.clientWidth || 600), H = Math.round(Math.min(430, Math.max(270, W * 0.62)));
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (v === 'fuerzas') dibujarFuerzas(svg, W, H); else dibujarLinea(svg, W, H);
}
function dibujarLinea(svg, W, H) {
  const s = sol, sa = Math.sin(s.aw), ca = Math.cos(s.aw), r1 = s.dw[0] / 2, r2 = s.dw[1] / 2;
  const sA = -(s.gan[1] - r2 * sa), sE = s.gan[0] - r1 * sa; // comienzo y fin del contacto desde el punto primitivo
  const med = Math.max(3.1 * s.mt, 1.25 * Math.max(-sA, sE) * ca), k = H / 2 / med, w = W / 2 / k, h = med;
  const X = (x) => W / 2 + (x - r1) * k, Y = (y) => H / 2 - y * k, U = (q) => [r1 + q * sa, q * ca];
  $('n-det').textContent = 'El piñón gira en sentido antihorario y empuja a la rueda. Los dientes se tocan siempre sobre la recta roja, desde A hasta E. Los puntos marcan los contactos de este instante.';
  const diente = [el('path', {}), el('path', {})];
  piezas.forEach((p, i) => {
    diente[i].setAttribute('fill', p.col); diente[i].setAttribute('fill-opacity', 0.16); diente[i].setAttribute('stroke', p.col); diente[i].setAttribute('stroke-width', 1.8); diente[i].setAttribute('stroke-linejoin', 'round');
    svg.append(diente[i]);
  });
  // arcos de circunferencia que cruzan la ventana
  const arco = (cx, r, lado, col, dash, n, yl) => {
    const am = Math.asin(Math.min(1, h * 1.02 / r)), p = [];
    for (let i = -24; i <= 24; i++) { const a = am * i / 24; p.push(`${X(cx + lado * r * Math.cos(a)).toFixed(1)},${Y(r * Math.sin(a)).toFixed(1)}`); }
    svg.append(el('polyline', { points: p.join(' '), fill: 'none', stroke: col, 'stroke-width': 1.2, 'stroke-dasharray': dash }));
    const a = Math.asin(Math.max(-1, Math.min(1, yl / r))), x = X(cx + lado * r * Math.cos(a));
    if (x > 14 && x < W - 14) etiqueta(svg, x, Y(yl), n, { 'text-anchor': 'middle', style: `fill:${col};font-weight:700` });
  };
  arco(0, r1, 1, C1, '7 3 2 3', 'd₁', h * 0.88); arco(s.A, r2, -1, C2, '7 3 2 3', 'd₂', -h * 0.92);
  arco(0, s.db[0] / 2, 1, C1, '3 3', 'db₁', h * 0.88); arco(s.A, s.db[1] / 2, -1, C2, '3 3', 'db₂', -h * 0.92);
  const lin = (a, b, at) => { const p = U(a), q = U(b); svg.append(el('line', { x1: X(p[0]), y1: Y(p[1]), x2: X(q[0]), y2: Y(q[1]), ...at })); };
  const lim = Math.min(h / ca, w / sa) * 0.98;
  lin(-Math.min(lim, r1 * sa), Math.min(lim, r2 * sa), { stroke: 'var(--red)', 'stroke-width': 1.2, 'stroke-dasharray': '5 4' });
  lin(sA, sE, { stroke: 'var(--red)', 'stroke-width': 3 });
  for (const [q, n, d] of [[sA, 'A', 1], [sE, 'E', -1]]) { const p = U(q); svg.append(el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 4, fill: 'var(--bg)', stroke: 'var(--red)', 'stroke-width': 2 })); etiqueta(svg, X(p[0]) + 12 * d, Y(p[1]) + 5, n, { 'text-anchor': 'middle', style: 'font-weight:800;font-size:14px' }); }
  svg.append(el('circle', { cx: X(r1), cy: Y(0), r: 3, fill: 'var(--ink)' }));
  texto(svg, 10, H - 10, `α${Math.abs(s.sx) > 1e-12 ? 'w' : ''}${s.c.beta > 0 ? 't' : ''} = ${N(s.aw / RAD, 2)}°`, { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, style: 'font-weight:700' });
  etiqueta(svg, W - 10, 20, `AE = ${N(s.gal, 2)} mm · εα = ${fmt(s.ea, 2)}`, { 'text-anchor': 'end', style: 'font-weight:700' });
  const cont = el('g', {}); svg.append(cont);
  // solo los dientes que se ven: se repiten cada paso, así que basta con girar menos de un paso
  const vis = piezas.map((p) => { const n = Math.min(Math.floor(p.z / 2), Math.ceil(Math.asin(Math.min(1, h * 1.15 / p.o.rf)) * p.z / (2 * PI)) + 1); return { n, pts: G.contorno(p.z, p.o, -n, n + 1) }; });
  const inva = G.inv(s.at);
  pinta2 = (t) => {
    piezas.forEach((p, i) => {
      const paso = 2 * PI / p.z, base = i ? PI : 0, phi = p.phi + p.w * t;
      const f = phi - base - paso * Math.round((phi - base) / paso), c = Math.cos(base + f), q = Math.sin(base + f), cx = i ? s.A : 0;
      diente[i].setAttribute('d', 'M' + vis[i].pts.map(([x, y]) => X(cx + x * c - y * q).toFixed(1) + ',' + Y(x * q + y * c).toFixed(1)).join('L') + `L${X(cx).toFixed(1)},${Y(0).toFixed(1)}Z`);
    });
    cont.innerHTML = '';
    const rb = s.db[0] / 2, paso = 2 * PI / s.z[0], d0 = piezas[0].phi + t + s.psi[0] + inva;
    const q0 = rb * (d0 + s.aw) - r1 * sa, pb = rb * paso;
    for (let j = Math.ceil((sA - q0) / pb - 1e-9); q0 + j * pb <= sE + 1e-9; j++) { const p = U(q0 + j * pb); cont.append(el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 5.5, fill: 'var(--ora)', stroke: 'var(--bg)', 'stroke-width': 1.5 })); }
  };
  girarTodo();
}
function dibujarFuerzas(svg, W, H) {
  const s = sol, R = Math.min(W * 0.17, H * 0.27), u = s.z[1] / s.z[0], ra = u >= 1 ? Math.max(0.6, 1 / Math.sqrt(u)) * R : R, rb = u >= 1 ? R : Math.max(0.6, Math.sqrt(u)) * R;
  const cy = H / 2 + 4, hel = s.c.beta > 0;
  const esc1 = Math.min(H * 0.36, W * 0.2) / s.Ft, tot = 2 * ra + 2 * rb, hueco = Math.min(W * 0.2, W - tot - 30), x1 = (W - tot - hueco) / 2 + ra, x2 = x1 + ra + hueco + rb;
  const rueda = (cx, r, col, n, antih) => {
    svg.append(el('circle', { cx, cy, r, fill: col, 'fill-opacity': 0.12, stroke: col, 'stroke-width': 2 }), el('circle', { cx, cy, r: 3, fill: col }));
    const q = r * 0.55, a0 = -40 * RAD, a1 = 220 * RAD, P = (a) => [cx + q * Math.cos(a), cy - q * Math.sin(a)];
    const p = P(a0), f = P(a1); svg.append(el('path', { d: `M${p}A${q},${q} 0 1 0 ${f}`, fill: 'none', stroke: 'var(--grey)', 'stroke-width': 1.5 }));
    const e = antih ? a1 : a0, d = antih ? 1 : -1, b = P(e - d * 0.25), c = P(e); flecha(svg, b[0], b[1], c[0], c[1], 'var(--grey)', 1.5);
    texto(svg, antih ? 10 : W - 10, H - 10, n, { 'text-anchor': antih ? 'start' : 'end', style: `fill:${col};font-weight:700` });
  };
  rueda(x1, ra, C1, 'Piñón (motor)', true); rueda(x2, rb, C2, 'Rueda (conducida)', false);
  const f = (px, d, lado) => { // d = −1: sobre el piñón (Ft hacia abajo); +1: sobre la rueda
    const Lt = s.Ft * esc1, Lr = Math.max(14, s.Fr * esc1), sd = lado;
    flecha(svg, px, cy, px, cy - d * Lt, 'var(--red)'); flecha(svg, px, cy, px + d * Lr, cy, 'var(--blue)');
    etiqueta(svg, px + sd * 6, cy - d * Lt * 0.8 + 4, `Ft = ${F(s.Ft)} N`, { 'text-anchor': sd > 0 ? 'start' : 'end', style: 'fill:var(--red);font-weight:700' });
    etiqueta(svg, px + d * Lr / 2, cy + (d > 0 ? 18 : -8), `Fr = ${F(s.Fr)} N`, { 'text-anchor': 'middle', style: 'fill:var(--blue);font-weight:700' });
    if (hel) {
      const yy = cy + d * Math.min(H * 0.2, 60), xx = px;
      svg.append(el('circle', { cx: xx, cy: yy, r: 7, fill: 'var(--bg)', stroke: 'var(--teal)', 'stroke-width': 2 }));
      if (d < 0) svg.append(el('circle', { cx: xx, cy: yy, r: 2.5, fill: 'var(--teal)' })); else svg.append(el('path', { d: `M${xx - 4},${yy - 4}l8,8m0,-8l-8,8`, stroke: 'var(--teal)', 'stroke-width': 2 }));
      etiqueta(svg, xx + sd * 11, yy + 4, `Fa = ${F(s.Fa)} N`, { 'text-anchor': sd > 0 ? 'start' : 'end', style: 'fill:var(--teal);font-weight:700' });
    }
  };
  f(x1 + ra, -1, -1); f(x2 - rb, 1, 1);
  $('n-det').textContent = 'Las ruedas se dibujan separadas para ver la fuerza que recibe cada una. El piñón es el motor y gira en sentido antihorario.' + (hel ? ' ⊙ sale del papel y ⊗ entra, con el piñón de hélice a derechas. Con hélice a izquierdas, Fa cambia de sentido.' : '');
}

// ---------- giro ----------
let ultimo = 0, visible = true;
const velocidad = () => Math.min(1.2, 14 / sol.z[0]); // rad/s del piñón: los dientes pasan despacio
function girarTodo() { for (const f of colocar) f(giro); if (pinta2) pinta2(giro); }
function cuadro(t) {
  if (!girando) return;
  if (sol && visible) {
    giro += velocidad() * Math.min(0.05, (t - ultimo) / 1000);
    $('giro').value = (giro % VUELTA) / RAD;
    girarTodo();
  }
  ultimo = t;
  requestAnimationFrame(cuadro);
}
function poner(v) {
  if (v === girando) return;
  girando = v;
  $('play').textContent = v ? '❚❚ Parar' : '▶ Girar'; $('play').setAttribute('aria-pressed', String(v));
  if (v) { ultimo = performance.now(); requestAnimationFrame(cuadro); }
}
$('play').addEventListener('click', () => poner(!girando));
$('giro').addEventListener('input', (ev) => { poner(false); giro = +ev.target.value * RAD; girarTodo(); });
new IntersectionObserver((e) => { visible = e.some((q) => q.isIntersecting); }).observe($('sv-gen').parentElement.parentElement);

// ---------- eventos ----------
for (const k of CAMPOS) {
  const e = $(k);
  e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', () => {
    state.f[k] = e.value; state.ej = '';
    if (e.tagName === 'SELECT') sincronizar(); else $('nota-ej').textContent = '';
    calcular();
  });
}
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { cargarEjemplo(n); giro = 0; sincronizar(); calcular(); }, true); ev.target.value = ''; });
$('vista').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-v]'); if (!b) return; state.vista = b.dataset.v; guardar(); dibujarDetalle(); });
$('copiar-tex').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
let ancho = 0;
new ResizeObserver(() => { const w = $('sv-gen').clientWidth; if (Math.abs(w - ancho) > 1) { ancho = w; dibujar(); } }).observe($('sv-gen'));

// ---------- informe en PDF, enlace y copia de los datos ----------
const LISTAS = { modoP: ['P', 'T'], met: ['iso', 'lewis'], mat1: [...Object.keys(G.MAT), 'otro'], mat2: [...Object.keys(G.MAT), 'otro'], kv: [...Object.keys(G.KV), 'manual'] };
const valida = (d) => !!(d && d.f && typeof d.f === 'object'
  && CAMPOS.every((k) => d.f[k] === undefined || (typeof d.f[k] === 'string' && (!LISTAS[k] || LISTAS[k].includes(d.f[k])))));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const f = state.f, v = (k) => esc(String(f[k]).replace('.', ',')), s = sol, filas = [];
  const pot = () => filas.push(['Entrada', `${f.modoP === 'T' ? `T<sub>1</sub> = ${v('pot')} N·m` : `P = ${v('pot')} kW`} · n<sub>1</sub> = ${v('n1')} rpm · η = ${v('eta')}`]);
  filas.push(['Geometría', `m = ${v('m')} mm · z<sub>1</sub> = ${s.z[0]} · z<sub>2</sub> = ${s.z[1]} · b = ${v('b')} mm · α = ${v('alfa')}° · β = ${v('beta') || 0}°`]);
  if (s.x[0] || s.x[1]) filas.push(['Desplazamiento', `x<sub>1</sub> = ${N(s.x[0])} · x<sub>2</sub> = ${N(s.x[1])}`]);
  if (s.T1) {
    pot();
    filas.push(['Materiales', s.c.mat.map((q, i) => `${i ? 'Rueda' : 'Piñón'}: ${esc(q.n)}, σ<sub>Flim</sub> = ${N(q.sf)} MPa, σ<sub>Hlim</sub> = ${N(q.sh)} MPa`).join('<br>')],
      ['Factores', `K<sub>A</sub> = ${v('ka')} · K<sub>v</sub> = ${N(s.Kv)} · K<sub>β</sub> = ${v('kb')}`], ['Método', s.met === 'lewis' ? 'Lewis y Hertz' : 'ISO 6336 simplificado']);
  }
  if (s.avisos.length) filas.push(['Avisos', esc(s.avisos.join(' '))]);
  const tablas = [['Piñón y rueda', $('tab')]]; if (s.modulos) tablas.push(['Módulos normalizados', $('tab-mod')]);
  const figuras = [[$('sv-gen'), 'Engranajes a escala', 600], [$('sv-det'), $('t-det').textContent, 560]];
  return { titulo: 'Par de engranajes', nombre: 'engranajes', pie: 'la calculadora de engranajes', filas, kpis: [$('kpis')], tablas, figuras, tituloFiguras: 'Dibujos', pasos: [['Resolución paso a paso', $('pasos')]] };
});
const huella = (d) => ({ f: d.f });
const X = Extras.iniciar({ clave: 'engranajes-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: start, huella, restaurar: (d) => { const g = giro; start(d); giro = g; dibujar(); } });

function start(d) {
  state = DEF(); giro = 0;
  if (!d || !d.f) { try { d = JSON.parse(localStorage.getItem('engranajes-v1') || 'null'); } catch (e) { d = null; } }
  if (valida(d)) {
    const f = { ...BASE }; for (const k of CAMPOS) if (d.f[k] !== undefined) f[k] = d.f[k];
    Object.assign(state, { f, vista: d.vista === 'fuerzas' ? 'fuerzas' : 'linea', ej: Object.hasOwn(EJ, d.ej) ? d.ej : '' });
  }
  // un ejemplo guardado sin tocar no cuenta como datos propios
  const e = EJ[state.ej];
  if (e && JSON.stringify(huella(state)) === JSON.stringify({ f: { ...BASE, ...e.f } })) X.marcarEjemplo();
  sincronizar(); calcular();
}
function probarEjemplo() { const e = $('ej'); e.value = 'recto'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) poner(true); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
start();
}
