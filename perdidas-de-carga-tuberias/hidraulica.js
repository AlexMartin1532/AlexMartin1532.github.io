// Pérdidas de carga en tuberías de sección circular: Darcy-Weisbach, Colebrook-White y pérdidas singulares.
// Sin DOM: resuelve los tres problemas típicos (pérdida, caudal y diámetro) y la resolución
// paso a paso en LaTeX. Se puede cargar en Node para probar. Todo en unidades del SI.
(function (g) {
  const X = String.raw;
  const G = 9.81, RE_LAM = 2300, RE_TUR = 4000;

  // ---------- formato ----------
  // n cifras significativas sin ceros finales; potencia de 10 si es muy grande o muy pequeño
  function partes(x, n = 4) {
    if (!isFinite(x)) return ['—'];
    if (x === 0) return ['0'];
    const [m, e] = x.toExponential(n - 1).split('e'), ex = +e;
    if (ex >= 6 || ex < -3) return [String(+m).replace('.', ','), ex];
    return [String(+x.toPrecision(n)).replace('.', ',')];
  }
  const fmt = (x, n) => { const [m, e] = partes(x, n); return e === undefined ? m : m + '·10' + String(e).replace(/[-\d]/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || '⁻'); };
  const T = (x, n) => { const [m, e] = partes(x, n); return m.replace(',', '{,}') + (e === undefined ? '' : X`\cdot 10^{${e}}`); };
  const Tp = (x, n) => (x < 0 ? '(' + T(x, n) + ')' : T(x, n));
  // presión con la unidad que se lee mejor
  const uniP = (p) => { const a = Math.abs(p); return a >= 1e6 ? [1e6, 'MPa'] : a >= 1e3 ? [1e3, 'kPa'] : [1, 'Pa']; };
  const presion = (p) => { const [k, u] = uniP(p); return fmt(p / k) + ' ' + u; };
  const TP = (p) => { const [k, u] = uniP(p); return T(p / k) + X`\ \mathrm{${u}}`; };
  const TPa = (p) => (Math.abs(p) < 1e3 ? TP(p) : T(p, 5) + X`\ \mathrm{Pa} = ` + TP(p));
  const pot = (w) => (Math.abs(w) >= 1e3 ? [w / 1e3, 'kW'] : [w, 'W']);

  // ---------- fluidos ----------
  // Agua a 1 atm: densidad de Kell (1975) y viscosidad de la correlación simplificada de IAPWS (SR6-08); 0 a 100 °C
  function agua(t) {
    const rho = (999.83952 + 16.945176 * t - 7.9870401e-3 * t ** 2 - 46.170461e-6 * t ** 3 + 105.56302e-9 * t ** 4 - 280.54253e-12 * t ** 5) / (1 + 16.87985e-3 * t);
    const r = (t + 273.15) / 300;
    return { rho, mu: 1e-6 * (280.68 * r ** -1.9 + 511.45 * r ** -7.7 + 61.131 * r ** -19.6 + 0.45903 * r ** -40) };
  }
  // Aire seco a 1 atm: gas ideal y ley de Sutherland; -50 a 300 °C
  function aire(t) {
    const K = t + 273.15;
    return { rho: 101325 / (287.05 * K), mu: 1.716e-5 * (K / 273.15) ** 1.5 * (273.15 + 110.4) / (K + 110.4) };
  }
  const FLUIDOS = {
    agua: { n: 'Agua', t: [0, 100], f: agua },
    aire: { n: 'Aire a 1 atm', t: [-50, 300], f: aire },
    aceite: { n: 'Aceite SAE 30 a 20 °C', rho: 891, mu: 0.29 },
    glicerina: { n: 'Glicerina a 20 °C', rho: 1260, mu: 1.49 },
    gasolina: { n: 'Gasolina a 20 °C', rho: 680, mu: 2.92e-4 },
    queroseno: { n: 'Queroseno a 20 °C', rho: 804, mu: 1.92e-3 },
    etanol: { n: 'Etanol a 20 °C', rho: 789, mu: 1.2e-3 },
    mercurio: { n: 'Mercurio a 20 °C', rho: 13550, mu: 1.56e-3 },
    otro: { n: 'Otro fluido' },
  };
  // Rugosidad absoluta de tubos nuevos, en mm
  const MATERIALES = {
    acero: ['Acero comercial o hierro forjado', 0.045], galv: ['Hierro galvanizado', 0.15], fund: ['Fundición', 0.26], fundasf: ['Fundición asfaltada', 0.12],
    pvc: ['PVC, PE o cobre (tubo estirado)', 0.0015], liso: ['Liso (vidrio)', 0], horm: ['Hormigón liso (0,3 a 3)', 0.3], rem: ['Acero remachado (0,9 a 9)', 0.9], otro: ['Otra rugosidad', null],
  };
  const ACCESORIOS = {
    ent: ['Entrada de arista viva', 0.5], entred: ['Entrada redondeada', 0.04], entsal: ['Entrada saliente (el tubo asoma)', 0.8], sal: ['Salida a un depósito', 1],
    c90r: ['Codo 90° roscado', 1.5], c90b: ['Codo 90° con bridas', 0.3], c90lr: ['Codo 90° radio largo, roscado', 0.7], c90lb: ['Codo 90° radio largo, bridas', 0.2], c45r: ['Codo 45° roscado', 0.4], c45b: ['Codo 45° radio largo, bridas', 0.2], c180r: ['Curva 180° roscada', 1.5], c180b: ['Curva 180° con bridas', 0.2],
    tpr: ['Te roscada, paso recto', 0.9], tdr: ['Te roscada, derivación', 2], tpb: ['Te con bridas, paso recto', 0.2], tdb: ['Te con bridas, derivación', 1], uni: ['Unión roscada', 0.08],
    vc: ['Válvula de compuerta abierta', 0.15], vc14: ['Compuerta ¼ cerrada', 0.26], vc12: ['Compuerta ½ cerrada', 2.1], vc34: ['Compuerta ¾ cerrada', 17], vg: ['Válvula de globo abierta', 10], va: ['Válvula de ángulo abierta', 2], vb: ['Válvula de bola abierta', 0.05], vb13: ['Bola ⅓ cerrada', 5.5], vr: ['Válvula de retención de clapeta', 2],
    otro: ['Otro accesorio (K propia)', null],
  };
  // Tubos comerciales: [nombre, diámetro exterior, espesor] en mm
  const TUBOS = {
    acero: ['Acero EN 10255, serie media', [['DN 15', 21.3, 2.6], ['DN 20', 26.9, 2.6], ['DN 25', 33.7, 3.2], ['DN 32', 42.4, 3.2], ['DN 40', 48.3, 3.2], ['DN 50', 60.3, 3.6], ['DN 65', 76.1, 3.6], ['DN 80', 88.9, 4], ['DN 100', 114.3, 4.5], ['DN 125', 139.7, 5], ['DN 150', 165.1, 5]]],
    pvc: ['PVC presión PN 10', [['50 × 2,4', 50, 2.4], ['63 × 3,0', 63, 3], ['75 × 3,6', 75, 3.6], ['90 × 4,3', 90, 4.3], ['110 × 4,2', 110, 4.2], ['125 × 4,8', 125, 4.8], ['160 × 6,2', 160, 6.2], ['200 × 7,7', 200, 7.7], ['250 × 9,6', 250, 9.6], ['315 × 12,1', 315, 12.1]]],
  };
  const interior = (t) => +(t[1] - 2 * t[2]).toFixed(1);

  // ---------- factor de fricción (Darcy) ----------
  const ladoCole = (rr, Re, f) => (1 / (-2 * Math.log10(rr / 3.7 + 2.51 / (Re * Math.sqrt(f))))) ** 2;
  function colebrook(Re, rr) { // Newton en x = 1/√f
    let x = 1 / Math.sqrt(haaland(Re, rr));
    for (let i = 0; i < 50; i++) {
      const a = rr / 3.7 + 2.51 * x / Re, d = (x + 2 * Math.log10(a)) / (1 + 2 * 2.51 / (Re * a * Math.LN10));
      x -= d;
      if (Math.abs(d) < 1e-14 * x) break;
    }
    return 1 / (x * x);
  }
  const haaland = (Re, rr) => (-1.8 * Math.log10((rr / 3.7) ** 1.11 + 6.9 / Re)) ** -2;
  const swamee = (Re, rr) => 0.25 / Math.log10(rr / 3.7 + 5.74 / Re ** 0.9) ** 2;
  const rugoso = (rr) => (rr > 0 ? (-2 * Math.log10(rr / 3.7)) ** -2 : NaN);
  const METODOS = { colebrook: ['Colebrook-White', colebrook], haaland: ['Haaland', haaland], swamee: ['Swamee-Jain', swamee] };
  const friccion = (Re, rr, m = 'colebrook') => (Re < RE_LAM ? 64 / Re : METODOS[m][1](Re, rr));
  // Rugosidad relativa que da f a ese Re (para leer el diagrama)
  const rugDe = (Re, f) => 3.7 * (10 ** (-1 / (2 * Math.sqrt(f))) - 2.51 / (Re * Math.sqrt(f)));

  // ---------- estado con Q y D conocidos ----------
  function estado(c, Q, D) {
    const nu = c.mu / c.rho, A = Math.PI * D * D / 4, V = Q / A, Re = V * D / nu, rr = c.eps / D, f = friccion(Re, rr, c.metodo);
    const hv = V * V / (2 * G), hf = f * c.L / D * hv, hs = c.K * hv, h = hf + hs;
    return { Q, D, A, V, nu, Re, rr, f, hv, hf, hs, h, dpL: c.rho * G * h, dp: c.rho * G * (h + c.dz), P: c.rho * G * Q * h };
  }
  // Raíz de fn creciente en escala logarítmica
  function biseccion(fn, a, b) {
    let x = Math.log(a), y = Math.log(b);
    for (let i = 0; i < 200 && y - x > 1e-15; i++) { const m = (x + y) / 2; if (fn(Math.exp(m)) > 0) y = m; else x = m; }
    return Math.exp((x + y) / 2);
  }

  function resolver(d) {
    const c = { metodo: 'colebrook', dz: 0, acc: [], ...d };
    const pos = (v) => isFinite(v) && v > 0;
    if (!pos(c.rho) || !pos(c.mu)) return { err: 'La densidad y la viscosidad del fluido deben ser números mayores que cero.' };
    if (!pos(c.L)) return { err: 'La longitud de la tubería debe ser un número mayor que cero.' };
    if (!(c.eps >= 0) || !isFinite(c.eps)) return { err: 'La rugosidad debe ser un número igual o mayor que cero.' };
    if (!isFinite(c.dz)) return { err: 'El desnivel debe ser un número (0 si la tubería es horizontal).' };
    if (c.modo !== 'd' && !pos(c.D)) return { err: 'El diámetro interior debe ser un número mayor que cero.' };
    if (c.modo !== 'q' && !pos(c.Q) && !(c.modo === 'h' && pos(c.V))) return { err: 'El caudal debe ser un número mayor que cero.' };
    if (c.modo !== 'd' && c.eps >= c.D / 2) return { err: 'La rugosidad es demasiado grande para ese diámetro. Comprueba que está en milímetros.' };
    for (const a of c.acc) {
      if (!(a.n >= 0) || !isFinite(a.n) || a.n % 1) return { err: 'El número de accesorios debe ser entero: 0, 1, 2…' };
      if (!(a.k >= 0) || !isFinite(a.k)) return { err: 'El coeficiente K de cada accesorio debe ser un número igual o mayor que cero.' };
    }
    c.acc = c.acc.filter((a) => a.n > 0);
    c.K = c.acc.reduce((s, a) => s + a.n * a.k, 0);
    let hd = null;
    if (c.modo !== 'h') {
      if (c.dpDato !== undefined) {
        if (!isFinite(c.dpDato)) return { err: 'La caída de presión disponible debe ser un número.' };
        hd = c.dpDato / (c.rho * G) - c.dz;
        if (!(hd > 0)) return { err: `Con ${presion(c.dpDato)} de caída de presión y un desnivel de ${fmt(c.dz)} m no queda energía para vencer el rozamiento: el fluido no circula hacia el punto 2.` };
      } else {
        hd = c.hDato;
        if (!pos(hd)) return { err: 'La pérdida de carga disponible debe ser un número mayor que cero.' };
      }
    }
    let e, iter = null, salto = false;
    const nu = c.mu / c.rho;
    if (c.modo === 'h') {
      e = estado(c, pos(c.Q) ? c.Q : c.V * Math.PI * c.D ** 2 / 4, c.D);
    } else if (c.modo === 'q') {
      const A = Math.PI * c.D ** 2 / 4;
      const V = biseccion((v) => estado(c, v * A, c.D).h - hd, 1e-12, 1e6);
      e = estado(c, V * A, c.D);
      iter = iterar(c.eps > 0 ? rugoso(c.eps / c.D) : 0.02, (f) => { const v = Math.sqrt(2 * G * hd / (f * c.L / c.D + c.K)); const Re = v * c.D / nu; return { x: v, Re, rr: c.eps / c.D, f: friccion(Re, c.eps / c.D, c.metodo) }; });
    } else {
      const lim = Math.max(1e-7, c.eps * 2.01);
      if (estado(c, c.Q, lim).h < hd) return { err: 'Con esos datos sale un diámetro menor que la propia rugosidad. Revisa las unidades.' };
      const D = 1 / biseccion((i) => estado(c, c.Q, 1 / i).h - hd, 1e-4, 1 / lim);
      e = estado(c, c.Q, D);
      const dDe = (f) => { let D = 0.1; for (let i = 0; i < 300; i++) { const n = (8 * c.Q ** 2 / (Math.PI ** 2 * G * hd) * (f * c.L + c.K * D)) ** 0.2; if (Math.abs(n - D) < 1e-14 * n) { D = n; break; } D = n; } return D; };
      iter = iterar(0.02, (f) => { const D = dDe(f), Re = 4 * c.Q / (Math.PI * D * nu), rr = c.eps / D; return { x: D, Re, rr, f: friccion(Re, rr, c.metodo) }; });
    }
    if (hd !== null && Math.abs(e.h / hd - 1) > 1e-6) salto = true; // entre laminar y turbulento h da un salto
    if (iter && (salto || Math.abs(iter[iter.length - 1].x / (c.modo === 'q' ? e.V : e.D) - 1) > 1e-3)) iter = null;

    const reg = e.Re < RE_LAM ? 'lam' : e.Re < RE_TUR ? 'tra' : 'tur';
    const s = { ...e, c, modo: c.modo, reg, hd, iter, salto, K: c.K, avisos: [], Leq: c.K * e.D / e.f };
    s.comp = reg === 'lam' ? [['Laminar, 64/Re', 64 / e.Re]] : [
      ['Colebrook-White', colebrook(e.Re, e.rr)], ['Haaland', haaland(e.Re, e.rr)], ['Swamee-Jain', swamee(e.Re, e.rr)],
      ...(e.rr < 1e-6 && e.Re < 1e5 ? [['Blasius (tubo liso)', 0.316 / e.Re ** 0.25]] : []), ...(e.rr > 0 ? [['Rugoso total (Re → ∞)', rugoso(e.rr)]] : [])];
    if (c.modo === 'd' && TUBOS[c.serie]) {
      const t = TUBOS[c.serie][1].find((x) => interior(x) / 1000 >= e.D);
      if (t) { const di = interior(t); s.com = { serie: TUBOS[c.serie][0], n: t[0], di, e: estado(c, c.Q, di / 1000) }; }
      else s.avisos.push(`El diámetro necesario es mayor que el del tubo más grande de la serie «${TUBOS[c.serie][0]}» de esta calculadora.`);
    }
    avisar(s);
    pasos(s);
    return s;
  }
  function iterar(f0, fn) {
    const it = []; let f = f0;
    for (let i = 0; i < 40; i++) {
      const r = fn(f); it.push({ f0: f, ...r });
      if (Math.abs(r.f / f - 1) < 3e-5) break;
      f = r.f;
    }
    return it.length > 12 ? [...it.slice(0, 11), it[it.length - 1]] : it;
  }
  function avisar(s) {
    const c = s.c, a = s.avisos, gas = c.rho < 50;
    if (s.salto) a.push('El dato cae justo en el salto entre régimen laminar y turbulento: no hay una solución única. Se muestra el límite, Re = 2300.');
    else if (s.reg === 'tra') a.push('Re está entre 2300 y 4000 (transición): el flujo es inestable y f no está bien definido. Se usa la fórmula del régimen turbulento, que da más pérdida y queda del lado de la seguridad.');
    if (s.reg === 'lam' && s.K > 0) a.push('En régimen laminar los coeficientes K de las tablas son menos fiables, porque están medidos en régimen turbulento.');
    if (s.rr > 0.05) a.push('La rugosidad relativa pasa de 0,05, el límite del diagrama de Moody.');
    if (!gas && s.V > 3) a.push(`La velocidad (${fmt(s.V, 3)} m/s) es alta para un líquido: suele limitarse a unos 3 m/s para evitar ruido, erosión y golpe de ariete.`);
    if (gas && s.V > 100) a.push('A esa velocidad el gas ya no se puede tratar como incompresible (Mach mayor que 0,3).');
    else if (gas && s.dpL > 0.1 * 101325) a.push('La pérdida supera el 10 % de la presión atmosférica: si el gas está a una presión parecida, la densidad cambia por el tubo y el cálculo incompresible deja de valer.');
  }

  // ---------- resolución paso a paso ----------
  function pasos(s) {
    const c = s.c, P = [], u = (x) => X`\ \mathrm{${x}}`;
    let b;
    const S = (t) => { b = []; P.push({ t, b }); }, p = (t) => b.push({ p: t }), q = (t) => b.push({ eq: t });
    const m2 = u('m^2'), ms = u('m/s'), m = u('m'), q3 = u('m^3/s');
    const vel = () => { S('Velocidad media'); q(X`A = \frac{\pi D^2}{4} = \frac{\pi \cdot ${T(s.D)}^2}{4} = ${T(s.A)}${m2}`); if (c.Q > 0) q(X`V = \frac{Q}{A} = \frac{${T(s.Q)}}{${T(s.A)}} = ${T(s.V)}${ms}`); else q(X`V = ${T(s.V)}${ms} \quad\Rightarrow\quad Q = V A = ${T(s.V)} \cdot ${T(s.A)} = ${T(s.Q)}${q3}`); };
    const reynolds = () => {
      S('Número de Reynolds');
      q(X`Re = \frac{V D}{\nu} = \frac{${T(s.V)} \cdot ${T(s.D)}}{${T(s.nu)}} = ${T(s.Re)}`);
      p(s.reg === 'lam' ? '$Re < 2300$: régimen laminar. La rugosidad no influye.' : s.reg === 'tra' ? '$2300 < Re < 4000$: zona de transición. Se toma $f$ como en régimen turbulento, del lado de la seguridad.' : '$Re > 4000$: régimen turbulento. Hace falta la rugosidad relativa.');
      if (s.reg !== 'lam') q(X`\frac{\varepsilon}{D} = \frac{${T(c.eps * 1000)}}{${T(s.D * 1000)}} = ${T(s.rr)}`);
    };
    const factor = () => {
      S('Factor de fricción');
      if (s.reg === 'lam') { q(X`f = \frac{64}{Re} = \frac{64}{${T(s.Re)}} = ${T(s.f)}`); return; }
      if (c.metodo === 'haaland') { q(X`\frac{1}{\sqrt{f}} = -1{,}8\log_{10}\left[\left(\frac{\varepsilon/D}{3{,}7}\right)^{1{,}11} + \frac{6{,}9}{Re}\right] = -1{,}8\log_{10}\left[\left(\frac{${T(s.rr)}}{3{,}7}\right)^{1{,}11} + \frac{6{,}9}{${T(s.Re)}}\right] = ${T(1 / Math.sqrt(s.f))}`); q(`f = ${T(s.f)}`); return; }
      if (c.metodo === 'swamee') { q(X`f = \frac{0{,}25}{\left[\log_{10}\left(\frac{\varepsilon/D}{3{,}7} + \frac{5{,}74}{Re^{0{,}9}}\right)\right]^2} = \frac{0{,}25}{\left[\log_{10}\left(\frac{${T(s.rr)}}{3{,}7} + \frac{5{,}74}{(${T(s.Re)})^{0{,}9}}\right)\right]^2} = ${T(s.f)}`); return; }
      p('Se usa la ecuación de Colebrook-White. Como $f$ aparece en los dos lados, se resuelve iterando:');
      q(X`\frac{1}{\sqrt{f}} = -2\log_{10}\left(\frac{\varepsilon/D}{3{,}7} + \frac{2{,}51}{Re\sqrt{f}}\right)`);
      const fr = s.rr > 0 ? rugoso(s.rr) : 0.02, F = [fr];
      for (let i = 0; i < 12; i++) { const n = ladoCole(s.rr, s.Re, F[i]); F.push(n); if (T(n) === T(F[i])) break; }
      if (s.rr > 0) { p('Primer valor: el de tubo totalmente rugoso, sin el término de $Re$.'); q(X`f_0 = \left[-2\log_{10}\left(\frac{${T(s.rr)}}{3{,}7}\right)\right]^{-2} = ${T(fr)}`); }
      else { p('El tubo es liso, así que se empieza con un valor habitual.'); q('f_0 = 0{,}02'); }
      q(X`\frac{1}{\sqrt{f_1}} = -2\log_{10}\left(\frac{${T(s.rr)}}{3{,}7} + \frac{2{,}51}{${T(s.Re)}\sqrt{${T(fr)}}}\right) = ${T(1 / Math.sqrt(F[1]))} \quad\Rightarrow\quad f_1 = ${T(F[1])}`);
      if (F.length > 2) q(F.slice(2).map((f, i) => `f_{${i + 2}} = ${T(f)}`).join(X`,\quad `));
      p(`El valor ya no cambia: $f = ${T(s.f)}$. Es el mismo que se lee en el diagrama de Moody.`);
    };
    const perdidas = (comprobar) => {
      S(comprobar ? 'Comprobación de la pérdida de carga' : 'Pérdida lineal (Darcy-Weisbach)');
      q(X`h_f = f\,\frac{L}{D}\,\frac{V^2}{2g} = ${T(s.f)} \cdot \frac{${T(c.L)}}{${T(s.D)}} \cdot \frac{${T(s.V)}^2}{2 \cdot 9{,}81} = ${T(s.hf)}${m}`);
      if (!comprobar) S('Pérdidas singulares (accesorios)');
      if (s.K > 0) {
        q(X`\sum K = ${c.acc.map((a) => (a.n === 1 ? T(a.k) : a.n + X` \cdot ` + T(a.k))).join(' + ')}${c.acc.length > 1 || c.acc[0].n > 1 ? ' = ' + T(s.K) : ''}`);
        q(X`h_s = \sum K\,\frac{V^2}{2g} = ${T(s.K)} \cdot \frac{${T(s.V)}^2}{2 \cdot 9{,}81} = ${T(s.hs)}${m}`);
        if (!comprobar) { p('Equivale a alargar el tubo recto una longitud:'); q(X`L_{eq} = \frac{\sum K\, D}{f} = \frac{${T(s.K)} \cdot ${T(s.D)}}{${T(s.f)}} = ${T(s.Leq)}${m}`); }
      } else if (!comprobar) p('No hay accesorios: $h_s = 0$.');
      if (!comprobar) S('Pérdida de carga total');
      q(X`h_L = h_f + h_s = ${T(s.hf)} + ${T(s.hs)} = ${T(s.h)}${m}`);
      if (comprobar && !s.salto) p('Coincide con la pérdida disponible.');
    };
    const presiones = () => {
      S('Caída de presión y potencia');
      q(X`\Delta p_L = \rho g h_L = ${T(c.rho)} \cdot 9{,}81 \cdot ${T(s.h)} = ${TPa(s.dpL)}`);
      if (c.dz) {
        p('Con el tubo del mismo diámetro en los dos extremos, $V_1 = V_2$ y la ecuación de la energía entre 1 y 2 queda:');
        q(X`p_1 - p_2 = \rho g\,(h_L + z_2 - z_1) = ${T(c.rho)} \cdot 9{,}81 \cdot (${T(s.h)} ${c.dz < 0 ? '-' : '+'} ${T(Math.abs(c.dz))}) = ${TPa(s.dp)}`);
      }
      const [w, un] = pot(s.P);
      p('Potencia que se pierde por rozamiento:');
      q(X`P = \rho g Q h_L = ${T(c.rho)} \cdot 9{,}81 \cdot ${T(s.Q)} \cdot ${T(s.h)} = ${T(w)}${u(un)}`);
    };

    S('Datos en unidades del SI');
    q(X`\rho = ${T(c.rho)}${u('kg/m^3')}, \qquad \mu = ${T(c.mu)}${u('Pa\\cdot s')}, \qquad \nu = \frac{\mu}{\rho} = ${T(s.nu)}${u('m^2/s')}`);
    q([c.modo !== 'd' && `D = ${T(c.D)}${m}`, `L = ${T(c.L)}${m}`, X`\varepsilon = ${T(c.eps * 1000)}${u('mm')}`, c.modo !== 'q' && c.Q > 0 && `Q = ${T(c.Q)}${q3}`, c.dz && `z_2 - z_1 = ${T(c.dz)}${m}`].filter(Boolean).join(X`, \qquad `));
    if (c.modo === 'h') { vel(); reynolds(); factor(); perdidas(); presiones(); s.pasos = P; return; }

    S('Pérdida de carga disponible');
    if (c.dpDato !== undefined) {
      p('De la ecuación de la energía entre 1 y 2, con $V_1 = V_2$:');
      q(X`h_L = \frac{p_1 - p_2}{\rho g} - (z_2 - z_1) = \frac{${T(c.dpDato, 5)}}{${T(c.rho)} \cdot 9{,}81} - ${Tp(c.dz)} = ${T(s.hd)}${m}`);
    } else q(`h_L = ${T(s.hd)}${m}`);
    const kk = s.K > 0;
    if (kk) q(X`\sum K = ${c.acc.map((a) => (a.n === 1 ? T(a.k) : a.n + X` \cdot ` + T(a.k))).join(' + ')} = ${T(s.K)}`);
    if (c.modo === 'q') {
      S('Velocidad en función de f');
      q(X`h_L = \left(f\,\frac{L}{D}${kk ? X` + \sum K` : ''}\right)\frac{V^2}{2g} \quad\Rightarrow\quad V = \sqrt{\frac{2 g h_L}{f\,\frac{L}{D}${kk ? X` + \sum K` : ''}}}`);
      q(X`V = \sqrt{\frac{2 \cdot 9{,}81 \cdot ${T(s.hd)}}{${T(c.L / c.D)}\,f${kk ? ' + ' + T(s.K) : ''}}}`);
    } else {
      S('Diámetro en función de f');
      p('Se sustituye $V = 4Q/(\\pi D^2)$ en la pérdida de carga y se despeja $D$:');
      q(X`h_L = \left(f\,\frac{L}{D}${kk ? X` + \sum K` : ''}\right)\frac{8 Q^2}{\pi^2 g D^4} \quad\Rightarrow\quad D = \left[\frac{8 Q^2}{\pi^2 g h_L}\left(f L${kk ? X` + \sum K\, D` : ''}\right)\right]^{1/5}`);
      if (kk) p('Con accesorios $D$ aparece también a la derecha: se calcula repitiendo la cuenta con el último $D$ hasta que no cambia.');
      q(X`Re = \frac{4Q}{\pi D \nu} = \frac{4 \cdot ${T(c.Q)}}{\pi \cdot ${T(s.nu)} \cdot D}`);
    }
    S('Iteración');
    if (s.iter) {
      const lam = s.iter.some((i) => i.Re < RE_LAM), d3 = c.modo === 'd';
      p(`$f$ depende de $Re$, y $Re$ depende de ${d3 ? '$D$' : '$V$'}, que no se conoce. Se supone $f$, se calcula ${d3 ? '$D$' : '$V$'} y $Re$, y se saca un $f$ nuevo con ${METODOS[c.metodo][0]}${lam ? ' (o $64/Re$ si $Re < 2300$)' : ''}. Se repite hasta que coinciden${!d3 && c.eps > 0 ? '. El primer $f$ es el de tubo totalmente rugoso' : ''}.`);
      q(X`\begin{array}{c|cccc} i & f & ${d3 ? X`D\ (\mathrm{mm})` : X`V\ (\mathrm{m/s})`} & Re & f_{\text{nuevo}} \\ \hline ${s.iter.map((r, i) => `${i === s.iter.length - 1 && s.iter.length === 12 ? X`\cdots` : i + 1} & ${T(r.f0)} & ${T(d3 ? r.x * 1000 : r.x)} & ${T(r.Re)} & ${T(r.f)}`).join(X` \\ `)} \end{array}`);
    } else p('Iterando con $f$ no se llega a un valor estable, así que se resuelve por bisección: se prueban valores hasta que la pérdida calculada iguala a la disponible.');
    S('Resultado');
    if (c.modo === 'q') { q(X`V = ${T(s.V)}${ms}, \qquad Re = ${T(s.Re)}, \qquad f = ${T(s.f)}`); q(X`Q = V\,\frac{\pi D^2}{4} = ${T(s.V)} \cdot \frac{\pi \cdot ${T(s.D)}^2}{4} = ${T(s.Q)}${q3} = ${T(s.Q * 1000)}${u('L/s')}`); }
    else {
      q(X`D = ${T(s.D)}${m} = ${T(s.D * 1000)}${u('mm')}, \qquad Re = ${T(s.Re)}, \qquad f = ${T(s.f)}`);
      q(X`V = \frac{4Q}{\pi D^2} = \frac{4 \cdot ${T(s.Q)}}{\pi \cdot ${T(s.D)}^2} = ${T(s.V)}${ms}`);
    }
    perdidas(true);
    if (s.com) {
      const t = s.com;
      S('Tubo comercial');
      p(`El tubo tiene que ser igual o mayor que el calculado. En la serie «${t.serie}» el siguiente es ${t.n}, con ${fmt(t.di)} mm de diámetro interior:`);
      q(X`V = ${T(t.e.V)}${ms}, \qquad Re = ${T(t.e.Re)}, \qquad f = ${T(t.e.f)}, \qquad h_L = ${T(t.e.h)}${m} \le ${T(s.hd)}${m}`);
    }
    presiones();
    s.pasos = P;
  }

  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb,textcomp}', '\\begin{document}', ''];
    const txt = (t) => t.replace(/×/g, '$\\times$').replace(/(^|[^\\])%/g, '$1\\%');
    for (const s of sol.pasos) {
      out.push('\\section*{' + s.t + '}');
      for (const b of s.b) out.push(b.p ? b.p.split('$').map((t, i) => (i % 2 ? t : txt(t))).join('$') + '\n' : '\\[ ' + b.eq + ' \\]\n');
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Hidraulica = { resolver, estado, colebrook, haaland, swamee, rugoso, friccion, rugDe, agua, aire, latex, fmt, presion, pot, interior, FLUIDOS, MATERIALES, ACCESORIOS, TUBOS, METODOS, G, RE_LAM, RE_TUR };
})(typeof window !== 'undefined' ? window : globalThis);
