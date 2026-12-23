{
const C = Compuesta;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const { F, T } = C;
const NS = 'http://www.w3.org/2000/svg';
const txt = (v) => String(parseFloat(v.toPrecision(7))).replace('.', ',');
const CLAVE = 'secciones-v1', MAXP = 30, MAXV = 40;

// Las piezas se guardan con textos, tal como se escriben
const pz = (t, x, y, d = {}, hueco = false) => ({ t, s: hueco ? -1 : 1, x: String(x), y: String(y), g: '0', ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'number' && k !== 'n' ? txt(v) : v])) });
const R = (x, y, b, h, hu) => pz('rect', x, y, { b, h }, hu);
const PF = (serie, n, x, y, g = 0) => pz('perfil', x, y, { serie, n, g: String(g) });
const EJ = {
  t: { P: [R(60, 0, 40, 160), R(0, 160, 160, 40)], nota: 'Alma de 40 × 160 mm y ala de 160 × 40 mm. El centro de gravedad queda a 130 mm de la base, más cerca del ala, y sale Ix = 4650,7 cm⁴.' },
  ele: { P: [R(0, 0, 10, 150), R(10, 0, 90, 10)], nota: 'Angular de 150 × 100 × 10 mm sin radios. Al no ser simétrico, Ixy no es cero y los ejes principales salen girados: θ₁ = 23,98°.' },
  zeta: { P: [R(40, 0, 10, 200), R(50, 0, 40, 10), R(0, 190, 40, 10)], nota: 'Perfil en Z con alas opuestas. El centro de gravedad está en el centro del alma, pero Ixy ≠ 0: la flexión es desviada.' },
  agujero: { P: [R(0, 0, 120, 100), pz('semi', 60, 100, { r: 60 }), pz('circ', 60, 100, { d: 50 }, true)], nota: 'Rectángulo con un semicírculo encima y un agujero circular. El agujero se resta en todas las sumas.' },
  cajon: { P: [R(0, 0, 200, 300), R(15, 20, 170, 260, true)], nota: 'Cajón de 200 × 300 mm con un hueco rectangular. Los dos comparten centro, así que no hace falta Steiner: se restan las inercias.' },
  plat: { P: [PF('IPE', 300, 25, 15), R(0, 0, 200, 15), R(0, 315, 200, 15)], nota: 'IPE 300 reforzado con dos platabandas de 200 × 15 mm. Casi todo el aumento de Ix viene del término de Steiner.' },
  upn: { P: [PF('UPN', 200, 75, 200, 180), PF('UPN', 200, 175, 0)], nota: 'Dos UPN 200 separados 100 mm entre dorsos, como en un pilar compuesto. Separarlos aumenta Iy sin cambiar Ix.' },
  trap: { P: [pz('poli', 0, 0, { v: [['0', '0'], ['120', '0'], ['90', '80'], ['20', '80']] })], nota: 'Trapecio dibujado como polígono con cuatro vértices. Las inercias salen de las fórmulas del polígono.' },
};
const DEF = () => ({ u: 'mm', ur: 'cm', P: [], op: { ejes: true, elip: false, cotas: true, num: true }, ej: '' });

let state = DEF(), sol = null, sel = 0, herr = 'mover', hueco = false, texSrc = '';
let vista = null; // { k: px por unidad, cx, cy: centro en unidades }
let gesto = null, borr = null; // gesto de arrastre y pieza a medio dibujar
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(state)); } catch (_) { /* sin almacenamiento */ } };
const copia = () => JSON.stringify(state.P);
const numeros = (p) => { const o = { t: p.t, s: p.s, serie: p.serie, n: p.n }; for (const k of ['x', 'y', 'b', 'h', 'd', 'r']) o[k] = num(p[k]); o.g = p.g === '' || p.g == null ? 0 : num(p.g); if (p.v) o.v = p.v.map((a) => a.map(num)); return o; };

// ---------- cálculo y resultados ----------
function calcular() {
  sol = C.resolver({ u: state.u, ur: state.ur, P: state.P.map(numeros) });
  $('error').hidden = !sol.err; $('error').textContent = sol.err || '';
  guardar();
  const ok = !sol.err && !sol.vacio;
  $('avisos').textContent = ok ? sol.avisos.join(' ') : ''; $('avisos').hidden = !(ok && sol.avisos.length);
  $('vacio').hidden = !sol.vacio;
  $('salida').hidden = !ok;
  pintarKpis(ok); pintarTablas(ok); pintarPasos(ok); dibujar();
}
const un = (n, w = state.ur) => `<i> ${esc(w)}${n > 1 ? '<sup>' + n + '</sup>' : ''}</i>`;
function pintarKpis(ok) {
  if (!ok) { $('kpis').innerHTML = ''; return; }
  const s = sol, q = s.k, k = (v, t) => `<div class="kpi"><b>${v}</b><small>${t}</small></div>`;
  $('kpis').innerHTML = k(F(s.A * q * q) + un(2), 'Área A') + k(F(s.xG) + un(1, state.u), 'x<sub>G</sub>') + k(F(s.yG) + un(1, state.u), 'y<sub>G</sub>')
    + k(F(s.Ix * q ** 4) + un(4), 'I<sub>x</sub>') + k(F(s.Iy * q ** 4) + un(4), 'I<sub>y</sub>') + k(F(s.Ixy * q ** 4) + un(4), 'I<sub>xy</sub>');
}
function pintarTablas(ok) {
  if (!ok) { $('tab').innerHTML = ''; $('steiner').innerHTML = ''; return; }
  const s = sol, q = s.k, u = esc(state.u);
  const f = (n, sim, v, e) => `<tr><td>${n}</td><td>${sim}</td><td>${F(v * q ** e)}</td><td>${un(e).replace(/<\/?i>/g, '')}</td></tr>`;
  const casi = (a, b) => Math.abs(a - b) < 1e-9 * (a + b);
  $('tab').innerHTML = '<thead><tr><th>Propiedad</th><th>Símbolo</th><th>Valor</th><th>Unidad</th></tr></thead><tbody>'
    + f('Inercia máxima', 'I<sub>1</sub>', s.I1, 4) + f('Inercia mínima', 'I<sub>2</sub>', s.I2, 4)
    + `<tr><td>Giro del eje 1 desde x</td><td>θ<sub>1</sub></td><td>${s.igual ? 'cualquiera' : F(s.th, 4)}</td><td>${s.igual ? '' : '°'}</td></tr>`
    + f('Radio de giro en x', 'i<sub>x</sub>', s.ix, 1) + f('Radio de giro en y', 'i<sub>y</sub>', s.iy, 1) + f('Radio de giro mínimo', 'i<sub>2</sub>', s.i2, 1)
    + (casi(s.ys, s.yi) ? f('Módulo resistente en x', 'W<sub>x</sub>', s.Wxs, 3) : f('Módulo en x, fibra superior', 'W<sub>x,sup</sub>', s.Wxs, 3) + f('Módulo en x, fibra inferior', 'W<sub>x,inf</sub>', s.Wxi, 3))
    + (casi(s.xd, s.xi) ? f('Módulo resistente en y', 'W<sub>y</sub>', s.Wyd, 3) : f('Módulo en y, fibra derecha', 'W<sub>y,der</sub>', s.Wyd, 3) + f('Módulo en y, fibra izquierda', 'W<sub>y,izq</sub>', s.Wyi, 3))
    + f('Inercia polar', 'I<sub>p</sub>', s.Ip, 4) + f('Inercia en x desde el origen', 'I<sub>x,O</sub>', s.IxO, 4) + f('Inercia en y desde el origen', 'I<sub>y,O</sub>', s.IyO, 4) + '</tbody>';
  const g = (z, v) => F(z.s * v), c = (n) => u + (n > 1 ? `<sup>${n}</sup>` : '');
  $('steiner').innerHTML = `<thead><tr><th>Pieza</th><th>A (${c(2)})</th><th>x<sub>i</sub> (${c(1)})</th><th>y<sub>i</sub> (${c(1)})</th><th>d<sub>x</sub> (${c(1)})</th><th>d<sub>y</sub> (${c(1)})</th><th>I<sub>x</sub> propia (${c(4)})</th><th>A·d<sub>y</sub>² (${c(4)})</th><th>I<sub>y</sub> propia (${c(4)})</th><th>A·d<sub>x</sub>² (${c(4)})</th></tr></thead><tbody>`
    + s.Z.map((z) => `<tr data-i="${z.i - 1}" class="${z.i - 1 === sel ? 'sel' : ''}"><td>${z.i} · ${esc(z.nombre)}${z.s < 0 ? ' (hueco)' : ''}</td><td>${g(z, z.A)}</td><td>${F(z.cx)}</td><td>${F(z.cy)}</td><td>${F(z.dx)}</td><td>${F(z.dy)}</td><td>${g(z, z.Ix)}</td><td>${g(z, z.A * z.dy ** 2)}</td><td>${g(z, z.Iy)}</td><td>${g(z, z.A * z.dx ** 2)}</td></tr>`).join('')
    + (() => { const t = (h) => F(s.Z.reduce((a, z) => a + z.s * h(z), 0)); return `<tr class="tot"><td>Suma</td><td>${F(s.A)}</td><td></td><td></td><td></td><td></td><td>${t((z) => z.Ix)}</td><td>${t((z) => z.A * z.dy ** 2)}</td><td>${t((z) => z.Iy)}</td><td>${t((z) => z.A * z.dx ** 2)}</td></tr>`; })() + '</tbody>';
}
const inline = (s) => s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : esc(seg))).join('');
let tPasos = 0;
function pintarPasos(ok) {
  clearTimeout(tPasos);
  if (!ok) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  // KaTeX es lo más lento: mientras se arrastra una pieza se espera a que pare
  const hacer = () => {
    const K = window.katex;
    $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => (b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`)).join('')).join('');
    texSrc = C.latex(sol); $('tex-src').value = texSrc;
  };
  if (gesto) tPasos = setTimeout(hacer, 150); else hacer();
}

// ---------- lista de piezas ----------
const campo = (k, l, v, i) => `<div><label for="c-${i}-${k}">${l}</label><input id="c-${i}-${k}" data-k="${k}" type="text" inputmode="${k === 'x' || k === 'y' || k === 'g' || k[0] === 'v' ? 'text' : 'decimal'}" value="${esc(v ?? '')}"></div>`;
function resumen(p) {
  if (p.t === 'perfil') return `${p.serie} ${p.n}`;
  if (p.t === 'poli') return `${p.v.length} vértices`;
  return C.TIPOS[p.t].campos.map(([k]) => (k === 'd' ? 'Ø ' : k === 'r' ? 'r ' : '') + (p[k] || '?')).join(' × ');
}
function pintarLista() {
  const u = esc(state.u);
  $('lista').innerHTML = state.P.map((p, i) => {
    const t = C.TIPOS[p.t], ab = i === sel;
    let h = `<div class="pieza${ab ? ' ab' : ''}" data-i="${i}"><button type="button" class="cab" data-a="sel" aria-expanded="${ab}"><b>${i + 1}</b><span>${esc(t.n)}${p.s < 0 ? ' <em>hueco</em>' : ''}</span><small>${esc(resumen(p))}</small></button>`;
    if (ab) {
      h += '<div class="cuerpo">';
      h += `<div class="seg"><button type="button" data-a="mac" aria-pressed="${p.s > 0}">Maciza</button><button type="button" data-a="hue" aria-pressed="${p.s < 0}">Hueco</button></div>`;
      if (p.t === 'perfil') {
        h += `<div class="row"><div><label for="c-${i}-serie">Serie</label><select id="c-${i}-serie" data-k="serie">${C.SERIES.map((s) => `<option${s === p.serie ? ' selected' : ''}>${s}</option>`).join('')}</select></div>`
          + `<div><label for="c-${i}-n">Tamaño</label><select id="c-${i}-n" data-k="n">${Object.keys(Secciones.PERFILES[p.serie]).map((n) => `<option${+n === +p.n ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>`;
      } else if (t.campos.length) h += '<div class="row">' + t.campos.map(([k, l]) => campo(k, `${l} (${u})`, p[k], i)).join('') + '</div>';
      if (p.t === 'poli') {
        h += '<table class="ver"><thead><tr><th>Vértice</th><th>x (' + u + ')</th><th>y (' + u + ')</th><th><span class="oculto">Quitar</span></th></tr></thead><tbody>' + p.v.map((a, j) => `<tr><td>${j + 1}</td>${[0, 1].map((e) => `<td><input id="c-${i}-v-${j}-${e}" data-k="v" data-j="${j}" data-e="${e}" type="text" aria-label="${'xy'[e]} del vértice ${j + 1}" value="${esc(a[e])}"></td>`).join('')}<td><button type="button" class="mini" data-a="qv" data-j="${j}" aria-label="Quitar el vértice ${j + 1}"${p.v.length < 4 ? ' disabled' : ''}>×</button></td></tr>`).join('') + '</tbody></table>'
          + `<button type="button" class="mini" data-a="mv"${p.v.length >= MAXV ? ' disabled' : ''}>+ Vértice</button>`;
      } else {
        h += '<div class="row">' + campo('x', `x (${u})`, p.x, i) + campo('y', `y (${u})`, p.y, i) + (p.t === 'circ' ? '' : campo('g', 'Giro (°)', p.g, i)) + '</div>';
        h += `<p class="hint">x, y: posición de ${/^e/.test(t.ref) ? 'la ' : 'el '}${esc(t.ref)}${p.t === 'circ' ? '' : ' antes de girar. Gira alrededor de ese punto, en sentido antihorario'}.</p>`;
      }
      h += `<div class="ops"><button type="button" class="mini" data-a="dup"${state.P.length >= MAXP ? ' disabled' : ''}>Duplicar</button>${p.t === 'circ' || p.t === 'poli' ? '' : '<button type="button" class="mini" data-a="g90">Girar 90°</button>'}<button type="button" class="mini rojo" data-a="del">Eliminar</button></div></div>`;
    }
    return h + '</div>';
  }).join('');
}
function sincronizar() {
  $('u').value = state.u; $('ur').value = state.ur;
  for (const k of ['ejes', 'elip', 'cotas', 'num']) $('o-' + k).checked = state.op[k];
  $('nota-ej').textContent = EJ[state.ej] ? EJ[state.ej].nota : '';
  $('nueva').querySelectorAll('button').forEach((b) => (b.disabled = state.P.length >= MAXP));
  document.querySelectorAll('[data-h]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.h === herr)));
  $('hueco').checked = hueco;
  $('sv').classList.toggle('dib', herr !== 'mover');
  $('ayuda').textContent = { mover: 'Pulsa una pieza para elegirla y arrástrala. Los cuadros naranjas cambian su tamaño. Se alinea sola con la cuadrícula y con las demás piezas.', rect: 'Arrastra de una esquina a la opuesta.', circ: 'Arrastra desde el centro hacia fuera.', trir: 'Arrastra desde el ángulo recto hasta la esquina opuesta.', poli: 'Pulsa cada vértice. Para cerrar, pulsa otra vez el primero o «Cerrar».' }[herr];
  $('cerrar').hidden = !(borr && borr.t === 'poli' && borr.v.length >= 3);
  pintarLista();
}
function todo(encaja) { if (sel >= state.P.length) sel = state.P.length - 1; if (encaja) vista = null; sincronizar(); calcular(); }
// El historial de deshacer y rehacer lo lleva comun/extras.js comparando el estado tras cada gesto
function cambiar(fn, encaja) { fn(); state.ej = ''; todo(encaja); if (!encaja) reencajar(); }

// ---------- dibujo ----------
function el(tag, at, t) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (t != null) e.textContent = t; return e; }
const svg = $('sv');
const tam = () => { const W = Math.max(280, svg.clientWidth || 600); return [W, Math.round(Math.min(520, Math.max(320, W * 0.68)))]; };
function cajaTodo() {
  const Z = (sol && sol.Z) || []; if (!Z.length) return null;
  return [Math.min(...Z.map((z) => z.caja[0])), Math.min(...Z.map((z) => z.caja[1])), Math.max(...Z.map((z) => z.caja[2])), Math.max(...Z.map((z) => z.caja[3]))];
}
function encajar() {
  const [W, H] = tam(), c = cajaTodo() || [0, 0, 200 / C.UNI[state.u], 200 / C.UNI[state.u]];
  const w = c[2] - c[0], h = c[3] - c[1], mx = Math.min(110, W * 0.2);
  vista = { k: Math.min((W - 2 * mx) / (w || h || 1), (H - 130) / (h || w || 1)), cx: (c[0] + c[2]) / 2, cy: (c[1] + c[3]) / 2 };
}
// Tras escribir medidas, vuelve a encajar solo si algo queda fuera o demasiado pequeño
function reencajar() {
  const c = cajaTodo(); if (!c || !vista) return;
  const [W, H] = tam(), a = px(c[0], c[3]), b = px(c[2], c[1]);
  if (a[0] < 10 || a[1] < 10 || b[0] > W - 10 || b[1] > H - 10 || Math.max((b[0] - a[0]) / W, (b[1] - a[1]) / H) < 0.25) { encajar(); dibujar(); }
}
const px = (x, y) => { const [W, H] = tam(); return [W / 2 + (x - vista.cx) * vista.k, H / 2 - (y - vista.cy) * vista.k]; };
const mundo = (ev) => { const r = svg.getBoundingClientRect(), [W, H] = tam(); return [vista.cx + ((ev.clientX - r.left) * W / r.width - W / 2) / vista.k, vista.cy - ((ev.clientY - r.top) * H / r.height - H / 2) / vista.k]; };
function paso(min) { const q = min / vista.k, p = 10 ** Math.floor(Math.log10(q)); return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= q * 0.999); }
const camino = (v) => 'M' + v.map((p) => px(...p).map((c) => c.toFixed(2)).join(',')).join('L') + 'Z';
function flecha(g, x1, y1, x2, y2, col, w = 1.6) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 4) return;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, a = Math.min(9, L * 0.4);
  g.append(el('line', { x1, y1, x2: x2 - ux * a * 0.7, y2: y2 - uy * a * 0.7, stroke: col, 'stroke-width': w }));
  g.append(el('path', { d: `M${x2},${y2}L${x2 - ux * a - uy * a * 0.4},${y2 - uy * a + ux * a * 0.4}L${x2 - ux * a + uy * a * 0.4},${y2 - uy * a - ux * a * 0.4}Z`, fill: col }));
}
const rot = (g, x, y, s, col, at = {}) => g.append(el('text', { x, y, 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', style: `fill:${col};font-weight:700`, ...at }, s));
function cota(g, x1, y1, x2, y2, s, col, debajo) { // cota con topes entre dos puntos en px
  if (Math.hypot(x2 - x1, y2 - y1) < 3) return;
  const v = Math.abs(x2 - x1) < 0.5;
  g.append(el('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': 1.2 }));
  for (const [x, y] of [[x1, y1], [x2, y2]]) g.append(el('line', v ? { x1: x - 5, x2: x + 5, y1: y, y2: y, stroke: col, 'stroke-width': 1.2 } : { x1: x, x2: x, y1: y - 5, y2: y + 5, stroke: col, 'stroke-width': 1.2 }));
  if (v) rot(g, x1 + 7, (y1 + y2) / 2 + 4, s, col, { 'font-size': 12 }); else rot(g, (x1 + x2) / 2, y1 + (debajo ? 16 : -7), s, col, { 'text-anchor': 'middle' });
}

// Tiradores para cambiar el tamaño: posición local y qué medidas cambian
const TIRA = {
  rect: [[(p) => [p.b, p.h], (x, y) => ({ b: x, h: y })]], trir: [[(p) => [p.b, 0], (x) => ({ b: x })], [(p) => [0, p.h], (x, y) => ({ h: y })]],
  triis: [[(p) => [p.b / 2, 0], (x) => ({ b: 2 * x })], [(p) => [0, p.h], (x, y) => ({ h: y })]],
  circ: [[(p) => [p.d / 2, 0], (x) => ({ d: 2 * x })]], semi: [[(p) => [p.r, 0], (x) => ({ r: x })]], cuarto: [[(p) => [p.r, 0], (x) => ({ r: x })]],
};
function tiradores() {
  const z = ((sol && sol.Z) || []).find((q) => q.i === sel + 1); if (!z || herr !== 'mover') return [];
  if (z.t === 'poli') return z.cont.map((v, j) => ({ z, j, pos: v }));
  return (TIRA[z.t] || []).map(([f, set]) => ({ z, set, pos: z.glob(f(z.p)) }));
}

function dibujar() {
  const [W, H] = tam();
  if (!vista) encajar();
  svg.innerHTML = ''; svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const rec = el('clipPath', { id: 'rec' }); rec.append(el('rect', { x: 0, y: 0, width: W, height: H }));
  const defs = el('defs', {}); defs.append(rec); svg.append(defs);
  const g = el('g', { 'clip-path': 'url(#rec)' }); svg.append(g);
  // cuadrícula
  const p1 = paso(12), p2 = paso(60), x0 = vista.cx - W / 2 / vista.k, x1 = vista.cx + W / 2 / vista.k, y0 = vista.cy - H / 2 / vista.k, y1 = vista.cy + H / 2 / vista.k;
  let fina = '', gorda = '';
  for (const [p, f] of [[p1, 0], [p2, 1]]) {
    let d = '';
    for (let i = Math.ceil(x0 / p); i * p <= x1; i++) d += `M${px(i * p, 0)[0].toFixed(1)},0V${H}`;
    for (let i = Math.ceil(y0 / p); i * p <= y1; i++) d += `M0,${px(0, i * p)[1].toFixed(1)}H${W}`;
    if (f) gorda = d; else fina = d;
  }
  g.append(el('path', { d: fina, stroke: 'var(--line)', 'stroke-width': 0.5, fill: 'none', 'data-no-informe': '' }), el('path', { d: gorda, stroke: 'var(--line)', 'stroke-width': 1.1, fill: 'none' }));
  const [ox, oy] = px(0, 0);
  g.append(el('path', { d: `M${ox},0V${H}M0,${oy}H${W}`, stroke: 'var(--grey)', 'stroke-width': 1, 'stroke-dasharray': '2 4', fill: 'none' }));

  const ok = sol && !sol.err && !sol.vacio, Z = (sol && sol.Z) || [];
  const orden = [...Z.filter((z) => z.s > 0), ...Z.filter((z) => z.s < 0)];
  for (const z of orden) {
    const s = z.i - 1 === sel;
    g.append(el('path', { d: camino(z.cont), fill: z.s < 0 ? 'var(--bg)' : 'var(--mat)', stroke: s ? 'var(--ora)' : 'var(--ink)', 'stroke-width': s ? 2.4 : 1.6, 'stroke-linejoin': 'round', 'data-i': z.i - 1, ...(z.s < 0 ? { 'stroke-dasharray': '6 4' } : {}) }));
  }
  const N = (v) => T(v).replace('^', 'e');
  for (let i = Math.ceil(x0 / p2); i * p2 <= x1; i++) { const x = px(i * p2, 0)[0]; if (x > 30 && x < W - 46) g.append(el('text', { x, y: H - 6, 'text-anchor': 'middle', style: 'fill:var(--grey);font-size:11px' }, N(i * p2))); }
  for (let i = Math.ceil(y0 / p2); i * p2 <= y1; i++) { const y = px(0, i * p2)[1]; if (y > 14 && y < H - 22) g.append(el('text', { x: 5, y: y + 4, style: 'fill:var(--grey);font-size:11px' }, N(i * p2))); }
  g.append(el('text', { x: W - 6, y: H - 6, 'text-anchor': 'end', style: 'fill:var(--grey);font-size:11px;font-weight:700' }, state.u));
  if (ox > 0 && ox < W && oy > 0 && oy < H) rot(g, ox - 5, oy + 14, 'O', 'var(--grey)', { 'text-anchor': 'end' });

  if (ok) {
    const [gx, gy] = px(sol.xG, sol.yG), c = sol.caja, [ax, ay] = px(c[0], c[3]), [bx, by] = px(c[2], c[1]);
    if (state.op.elip) {
      const a = sol.th * Math.PI / 180, pts = Array.from({ length: 72 }, (_, i) => { const t = i * Math.PI / 36, u = sol.i2 * Math.cos(t), v = sol.i1 * Math.sin(t); return [sol.xG + u * Math.cos(a) - v * Math.sin(a), sol.yG + u * Math.sin(a) + v * Math.cos(a)]; });
      g.append(el('path', { d: camino(pts), fill: 'none', stroke: 'var(--teal)', 'stroke-width': 1.8 }));
    }
    if (state.op.ejes) {
      flecha(g, ax - 18, gy, Math.min(W - 16, bx + 34), gy, 'var(--red)'); flecha(g, gx, by + 14, gx, Math.max(8, ay - 34), 'var(--red)');
      rot(g, Math.min(W - 14, bx + 36), gy + 14, 'x', 'var(--red)'); rot(g, gx + 7, Math.max(16, ay - 26), 'y', 'var(--red)');
      if (sol.Ixy !== 0) {
        const r = Math.max(bx - ax, by - ay) / 2 + 26;
        for (const [n, t] of [['1', sol.th], ['2', sol.th + 90]]) { const a = t * Math.PI / 180, dx = Math.cos(a) * r, dy = -Math.sin(a) * r; g.append(el('line', { x1: gx - dx, y1: gy - dy, x2: gx + dx, y2: gy + dy, stroke: 'var(--blue)', 'stroke-width': 1.5, 'stroke-dasharray': '10 4 2 4' })); rot(g, gx + dx * 1.04, gy + dy * 1.04 + 4, n, 'var(--blue)', { 'text-anchor': 'middle' }); }
      }
    }
    const zs = sol.Z.find((z) => z.i === sel + 1);
    if (state.op.cotas) {
      cota(g, ax, by + 26, bx, by + 26, N(c[2] - c[0]), 'var(--grey)'); cota(g, bx + 46, ay, bx + 46, by, N(c[3] - c[1]), 'var(--grey)');
      if (zs && sol.Z.length > 1) { const [zx, zy] = px(zs.cx, zs.cy); cota(g, zx, gy, zx, zy, `dy = ${N(zs.dy)}`, 'var(--ora)'); if (Math.abs(zx - gx) > 3) cota(g, gx, zy, zx, zy, `dx = ${N(zs.dx)}`, 'var(--ora)', zy > gy); }
    }
    if (state.op.num) for (const z of sol.Z) { const [x, y] = px(z.cx, z.cy); g.append(el('circle', { cx: x, cy: y, r: 2.6, fill: 'var(--ink)' })); rot(g, x - 6, y + 14, String(z.i), z.i - 1 === sel ? 'var(--ora)' : 'var(--ink)', { 'text-anchor': 'end' }); }
    g.append(el('circle', { cx: gx, cy: gy, r: 5.5, fill: 'var(--red)', stroke: 'var(--bg)', 'stroke-width': 1.5 })); rot(g, gx + 8, gy - 8, 'G', 'var(--red)');
  }
  for (const t of tiradores()) { const [x, y] = px(...t.pos); g.append(el('rect', { x: x - 5, y: y - 5, width: 10, height: 10, fill: 'var(--bg)', stroke: 'var(--ora)', 'stroke-width': 2, 'data-no-informe': '' })); }
  if (borr) {
    if (borr.t === 'poli') {
      const v = [...borr.v, ...(borr.fin ? [borr.fin] : [])];
      g.append(el('path', { d: camino(v).slice(0, -1), fill: 'var(--dome)', 'fill-opacity': 0.6, stroke: 'var(--ora)', 'stroke-width': 2 }));
      borr.v.forEach((q, j) => { const [x, y] = px(...q); g.append(el('circle', { cx: x, cy: y, r: j ? 4 : 7, fill: j ? 'var(--ora)' : 'var(--bg)', stroke: 'var(--ora)', 'stroke-width': 2 })); });
    } else {
      const p = deBorrador(); if (p) { const z = C.pieza(numeros(p), state.u); if (!z.err) { g.append(el('path', { d: camino(z.cont), fill: 'var(--dome)', stroke: 'var(--ora)', 'stroke-width': 2 })); const [x, y] = px(z.caja[2], z.caja[3]); rot(g, x + 6, y - 6, resumen(p), 'var(--ora)'); } }
    }
  }
}

// ---------- ratón y dedo ----------
const iman = (v) => { const p = paso(12); return +(Math.round(v / p) * p).toPrecision(10); };
const punto = (ev) => { // el punto más cercano: un vértice de otra pieza o la cuadrícula
  const [x, y] = mundo(ev), Z = (sol && sol.Z) || []; let m = 9 / vista.k, r = [iman(x), iman(y)];
  for (const z of Z) if (z.cont.length < 25) for (const v of z.cont) { const d = Math.hypot(v[0] - x, v[1] - y); if (d < m) { m = d; r = v.map((c) => +c.toPrecision(9)); } }
  return r;
};
function deBorrador() {
  const { t, a, b } = borr, w = b[0] - a[0], h = b[1] - a[1], s = hueco;
  if (t === 'circ') { const d = 2 * iman(Math.hypot(w, h)); return d > 0 ? pz('circ', txt(a[0]), txt(a[1]), { d }, s) : null; }
  if (!w || !h) return null;
  if (t === 'rect') return pz('rect', txt(Math.min(a[0], b[0])), txt(Math.min(a[1], b[1])), { b: Math.abs(w), h: Math.abs(h) }, s);
  // el triángulo rectángulo se orienta girando 0, 90, 180 o 270°
  const g = w > 0 ? (h > 0 ? 0 : 270) : (h > 0 ? 90 : 180), i = g % 180 !== 0;
  return pz('trir', txt(a[0]), txt(a[1]), { b: Math.abs(i ? h : w), h: Math.abs(i ? w : h), g: String(g) }, s);
}
function nueva(p) { cambiar(() => { state.P.push(p); sel = state.P.length - 1; }); }
function cerrarPoli() {
  if (!borr || borr.t !== 'poli' || borr.v.length < 3) return;
  const v = borr.v.map((q) => q.map(txt)); borr = null; herr = 'mover';
  nueva(pz('poli', '0', '0', { v }, hueco));
}
const bajo = (ev) => { const Z = (sol && sol.Z) || [], [x, y] = mundo(ev); return [...Z.filter((z) => z.s > 0), ...Z.filter((z) => z.s < 0)].reverse().find((z) => C.dentro(z, x, y)); };
const tirador = (ev) => { const [x, y] = mundo(ev), m = (ev.pointerType === 'touch' || ev.touches ? 20 : 10) / vista.k; return tiradores().map((t) => [Math.hypot(t.pos[0] - x, t.pos[1] - y), t]).filter((t) => t[0] < m).sort((a, b) => a[0] - b[0]).map((t) => t[1])[0]; };
// Con el dedo solo se bloquea el desplazamiento de la página si se dibuja o se mueve la pieza ya elegida
svg.addEventListener('touchstart', (ev) => {
  if (ev.touches.length !== 1) return;
  const t = { clientX: ev.touches[0].clientX, clientY: ev.touches[0].clientY, touches: 1 }, z = bajo(t);
  if (herr !== 'mover' || tirador(t) || (z && z.i - 1 === sel)) ev.preventDefault();
}, { passive: false });
svg.addEventListener('pointerdown', (ev) => {
  if (ev.button) return;
  svg.focus({ preventScroll: true });
  if (herr === 'poli') {
    const q = punto(ev);
    if (state.P.length >= MAXP) return;
    if (!borr) borr = { t: 'poli', v: [q] };
    else {
      const [x, y] = mundo(ev), f = borr.v[0], u = borr.v[borr.v.length - 1];
      if (borr.v.length > 2 && Math.hypot(f[0] - x, f[1] - y) < 14 / vista.k) { cerrarPoli(); return; }
      if ((u[0] !== q[0] || u[1] !== q[1]) && borr.v.length < MAXV) borr.v.push(q);
    }
    borr.fin = null; $('cerrar').hidden = borr.v.length < 3; dibujar(); return;
  }
  if (herr !== 'mover') { if (state.P.length >= MAXP) return; const q = punto(ev); borr = { t: herr, a: q, b: q }; gesto = { tipo: 'dibujo' }; cap(ev); return; }
  const t = tirador(ev), z = t ? null : bajo(ev);
  if (t) gesto = { tipo: 'tira', t };
  else if (z) {
    const ya = z.i - 1 === sel;
    if (!ya) { sel = z.i - 1; sincronizar(); if (sol.Z) pintarTablas(!sol.err); dibujar(); }
    if (ev.pointerType === 'touch' && !ya) return;
    gesto = { tipo: 'mueve', z, ini: mundo(ev), p0: JSON.parse(JSON.stringify(state.P[sel])) };
  } else if (ev.pointerType !== 'touch') gesto = { tipo: 'vista', ini: [ev.clientX, ev.clientY], c: [vista.cx, vista.cy] };
  if (gesto) cap(ev);
});
const cap = (ev) => { try { svg.setPointerCapture(ev.pointerId); } catch (_) { /* sin captura */ } };
// Alinea la caja de la pieza con bordes y centros de las demás; si no hay ninguno cerca, con la cuadrícula
function alinear(z, dx, dy) {
  const otras = sol.Z.filter((o) => o.i !== z.i), tol = 8 / vista.k;
  return [[0, 2, dx, z.x], [1, 3, dy, z.y]].map(([a, b, d, r]) => {
    const mia = [z.caja[a], (z.caja[a] + z.caja[b]) / 2, z.caja[b]]; let m = tol, res = null;
    for (const o of otras) for (const q of [o.caja[a], (o.caja[a] + o.caja[b]) / 2, o.caja[b]]) for (const v of mia) { const e = q - v; if (Math.abs(e - d) < m) { m = Math.abs(e - d); res = e; } }
    const e = z.t === 'poli' ? iman(mia[0] + d) - mia[0] : iman(r + d) - r;
    return res !== null && (m < Math.abs(e - d) || m < tol / 2) ? res : e;
  });
}
svg.addEventListener('pointermove', (ev) => {
  const [mx, my] = mundo(ev); $('coord').textContent = `x = ${T(iman(mx))} · y = ${T(iman(my))} ${state.u}`;
  if (borr && borr.t === 'poli') { borr.fin = punto(ev); dibujar(); return; }
  if (!gesto) { if (herr === 'mover') svg.style.cursor = tirador(ev) ? 'nwse-resize' : bajo(ev) ? 'move' : 'grab'; return; }
  if (gesto.tipo === 'dibujo') { borr.b = punto(ev); dibujar(); return; }
  if (gesto.tipo === 'vista') { vista.cx = gesto.c[0] - (ev.clientX - gesto.ini[0]) / vista.k; vista.cy = gesto.c[1] + (ev.clientY - gesto.ini[1]) / vista.k; dibujar(); return; }
  const p = state.P[sel];
  if (gesto.tipo === 'mueve') {
    if (Math.hypot(mx - gesto.ini[0], my - gesto.ini[1]) * vista.k < 4 && !gesto.ya) return;
    gesto.ya = true;
    const [dx, dy] = alinear(gesto.z, mx - gesto.ini[0], my - gesto.ini[1]);
    if (p.t === 'poli') p.v = gesto.p0.v.map((v) => [txt(num(v[0]) + dx), txt(num(v[1]) + dy)]);
    else { p.x = txt(num(gesto.p0.x) + dx); p.y = txt(num(gesto.p0.y) + dy); }
  } else {
    const q = punto(ev), t = gesto.t;
    if (t.z.t === 'poli') p.v[t.j] = q.map(txt);
    else { const recto = t.z.g % 90 === 0, m = recto ? t.z.inv(...q) : t.z.inv(mx, my).map(iman), n = t.set(...m); for (const k in n) if (n[k] > 0) p[k] = txt(n[k]); }
  }
  state.ej = ''; calcular();
});
function soltar() {
  if (!gesto) return;
  const g = gesto; gesto = null;
  if (g.tipo === 'dibujo') { const p = deBorrador(); borr = null; if (p) { herr = 'mover'; nueva(p); } else dibujar(); return; }
  if (g.tipo === 'vista') return;
  sincronizar(); calcular(); reencajar();
}
svg.addEventListener('pointerup', soltar);
svg.addEventListener('pointercancel', () => { if (gesto && gesto.tipo === 'dibujo') { borr = null; gesto = null; dibujar(); } else soltar(); });
svg.addEventListener('pointerleave', () => { $('coord').textContent = ''; });
svg.addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z' && quitarVertice()) { ev.preventDefault(); return; }
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key], p = state.P[sel];
  if (ev.key === 'Escape') { borr = null; herr = 'mover'; sincronizar(); dibujar(); } else if (ev.key === 'Enter') cerrarPoli();
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && p) { ev.preventDefault(); cambiar(() => state.P.splice(sel, 1)); } else if (d && p) {
    ev.preventDefault(); const q = paso(12);
    cambiar(() => { if (p.t === 'poli') p.v = p.v.map((v) => [txt(num(v[0]) + d[0] * q), txt(num(v[1]) + d[1] * q)]); else { p.x = txt((num(p.x) || 0) + d[0] * q); p.y = txt((num(p.y) || 0) + d[1] * q); } });
  }
});
const zoom = (f) => { vista.k *= f; dibujar(); };
$('mas').addEventListener('click', () => zoom(1.3)); $('menos').addEventListener('click', () => zoom(1 / 1.3));
$('encajar').addEventListener('click', () => { encajar(); dibujar(); });
document.querySelectorAll('[data-h]').forEach((b) => b.addEventListener('click', () => { herr = b.dataset.h; borr = null; sincronizar(); dibujar(); }));
$('hueco').addEventListener('change', (ev) => { hueco = ev.target.checked; });
$('cerrar').addEventListener('click', cerrarPoli);
// Con un polígono a medio dibujar, deshacer quita el último vértice; si no, los botones hacen lo mismo que Ctrl+Z y Ctrl+Y
function quitarVertice() {
  if (!borr || borr.t !== 'poli') return false;
  borr.v.pop(); if (!borr.v.length) borr = null;
  $('cerrar').hidden = !borr || borr.v.length < 3; dibujar(); return true;
}
const tecla = (key) => dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true }));
$('deshacer').addEventListener('click', () => { if (!quitarVertice()) tecla('z'); });
$('rehacer').addEventListener('click', () => tecla('y'));

// ---------- formulario ----------
$('nueva').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-t]'); if (!b) return;
  // a la derecha de lo que ya hay, para que no se solape
  const c = cajaTodo(), f = 1 / C.UNI[state.u], t = b.dataset.t, m = (v) => +(v * f).toPrecision(6), x = c ? c[2] : 0, y = c ? c[1] : 0;
  const n = { rect: { b: m(100), h: m(50) }, circ: { d: m(60) }, semi: { r: m(50) }, cuarto: { r: m(50) }, trir: { b: m(60), h: m(60) }, triis: { b: m(80), h: m(60) }, perfil: { serie: 'IPE', n: 200 }, poli: { v: [[x, y], [x + m(80), y], [x + m(60), y + m(60)], [x, y + m(40)]].map((v) => v.map(txt)) } }[t];
  const dx = { circ: m(30), semi: m(50), triis: m(40) }[t] || 0, dy = t === 'circ' ? m(30) : 0;
  nueva(pz(t, txt(x + dx), txt(y + dy), n));
});
$('lista').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-a]'); if (!b) return;
  const i = +b.closest('.pieza').dataset.i, p = state.P[i], a = b.dataset.a;
  if (a === 'sel') { sel = sel === i ? -1 : i; sincronizar(); calcular(); $('lista').querySelector(`[data-i="${i}"] .cab`).focus(); return; }
  cambiar(() => {
    if (a === 'mac') p.s = 1; else if (a === 'hue') p.s = -1;
    else if (a === 'del') state.P.splice(i, 1);
    else if (a === 'g90') p.g = txt(((num(p.g) || 0) + 90) % 360);
    else if (a === 'qv') p.v.splice(+b.dataset.j, 1);
    else if (a === 'mv') { const u = p.v[p.v.length - 1], f = p.v[0], q = [0, 1].map((e) => (num(u[e]) + num(f[e])) / 2); p.v.push(q.every(isFinite) ? q.map(txt) : ['0', '0']); }
    else if (a === 'dup') {
      const n = JSON.parse(JSON.stringify(p)), z = ((sol && sol.Z) || []).find((o) => o.i === i + 1), d = z ? z.caja[2] - z.caja[0] : 0;
      if (n.v) n.v = n.v.map((v) => [txt(num(v[0]) + d), v[1]]); else if (isFinite(num(n.x))) n.x = txt(num(n.x) + d);
      state.P.push(n); sel = state.P.length - 1;
    }
  });
});
$('lista').addEventListener('input', (ev) => {
  const e = ev.target; if (!e.matches('input')) return;
  const p = state.P[+e.closest('.pieza').dataset.i];
  if (e.dataset.k === 'v') p.v[+e.dataset.j][+e.dataset.e] = e.value.slice(0, 40); else p[e.dataset.k] = e.value.slice(0, 40);
  state.ej = ''; $('nota-ej').textContent = '';
  const s = e.closest('.pieza').querySelector('small'); if (s) s.textContent = resumen(p);
  calcular(); reencajar();
});
$('lista').addEventListener('change', (ev) => {
  const e = ev.target; if (!e.matches('select')) return;
  const p = state.P[+e.closest('.pieza').dataset.i];
  cambiar(() => { if (e.dataset.k === 'serie') { p.serie = e.value; if (!Secciones.PERFILES[p.serie][p.n]) p.n = +Object.keys(Secciones.PERFILES[p.serie])[0]; } else p.n = +e.value; });
  const n = $(e.id); if (n) n.focus();
});
$('u').addEventListener('change', (ev) => { state.u = ev.target.value; todo(true); });
$('ur').addEventListener('change', (ev) => { state.ur = ev.target.value; calcular(); });
for (const k of ['ejes', 'elip', 'cotas', 'num']) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujar(); });
$('steiner').addEventListener('click', (ev) => { const r = ev.target.closest('tr[data-i]'); if (r) { sel = +r.dataset.i; sincronizar(); calcular(); } });
$('vaciar').addEventListener('click', () => cambiar(() => { state.P = []; }, true));
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; ev.target.value = ''; if (EJ[n]) X.cambiar(() => { cargarEjemplo(n); todo(true); }, true); });
function cargarEjemplo(n) { state.P = JSON.parse(JSON.stringify(EJ[n].P)); state.u = 'mm'; state.ur = 'cm'; state.ej = n; sel = 0; herr = 'mover'; borr = null; }
$('copiar-tex').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (_) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
new ResizeObserver(() => { const w = svg.clientWidth; if (w && w !== dibujar.w) { if (dibujar.w) encajar(); dibujar.w = w; dibujar(); } }).observe(svg);

// ---------- informe en PDF, enlace y copia de los datos ----------
const esT = (v) => typeof v === 'string' && v.length <= 40;
const valida = (d) => !!(d && Array.isArray(d.P) && d.P.length <= MAXP && C.UNI[d.u] && C.UNI[d.ur] && d.P.every((p) => p && Object.hasOwn(C.TIPOS, p.t) && (p.s === 1 || p.s === -1)
  && ['x', 'y', 'g'].every((k) => esT(p[k])) && C.TIPOS[p.t].campos.every(([k]) => esT(p[k]))
  && (p.t !== 'perfil' || (C.SERIES.includes(p.serie) && Object.hasOwn(Secciones.PERFILES[p.serie], p.n)))
  && (p.t !== 'poli' || (Array.isArray(p.v) && p.v.length >= 3 && p.v.length <= MAXV && p.v.every((v) => Array.isArray(v) && v.length === 2 && v.every(esT))))));
// El dibujo del informe va completo y sin pieza elegida
function dibujoInforme() {
  const s = sel, v = vista; sel = -1; encajar(); dibujar();
  const h = Informe.dibujo(svg, 600);
  sel = s; vista = v; dibujar();
  return h;
}
Informe.boton($('acciones'), () => {
  if (!sol || sol.vacio) return 'Añade alguna pieza antes de exportar.';
  if (sol.err) return 'Corrige los datos antes de exportar.';
  const u = esc(state.u);
  return {
    titulo: 'Propiedades de la sección', nombre: 'seccion', pie: 'la calculadora de propiedades de secciones',
    filas: sol.Z.map((z) => [`Pieza ${z.i}`, `${esc(z.nombre)}${z.s < 0 ? ' (hueco)' : ''}, ${z.t === 'poli' ? 'vértices ' + z.cont.map((v) => `(${T(v[0])}; ${T(v[1])})`).join(', ') + ' ' + u : `${esc(z.med)} ${u}, en (${T(z.x)}; ${T(z.y)})${z.g ? `, girada ${T(z.g)}°` : ''}`}`]),
    kpis: [$('kpis')], tablas: [['Otras propiedades', $('tab')], ['Tabla de Steiner', $('steiner')]],
    figuras: [[dibujoInforme, 'Sección con sus ejes']], tituloFiguras: 'Dibujo', pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const X = Extras.iniciar({ clave: CLAVE, barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => poner(d), restaurar, huella: (d) => ({ u: d.u, P: d.P }), vacio: (d) => !d.P.length });
// Como poner, pero sin perder la pieza elegida, la herramienta ni el encuadre
function restaurar(d) { const u = state.u; if (!state.P.length) sel = 0; state = d; borr = null; gesto = null; todo(d.u !== u); reencajar(); }
function poner(d) {
  state = DEF();
  if (valida(d)) {
    const op = d.op && typeof d.op === 'object' ? d.op : {};
    Object.assign(state, { u: d.u, ur: d.ur, P: JSON.parse(JSON.stringify(d.P)), ej: Object.hasOwn(EJ, d.ej) ? d.ej : '' });
    for (const k in state.op) if (typeof op[k] === 'boolean') state.op[k] = op[k];
  } else cargarEjemplo('t');
  sel = state.P.length - 1; if (state.ej) sel = 0; borr = null; herr = 'mover';
  if (EJ[state.ej] && copia() === JSON.stringify(EJ[state.ej].P)) X.marcarEjemplo();
  todo(true);
}
let previo = null; try { previo = JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (_) { /* datos rotos */ }
poner(previo);
function probarEjemplo() { const e = $('ej'); e.value = 't'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
}
