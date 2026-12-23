// Trenes de engranajes: etapas ordinarias y planetarias conectadas entre sí por ejes.
// Cada etapa es una ecuación lineal entre las velocidades de sus ejes, así que valen las cadenas,
// las ramas y los lazos (por ejemplo, un planetario con dos entradas unidas al mismo motor).
// Sin DOM. Necesita ../calculadora-engranajes/engranajes.js (formato). Velocidades en rpm.
(function (g) {
  const X = String.raw, { N, F } = g.Engranajes;
  const lx = (s) => s.replace(/,/g, '{,}');
  const L = (x, d) => lx(N(x, d)), LF = (x) => lx(F(x));
  const Lp = (x, d) => (x < 0 && N(x, d) !== '0' ? `(${L(x, d)})` : L(x, d));
  const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const nE = (e) => `n_{\\mathrm{${ROM[e]}}}`, TE = (e) => `T_{\\mathrm{${ROM[e]}}}`;
  const lista = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);

  // Resuelve A·x = b. Devuelve { x, libres, mal }
  function lineal(A, b, n) {
    const M = A.map((f, i) => { const e = Math.max(...f.map(Math.abs)) || 1; return [...f.map((v) => v / e), b[i] / e]; }), piv = [];
    let r = 0;
    for (let c = 0; c < n && r < M.length; c++) {
      let p = r; for (let i = r + 1; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      if (Math.abs(M[p][c]) < 1e-10) continue;
      [M[p], M[r]] = [M[r], M[p]];
      const d = M[r][c]; for (let k = c; k <= n; k++) M[r][k] /= d;
      for (let i = 0; i < M.length; i++) if (i !== r && M[i][c]) { const q = M[i][c]; for (let k = c; k <= n; k++) M[i][k] -= q * M[r][k]; }
      piv.push(c); r++;
    }
    const esc = Math.max(1, ...b.map(Math.abs));
    const mal = M.slice(r).some((f) => Math.abs(f[n]) > 1e-8 * esc), x = Array(n).fill(0);
    piv.forEach((c, i) => { x[c] = M[i][n]; });
    return { x, libres: n - r, mal };
  }

  // Términos [eje, coeficiente] de la ecuación de cada etapa; eje 0 = parado
  const terminos = (e) => (e.t === 'plan' ? [[e.s, e.zs], [e.r, e.zr], [e.c, -(e.zs + e.zr)]] : [[e.a, e.za], [e.b, e.t === 'int' ? -e.zb : e.zb]]);
  const moviles = (e) => terminos(e).map((t) => t[0]).filter(Boolean);
  const dist = (e) => e.m * (e.t === 'int' ? e.zb - e.za : e.za + e.zb) / 2;

  function validar(c) {
    if (!c.el.length) return 'Añade al menos una etapa.';
    const ent = (q) => Number.isInteger(q) && q >= 5 && q <= 400;
    for (let j = 0; j < c.el.length; j++) {
      const e = c.el[j], k = `Etapa ${j + 1}: `;
      if (!(e.m > 0 && e.m <= 100)) return k + 'el módulo debe estar entre 0 y 100 mm.';
      if (e.t === 'plan') {
        if (!ent(e.zs) || !ent(e.zr)) return k + 'los dientes deben ser enteros entre 5 y 400.';
        if (e.zr - e.zs < 10) return k + 'la corona debe tener al menos 10 dientes más que el sol para que quepan los satélites.';
        if ((e.zr - e.zs) % 2) return k + `los satélites tendrían ${N((e.zr - e.zs) / 2, 1)} dientes. La diferencia entre corona y sol debe ser par.`;
        if (!(Number.isInteger(e.N) && e.N >= 1 && e.N <= 8)) return k + 'el número de satélites debe ser un entero entre 1 y 8.';
        const mv = moviles(e);
        if (mv.length < 2) return k + 'solo puede estar parado uno de los tres elementos del planetario.';
        if (new Set(mv).size < mv.length) return k + 'dos elementos del planetario están en el mismo eje: giraría todo en bloque. Pon ejes distintos.';
      } else {
        if (!ent(e.za) || !ent(e.zb)) return k + 'los dientes deben ser enteros entre 5 y 400.';
        if (e.a === e.b) return k + 'las dos ruedas están en el mismo eje. Elige ejes distintos.';
        if (e.t === 'int' && e.zb < e.za + 8) return k + 'la corona interior necesita al menos 8 dientes más que el piñón.';
      }
    }
    return '';
  }

  function resolver(c) {
    const err = validar(c); if (err) return { err };
    const { el, ent, sal } = c;
    const ejes = [...new Set(el.flatMap(moviles))].sort((a, b) => a - b), ix = new Map(ejes.map((e, i) => [e, i])), n = ejes.length;
    const nk = c.nk;
    for (const k of nk) {
      if (!ix.has(k.e)) return { err: `Das la velocidad del eje ${ROM[k.e]}, pero ninguna etapa usa ese eje.` };
      if (!Number.isFinite(k.n)) return { err: `Escribe la velocidad del eje ${ROM[k.e]} en rpm. Si solo buscas la relación, pon 1.` };
    }
    if (new Set(nk.map((k) => k.e)).size < nk.length) return { err: 'Has dado dos velocidades para el mismo eje.' };
    if (!ix.has(ent) || !ix.has(sal)) return { err: 'Elige como entrada y salida ejes que estén en alguna etapa.' };
    const fila = (ts) => { const f = Array(n).fill(0); for (const [e, z] of ts) if (e) f[ix.get(e)] += z; return f; };
    const A = el.map((e) => fila(terminos(e))), cero = A.map(() => 0);
    const gl = lineal(A, cero, n).libres;
    if (!gl) return { err: 'El tren está bloqueado: con esas conexiones ningún eje puede girar. Quita una etapa o cambia un eje.' };
    const R = lineal([...A, ...nk.map((k) => fila([[k.e, 1]]))], [...cero, ...nk.map((k) => k.n)], n);
    if (R.mal) return { err: 'Las velocidades conocidas se contradicen entre sí. Con las etapas que hay, quita alguna.' };
    if (R.libres) return { err: `${gl === 1 ? 'Falta una velocidad conocida' : `El tren tiene ${gl} grados de libertad, así que hacen falta ${gl} velocidades conocidas independientes`}. Añade otra en «Velocidades conocidas» o deja parado un elemento de un planetario.`, gl };
    const v = new Map([[0, 0]]); ejes.forEach((e, i) => v.set(e, Math.abs(R.x[i]) < 1e-9 ? 0 : R.x[i]));
    if (ejes.every((e) => v.get(e) === 0)) return { err: 'Con esas velocidades todo está parado.' };

    // numeración de las ruedas: la misma rueda en un eje (mismos dientes y módulo) se cuenta una vez
    const ruedas = [], num = new Map();
    const rueda = (eje, z, m, tipo) => { const k = [eje, z, m, tipo].join(); if (!num.has(k)) { num.set(k, ruedas.length + 1); ruedas.push({ n: ruedas.length + 1, eje, z, m, tipo }); } return num.get(k); };
    const et = el.map((e, j) => {
      const q = { ...e, j };
      if (e.t !== 'plan') Object.assign(q, { ra: rueda(e.a, e.za, e.m, 'ext'), rb: rueda(e.b, e.zb, e.m, e.t), i: (e.t === 'int' ? 1 : -1) * e.zb / e.za, dist: dist(e) });
      else { q.zp = (e.zr - e.zs) / 2; q.np = v.get(e.c) - (v.get(e.s) - v.get(e.c)) * e.zs / q.zp; q.montaje = (e.zs + e.zr) % e.N === 0; q.vecinos = e.N < 2 || (e.zs + q.zp) * Math.sin(Math.PI / e.N) > q.zp + 2; }
      return q;
    });
    const s = { c, et, ejes, v, gl, ruedas, ent, sal, avisos: [], pasos: [] };
    s.i = v.get(sal) ? v.get(ent) / v.get(sal) : NaN;
    s.camino = camino(s);
    redactar(s);
    pares(s);
    avisar(s);
    return s;
  }

  // Etapas que hay que atravesar de la entrada a la salida, si solo hay un recorrido posible
  function camino(s) {
    if (s.gl !== 1 || s.et.some((e) => moviles(e).length !== 2) || s.ejes.length !== s.et.length + 1) return null;
    const de = new Map([[s.ent, null]]), cola = [s.ent];
    while (cola.length) {
      const x = cola.shift();
      for (const e of s.et) { const m = moviles(e); if (!m.includes(x)) continue; const y = m[0] === x ? m[1] : m[0]; if (!de.has(y)) { de.set(y, { x, e }); cola.push(y); } }
    }
    if (!de.has(s.sal)) return null;
    const p = []; for (let y = s.sal; de.get(y); y = de.get(y).x) p.unshift({ e: de.get(y).e, x: de.get(y).x, y });
    return p.every((q) => s.v.get(q.x) && s.v.get(q.y)) ? p : null;
  }

  function redactar(s) {
    let sec; const { et, v, ent, sal, c } = s, U = '\\,\\mathrm{rpm}';
    const P = (t) => { sec = { t, b: [] }; s.pasos.push(sec); }, p = (q) => sec.b.push({ p: q }), eq = (q) => sec.b.push({ eq: q });
    P('Planteamiento');
    p('Los ejes se nombran con números romanos y las ruedas con números normales. Las ruedas que van en el mismo eje giran a la misma velocidad. Una velocidad positiva es un giro antihorario ↺ y una negativa, horario ↻.');
    p(`Datos: ${lista(c.nk.map((k) => `$${nE(k.e)} = ${L(k.n)}$ rpm`))}. ${s.gl === 1 ? 'El tren tiene un grado de libertad: basta con una velocidad para conocer todas.' : `El tren tiene ${s.gl} grados de libertad, por eso hacen falta ${s.gl} velocidades.`}`);
    const comun = s.ruedas.filter((r) => r.tipo === 'ext' && et.some((e) => e.ra === r.n) && et.some((e) => e.rb === r.n && e.t === 'ext'));

    const sabe = new Set([0, ...c.nk.map((k) => k.e)]), hechas = new Set();
    const titulo = (e) => `Etapa ${e.j + 1}: ` + (e.t === 'plan' ? 'planetario' : e.t === 'int' ? `piñón ${e.ra} con corona interior ${e.rb}` : `rueda ${e.ra} con rueda ${e.rb}`);
    const planetario = (e, falta) => {
      p(`Satélites: $z_p = (z_r - z_s)/2 = (${e.zr} - ${e.zs})/2 = ${e.zp}$ dientes. Se pueden montar ${e.N} equidistantes si $(z_s + z_r)/N$ es entero: $(${e.zs} + ${e.zr})/${e.N} = ${L((e.zs + e.zr) / e.N, 2)}$, ${e.montaje ? 'sí' : 'no'}.`);
      p('Ecuación de Willis, con velocidades relativas al portasatélites:');
      const S = e.s ? nE(e.s) : '0', R = e.r ? nE(e.r) : '0', C = e.c ? nE(e.c) : '0';
      const resta = (a) => (C === '0' ? a : a === '0' ? `-${C}` : `${a} - ${C}`);
      eq(X`\frac{n_{\text{sol}} - n_{\text{port}}}{n_{\text{cor}} - n_{\text{port}}} = \frac{${resta(S)}}{${resta(R)}} = -\frac{z_r}{z_s} = -\frac{${e.zr}}{${e.zs}} = ${L(-e.zr / e.zs, 4)}`);
      if (!e.s || !e.r || !e.c) p(`${!e.s ? 'El sol está parado' : !e.r ? 'La corona está parada' : 'El portasatélites está parado, así que funciona como un tren ordinario'}.`);
      if (falta == null) return;
      const [vs, vr, vc] = [e.s, e.r, e.c].map((q) => v.get(q)), T = e.zs + e.zr, r = `${L(v.get(falta))}${U}`;
      if (falta === e.c) eq(X`${C} = \frac{z_s\,n_{\text{sol}} + z_r\,n_{\text{cor}}}{z_s + z_r} = \frac{${e.zs} \cdot ${Lp(vs)} + ${e.zr} \cdot ${Lp(vr)}}{${T}} = ${r}`);
      else if (falta === e.s) eq(X`${S} = \frac{(z_s + z_r)\,n_{\text{port}} - z_r\,n_{\text{cor}}}{z_s} = \frac{${T} \cdot ${Lp(vc)} - ${e.zr} \cdot ${Lp(vr)}}{${e.zs}} = ${r}`);
      else eq(X`${R} = \frac{(z_s + z_r)\,n_{\text{port}} - z_s\,n_{\text{sol}}}{z_r} = \frac{${T} \cdot ${Lp(vc)} - ${e.zs} \cdot ${Lp(vs)}}{${e.zr}} = ${r}`);
    };
    const satelites = (e) => eq(X`n_{\text{sat}} = n_{\text{port}} - (n_{\text{sol}} - n_{\text{port}})\,\frac{z_s}{z_p} = ${L(v.get(e.c))} - (${L(v.get(e.s))} - ${Lp(v.get(e.c))}) \cdot \frac{${e.zs}}{${e.zp}} = ${L(e.np)}${U}`);
    const relacion = (e) => eq(X`i_{${e.j + 1}} = \frac{${nE(e.a)}}{${nE(e.b)}} = ${e.t === 'int' ? '+' : '-'}\frac{z_{${e.rb}}}{z_{${e.ra}}} = ${e.t === 'int' ? '' : '-'}\frac{${e.zb}}{${e.za}} = ${L(e.i, 4)}`);
    for (let sigue = true; sigue;) {
      sigue = false;
      for (const e of et) {
        if (hechas.has(e.j)) continue;
        const falta = moviles(e).filter((q) => !sabe.has(q)); if (falta.length > 1) continue;
        hechas.add(e.j); sigue = true; P(titulo(e));
        const f = falta[0];
        if (e.t === 'plan') { planetario(e, f); satelites(e); }
        else {
          p(e.t === 'int' ? 'El engrane es interior: los dos ejes giran en el mismo sentido (signo $+$).' : 'El engrane es exterior: el sentido de giro se invierte (signo $-$).');
          relacion(e);
          if (f === e.b) eq(X`${nE(e.b)} = \frac{${nE(e.a)}}{i_{${e.j + 1}}} = \frac{${L(v.get(e.a))}}{${L(e.i, 4)}} = ${L(v.get(e.b))}${U}`);
          else if (f === e.a) eq(X`${nE(e.a)} = i_{${e.j + 1}}\,${nE(e.b)} = ${Lp(e.i, 4)} \cdot ${Lp(v.get(e.b))} = ${L(v.get(e.a))}${U}`);
          else p(`Las dos velocidades ya se conocen, y cumplen la relación.`);
        }
        if (f) sabe.add(f);
      }
    }
    const resto = et.filter((e) => !hechas.has(e.j));
    if (resto.length) {
      for (const e of resto) { P(titulo(e)); if (e.t === 'plan') planetario(e, null); else relacion(e); }
      P('Sistema de ecuaciones');
      p('Estas etapas se cierran unas sobre otras (hay un lazo), así que no se pueden resolver una a una. Se plantean todas a la vez:');
      const term = (ts) => ts.filter((t) => t[0]).map(([e, z], i) => `${z < 0 ? '-' : i ? '+' : ''}${Math.abs(z)}\\,${nE(e)}`).join(' ');
      eq(X`\begin{aligned}${resto.map((e) => `${term(terminos(e))} &= 0`).join('\\\\ ')}\end{aligned}`);
      const inc = [...new Set(resto.flatMap(moviles))].filter((q) => !sabe.has(q)).sort((a, b) => a - b);
      const ya = [...new Set(resto.flatMap(moviles))].filter((q) => sabe.has(q));
      if (ya.length) p(`Con ${lista(ya.map((q) => `$${nE(q)} = ${L(v.get(q))}$ rpm`))}, la solución es:`);
      eq(X`\begin{aligned}${inc.map((q) => `${nE(q)} &= ${L(v.get(q))}${U}`).join('\\\\ ')}\end{aligned}`);
      for (const e of resto) if (e.t === 'plan') satelites(e);
    }

    P('Relación entre la entrada y la salida');
    if (ent === sal) p('Has elegido el mismo eje como entrada y como salida.');
    else if (!v.get(sal)) p(`El eje de salida ${ROM[sal]} está parado, así que la relación no está definida.`);
    else {
      const w = s.camino;
      if (w && w.length > 1) {
        const f = w.map((q) => ({ k: q.e.j + 1, r: v.get(q.x) / v.get(q.y) }));
        p('Las etapas van una detrás de otra, así que las relaciones se multiplican:');
        eq(X`i = \frac{${nE(ent)}}{${nE(sal)}} = ${w.map((q) => `\\frac{${nE(q.x)}}{${nE(q.y)}}`).join(' \\cdot ')} = ${f.map((q) => Lp(q.r, 4)).join(' \\cdot ')} = ${L(s.i, 4)}`);
      } else eq(X`i = \frac{${nE(ent)}}{${nE(sal)}} = \frac{${L(v.get(ent))}}{${L(v.get(sal))}} = ${L(s.i, 4)}`);
      const a = Math.abs(s.i);
      p(`${a > 1 + 1e-9 ? 'El tren reduce la velocidad' : a < 1 - 1e-9 ? 'El tren multiplica la velocidad' : 'La velocidad no cambia'}, y la salida gira en ${s.i > 0 ? 'el mismo sentido que' : 'sentido contrario a'} la entrada.`);
      if (w && w.every((q) => q.e.t !== 'plan')) { const k = w.filter((q) => q.e.t === 'ext').length; p(`Comprobación del signo: ${k === 0 ? 'no hay engranes exteriores' : k === 1 ? 'hay 1 engrane exterior' : `hay ${k} engranes exteriores`}, así que el sentido ${k % 2 ? 'se invierte' : 'se conserva'}.`); }
    }
    for (const r of comun) {
      const e1 = et.find((e) => e.rb === r.n), e2 = et.find((e) => e.ra === r.n);
      if (s.ruedas.filter((q) => q.eje === r.eje).length === 1) p(`La rueda ${r.n} es una rueda loca: engrana en las etapas ${lista([e1.j + 1, e2.j + 1].sort())}. Sus dientes se simplifican al multiplicar y solo cambia el sentido de giro.`);
    }
    s.P = P; s.p = p; s.eq = eq;
  }

  function pares(s) {
    const { c, v, ent, sal, P, p, eq } = s; delete s.P; delete s.p; delete s.eq;
    s.T = null; if (!Number.isFinite(c.pot) || c.pot === 0) return;
    const no = (t) => s.avisos.push(t);
    if (c.pot < 0) return no('La potencia o el par de entrada deben ser positivos.');
    if (!(c.eta > 0 && c.eta <= 1)) return no('El rendimiento por etapa debe estar entre 0 y 1: no se calculan los pares.');
    const ne = v.get(ent); if (!ne || !v.get(sal) || ent === sal) return no('Para los pares, la entrada y la salida deben ser ejes distintos y en movimiento.');
    const w1 = ne * Math.PI / 30, T1 = c.modoP === 'T' ? c.pot * Math.sign(ne) : c.pot * 1000 / w1, P1 = T1 * w1;
    const T = new Map(), Pw = new Map(), ret = [];
    const intro = () => {
      P('Pares y potencias');
      eq(c.modoP === 'T' ? X`P_{\text{ent}} = ${TE(ent)}\,\omega_{\mathrm{${ROM[ent]}}} = ${LF(T1)} \cdot ${Lp(w1, 2)} = ${LF(P1)}\,\mathrm{W}` : X`${TE(ent)} = \frac{P}{\omega_{\mathrm{${ROM[ent]}}}} = \frac{${LF(P1)}}{${L(w1, 2)}} = ${LF(T1)}\,\mathrm{N\,m}`);
    };
    if (s.camino) {
      intro();
      p('En cada etapa el par se multiplica por su relación y por el rendimiento. El signo indica el sentido, igual que en la velocidad:');
      T.set(ent, T1); Pw.set(ent, P1);
      const F1 = [];
      for (const q of s.camino) {
        const r = v.get(q.x) / v.get(q.y), t = T.get(q.x) * r * c.eta;
        T.set(q.y, t); Pw.set(q.y, Pw.get(q.x) * c.eta);
        F1.push(X`${TE(q.y)} &= ${TE(q.x)}\,i\,\eta = ${LFp(T.get(q.x))} \cdot ${Lp(r, 4)} \cdot ${L(c.eta)} = ${LF(t)}\,\mathrm{N\,m}`);
        if (q.e.t === 'plan') ret.push([q.e, t - T.get(q.x)]);
      }
      eq(X`\begin{aligned}${F1.join('\\\\ ')}\end{aligned}`);
      for (const [e, t] of ret) p(`En la etapa ${e.j + 1}, para sujetar ${!e.r ? 'la corona' : !e.s ? 'el sol' : 'el portasatélites'} hace falta un par de retención de $${LF(Math.abs(t))}$ N·m.`);
      s.etaT = c.eta ** s.camino.length;
    } else {
      // equilibrio sin pérdidas: T_ext + Σ λ·coeficiente = 0 en cada eje
      const ext = [...new Set([ent, sal, ...c.nk.map((k) => k.e)])], inc = ext.filter((e) => e !== ent), E = s.et.length;
      const A = [], b = [];
      for (const x of s.ejes) {
        const f = Array(E + inc.length).fill(0);
        s.et.forEach((e, j) => { for (const [y, z] of terminos(e)) if (y === x) f[j] += z / 100; });
        if (inc.includes(x)) f[E + inc.indexOf(x)] = 1;
        A.push(f); b.push(x === ent ? -T1 : 0);
      }
      const R = lineal(A, b, E + inc.length);
      if (R.libres || R.mal) return no('Con estos datos no se pueden repartir los pares: elige como entrada un eje cuya velocidad conozcas.');
      intro();
      T.set(ent, T1); inc.forEach((e, i) => T.set(e, R.x[E + i])); for (const [e, t] of T) Pw.set(e, t * v.get(e) * Math.PI / 30);
      p('Las etapas no van una detrás de otra, así que se plantea el equilibrio de pares de cada eje sin contar las pérdidas. Pares exteriores:');
      eq(X`\begin{aligned}${[...T].map(([e, t]) => `${TE(e)} &= ${LF(t)}\\,\\mathrm{N\\,m}, \\quad P = ${LF(Pw.get(e))}\\,\\mathrm{W}`).join('\\\\ ')}\end{aligned}`);
      p('Una potencia positiva entra en el tren y una negativa sale.');
      s.sinPerdidas = true;
    }
    s.T = T; s.Pw = Pw;
  }
  const LFp = (x) => (x < 0 ? `(${LF(x)})` : LF(x));

  // Posición de los ejes en el dibujo (mm). Los tres elementos de un planetario comparten centro.
  function colocar(s) {
    const padre = new Map(s.ejes.map((e) => [e, e])), raiz = (e) => (padre.get(e) === e ? e : raiz(padre.get(e)));
    for (const e of s.et) if (e.t === 'plan') { const m = moviles(e); for (const q of m) padre.set(raiz(q), raiz(m[0])); }
    const pos = new Map(), usos = new Map(), pares = s.et.filter((e) => e.t !== 'plan'), mal = [];
    const DIR = { der: 0, arr: 90, izq: 180, aba: -90 }, AUTO = [0, 90, -90, 180, 45, -45];
    const radio = (e) => (e.t === 'int' ? e.zb : Math.max(e.za, e.zb)) * e.m;
    let hechas = new Set();
    for (const semilla of s.ejes) {
      if (pos.has(raiz(semilla))) continue;
      const x0 = pos.size ? Math.max(...[...pos.values()].map((p) => p[0])) + 2.2 * Math.max(...s.et.map((e) => (e.t === 'plan' ? e.zr * e.m / 2 : radio(e) / 2))) : 0;
      pos.set(raiz(semilla), [x0, 0]);
      for (let sigue = true; sigue;) {
        sigue = false;
        for (const e of pares) {
          if (hechas.has(e.j)) continue;
          const ra = raiz(e.a), rb = raiz(e.b), pa = pos.get(ra), pb = pos.get(rb); if (!pa && !pb) continue;
          hechas.add(e.j); sigue = true;
          if (pa && pb) { const d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); if (Math.abs(d - e.dist) > 0.01 * e.dist) mal.push({ e, d }); continue; }
          const k = pa ? ra : rb, u = usos.get(k) || 0; usos.set(k, u + 1);
          const ang = (e.dir in DIR ? DIR[e.dir] : AUTO[u % AUTO.length]) * Math.PI / 180, sg = pa ? 1 : e.dir in DIR ? -1 : 1, o = pa || pb;
          pos.set(pa ? rb : ra, [o[0] + sg * e.dist * Math.cos(ang), o[1] + sg * e.dist * Math.sin(ang)]);
        }
      }
    }
    return { pos: new Map(s.ejes.map((e) => [e, pos.get(raiz(e))])), mal };
  }

  function avisar(s) {
    s.sitio = colocar(s);
    for (const { e, d } of s.sitio.mal) s.avisos.push(`Etapa ${e.j + 1}: los ejes ${ROM[e.a]} y ${ROM[e.b]} quedan a ${N(d, 2)} mm por las otras etapas, pero estas ruedas piden ${N(e.dist, 2)} mm. Las velocidades son correctas, pero para montarlo hay que cambiar dientes o módulo.`);
    for (const e of s.et) {
      const k = `Etapa ${e.j + 1}: `;
      if (e.t === 'plan') {
        if (!e.montaje) s.avisos.push(k + `con ${e.N} satélites no se pueden montar equidistantes.`);
        if (!e.vecinos) s.avisos.push(k + 'los satélites vecinos chocan entre sí. Pon menos satélites.');
      } else { const q = Math.max(e.za / e.zb, e.zb / e.za); if (q > 8) s.avisos.push(k + `una relación de ${N(q, 1)} en un solo engrane es muy grande. Lo normal es no pasar de 6 u 8.`); }
    }
  }

  g.Trenes = { resolver, moviles, terminos, dist, lineal, ROM, lista };
})(typeof window !== 'undefined' ? window : globalThis);
