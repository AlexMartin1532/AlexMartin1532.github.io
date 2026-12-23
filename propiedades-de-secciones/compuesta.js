// Propiedades de secciones compuestas: centro de gravedad, inercias (Steiner), ejes principales y módulos.
// Sin DOM: se puede probar en Node. Todas las longitudes van en la unidad de las medidas (c.u).
(function (root) {
  const PI = Math.PI, RAD = PI / 180;
  const X = String.raw;
  const PERF = () => (root.Secciones || (typeof require === 'function' ? require('../calculadora-vigas/secciones.js') : null)).PERFILES;
  const UNI = { mm: 1, cm: 10, m: 1000, in: 25.4 }; // en mm
  // UPN: inercia respecto al eje y (cm⁴) y distancia del dorso del alma al centro de gravedad (cm), de catálogo
  const UPN_Y = { 80: [19.4, 1.45], 100: [29.3, 1.55], 120: [43.2, 1.6], 140: [62.7, 1.75], 160: [85.3, 1.84], 180: [114, 1.92], 200: [148, 2.01], 220: [197, 2.14], 240: [248, 2.23], 260: [317, 2.36], 280: [399, 2.53], 300: [495, 2.7] };
  const SERIES = ['IPE', 'HEA', 'HEB', 'UPN'];
  const TIPOS = {
    rect: { n: 'Rectángulo', campos: [['b', 'Base b'], ['h', 'Altura h']], ref: 'esquina inferior izquierda' },
    circ: { n: 'Círculo', campos: [['d', 'Diámetro d']], ref: 'centro' },
    semi: { n: 'Semicírculo', campos: [['r', 'Radio r']], ref: 'centro del diámetro' },
    cuarto: { n: 'Cuarto de círculo', campos: [['r', 'Radio r']], ref: 'centro del arco' },
    trir: { n: 'Triángulo rectángulo', campos: [['b', 'Base b'], ['h', 'Altura h']], ref: 'vértice del ángulo recto' },
    triis: { n: 'Triángulo isósceles', campos: [['b', 'Base b'], ['h', 'Altura h']], ref: 'centro de la base' },
    perfil: { n: 'Perfil laminado', campos: [], ref: 'esquina inferior izquierda' },
    poli: { n: 'Polígono', campos: [], ref: '' },
  };

  // ---------- números ----------
  function partes(v, s = 5) {
    if (!isFinite(v)) return ['–'];
    if (v === 0) return ['0'];
    const a = Math.abs(v);
    if (a >= 999999.5 || a < 1e-3) {
      let [m, e] = v.toExponential(s - 1).split('e');
      return [String(parseFloat(m)).replace('.', ','), String(+e)];
    }
    return [String(parseFloat(v.toPrecision(Math.max(s, a >= 1e5 ? 6 : 0)))).replace('.', ',')];
  }
  const menos = (s) => s.replace('-', '−');
  const F = (v, s) => { const [m, e] = partes(v, s); return menos(m) + (e ? '·10<sup>' + menos(e) + '</sup>' : ''); };
  const T = (v, s) => { const [m, e] = partes(v, s); return menos(m) + (e ? '·10^' + e : ''); };
  const L = (v, s) => { const [m, e] = partes(v, s); return m.replace(',', '{,}') + (e ? X` \cdot 10^{${e}}` : ''); };
  const Lp = (v, s) => (v < 0 ? '(' + L(v, s) + ')' : L(v, s));
  const n90 = (a) => { while (a > 90 + 1e-9) a -= 180; while (a <= -90 + 1e-9) a += 180; return a; };

  // ---------- geometría ----------
  const arco = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * RAD; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  function contornoPerfil(serie, d, k) {
    const [h, b, tw, tf, r] = d;
    let q;
    if (serie === 'UPN') { // alas con pendiente del 8 %, espesor tf en b/2, acuerdo r1 = tf y punta r2 = tf/2
      const m = 0.08, y = (x) => tf - m * (x - b / 2), al = Math.atan(m), g = al / RAD, r2 = r / 2;
      const ny = Math.cos(al);
      const cx1 = tw + r, c1y = y(cx1) + r / ny; // centro del acuerdo: a distancia r del alma y del ala
      const cx2 = b - r2, c2y = y(cx2) - r2 / ny;
      const ala = [[0, 0], [b, 0], ...arco(cx2, c2y, r2, 0, 90 - g, 6), ...arco(cx1, c1y, r, 270 - g, 180, 8)];
      const sup = ala.slice().reverse().map(([x, v]) => [x, h - v]);
      q = [...ala, ...sup];
    } else {
      const xi = (b - tw) / 2, xd = (b + tw) / 2;
      q = [[0, 0], [b, 0], [b, tf], ...arco(xd + r, tf + r, r, 270, 180, 8), ...arco(xd + r, h - tf - r, r, 180, 90, 8), [b, h - tf], [b, h], [0, h], [0, h - tf],
        ...arco(xi - r, h - tf - r, r, 90, 0, 8), ...arco(xi - r, tf + r, r, 0, -90, 8), [0, tf]];
    }
    return q.map(([x, y]) => [x * k, y * k]);
  }
  function poligono(v) { // fórmulas del polígono, respecto al origen, y paso al centro de gravedad
    const [x0, y0] = v[0]; // se resta el primer vértice para no perder precisión lejos del origen
    let a = 0, sx = 0, sy = 0, ix = 0, iy = 0, ixy = 0;
    for (let i = 0; i < v.length; i++) {
      const p = v[i], q = v[(i + 1) % v.length], x1 = p[0] - x0, y1 = p[1] - y0, x2 = q[0] - x0, y2 = q[1] - y0, c = x1 * y2 - x2 * y1;
      a += c / 2; sy += (x1 + x2) * c / 6; sx += (y1 + y2) * c / 6;
      ix += (y1 * y1 + y1 * y2 + y2 * y2) * c / 12; iy += (x1 * x1 + x1 * x2 + x2 * x2) * c / 12;
      ixy += (x1 * y2 + 2 * x1 * y1 + 2 * x2 * y2 + x2 * y1) * c / 24;
    }
    const s = a < 0 ? -1 : 1; a *= s;
    const cx = s * sy / a, cy = s * sx / a;
    return { A: a, cx: cx + x0, cy: cy + y0, Ix: s * ix - a * cy * cy, Iy: s * iy - a * cx * cx, Ixy: s * ixy - a * cx * cy, s };
  }
  function seCruza(v) {
    const n = v.length, o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = v[i], b = v[i + 1], c = v[j], d = v[(j + 1) % n];
      if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
    }
    return false;
  }

  // p: { t, s (+1 macizo, −1 hueco), x, y, g, … } con números. Devuelve la pieza resuelta o { err }
  function pieza(p, u) {
    const t = TIPOS[p.t];
    if (!t) return { err: 'tipo de pieza no válido.' };
    for (const [k, l] of t.campos) if (!(isFinite(p[k]) && p[k] > 0)) return { err: `${l} debe ser un número mayor que cero.` };
    if (p.t !== 'poli' && ![p.x, p.y, p.g].every(isFinite)) return { err: 'la posición y el giro deben ser números.' };
    const { b, h, d, r } = p, z = { t: p.t, s: p.s < 0 ? -1 : 1, nombre: t.n, x: p.x, y: p.y, g: p.t === 'poli' ? 0 : p.g % 360, p };
    let c, loc, form; // c: centro de gravedad local; loc: contorno local
    if (p.t === 'rect') {
      z.A = b * h; c = [b / 2, h / 2]; z.Ix0 = b * h ** 3 / 12; z.Iy0 = h * b ** 3 / 12; z.Ixy0 = 0;
      loc = [[0, 0], [b, 0], [b, h], [0, h]]; z.med = `${T(b)} × ${T(h)}`;
      form = { A: ['b\\,h', `${L(b)} \\cdot ${L(h)}`], cx: ['\\tfrac{b}{2}'], cy: ['\\tfrac{h}{2}'], Ix: ['\\frac{b\\,h^3}{12}', `\\frac{${L(b)} \\cdot ${L(h)}^3}{12}`], Iy: ['\\frac{h\\,b^3}{12}', `\\frac{${L(h)} \\cdot ${L(b)}^3}{12}`] };
    } else if (p.t === 'circ') {
      z.A = PI * d * d / 4; c = [0, 0]; z.Ix0 = z.Iy0 = PI * d ** 4 / 64; z.Ixy0 = 0; loc = arco(0, 0, d / 2, 0, 360, 120).slice(0, -1); z.med = `Ø ${T(d)}`; z.arco = [d / 2, 0, 360];
      const f = ['\\frac{\\pi\\,d^4}{64}', `\\frac{\\pi \\cdot ${L(d)}^4}{64}`];
      form = { A: ['\\frac{\\pi\\,d^2}{4}', `\\frac{\\pi \\cdot ${L(d)}^2}{4}`], Ix: f, Iy: f };
    } else if (p.t === 'semi') {
      z.A = PI * r * r / 2; c = [0, 4 * r / (3 * PI)]; z.Ix0 = (PI / 8 - 8 / (9 * PI)) * r ** 4; z.Iy0 = PI * r ** 4 / 8; z.Ixy0 = 0; loc = arco(0, 0, r, 0, 180, 60); z.med = `r = ${T(r)}`; z.arco = [r, 0, 180];
      form = { A: ['\\frac{\\pi\\,r^2}{2}', `\\frac{\\pi \\cdot ${L(r)}^2}{2}`], cx: ['0'], cy: ['\\tfrac{4r}{3\\pi}'], Ix: ['\\left(\\tfrac{\\pi}{8} - \\tfrac{8}{9\\pi}\\right) r^4', `0{,}10976 \\cdot ${L(r)}^4`], Iy: ['\\frac{\\pi\\,r^4}{8}', `\\frac{\\pi \\cdot ${L(r)}^4}{8}`] };
    } else if (p.t === 'cuarto') {
      const e = 4 * r / (3 * PI);
      z.A = PI * r * r / 4; c = [e, e]; z.Ix0 = z.Iy0 = (PI / 16 - 4 / (9 * PI)) * r ** 4; z.Ixy0 = (1 / 8 - 4 / (9 * PI)) * r ** 4; loc = [[0, 0], ...arco(0, 0, r, 0, 90, 30)]; z.med = `r = ${T(r)}`; z.arco = [r, 0, 90];
      const f = ['\\left(\\tfrac{\\pi}{16} - \\tfrac{4}{9\\pi}\\right) r^4', `0{,}054878 \\cdot ${L(r)}^4`];
      form = { A: ['\\frac{\\pi\\,r^2}{4}', `\\frac{\\pi \\cdot ${L(r)}^2}{4}`], cx: ['\\tfrac{4r}{3\\pi}'], cy: ['\\tfrac{4r}{3\\pi}'], Ix: f, Iy: f, Ixy: ['\\left(\\tfrac{1}{8} - \\tfrac{4}{9\\pi}\\right) r^4', `-0{,}016471 \\cdot ${L(r)}^4`] };
    } else if (p.t === 'trir') {
      z.A = b * h / 2; c = [b / 3, h / 3]; z.Ix0 = b * h ** 3 / 36; z.Iy0 = h * b ** 3 / 36; z.Ixy0 = -b * b * h * h / 72; loc = [[0, 0], [b, 0], [0, h]]; z.med = `${T(b)} × ${T(h)}`;
      form = { A: ['\\frac{b\\,h}{2}', `\\frac{${L(b)} \\cdot ${L(h)}}{2}`], cx: ['\\tfrac{b}{3}'], cy: ['\\tfrac{h}{3}'], Ix: ['\\frac{b\\,h^3}{36}', `\\frac{${L(b)} \\cdot ${L(h)}^3}{36}`], Iy: ['\\frac{h\\,b^3}{36}', `\\frac{${L(h)} \\cdot ${L(b)}^3}{36}`], Ixy: ['-\\frac{b^2 h^2}{72}', `-\\frac{${L(b)}^2 \\cdot ${L(h)}^2}{72}`] };
    } else if (p.t === 'triis') {
      z.A = b * h / 2; c = [0, h / 3]; z.Ix0 = b * h ** 3 / 36; z.Iy0 = h * b ** 3 / 48; z.Ixy0 = 0; loc = [[-b / 2, 0], [b / 2, 0], [0, h]]; z.med = `${T(b)} × ${T(h)}`;
      form = { A: ['\\frac{b\\,h}{2}', `\\frac{${L(b)} \\cdot ${L(h)}}{2}`], cx: ['0'], cy: ['\\tfrac{h}{3}'], Ix: ['\\frac{b\\,h^3}{36}', `\\frac{${L(b)} \\cdot ${L(h)}^3}{36}`], Iy: ['\\frac{h\\,b^3}{48}', `\\frac{${L(h)} \\cdot ${L(b)}^3}{48}`] };
    } else if (p.t === 'perfil') {
      const q = SERIES.includes(p.serie) && PERF()[p.serie][p.n];
      if (!q) return { err: 'elige un perfil del catálogo.' };
      const k = 1 / UNI[u], [H, B, tw, tf, R] = q;
      z.nombre = `${p.serie} ${p.n}`; z.med = `h = ${T(H * k)}, b = ${T(B * k)}`; z.cat = true; z.Ixy0 = 0;
      if (p.serie === 'UPN') {
        const [iy, e] = UPN_Y[p.n];
        z.A = q[5] * 100 * k * k; z.Ix0 = q[6] * 1e4 * k ** 4; z.Iy0 = iy * 1e4 * k ** 4; c = [e * 10 * k, H / 2 * k];
      } else {
        z.A = (2 * B * tf + (H - 2 * tf) * tw + (4 - PI) * R * R) * k * k;
        z.Ix0 = ((B * H ** 3 - (B - tw) * (H - 2 * tf) ** 3) / 12 + 0.03 * R ** 4 + 0.2146 * R * R * (H - 2 * tf - 0.4468 * R) ** 2) * k ** 4;
        z.Iy0 = ((2 * tf * B ** 3 + (H - 2 * tf) * tw ** 3) / 12 + 0.03 * R ** 4 + 0.2146 * R * R * (tw + 0.4468 * R) ** 2) * k ** 4;
        c = [B / 2 * k, H / 2 * k];
      }
      loc = contornoPerfil(p.serie, q, k); form = null;
    } else {
      const v = p.v;
      if (!Array.isArray(v) || v.length < 3) return { err: 'un polígono necesita al menos tres vértices.' };
      if (!v.every((a) => a.every(isFinite))) return { err: 'las coordenadas de los vértices deben ser números.' };
      if (seCruza(v)) return { err: 'los lados del polígono se cruzan. Revisa el orden de los vértices.' };
      const q = poligono(v), tam = Math.max(...v.map((a) => Math.abs(a[0] - v[0][0]) + Math.abs(a[1] - v[0][1])));
      if (!(q.A > 1e-9 * tam * tam)) return { err: 'el área del polígono es cero.' };
      z.A = q.A; z.Ix0 = q.Ix; z.Iy0 = q.Iy; z.Ixy0 = Math.abs(q.Ixy) < 1e-10 * (q.Ix + q.Iy) ? 0 : q.Ixy; z.x = z.y = 0; c = [q.cx, q.cy]; loc = v; z.med = `${v.length} vértices`; z.sent = q.s; form = null;
    }
    const co = Math.abs(z.g % 90) < 1e-12 ? [1, 0, -1, 0][((Math.round(z.g / 90) % 4) + 4) % 4] : Math.cos(z.g * RAD);
    const se = Math.abs(z.g % 90) < 1e-12 ? [0, 1, 0, -1][((Math.round(z.g / 90) % 4) + 4) % 4] : Math.sin(z.g * RAD);
    const G = ([a, e]) => [z.x + a * co - e * se, z.y + a * se + e * co];
    z.co = co; z.se = se; z.c = c; z.form = form; z.glob = G; z.cont = loc.map(G);
    z.inv = (x, y) => [(x - z.x) * co + (y - z.y) * se, -(x - z.x) * se + (y - z.y) * co];
    [z.cx, z.cy] = G(c);
    // giro de los ejes propios
    z.Ix = z.Ix0 * co * co + z.Iy0 * se * se + 2 * z.Ixy0 * se * co;
    z.Iy = z.Ix0 * se * se + z.Iy0 * co * co - 2 * z.Ixy0 * se * co;
    z.Ixy = (z.Iy0 - z.Ix0) * se * co + z.Ixy0 * (co * co - se * se);
    if (Math.abs(z.Ixy) < 1e-12 * (z.Ix + z.Iy)) z.Ixy = 0;
    // caja exacta, también en los arcos
    const ext = z.cont.slice();
    if (z.arco) for (let k = 0; k < 4; k++) {
      const a = (((k * 90 - z.g) % 360) + 360) % 360;
      if (a >= z.arco[1] - 1e-9 && a <= z.arco[2] + 1e-9) ext.push([z.x + z.arco[0] * [1, 0, -1, 0][k], z.y + z.arco[0] * [0, 1, 0, -1][k]]);
    }
    z.caja = [Math.min(...ext.map((e) => e[0])), Math.min(...ext.map((e) => e[1])), Math.max(...ext.map((e) => e[0])), Math.max(...ext.map((e) => e[1]))];
    return z;
  }
  function dentro(z, x, y) {
    if (z.t === 'circ') return Math.hypot(x - z.x, y - z.y) < z.arco[0];
    let r = false; const v = z.cont;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i][1] > y) !== (v[j][1] > y) && x < (v[j][0] - v[i][0]) * (y - v[i][1]) / (v[j][1] - v[i][1]) + v[i][0]) r = !r;
    return r;
  }
  // ¿Hay puntos de la caja [x0,y0,x1,y1] que cumplen f? (muestreo de 48 × 48)
  function hay(q, tol, f) {
    if (q[2] - q[0] < tol || q[3] - q[1] < tol) return false;
    for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) if (f(q[0] + (q[2] - q[0]) * (i + 0.37) / 48, q[1] + (q[3] - q[1]) * (j + 0.61) / 48)) return true;
    return false;
  }
  function solapes(Z, tam) {
    const av = [], tol = 1e-7 * tam, n = (z) => z.i;
    for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) {
      const a = Z[i], b = Z[j]; if (a.s !== b.s) continue;
      const q = [Math.max(a.caja[0], b.caja[0]), Math.max(a.caja[1], b.caja[1]), Math.min(a.caja[2], b.caja[2]), Math.min(a.caja[3], b.caja[3])];
      if (hay(q, tol, (x, y) => dentro(a, x, y) && dentro(b, x, y))) av.push(a.s > 0 ? `Las piezas ${n(a)} y ${n(b)} se solapan: esa zona se está contando dos veces.` : `Los huecos ${n(a)} y ${n(b)} se solapan: esa zona se está restando dos veces.`);
    }
    const M = Z.filter((z) => z.s > 0);
    // un círculo dibujado como polígono queda un poco por dentro del real: margen para no avisar en falso
    for (const h of Z) if (h.s < 0) {
      const w = (h.caja[2] - h.caja[0]) * 2e-3, e = (h.caja[3] - h.caja[1]) * 2e-3;
      const f = (x, y) => dentro(h, x, y) && !M.some((m) => dentro(m, x, y) || dentro(m, x + w, y) || dentro(m, x - w, y) || dentro(m, x, y + e) || dentro(m, x, y - e));
      if (hay(h.caja, tol, f)) av.push(`El hueco ${n(h)} se sale del material: se está restando área que no existe.`);
    }
    return av;
  }

  // c: { u, ur, P: [piezas] }
  function resolver(c) {
    const u = c.u, ur = c.ur || u, k = UNI[u] / UNI[ur], errores = [], Z = [];
    c.P.forEach((p, i) => { const z = pieza(p, u); if (z.err) errores.push(`Pieza ${i + 1}: ${z.err}`); else { z.i = i + 1; Z.push(z); } });
    if (errores.length) return { err: errores.join(' '), Z };
    if (!Z.length) return { err: '', vacio: true, Z };
    const M = Z.filter((z) => z.s > 0);
    if (!M.length) return { err: 'Solo hay huecos. Añade al menos una pieza maciza.', Z };
    const sum = (f) => Z.reduce((a, z) => a + z.s * f(z), 0);
    const caja = [Math.min(...M.map((z) => z.caja[0])), Math.min(...M.map((z) => z.caja[1])), Math.max(...M.map((z) => z.caja[2])), Math.max(...M.map((z) => z.caja[3]))];
    const tam = Math.max(caja[2] - caja[0], caja[3] - caja[1]);
    const A = sum((z) => z.A);
    if (!(A > 1e-9 * tam * tam)) return { err: 'Los huecos quitan toda el área de la sección.', Z };
    const Sy = sum((z) => z.A * z.cx), Sx = sum((z) => z.A * z.cy);
    const lim = (v) => (Math.abs(v) < 1e-10 * tam ? 0 : v);
    const xG = lim(Sy / A), yG = lim(Sx / A);
    for (const z of Z) { z.dx = lim(z.cx - xG); z.dy = lim(z.cy - yG); }
    const Ix = sum((z) => z.Ix + z.A * z.dy ** 2), Iy = sum((z) => z.Iy + z.A * z.dx ** 2);
    let Ixy = sum((z) => z.Ixy + z.A * z.dx * z.dy);
    if (!(Ix > 0 && Iy > 0 && Ix * Iy > Ixy * Ixy)) return { err: 'La inercia sale negativa: hay huecos fuera del material o más grandes que él.', Z };
    if (Math.abs(Ixy) < 1e-9 * (Ix + Iy)) Ixy = 0;
    const m = (Ix + Iy) / 2, d = (Ix - Iy) / 2, R = Math.hypot(d, Ixy), igual = R < 1e-9 * m;
    const I1 = m + R, I2 = m - R, th = igual ? 0 : n90(Math.atan2(-Ixy, d) / RAD / 2);
    const s = {
      u, ur, k, Z, A, Sx, Sy, xG, yG, Ix, Iy, Ixy, I1, I2, R, m, th, igual, caja,
      ix: Math.sqrt(Ix / A), iy: Math.sqrt(Iy / A), i1: Math.sqrt(I1 / A), i2: Math.sqrt(I2 / A), Ip: Ix + Iy,
      ys: caja[3] - yG, yi: yG - caja[1], xd: caja[2] - xG, xi: xG - caja[0],
      IxO: Ix + A * yG * yG, IyO: Iy + A * xG * xG, IxyO: Ixy + A * xG * yG, avisos: solapes(Z, tam),
    };
    s.Wxs = Ix / s.ys; s.Wxi = Ix / s.yi; s.Wyd = Iy / s.xd; s.Wyi = Iy / s.xi;
    if (![s.ys, s.yi, s.xd, s.xi].every((v) => v > 0)) return { err: 'El centro de gravedad cae fuera de la sección: revisa los huecos.', Z };
    s.pasos = pasos(s);
    return s;
  }

  // ---------- resolución ----------
  function pasos(s) {
    const out = []; let cur;
    const P = (t) => { cur = { t, b: [] }; out.push(cur); }, p = (x) => cur.b.push({ p: x }), eq = (x) => cur.b.push({ eq: x });
    const { Z, u, ur, k } = s, U = (n, w = u) => X`\,\text{${w}}` + (n > 1 ? '^' + n : ''), dos = Z.length > 1, huecos = Z.some((z) => z.s < 0);
    // Suma con signo de un término por pieza
    const suma = (f, corta) => Z.length > 6 ? null : Z.map((z, i) => (z.s < 0 ? ' - ' : i ? ' + ' : '') + f(z, corta)).join('').trim();
    const conv = (v, n) => (ur !== u ? X` = ${L(v * k ** n)}${U(n, ur)}` : '');
    const eqs = (izq, partesEq, v, n, conU) => eq(`${izq} = ${partesEq.filter(Boolean).join(' = ')} = \\mathbf{${L(v)}}${U(n)}${conU ? conv(v, n) : ''}`);

    P('1. Área y centro de gravedad de cada pieza');
    p(`Se divide la sección en ${dos ? 'piezas de área y centro de gravedad conocidos' : 'una sola pieza conocida'}, con las coordenadas medidas desde el origen O del dibujo.${huecos ? ' Los huecos son piezas con área negativa: se restan en todas las sumas.' : ''}`);
    for (const z of Z) {
      p(`Pieza ${z.i}: ${z.nombre.toLowerCase().replace(/^(ipe|hea|heb|upn)/, (m) => m.toUpperCase())}${z.cat || z.t === 'poli' ? '' : ` (${z.med} ${u})`}${z.s < 0 ? ', hueco' : ''}${z.g ? `, girada ${T(z.g)}°` : ''}.`);
      if (z.t === 'poli') {
        p('Con los vértices $(x_j, y_j)$ en orden y $c_j = x_j\\,y_{j+1} - x_{j+1}\\,y_j$' + (z.sent < 0 ? ' (van en sentido horario, así que se cambia el signo de las sumas):' : ':'));
        eq(X`A_${z.i} = \tfrac{1}{2}\sum c_j = \mathbf{${L(z.A)}}${U(2)}, \quad x_${z.i} = \frac{\sum (x_j + x_{j+1})\,c_j}{6A} = ${L(z.cx)}${U(1)}, \quad y_${z.i} = \frac{\sum (y_j + y_{j+1})\,c_j}{6A} = ${L(z.cy)}${U(1)}`);
        continue;
      }
      if (z.cat) eq(X`A_${z.i} = \mathbf{${L(z.A)}}${U(2)} \quad \text{(catálogo)}`);
      else eq(X`A_${z.i} = ${z.form.A[0]} = ${z.form.A[1]} = \mathbf{${L(z.A)}}${U(2)}`);
      const f = z.form;
      if (z.t === 'circ') eq(X`x_${z.i} = ${L(z.cx)}${U(1)}, \quad y_${z.i} = ${L(z.cy)}${U(1)}`);
      else if (!z.g) {
        const t = (v0, fo, c, v, e) => X`${e}_${z.i} = ${fo === '0' ? '' : `${L(v0)} + ${fo ? fo + ' = ' + L(v0) + ' + ' : ''}${L(c)} = `}${L(v)}${U(1)}`;
        eq(t(z.x, f && f.cx[0], z.c[0], z.cx, 'x') + ', \\quad ' + t(z.y, f && f.cy[0], z.c[1], z.cy, 'y'));
      } else {
        p(`Sin girar, su centro de gravedad está a $(${L(z.c[0])};\\ ${L(z.c[1])})$ del punto de colocación $(${L(z.x)};\\ ${L(z.y)})$. Al girar $\\varphi = ${L(z.g)}^\\circ$ pasa a:`);
        eq(X`x_${z.i} = ${L(z.x)} + ${Lp(z.c[0])}\cos\varphi - ${Lp(z.c[1])}\sin\varphi = ${L(z.cx)}${U(1)}, \quad y_${z.i} = ${L(z.y)} + ${Lp(z.c[0])}\sin\varphi + ${Lp(z.c[1])}\cos\varphi = ${L(z.cy)}${U(1)}`);
      }
    }

    P('2. Centro de gravedad de la sección');
    if (dos) {
      eqs('A = \\sum A_i', [suma((z) => L(z.A))], s.A, 2, true);
      for (const [e, S, G, f] of [['x', s.Sy, s.xG, (z) => z.cx], ['y', s.Sx, s.yG, (z) => z.cy]]) {
        const t = suma((z) => `${L(z.A)} \\cdot ${Lp(f(z))}`);
        eq(X`${e}_G = \frac{\sum A_i\,${e}_i}{A} = ${t ? X`\frac{${t}}{${L(s.A)}} = ` : ''}\frac{${L(S)}}{${L(s.A)}} = \mathbf{${L(G)}}${U(1)}`);
      }
    } else {
      p('Con una sola pieza, el centro de gravedad es el suyo:');
      eq(X`A = \mathbf{${L(s.A)}}${U(2)}${conv(s.A, 2)}, \quad x_G = \mathbf{${L(s.xG)}}${U(1)}, \quad y_G = \mathbf{${L(s.yG)}}${U(1)}`);
    }

    P('3. Inercias de cada pieza respecto a sus propios ejes');
    p('Los ejes pasan por el centro de gravedad de la pieza y son paralelos a x e y.');
    for (const z of Z) {
      const i = z.i;
      if (z.t === 'poli') {
        p(`Pieza ${i}: las fórmulas del polígono dan la inercia respecto al origen. Se le resta el término de Steiner para llevarla a su centro de gravedad.`);
        eq(X`\bar I_{x${i}} = \tfrac{1}{12}\sum (y_j^2 + y_j\,y_{j+1} + y_{j+1}^2)\,c_j - A_${i}\,y_${i}^2 = ${L(z.Ix)}${U(4)}`);
        eq(X`\bar I_{y${i}} = \tfrac{1}{12}\sum (x_j^2 + x_j\,x_{j+1} + x_{j+1}^2)\,c_j - A_${i}\,x_${i}^2 = ${L(z.Iy)}${U(4)}`);
        eq(X`\bar I_{xy${i}} = \tfrac{1}{24}\sum (x_j\,y_{j+1} + 2x_j\,y_j + 2x_{j+1}\,y_{j+1} + x_{j+1}\,y_j)\,c_j - A_${i}\,x_${i}\,y_${i} = ${L(z.Ixy)}${U(4)}`);
        continue;
      }
      const g = z.g && z.t !== 'circ', q = g ? "'" : '', f = z.form;
      if (z.cat) eq(X`\bar I_{x${i}}${q} = ${L(z.Ix0)}${U(4)}, \quad \bar I_{y${i}}${q} = ${L(z.Iy0)}${U(4)} \quad \text{(${z.nombre}, catálogo)}`);
      else {
        eq(X`\bar I_{x${i}}${q} = ${f.Ix[0]} = ${f.Ix[1]} = ${L(z.Ix0)}${U(4)}`);
        eq(X`\bar I_{y${i}}${q} = ${f.Iy[0]} = ${f.Iy[1]} = ${L(z.Iy0)}${U(4)}`);
        if (f.Ixy) eq(X`\bar I_{xy${i}}${q} = ${f.Ixy[0]} = ${f.Ixy[1]} = ${L(z.Ixy0)}${U(4)}`);
      }
      if (g) {
        p(`Está girada $\\varphi = ${L(z.g)}^\\circ$, así que se pasan a los ejes paralelos a x e y:`);
        eq(X`\bar I_{x${i}} = \bar I_x'\cos^2\varphi + \bar I_y'\sin^2\varphi + 2\,\bar I_{xy}'\sin\varphi\cos\varphi = ${L(z.Ix)}${U(4)}`);
        eq(X`\bar I_{y${i}} = \bar I_x'\sin^2\varphi + \bar I_y'\cos^2\varphi - 2\,\bar I_{xy}'\sin\varphi\cos\varphi = ${L(z.Iy)}${U(4)}`);
        eq(X`\bar I_{xy${i}} = (\bar I_y' - \bar I_x')\sin\varphi\cos\varphi + \bar I_{xy}'(\cos^2\varphi - \sin^2\varphi) = ${L(z.Ixy)}${U(4)}`);
      }
    }
    const sinProd = Z.filter((z) => !z.Ixy);
    if (sinProd.length) p(sinProd.length === Z.length ? 'Todas las piezas tienen un eje de simetría paralelo a x o a y, así que sus productos de inercia propios son cero.' : `Producto de inercia propio nulo por simetría: ${sinProd.length > 1 ? 'piezas' : 'pieza'} ${sinProd.map((z) => z.i).join(', ')}.`);

    P('4. Teorema de Steiner: inercias de la sección');
    if (dos) {
      p('Distancias del centro de gravedad de cada pieza al de la sección, $d_{x} = x_i - x_G$ y $d_{y} = y_i - y_G$:');
      eq(X`\begin{aligned}${Z.map((z) => X`d_{x${z.i}} &= ${L(z.cx)} - ${Lp(s.xG)} = ${L(z.dx)}${U(1)} & \quad d_{y${z.i}} &= ${L(z.cy)} - ${Lp(s.yG)} = ${L(z.dy)}${U(1)}`).join(' \\\\ ')}\end{aligned}`);
      p('Se suma la inercia propia de cada pieza más su área por la distancia al cuadrado. Para $I_x$ cuenta la distancia vertical, y para $I_y$ la horizontal.');
      const st = (I, d) => (z) => X`\left(${L(I(z))} + ${L(z.A)} \cdot ${Lp(d(z))}^2\right)`;
      eqs('I_x', [X`\sum \left(\bar I_{xi} + A_i\,d_{yi}^2\right)`, suma(st((z) => z.Ix, (z) => z.dy))], s.Ix, 4, true);
      eqs('I_y', [X`\sum \left(\bar I_{yi} + A_i\,d_{xi}^2\right)`, suma(st((z) => z.Iy, (z) => z.dx))], s.Iy, 4, true);
      eqs('I_{xy}', [X`\sum \left(\bar I_{xyi} + A_i\,d_{xi}\,d_{yi}\right)`, suma((z) => X`\left(${L(z.Ixy)} + ${L(z.A)} \cdot ${Lp(z.dx)} \cdot ${Lp(z.dy)}\right)`)], s.Ixy, 4, true);
    } else {
      p('Con una sola pieza no hace falta trasladar los ejes: son sus propias inercias.');
      eq(X`I_x = \mathbf{${L(s.Ix)}}${U(4)}${conv(s.Ix, 4)}`); eq(X`I_y = \mathbf{${L(s.Iy)}}${U(4)}${conv(s.Iy, 4)}`); eq(X`I_{xy} = \mathbf{${L(s.Ixy)}}${U(4)}${conv(s.Ixy, 4)}`);
    }

    P('5. Ejes principales de inercia');
    if (s.igual) p('$I_x = I_y$ e $I_{xy} = 0$: la inercia es la misma para cualquier eje que pase por G, y todos son principales.');
    else if (s.Ixy === 0) {
      p('$I_{xy} = 0$, así que x e y ya son los ejes principales.');
      eq(X`I_1 = ${s.Ix >= s.Iy ? 'I_x' : 'I_y'} = \mathbf{${L(s.I1)}}${U(4)}, \quad I_2 = ${s.Ix >= s.Iy ? 'I_y' : 'I_x'} = \mathbf{${L(s.I2)}}${U(4)}`);
    } else {
      eq(X`I_{1,2} = \frac{I_x + I_y}{2} \pm \sqrt{\left(\frac{I_x - I_y}{2}\right)^2 + I_{xy}^2} = ${L(s.m)} \pm ${L(s.R)}`);
      eq(X`I_1 = \mathbf{${L(s.I1)}}${U(4)}${conv(s.I1, 4)}, \quad I_2 = \mathbf{${L(s.I2)}}${U(4)}${conv(s.I2, 4)}`);
      if (Math.abs(s.Ix - s.Iy) < 1e-9 * s.m) p(`Como $I_x = I_y$, los ejes principales están a 45°. El de inercia máxima es $\\theta_1 = ${L(s.th)}^\\circ$ (con $I_{xy}$ ${s.Ixy > 0 ? 'positivo' : 'negativo'}).`);
      else {
        const t = Math.atan(-2 * s.Ixy / (s.Ix - s.Iy)) / RAD / 2;
        eq(X`\tan 2\theta = \frac{-2\,I_{xy}}{I_x - I_y} = \frac{-2 \cdot ${Lp(s.Ixy)}}{${L(s.Ix)} - ${L(s.Iy)}} = ${L(-2 * s.Ixy / (s.Ix - s.Iy))} \;\Rightarrow\; \theta = ${L(t, 4)}^\circ \text{ y } ${L(n90(t + 90), 4)}^\circ`);
        p(`${s.Ix > s.Iy ? 'Como $I_x > I_y$, el eje de inercia máxima es el más cercano a x' : 'Como $I_x < I_y$, el eje de inercia máxima es el más cercano a y'}: $\\theta_1 = \\mathbf{${L(s.th, 4)}^\\circ}$, medido desde x en sentido antihorario.`);
      }
      p('Es el mismo cálculo que el círculo de Mohr, con las inercias en lugar de las tensiones.');
    }

    P('6. Radios de giro y módulos resistentes');
    eq(X`i_x = \sqrt{\frac{I_x}{A}} = \sqrt{\frac{${L(s.Ix)}}{${L(s.A)}}} = ${L(s.ix)}${U(1)}, \quad i_y = \sqrt{\frac{I_y}{A}} = \sqrt{\frac{${L(s.Iy)}}{${L(s.A)}}} = ${L(s.iy)}${U(1)}`);
    p('El módulo resistente es la inercia dividida entre la distancia a la fibra extrema. Si las dos distancias son distintas, manda el menor.');
    const w = (n, I, v, d, W) => eq(X`W_{${n}} = \frac{${I}}{${v}} = \frac{${L(I === 'I_x' ? s.Ix : s.Iy)}}{${L(d)}} = \mathbf{${L(W)}}${U(3)}${conv(W, 3)}`);
    const casi = (a, b) => Math.abs(a - b) < 1e-9 * (a + b);
    if (casi(s.ys, s.yi)) w('x', 'I_x', 'y_{\\text{máx}}', s.ys, s.Wxs); else { w('x,\\text{sup}', 'I_x', 'y_{\\text{sup}}', s.ys, s.Wxs); w('x,\\text{inf}', 'I_x', 'y_{\\text{inf}}', s.yi, s.Wxi); }
    if (casi(s.xd, s.xi)) w('y', 'I_y', 'x_{\\text{máx}}', s.xd, s.Wyd); else { w('y,\\text{der}', 'I_y', 'x_{\\text{der}}', s.xd, s.Wyd); w('y,\\text{izq}', 'I_y', 'x_{\\text{izq}}', s.xi, s.Wyi); }
    if (s.Ixy !== 0) p('Ojo: $I_{xy} \\neq 0$. Con un momento según x o y la flexión es desviada y $\\sigma = M/W$ no vale: hay que descomponer el momento en los ejes principales.');

    P('7. Inercias respecto a los ejes del origen O');
    p('Steiner al revés: desde el centro de gravedad se suma $A\\,d^2$. Sirve igual para cualquier eje paralelo.');
    eq(X`I_{x,O} = I_x + A\,y_G^2 = ${L(s.Ix)} + ${L(s.A)} \cdot ${Lp(s.yG)}^2 = ${L(s.IxO)}${U(4)}`);
    eq(X`I_{y,O} = I_y + A\,x_G^2 = ${L(s.Iy)} + ${L(s.A)} \cdot ${Lp(s.xG)}^2 = ${L(s.IyO)}${U(4)}`);
    return out;
  }

  function latex(s) {
    const out = ['% Propiedades de la sección', '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    const txt = (t) => t.split('$').map((x, i) => (i % 2 ? x : x.replace(/°/g, '\\textdegree{}').replace(/×/g, '$\\times$').replace(/−/g, '$-$').replace(/Ø/g, '\\O{}').replace(/\^(-?\d+)/g, '\\textsuperscript{$1}').replace(/·/g, '$\\cdot$'))).join('$');
    for (const p of s.pasos) {
      out.push('\\section*{' + p.t.replace(/^\d+\. /, '') + '}');
      for (const b of p.b) out.push(b.p ? txt(b.p) + '\n' : '\\[ ' + b.eq + ' \\]\n');
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  const api = { resolver, pieza, dentro, latex, F, T, L, partes, n90, TIPOS, SERIES, UNI, UPN_Y, contornoPerfil, poligono };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Compuesta = api;
})(typeof window !== 'undefined' ? window : globalThis);
