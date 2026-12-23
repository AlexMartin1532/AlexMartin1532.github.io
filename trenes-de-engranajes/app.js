{
const G = Engranajes, TR = Trenes, { N, F } = G, { ROM } = TR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s == null || String(s).trim() === '' ? NaN : Number(String(s).trim().replace(',', '.').replace('−', '-')));
const RAD = Math.PI / 180, PI = Math.PI, NS = 'http://www.w3.org/2000/svg';
const col = (e) => (e ? `var(--e${e})` : 'var(--grey)');
const MAXE = 12, MAXT = 10;

// ---------- estado ----------
// Etapa: t = ext | int | plan. En ext/int: ejes a (motriz) y b (conducida), dientes za y zb. En plan: ejes s, r y c ('0' = parado), dientes zs y zr, N satélites.
const par = (a, za, b, zb, m = '2', t = 'ext', dir = '') => ({ t, a: String(a), za: String(za), b: String(b), zb: String(zb), m: String(m), dir });
const pla = (s, zs, r, zr, c, sat = 4, m = '2') => ({ t: 'plan', s: String(s), zs: String(zs), r: String(r), zr: String(zr), c: String(c), N: String(sat), m: String(m) });
const ej = (el, nk, ent, sal, nota, pot = '5') => ({ d: { el, nk: nk.map(([e, n]) => ({ e: String(e), n: String(n) })), ent: String(ent), sal: String(sal), modoP: 'P', pot, eta: '0,98' }, nota });
const EJ = {
  mixto: ej([par(1, 20, 2, 50), pla(2, 24, 0, 72, 3)], [[1, 1500]], 1, 3, 'Un par de engranajes mueve el sol de un planetario con la corona parada. La salida es el portasatélites: i = −2,5 · 4 = −10.'),
  dos: ej([par(1, 20, 2, 60), par(2, 18, 3, 72, 3)], [[1, 1450]], 1, 3, 'Dos pares en serie: i = (−3) · (−4) = 12. Con dos engranes exteriores la salida gira en el mismo sentido que la entrada.'),
  loca: ej([par(1, 20, 2, 30, 3), par(2, 30, 3, 40, 3)], [[1, 600]], 1, 3, 'La rueda 2 engrana con las otras dos. No cambia el valor de la relación (40/20 = 2), solo el sentido de giro de la salida.', '1'),
  intr: ej([par(1, 18, 2, 36, '2,5'), par(2, 20, 3, 70, '2,5', 'int')], [[1, 900]], 1, 3, 'La segunda etapa engrana por dentro de una corona, así que conserva el sentido de giro.', '2'),
  ramas: ej([par(1, 20, 2, 40, 2, 'ext', 'der'), par(1, 20, 3, 60, 2, 'ext', 'izq'), par(3, 18, 4, 36, 2, 'ext', 'izq')], [[1, 1000]], 1, 4, 'Un motor mueve dos ramas: el eje II por un lado y los ejes III y IV por el otro. Cambia el eje de salida para ver cada relación.'),
  cfija: ej([pla(1, 24, 0, 72, 2)], [[1, 1000]], 1, 2, 'La disposición más habitual en reductores: entra el sol, sale el portasatélites y la corona está parada. i = 1 + 72/24 = 4.'),
  pfijo: ej([pla(1, 24, 2, 72, 0)], [[1, 1000]], 1, 2, 'Con el portasatélites parado funciona como un tren ordinario: i = −72/24 = −3.'),
  dosent: ej([pla(1, 30, 2, 66, 3)], [[1, 1200], [2, -300]], 1, 3, 'Giran a la vez el sol y la corona, así que hacen falta dos velocidades conocidas. Willis suma los dos efectos en el portasatélites.', ''),
  dosplan: ej([pla(1, 24, 0, 72, 2), pla(2, 20, 0, 80, 3)], [[1, 1500]], 1, 3, 'El portasatélites del primer planetario mueve el sol del segundo. Las relaciones se multiplican: 4 · 5 = 20.'),
  lazo: ej([par(1, 20, 2, 40, 3), par(2, 20, 3, 100, '1,5'), pla(1, 24, 3, 72, 4, 4, '1,5')], [[1, 1000]], 1, 4, 'El eje I mueve el sol directamente y, a través del eje II, también la corona. Solo hace falta una velocidad. Los dos pares tienen la misma distancia entre ejes, 90 mm, para que I y III sean coaxiales.'),
  realim: ej([pla(1, 24, 3, 72, 4, 4, '1,5'), par(4, 20, 2, 40, 3), par(2, 20, 3, 100, '1,5')], [[1, 1000]], 1, 4, 'La salida del planetario mueve su propia corona. Las etapas forman un lazo y hay que resolver un sistema de ecuaciones.'),
};
const copia = (d) => JSON.parse(JSON.stringify(d));
let state, sol = null, texSrc = '', giro = 0, girando = false;
const guardar = () => { try { localStorage.setItem('trenes-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
// con planetarios conectados todo queda en el mismo centro: se entiende mejor por etapas
const cargarEjemplo = (n) => { state = { ...copia(EJ[n].d), vista: EJ[n].d.el.length > 1 && EJ[n].d.el.some((e) => e.t === 'plan') ? 'etapas' : 'junto', ej: n }; };
const movil = (e) => (e.t === 'plan' ? [e.s, e.r, e.c].filter((q) => q !== '0') : [e.a, e.b]);
const usados = () => [...new Set(state.el.flatMap(movil))].map(Number).sort((a, b) => a - b);

// ---------- formulario ----------
const opEjes = (v, max, cero) => (cero ? `<option value="0"${v === '0' ? ' selected' : ''}>Parado</option>` : '') + Array.from({ length: max }, (_, i) => `<option value="${i + 1}"${String(i + 1) === v ? ' selected' : ''}>Eje ${ROM[i + 1]}</option>`).join('');
const opt = (v, l) => l.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
function pintarForm() {
  const u = usados(), max = Math.min(MAXE, Math.max(1, ...u) + 1);
  const campo = (j, k, t, modo = 'numeric') => `<div><label for="${k}${j}">${t}</label><input id="${k}${j}" data-k="${k}" type="text" inputmode="${modo}" value="${esc(state.el[j][k])}"></div>`;
  const eje = (j, k, t, cero) => `<div><label for="${k}${j}">${t}</label><select id="${k}${j}" data-k="${k}">${opEjes(state.el[j][k], max, cero)}</select></div>`;
  $('etapas').innerHTML = state.el.map((e, j) => `<div class="etapa" data-j="${j}"><div><b>Etapa ${j + 1}</b>${state.el.length > 1 ? `<button type="button" class="mini" data-quitar aria-label="Quitar etapa ${j + 1}">Quitar</button>` : ''}</div>
    <div class="row"><div><label for="t${j}">Tipo</label><select id="t${j}" data-k="t">${opt(e.t, [['ext', 'Par exterior'], ['int', 'Piñón y corona interior'], ['plan', 'Planetario']])}</select></div></div>` + (e.t === 'plan'
    ? `<div class="row dos">${eje(j, 's', 'Sol', true)}${campo(j, 'zs', 'Dientes del sol')}</div><div class="row dos">${eje(j, 'r', 'Corona', true)}${campo(j, 'zr', 'Dientes de la corona')}</div><div class="row dos">${eje(j, 'c', 'Portasatélites', true)}${campo(j, 'N', 'Satélites N')}</div><div class="row dos">${campo(j, 'm', 'Módulo (mm)', 'decimal')}<div></div></div>`
    : `<div class="row dos">${eje(j, 'a', 'Motriz')}${campo(j, 'za', 'Dientes')}</div><div class="row dos">${eje(j, 'b', e.t === 'int' ? 'Corona' : 'Conducida')}${campo(j, 'zb', 'Dientes')}</div><div class="row dos">${campo(j, 'm', 'Módulo (mm)', 'decimal')}<div><label for="dir${j}">Dibujar hacia</label><select id="dir${j}" data-k="dir">${opt(e.dir, [['', 'Automático'], ['der', 'La derecha'], ['arr', 'Arriba'], ['izq', 'La izquierda'], ['aba', 'Abajo']])}</select></div></div>`) + '</div>').join('');
  document.querySelectorAll('[data-mas]').forEach((b) => (b.disabled = state.el.length >= MAXT));
  const oe = (v) => u.map((q) => `<option value="${q}"${String(q) === v ? ' selected' : ''}>Eje ${ROM[q]}</option>`).join('');
  $('vels').innerHTML = state.nk.map((k, i) => `<div class="row vel" data-i="${i}"><div><label for="ke${i}">Eje</label><select id="ke${i}" data-k="e">${oe(k.e)}</select></div><div><label for="kn${i}">Velocidad (rpm)</label><input id="kn${i}" data-k="n" type="text" value="${esc(k.n)}"></div>${state.nk.length > 1 ? `<button type="button" class="mini" data-quitar aria-label="Quitar esta velocidad">Quitar</button>` : ''}</div>`).join('');
  $('mas-vel').hidden = state.nk.length >= Math.min(4, u.length);
  $('ent').innerHTML = oe(state.ent); $('sal').innerHTML = oe(state.sal);
  for (const k of ['modoP', 'pot', 'eta']) $(k).value = state[k];
  $('pot').previousElementSibling.textContent = state.modoP === 'T' ? 'Par (N·m, opcional)' : 'Potencia (kW, opcional)';
  $('nota-ej').textContent = state.ej && EJ[state.ej] ? EJ[state.ej].nota : '';
}
// Tras cambiar conexiones, nada debe apuntar a un eje que ya no existe
function ajustar() {
  const u = usados().map(String), fin = movil(state.el[state.el.length - 1]), ult = fin[fin.length - 1];
  if (!u.includes(state.ent)) state.ent = u[0];
  if (!u.includes(state.sal)) state.sal = ult;
  const vistos = new Set();
  state.nk = state.nk.filter((k) => u.includes(k.e) && !vistos.has(k.e) && vistos.add(k.e));
  if (!state.nk.length) state.nk = [{ e: state.ent, n: '1000' }];
}
function datos() {
  return { el: state.el.map((e) => (e.t === 'plan' ? { t: 'plan', s: +e.s, r: +e.r, c: +e.c, zs: num(e.zs), zr: num(e.zr), N: num(e.N), m: num(e.m) } : { t: e.t, a: +e.a, b: +e.b, za: num(e.za), zb: num(e.zb), m: num(e.m), dir: e.dir })),
    nk: state.nk.map((k) => ({ e: +k.e, n: num(k.n) })), ent: +state.ent, sal: +state.sal, modoP: state.modoP, pot: num(state.pot), eta: num(state.eta) };
}
function calcular() {
  const mal = state.pot.trim() !== '' && !isFinite(num(state.pot));
  sol = mal ? { err: `«${state.pot}» no es un número.` } : TR.resolver(datos());
  $('error').hidden = !sol.err;
  if (sol.err) { $('error').textContent = sol.err; sol = null; }
  guardar(); montar();
  pintarKpis(); pintarTablas(); pintarPasos(); dibujar();
  const av = sol ? sol.avisos : [];
  $('avisos').hidden = !av.length; $('avisos').textContent = av.join(' ');
}

// ---------- resultados ----------
const V = (n) => N(n, Math.abs(n) < 1 ? 4 : 2); // rpm, sin perder cifras en giros muy lentos
const signo = (n) => (n > 0 ? '↺' : n < 0 ? '↻' : '—');
const SENT = (n) => (n > 0 ? '↺ antihorario' : n < 0 ? '↻ horario' : 'parado');
const kpi = (v, t) => `<div class="kpi"><b>${v}</b><small>${t}</small></div>`;
function pintarKpis() {
  if (!sol) { $('kpis').innerHTML = ''; return; }
  const s = sol, ne = s.v.get(s.ent), ns = s.v.get(s.sal);
  let h = kpi(isFinite(s.i) ? N(s.i, 4) : '—', `Relación i = n<sub>${ROM[s.ent]}</sub>/n<sub>${ROM[s.sal]}</sub>`) + kpi(V(ne) + '<i> rpm</i>', `Entrada, eje ${ROM[s.ent]} ${signo(ne)}`) + kpi(V(ns) + '<i> rpm</i>', `Salida, eje ${ROM[s.sal]} ${signo(ns)}`);
  if (ne && ns && s.ent !== s.sal) h += kpi(ne * ns > 0 ? 'Igual' : 'Contrario', 'Sentido de la salida');
  if (s.T && s.T.has(s.sal)) h += kpi(F(Math.abs(s.T.get(s.sal))) + '<i> N·m</i>', 'Par de salida' + (s.sinPerdidas ? ' (sin pérdidas)' : ''));
  $('kpis').innerHTML = h;
}
const fila = (c, cl = '') => `<tr${cl && ` class="${cl}"`}>${c.map((q) => `<td>${q}</td>`).join('')}</tr>`;
const cab = (c) => `<thead><tr>${c.map((q) => `<th>${q}</th>`).join('')}</tr></thead>`;
const marca = (e, t) => `<i style="background:${col(e)}"></i>${t}`;
function pintarTablas() {
  const s = sol; $('d-tab').hidden = !s;
  if (!s) { $('tab').innerHTML = $('tab-rel').innerHTML = ''; return; }
  const lleva = (e) => {
    const r = s.ruedas.filter((q) => q.eje === e).map((q) => `${q.n} (${q.z})`);
    for (const p of s.et) if (p.t === 'plan') { if (p.s === e) r.push(`sol (${p.zs})`); if (p.r === e) r.push(`corona (${p.zr})`); if (p.c === e) r.push('portasat.'); }
    return r.join(', ');
  };
  const ne = s.v.get(s.ent), T = s.T;
  $('tab').innerHTML = cab(['Eje', 'Ruedas (dientes)', 'n (rpm)', 'Giro', `n<sub>${ROM[s.ent]}</sub>/n`, ...(T ? ['Par (N·m)', 'P (W)'] : [])]) + '<tbody>' + s.ejes.map((e) => { const n = s.v.get(e); return fila([marca(e, ROM[e] + (e === s.ent ? ' · ent.' : e === s.sal ? ' · sal.' : '')), lleva(e), V(n), signo(n), n ? N(ne / n, 4) : '—', ...(T ? [T.has(e) ? F(T.get(e)) : '—', T.has(e) ? F(s.Pw.get(e)) : '—'] : [])]); }).join('') + '</tbody>';
  const R = [], rel = (k, a, b, na, nb, c) => R.push([k, a, b, nb ? N(na / nb, 4) : '—', !na || !nb ? '—' : na * nb > 0 ? 'Igual' : 'Contrario', c]);
  for (const e of s.et) {
    const k = String(e.j + 1), v = (q) => s.v.get(q);
    if (e.t !== 'plan') rel(k, `Rueda ${e.ra}`, e.t === 'int' ? `Corona ${e.rb}` : `Rueda ${e.rb}`, v(e.a), v(e.b), N(e.dist, 2));
    else {
      const c = N(e.m * (e.zs + e.zp) / 2, 2); rel(k, 'Sol', 'Satélites', v(e.s), e.np, c); rel(k, 'Satélites', 'Corona', e.np, v(e.r), c);
      rel(k, 'Sol', 'Portasatélites', v(e.s), v(e.c), '—');
    }
  }
  $('tab-rel').innerHTML = cab(['Etapa', 'De', 'A', 'i', 'Sentido', 'Ejes a (mm)']) + '<tbody>' + R.map((f) => fila(f)).join('') + '</tbody>';
}
const inline = (s) => s.split('$').map((q, k) => (k % 2 && window.katex ? katex.renderToString(q, { throwOnError: false }) : esc(q))).join('');
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => (b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`)).join('')).join('');
  texSrc = G.latex(sol, 'Tren de engranajes').replace(/ ?[↺↻]/g, '');
  $('tex-src').value = texSrc;
}

// ---------- piezas del dibujo ----------
function el(tag, at, txt) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; }
const texto = (g, x, y, s, at = {}) => { const t = el('text', { x, y, ...at }, s); g.append(t); return t; };
const camino = (p, k) => 'M' + p.map(([x, y]) => (x * k).toFixed(2) + ',' + (-y * k).toFixed(2)).join('L') + 'Z';
const circ = (r) => `M${-r},0A${r},${r} 0 1 0 ${r},0A${r},${r} 0 1 0 ${-r},0Z`;
const fase = (z, ang, u) => ang - 2 * PI * u / z; // giro para que en la dirección ang quede la fracción u de paso
const frac = (z, ang, phi) => z * (ang - phi) / (2 * PI);
let conjunto = null, sueltas = [], wmax = 1, ritmo = 1;
// Piezas de una etapa. pos(eje) da su centro; reg guarda las ruedas ya dibujadas para no repetir una rueda loca
function piezasDe(e, pos, reg) {
  const w = (x) => sol.v.get(x) / wmax, L = [];
  const pieza = (x, z, m, int, c, phi, extra) => ({ x: c[0], y: c[1], eje: x, z, m, int, o: G.estandar(z, m, int), r: m * z / 2, phi, w: w(x), ...extra });
  if (e.t !== 'plan') {
    const pa = pos(e.a), pb = pos(e.b), int = e.t === 'int';
    let ang = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) < 1e-6 ? 0 : Math.atan2(pb[1] - pa[1], pb[0] - pa[0]); if (int) ang += PI;
    const ka = [e.a, e.za, e.m, 'ext'].join(), kb = [e.b, e.zb, e.m, e.t].join(); let A = reg.get(ka), B = reg.get(kb);
    const cara = int ? ang : ang + PI; // dirección del engrane vista desde la conducida
    if (!A) {
      const u = B ? (int ? frac(e.zb, cara, B.phi) : 0.5 - frac(e.zb, cara, B.phi)) : frac(e.za, ang, 0);
      A = pieza(e.a, e.za, e.m, false, pa, fase(e.za, ang, u), { n: e.ra }); reg.set(ka, A); L.push(A);
    }
    if (!B) { const u = frac(e.za, ang, A.phi); B = pieza(e.b, e.zb, e.m, int, pb, fase(e.zb, cara, int ? u : 0.5 - u), { n: e.rb }); reg.set(kb, B); L.push(B); }
    return L;
  }
  const mv = TR.moviles(e), c = pos(mv[0]), R = e.m * (e.zs + e.zp) / 2, wc = w(e.c), wp = e.np / wmax; let phr = 0;
  for (let k = 0; k < e.N; k++) {
    const th = PI / 2 + 2 * PI * k / e.N, ph = fase(e.zp, th + PI, 0.5 - frac(e.zs, th, 0));
    L.push(pieza(e.c, e.zp, e.m, false, c, ph, { w: wp, orb: { R, th, w: wc }, sat: true })); if (!k) phr = fase(e.zr, th, frac(e.zp, th, ph));
  }
  L.push(pieza(e.r, e.zr, e.m, true, c, phr, { n: 'C' }), pieza(e.s, e.zs, e.m, false, c, 0, { n: 'S' }), { brazo: true, x: c[0], y: c[1], eje: e.c, w: wc, phi: 0, R, N: e.N, rp: e.m * e.zp / 2, o: { ra: R } });
  return L;
}
function montar() {
  conjunto = null; sueltas = []; if (!sol) return;
  wmax = Math.max(...[...sol.v.values()].map(Math.abs), ...sol.et.map((e) => Math.abs(e.np || 0))) || 1;
  const reg = new Map(); conjunto = sol.et.flatMap((e) => piezasDe(e, (x) => sol.sitio.pos.get(x), reg));
  sueltas = sol.et.map((e) => piezasDe(e, (x) => (e.t !== 'plan' && x === e.b ? [e.dist, 0] : [0, 0]), new Map()));
  // los dientes no deben pasar demasiado deprisa para el ojo
  ritmo = Math.min(1.5, 15 / Math.max(...conjunto.filter((p) => p.z).map((p) => Math.abs(p.w) * p.z), 1));
}
const radio = (p) => p.o.ra * (p.int ? 1.1 : 1);
const caja = (L) => { const q = L.map((p) => [p, p.brazo || p.orb ? 0 : radio(p)]); return [Math.min(...q.map(([p, r]) => p.x - r)), Math.max(...q.map(([p, r]) => p.x + r)), Math.min(...q.map(([p, r]) => p.y - r)), Math.max(...q.map(([p, r]) => p.y + r))]; };
let colocar = [];
function dibujarPiezas(svg, L, X, Y, k, vivo) {
  const capa = (p) => (p.brazo ? -1 : p.int ? 1e7 : 0) + radio(p);
  for (const p of [...L].sort((a, b) => capa(b) - capa(a))) {
    const g = el('g', {}), c = col(p.eje);
    if (p.brazo) {
      const g1 = Math.max(2.5, Math.min(8, p.rp * k * 0.2));
      for (let i = 0; i < p.N; i++) { const a = PI / 2 + 2 * PI * i / p.N, x = p.R * k * Math.cos(a), y = -p.R * k * Math.sin(a); g.append(el('line', { x1: 0, y1: 0, x2: x, y2: y, stroke: c, 'stroke-width': g1, 'stroke-linecap': 'round', opacity: 0.85 }), el('circle', { cx: x, cy: y, r: g1, fill: c })); }
    } else {
      const fijo = !p.eje && !p.sat, tinta = p.sat ? 'var(--sat)' : c, hueco = Math.min(p.o.rf * 0.4, p.o.rf * 0.2 + 4 / k) * k, ext = p.o.ra * 1.1 * k, d = camino(G.contorno(p.z, p.o), k);
      g.append(el('path', { d: p.int ? circ(ext) + d : d + circ(hueco), fill: tinta, 'fill-opacity': fijo ? 0.28 : 0.18, 'fill-rule': 'evenodd', stroke: tinta, 'stroke-width': Math.min(1.5, Math.max(0.5, k * p.m * 0.12)), 'stroke-linejoin': 'round' }));
      if (!fijo) g.append(p.int ? el('line', { x1: p.o.ra * k * 1.02, x2: ext, y1: 0, y2: 0, stroke: tinta, 'stroke-width': 3 }) : el('line', { x1: hueco, x2: Math.max(hueco, p.o.rf * k * 0.82), y1: 0, y2: 0, stroke: tinta, 'stroke-width': 2 }));
    }
    svg.append(g);
    vivo.push((t) => {
      let x = p.x, y = p.y; if (p.orb) { const th = p.orb.th + p.orb.w * t; x += p.orb.R * Math.cos(th); y += p.orb.R * Math.sin(th); }
      g.setAttribute('transform', `translate(${X(x).toFixed(2)} ${Y(y).toFixed(2)}) rotate(${(-(p.phi + p.w * t) / RAD).toFixed(3)})`);
    });
  }
}
// Flecha curva de sentido de giro, centrada arriba
function sentido(svg, x, y, r, n, c) {
  if (!n || r < 7) return;
  const a0 = 35 * RAD, a1 = 145 * RAD, P = (a) => [x + r * Math.cos(a), y - r * Math.sin(a)], [ini, fin] = n > 0 ? [a0, a1] : [a1, a0], A = P(ini), B = P(fin), s = n > 0 ? 1 : -1;
  const d = `M${A}A${r},${r} 0 0 ${n > 0 ? 0 : 1} ${B}`, h = Math.min(9, r * 0.45), tx = -Math.sin(fin) * s, ty = -Math.cos(fin) * s, punta = `M${B[0] + tx * h * 0.7},${B[1] + ty * h * 0.7}L${B[0] - tx * h * 0.3 - ty * h * 0.55},${B[1] - ty * h * 0.3 + tx * h * 0.55}L${B[0] - tx * h * 0.3 + ty * h * 0.55},${B[1] - ty * h * 0.3 - tx * h * 0.55}Z`;
  svg.append(el('path', { d, fill: 'none', stroke: 'var(--bg)', 'stroke-width': 6 }), el('path', { d, fill: 'none', stroke: c, 'stroke-width': 2.6 }), el('path', { d: punta, fill: c, stroke: 'var(--bg)', 'stroke-width': 1, 'paint-order': 'stroke' }));
}
function pastilla(svg, x, y, ejes) {
  const t = ejes.map((e) => ROM[e]).join(' · '), w = Math.max(20, 12 + t.length * 6.4);
  svg.append(el('rect', { x: x - w / 2, y: y - 10, width: w, height: 20, rx: 10, fill: 'var(--bg)', stroke: ejes.length > 1 ? 'var(--ink)' : col(ejes[0]), 'stroke-width': 2 }));
  texto(svg, x, y + 4, t, { 'text-anchor': 'middle', style: 'font-weight:800;font-size:12px' });
}
function dibujar() {
  $('giro').value = (((giro / RAD) % 360) + 360) % 360;
  const svg = $('sv-gen'); svg.innerHTML = ''; colocar = [];
  document.querySelectorAll('#vista button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === state.vista)));
  if (!sol) { svg.setAttribute('height', 0); return; }
  const W = Math.max(280, svg.clientWidth || 600);
  if (state.vista === 'etapas') vistaEtapas(svg, W); else vistaJunta(svg, W);
  $('n-dib').textContent = state.vista === 'etapas' ? 'Cada etapa por separado. El mismo color es el mismo eje: así se ve qué rueda pasa el giro a la siguiente.' : 'Tren montado, a escala. Cada color es un eje, y los números romanos marcan su centro. Los elementos parados salen en gris.';
  girarTodo();
}
function leyenda(svg, W, y, ejes) { // devuelve el alto usado
  let x = 10, l = 0;
  for (const e of ejes) { const n = sol.v.get(e), t = `Eje ${ROM[e]}: ${V(n)} rpm ${signo(n)}`, w = t.length * 6.7 + 14; if (x + w > W && x > 10) { x = 10; l++; } if (y != null) texto(svg, x, y + l * 17, t, { style: `fill:${col(e)};font-weight:700` }); x += w; }
  return (l + 1) * 17;
}
function vistaJunta(svg, W) {
  const [x0, x1, y0, y1] = caja(conjunto), pie = leyenda(svg, W, null, sol.ejes) + 12, Hm = Math.max(320, Math.min(560, W));
  const k = Math.min((W - 24) / (x1 - x0), (Hm - pie - 24) / (y1 - y0)), H = Math.round((y1 - y0) * k + pie + 24);
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const X = (x) => W / 2 + k * (x - (x0 + x1) / 2), Y = (y) => 12 - k * (y - y1);
  dibujarPiezas(svg, conjunto, X, Y, k, colocar);
  const grupos = new Map(); for (const e of sol.ejes) { const p = sol.sitio.pos.get(e), q = p.map((v) => v.toFixed(3)).join(); if (!grupos.has(q)) grupos.set(q, { p, e: [] }); grupos.get(q).e.push(e); }
  for (const { p, e } of grupos.values()) {
    e.forEach((x) => { // una flecha por eje, en su rueda más grande
      const r = Math.max(0, ...conjunto.filter((q) => q.eje === x && !q.sat).map((q) => (q.brazo ? q.R * 0.55 : q.int ? q.o.ra * 1.05 : q.r * 0.72)));
      sentido(svg, X(p[0]), Y(p[1]), r * k, sol.v.get(x), col(x));
    });
    pastilla(svg, X(p[0]), Y(p[1]), e);
  }
  leyenda(svg, W, H - pie + 20, sol.ejes);
}
function vistaEtapas(svg, W) {
  const cols = Math.min(sueltas.length, Math.max(1, Math.floor(W / 300))), cw = W / cols, ch = Math.min(330, cw * 0.95), filas = Math.ceil(sueltas.length / cols), H = Math.round(filas * ch);
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  sueltas.forEach((L, j) => {
    const e = sol.et[j], ox = (j % cols) * cw, oy = Math.floor(j / cols) * ch, [x0, x1, y0, y1] = caja(L), k = Math.min((cw - 24) / (x1 - x0), (ch - 92) / (y1 - y0)), v = (q) => sol.v.get(q);
    const X = (x) => ox + cw / 2 + k * (x - (x0 + x1) / 2), Y = (y) => oy + 30 + (ch - 86) / 2 - k * (y - (y0 + y1) / 2);
    if (j % cols) svg.append(el('line', { x1: ox, x2: ox, y1: oy + 8, y2: oy + ch - 8, stroke: 'var(--line)' }));
    if (oy) svg.append(el('line', { x1: ox + 8, x2: ox + cw - 8, y1: oy, y2: oy, stroke: 'var(--line)' }));
    texto(svg, ox + cw / 2, oy + 19, `Etapa ${j + 1}` + (e.t === 'plan' ? ': planetario' : `: i = ${N(e.i, 3)}`), { 'text-anchor': 'middle', style: 'font-weight:800;font-size:14px' });
    dibujarPiezas(svg, L, X, Y, k, colocar);
    const pies = e.t === 'plan' ? [['Sol', e.s, e.zs], ['Corona', e.r, e.zr], ['Portasat.', e.c]] : [[`Rueda ${e.ra}`, e.a, e.za], [`${e.t === 'int' ? 'Corona' : 'Rueda'} ${e.rb}`, e.b, e.zb]];
    if (e.t === 'plan') { const r = { [e.s]: e.m * e.zs * 0.36, [e.r]: e.m * e.zr * 0.54, [e.c]: e.m * (e.zs + e.zp) * 0.3 }; for (const x of TR.moviles(e)) sentido(svg, X(0), Y(0), r[x] * k, v(x), col(x)); pastilla(svg, X(0), Y(0), TR.moviles(e).sort((a, b) => a - b)); }
    else { sentido(svg, X(0), Y(0), e.m * e.za * 0.36 * k, v(e.a), col(e.a)); sentido(svg, X(e.dist), Y(0), (e.t === 'int' ? e.m * e.zb * 0.54 : e.m * e.zb * 0.36) * k, v(e.b), col(e.b)); pastilla(svg, X(0), Y(0), [e.a]); pastilla(svg, X(e.dist), Y(0), [e.b]); }
    pies.forEach(([n, x, z], i) => texto(svg, ox + 10, oy + ch - 8 - (pies.length - 1 - i) * 15, `${n}${z ? ` (${z})` : ''}: ` + (x ? `eje ${ROM[x]}, ${V(v(x))} rpm ${signo(v(x))}` : n === 'Corona' ? 'parada' : 'parado'), { style: `fill:${col(x)};font-weight:700` }));
  });
}

// ---------- giro ----------
let ultimo = 0, visible = true;
function girarTodo() { for (const f of colocar) f(giro); }
function cuadro(t) {
  if (!girando) return;
  if (sol && visible) { giro += ritmo * Math.min(0.05, (t - ultimo) / 1000); $('giro').value = (giro / RAD) % 360; girarTodo(); }
  ultimo = t; requestAnimationFrame(cuadro);
}
function poner(v) {
  if (v === girando) return;
  girando = v; $('play').textContent = v ? '❚❚ Parar' : '▶ Girar'; $('play').setAttribute('aria-pressed', String(v));
  if (v) { ultimo = performance.now(); requestAnimationFrame(cuadro); }
}
$('play').addEventListener('click', () => poner(!girando));
$('giro').addEventListener('input', (ev) => { poner(false); giro = +ev.target.value * RAD; girarTodo(); });
new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; }).observe($('sv-gen').parentElement);

// ---------- eventos ----------
const tocado = () => { state.ej = ''; $('nota-ej').textContent = ''; };
const rehacer = () => { state.ej = ''; ajustar(); pintarForm(); calcular(); };
$('etapas').addEventListener('input', (ev) => { const t = ev.target; if (t.tagName !== 'INPUT') return; state.el[+t.closest('.etapa').dataset.j][t.dataset.k] = t.value; tocado(); calcular(); });
// rehacer el formulario quita el foco del desplegable: se devuelve al que tiene el mismo id
const conFoco = (f) => { const id = document.activeElement && document.activeElement.id; f(); if (id && $(id)) $(id).focus({ preventScroll: true }); };
$('etapas').addEventListener('change', (ev) => {
  const t = ev.target; if (t.tagName !== 'SELECT') return;
  const j = +t.closest('.etapa').dataset.j, e = state.el[j], k = t.dataset.k;
  if (k !== 't') e[k] = t.value;
  else if (t.value === 'plan') state.el[j] = pla(e.a, 24, 0, 72, e.b, 4, e.m);
  else if (e.t === 'plan') { const q = movil(e); state.el[j] = par(q[0], 20, q[q.length - 1], t.value === 'int' ? 60 : 40, e.m, t.value); }
  else { e.t = t.value; if (t.value === 'int' && num(e.zb) < num(e.za) + 8) e.zb = String(num(e.za) * 3); }
  conFoco(rehacer);
});
$('etapas').addEventListener('click', (ev) => { if (!ev.target.closest('[data-quitar]')) return; state.el.splice(+ev.target.closest('.etapa').dataset.j, 1); rehacer(); });
document.querySelectorAll('[data-mas]').forEach((b) => b.addEventListener('click', () => {
  if (state.el.length >= MAXT) return;
  const u = usados(), a = u.includes(+state.sal) ? state.sal : String(u[u.length - 1]); let n = 1; while (u.includes(n)) n++;
  if (n > MAXE) return;
  const m = state.el[state.el.length - 1].m, t = b.dataset.mas;
  state.el.push(t === 'plan' ? pla(a, 24, 0, 72, n, 4, m) : par(a, 20, n, t === 'int' ? 60 : 40, m, t)); state.sal = String(n); rehacer();
}));
$('vels').addEventListener('input', (ev) => { const t = ev.target; if (t.tagName !== 'INPUT') return; state.nk[+t.closest('.vel').dataset.i].n = t.value; tocado(); calcular(); });
$('vels').addEventListener('change', (ev) => { const t = ev.target; if (t.tagName !== 'SELECT') return; state.nk[+t.closest('.vel').dataset.i].e = t.value; conFoco(rehacer); });
$('vels').addEventListener('click', (ev) => { if (!ev.target.closest('[data-quitar]')) return; state.nk.splice(+ev.target.closest('.vel').dataset.i, 1); rehacer(); });
$('mas-vel').addEventListener('click', () => { const ya = state.nk.map((k) => +k.e), q = usados().find((e) => !ya.includes(e)); if (q) { state.nk.push({ e: String(q), n: '0' }); rehacer(); } });
for (const k of ['ent', 'sal', 'modoP']) $(k).addEventListener('change', (ev) => { state[k] = ev.target.value; conFoco(rehacer); });
for (const k of ['pot', 'eta']) $(k).addEventListener('input', (ev) => { state[k] = ev.target.value; tocado(); calcular(); });
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; Xt.cambiar(() => { cargarEjemplo(n); giro = 0; pintarForm(); calcular(); }, true); ev.target.value = ''; });
$('vista').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-v]'); if (!b) return; state.vista = b.dataset.v; guardar(); dibujar(); });
$('copiar-tex').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
let ancho = 0;
new ResizeObserver(() => { const w = $('sv-gen').clientWidth; if (Math.abs(w - ancho) > 1) { ancho = w; dibujar(); } }).observe($('sv-gen'));

// ---------- informe en PDF, enlace y copia de los datos ----------
const txt = (o, ks) => ks.every((k) => typeof o[k] === 'string'), eje = (v, cero) => /^\d{1,2}$/.test(v) && +v <= MAXE && +v >= (cero ? 0 : 1);
const valida = (d) => !!(d && Array.isArray(d.el) && d.el.length >= 1 && d.el.length <= MAXT && d.el.every((e) => e && (e.t === 'plan'
  ? txt(e, ['s', 'r', 'c', 'zs', 'zr', 'N', 'm']) && [e.s, e.r, e.c].every((q) => eje(q, true)) && [e.s, e.r, e.c].some((q) => q !== '0')
  : ['ext', 'int'].includes(e.t) && txt(e, ['a', 'b', 'za', 'zb', 'm', 'dir']) && eje(e.a) && eje(e.b) && ['', 'der', 'arr', 'izq', 'aba'].includes(e.dir)))
  && Array.isArray(d.nk) && d.nk.length <= 4 && d.nk.every((k) => k && txt(k, ['e', 'n']) && eje(k.e)) && txt(d, ['ent', 'sal', 'modoP', 'pot', 'eta']) && eje(d.ent) && eje(d.sal) && ['P', 'T'].includes(d.modoP));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const s = sol, q = (e) => (e ? `eje ${ROM[e]}` : 'parado');
  const filas = s.et.map((e) => [`Etapa ${e.j + 1}`, e.t === 'plan' ? `Planetario: sol ${e.zs} (${q(e.s)}) · corona ${e.zr} (${q(e.r)}) · portasatélites (${q(e.c)}) · ${e.N} satélites de ${e.zp} · m = ${N(e.m)} mm` : `Rueda ${e.ra} de ${e.za} (${q(e.a)}) · ${e.t === 'int' ? 'corona' : 'rueda'} ${e.rb} de ${e.zb} (${q(e.b)}) · m = ${N(e.m)} mm`]);
  filas.push(['Velocidades', s.c.nk.map((k) => `n<sub>${ROM[k.e]}</sub> = ${N(k.n)} rpm`).join(' · ')]);
  if (s.T) filas.push(['Entrada', `${state.modoP === 'T' ? 'T' : 'P'} = ${esc(state.pot.replace('.', ','))} ${state.modoP === 'T' ? 'N·m' : 'kW'}${s.sinPerdidas ? ' · sin pérdidas' : ` · η = ${N(s.c.eta)} por etapa`}`]);
  if (s.avisos.length) filas.push(['Avisos', esc(s.avisos.join(' '))]);
  return { titulo: 'Tren de engranajes', nombre: 'tren-engranajes', pie: 'la calculadora de trenes de engranajes', filas, kpis: [$('kpis')], tablas: [['Ejes', $('tab')], ['Relaciones entre ruedas', $('tab-rel')]], figuras: [[$('sv-gen'), '', 640]], tituloFiguras: 'Dibujo', pasos: [['Resolución paso a paso', $('pasos')]] };
});
const huella = ({ el: e, nk, ent, sal, modoP, pot, eta }) => ({ el: e, nk, ent, sal, modoP, pot, eta });
const Xt = Extras.iniciar({ clave: 'trenes-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: start, huella, restaurar: (d) => { const g = giro; start(d); giro = g; dibujar(); } });

function start(d) {
  giro = 0;
  if (!d) { try { d = JSON.parse(localStorage.getItem('trenes-v1') || 'null'); } catch (e) { d = null; } }
  if (valida(d)) state = { ...copia(huella(d)), vista: d.vista === 'etapas' ? 'etapas' : 'junto', ej: Object.hasOwn(EJ, d.ej) ? d.ej : '' };
  else cargarEjemplo('mixto');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  if (state.ej && JSON.stringify(huella(state)) === JSON.stringify(huella(EJ[state.ej].d))) Xt.marcarEjemplo();
  ajustar(); pintarForm(); calcular();
}
function probarEjemplo() { const e = $('ej'); e.value = 'mixto'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) poner(true); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
start();
}
