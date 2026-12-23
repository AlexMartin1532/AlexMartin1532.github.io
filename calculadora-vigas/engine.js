// Motor de cálculo de vigas isostáticas e hiperestáticas, también continuas y con rótulas. Sin DOM.
// Cargas: P puntual, q uniforme, t trapezoidal (q1 en a, q2 en b) y M momento.
// Convenios: P y q positivas hacia abajo; momentos aplicados positivos antihorarios;
// flector positivo = tracción en la fibra inferior; cortante = fuerzas a la izquierda (arriba +).
(function (root) {
  const EPS = 1e-9;

  // d decimales; si al redondear se perdería precisión (valores pequeños), 3 cifras significativas
  function fmt(v, d = 2) {
    if (Math.abs(v) < 1e-9) v = 0;
    let s = v.toFixed(d);
    if (v && Math.abs(+s - v) > 0.005 * Math.abs(v)) s = v.toFixed(Math.min(12, Math.max(d, 2 - Math.floor(Math.log10(Math.abs(v))))));
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
    return s.replace('.', ',');
  }
  // Números y signos en LaTeX (coma decimal como {,})
  const t = (v, d = 2) => fmt(v, d).replace(',', '{,}');
  const sg = (v, d) => (v < 0 ? '- ' + t(-v, d) : '+ ' + t(v, d));
  // Cifras significativas, sin ceros finales (coeficientes de las integrales)
  function tsig(v, n = 5) {
    if (Math.abs(v) < 1e-9) return '0';
    const dec = Math.min(10, Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)))));
    let s = v.toFixed(dec);
    if (s.includes('.')) s = s.replace(/\.?0+$/, '');
    return s.replace('.', '{,}');
  }
  // Suma de términos [coeficiente, símbolo] en LaTeX
  function suma(terminos) {
    const tz = terminos.filter(([c]) => Math.abs(c) >= 1e-9);
    return tz.map(([c, x], i) => {
      const a = tsig(Math.abs(c)), k = x && a === '1' ? x : a + (x ? '\\,' + x : '');
      return (c < 0 ? (i ? '- ' : '-') : i ? '+ ' : '') + k;
    }).join(' ') || '0';
  }
  const kN = '\\,\\text{kN}', kNm = '\\,\\text{kN}\\cdot\\text{m}', m_ = '\\,\\text{m}';

  function validar(v) {
    const errores = [];
    const num = (n) => typeof n === 'number' && isFinite(n);
    if (!['biapoyada', 'voladizo', 'empapoyada', 'biempotrada', 'general'].includes(v.tipo)) errores.push('Tipo de viga no válido.');
    if (!num(v.L) || v.L <= 0) {
      errores.push('La longitud L debe ser un número mayor que 0.');
      return errores;
    }
    if (v.tipo === 'biapoyada') {
      const xA = v.xA ?? 0, xB = v.xB ?? v.L;
      if (!num(xA) || !num(xB)) errores.push('Falta la posición de algún apoyo.');
      else if (xA < 0 || xB > v.L || xA >= xB) errores.push(`Los apoyos deben cumplir 0 ≤ x<sub>A</sub> < x<sub>B</sub> ≤ L (${fmt(v.L)} m).`);
    }
    if (v.tipo === 'empapoyada') {
      const xE = v.lado === 'der' ? v.L : 0, xB = v.xB ?? (v.lado === 'der' ? 0 : v.L);
      if (!num(xB) || xB < 0 || xB > v.L) errores.push(`El apoyo móvil B debe estar entre 0 y L (${fmt(v.L)} m).`);
      else if (Math.abs(xB - xE) < 1e-9 * v.L) errores.push('El apoyo móvil B no puede coincidir con el empotramiento.');
    }
    if (v.tipo === 'general') {
      const ap = v.apoyos || [], ro = v.rotulas || [], eps = 1e-6 * v.L;
      if (!ap.length) errores.push('Añade al menos un apoyo.');
      ap.forEach((a, i) => {
        if (!['fijo', 'movil', 'empotr'].includes(a.t)) errores.push(`Apoyo ${i + 1}: tipo no válido.`);
        else if (!num(a.x) || a.x < 0 || a.x > v.L) errores.push(`Apoyo ${i + 1}: la posición x debe estar entre 0 y L (${fmt(v.L)} m).`);
        else if (a.t === 'empotr' && a.x > eps && a.x < v.L - eps) errores.push(`Apoyo ${i + 1}: un empotramiento solo puede ir en un extremo de la viga (x = 0 o x = L).`);
        else if (ap.some((o, j) => j < i && Math.abs(o.x - a.x) < eps)) errores.push(`Apoyo ${i + 1}: ya hay otro apoyo en ese punto.`);
      });
      ro.forEach((x, i) => {
        if (!num(x) || x <= eps || x >= v.L - eps) errores.push(`Rótula ${i + 1}: debe estar entre los extremos de la viga, sin incluirlos.`);
        else if (ro.some((o, j) => j < i && Math.abs(o - x) < eps)) errores.push(`Rótula ${i + 1}: ya hay otra rótula en ese punto.`);
        else if ((v.cargas || []).some((c) => c.tipo === 'M' && Math.abs(c.x - x) < eps)) errores.push(`Rótula ${i + 1}: hay un momento aplicado justo en la rótula. Ponlo un poco a la izquierda o a la derecha para indicar sobre qué lado actúa.`);
      });
      if (!errores.length && !ap.some((a) => a.t !== 'movil') && (v.cargas || []).some((c) => c.tipo === 'P' && c.P && num(c.ang) && Math.abs(c.ang - 90) > 1e-9)) errores.push('Hay cargas inclinadas y todos los apoyos son móviles: nada sujeta la viga en horizontal. Pon un apoyo fijo.');
    }
    if (v.fy !== undefined && (!num(v.fy) || v.fy <= 0)) errores.push('El límite elástico f<sub>y</sub> debe ser un número mayor que 0.');
    if (v.gM !== undefined && (!num(v.gM) || v.gM < 1)) errores.push('El coeficiente parcial γ<sub>M</sub> debe ser un número mayor o igual que 1.');
    (v.cargas || []).forEach((c, i) => {
      const n = `Carga ${i + 1}`;
      if (c.tipo === 'P' || c.tipo === 'M') {
        const val = c.tipo === 'P' ? c.P : c.M;
        if (!num(val) || !num(c.x)) errores.push(`${n}: falta un valor o no es un número.`);
        else if (c.x < 0 || c.x > v.L) errores.push(`${n}: la posición x debe estar entre 0 y L (${fmt(v.L)} m).`);
        else if (c.tipo === 'P' && c.ang !== undefined && (!num(c.ang) || c.ang < 0 || c.ang > 180)) errores.push(`${n}: el ángulo debe estar entre 0° y 180°.`);
      } else if (c.tipo === 'q' || c.tipo === 't') {
        if (!(c.tipo === 'q' ? num(c.q) : num(c.q1) && num(c.q2)) || !num(c.a) || !num(c.b)) errores.push(`${n}: falta un valor o no es un número.`);
        else if (c.a < 0 || c.b > v.L || c.a >= c.b) errores.push(`${n}: el tramo debe cumplir 0 ≤ inicio < fin ≤ L (${fmt(v.L)} m).`);
      } else errores.push(`${n}: tipo de carga no válido.`);
    });
    return errores;
  }

  // Carga repartida c a la izquierda de x: fuerza total y momento respecto a x
  const qV = (c, x) => { const u = Math.min(x, c.b) - c.a; return x > c.a ? c.q1 * u + (c.k * u * u) / 2 : 0; };
  const qM = (c, x) => {
    if (x <= c.a) return 0;
    const u = Math.min(x, c.b) - c.a, s = x - c.a;
    return c.q1 * (u * s - (u * u) / 2) + c.k * ((u * u * s) / 2 - u ** 3 / 3);
  };
  // Raíces de c0 + c1·x + c2·x² dentro de (a, b)
  function raices([c0, c1, c2 = 0], a, b) {
    let r = [];
    if (Math.abs(c2) > 1e-12) {
      const d = c1 * c1 - 4 * c2 * c0;
      if (d > 0) { const q = -(c1 + (c1 < 0 ? -1 : 1) * Math.sqrt(d)) / 2; r = [q / c2, ...(q ? [c0 / q] : [])]; }
    } else if (Math.abs(c1) > 1e-12) r = [-c0 / c1];
    return r.filter((x) => x > a + 1e-9 && x < b - 1e-9).sort((u, v) => u - v);
  }
  const int1 = (c) => [0, ...c.map((v, k) => v / (k + 1))]; // primitiva de un polinomio
  const pol = (c, x) => c.reduceRight((s, v) => s * x + v, 0);

  // Eliminación de Gauss con pivotaje parcial; null si algún pivote no llega a tol (sistema singular)
  function gauss(A, b, tol = 0) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < tol) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  function resolver(viga) {
    const errores = validar(viga);
    if (errores.length) return { ok: false, errores };
    const { tipo, L } = viga;
    const lado = viga.lado === 'der' ? 'der' : 'izq';
    let hiper = tipo === 'empapoyada' || tipo === 'biempotrada', grado = tipo === 'empapoyada' ? 1 : tipo === 'biempotrada' ? 2 : 0;
    const xA = tipo === 'general' ? Math.min(...viga.apoyos.map((a) => a.x)) : tipo === 'biapoyada' ? (viga.xA ?? 0) : tipo === 'biempotrada' ? 0 : lado === 'izq' ? 0 : L;
    const xB = tipo === 'biapoyada' ? (viga.xB ?? L) : tipo === 'biempotrada' ? L : tipo === 'empapoyada' ? (viga.xB ?? (lado === 'der' ? 0 : L)) : null;
    // Apoyos: fijo (articulación), movil (rodillo) o empotr (empotramiento)
    const general = tipo === 'general', LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const rotulas = general ? (viga.rotulas || []).slice().sort((a, b) => a - b) : [];
    const apoyos = general ? viga.apoyos.slice().sort((a, b) => a.x - b.x).map((a, i) => ({ n: LETRAS[i] || 'Z' + i, x: a.x, t: a.t }))
      : tipo === 'biapoyada' ? [{ n: 'A', x: xA, t: 'fijo' }, { n: 'B', x: xB, t: 'movil' }]
      : tipo === 'voladizo' ? [{ n: 'A', x: xA, t: 'empotr' }]
      : tipo === 'empapoyada' ? [{ n: 'A', x: xA, t: 'empotr' }, { n: 'B', x: xB, t: 'movil' }]
      : [{ n: 'A', x: 0, t: 'empotr' }, { n: 'B', x: L, t: 'empotr' }];
    const cargas = viga.cargas || [];
    const rad = Math.PI / 180;
    const P = cargas.filter((c) => c.tipo === 'P').map((c) => {
      const ang = c.ang ?? 90;
      const s = Math.abs(ang - 90) < 1e-12 ? 1 : Math.sin(ang * rad);
      const co = Math.abs(ang - 90) < 1e-12 ? 0 : Math.cos(ang * rad);
      return { ...c, ang, Pv: c.P * s, Ph: c.P * co };
    });
    const Q = cargas.filter((c) => c.tipo === 'q' || c.tipo === 't').map((c) => {
      const q1 = c.tipo === 'q' ? c.q : c.q1, q2 = c.tipo === 'q' ? c.q : c.q2, l = c.b - c.a;
      // Resultantes: un rectángulo, un triángulo o los dos (trapecio)
      const res = [];
      if (Math.abs(q1 - q2) < 1e-12) res.push({ R: q1 * l, xc: (c.a + c.b) / 2, f: 'rect', q: q1 });
      else if (!q2) res.push({ R: (q1 * l) / 2, xc: c.a + l / 3, f: 'tri1', q: q1 });
      else {
        if (q1) res.push({ R: q1 * l, xc: (c.a + c.b) / 2, f: 'rect', q: q1 });
        res.push({ R: ((q2 - q1) * l) / 2, xc: c.a + (2 * l) / 3, f: 'tri2', q: q2 - q1 });
      }
      return { a: c.a, b: c.b, l, q1, q2, k: (q2 - q1) / l, res };
    });
    const QR = Q.flatMap((c) => c.res);
    const Ms = cargas.filter((c) => c.tipo === 'M');
    const pasos = [];

    // 1. Descomposición y resultantes
    pasos.push('<h4>1. Cargas inclinadas y repartidas</h4>');
    const incl = P.filter((c) => Math.abs(c.ang - 90) > 1e-12);
    incl.forEach((c) => {
      pasos.push(`Carga de $${t(c.P)}${kN}$ a $${t(c.ang, 1)}^\\circ$ en $x = ${t(c.x)}${m_}$:`);
      pasos.push(`$$P_y = P\\operatorname{sen}\\theta = ${t(c.P)}\\cdot\\operatorname{sen}${t(c.ang, 1)}^\\circ = \\mathbf{${t(c.Pv)}}${kN} \\qquad P_x = P\\cos\\theta = ${t(c.P)}\\cdot\\cos${t(c.ang, 1)}^\\circ = \\mathbf{${t(c.Ph)}}${kN}$$`);
    });
    Q.forEach((c) => {
      const uni = c.q1 === c.q2, tri = !uni && (!c.q1 || !c.q2), tramo = `entre $x = ${t(c.a)}$ y $x = ${t(c.b)}${m_}$`;
      pasos.push(uni ? `Carga repartida de $${t(c.q1)}\\,\\text{kN/m}$ ${tramo}:`
        : `Carga ${tri ? 'triangular' : 'trapezoidal'} de $${t(c.q1)}$ a $${t(c.q2)}\\,\\text{kN/m}$ ${tramo}${tri ? '. Su resultante es el área del triángulo y pasa por su centro de gravedad, a un tercio de la base desde el lado mayor:' : '. Se divide en un rectángulo de valor $q_1$ y un triángulo de valor $q_2 - q_1$:'}`);
      c.res.forEach((r, i) => {
        const nom = c.res.length > 1 ? `R_${i + 1}` : 'R';
        pasos.push(r.f === 'rect' ? `$$${nom} = q${uni ? '' : '_1'}\\,(b - a) = ${t(r.q)}\\cdot ${t(c.l)} = \\mathbf{${t(r.R)}}${kN} \\quad\\text{aplicada en } x = \\tfrac{a+b}{2} = ${t(r.xc)}${m_}$$`
          : `$$${nom} = \\tfrac{1}{2}\\,${r.f === 'tri1' ? 'q_1' : tri ? 'q_2' : '(q_2 - q_1)'}\\,(b - a) = \\tfrac{1}{2}\\cdot ${r.q < 0 ? `(${t(r.q)})` : t(r.q)}\\cdot ${t(c.l)} = \\mathbf{${t(r.R)}}${kN} \\quad\\text{aplicada en } x = a + \\tfrac{${r.f === 'tri1' ? 1 : 2}}{3}(b - a) = ${t(r.xc)}${m_}$$`);
      });
    });
    if (!incl.length && !Q.length) pasos.push('No hay cargas inclinadas ni repartidas: todas las cargas son verticales y puntuales.');

    // 2. Reacciones
    const sumF = P.reduce((s, c) => s + c.Pv, 0) + QR.reduce((s, c) => s + c.R, 0);
    const sumMom = P.reduce((s, c) => s + c.Pv * (c.x - xA), 0) + QR.reduce((s, c) => s + c.R * (c.xc - xA), 0) - Ms.reduce((s, c) => s + c.M, 0);
    const sumH = P.reduce((s, c) => s + c.Ph, 0);
    const H = Math.abs(sumH) < 1e-12 ? 0 : -sumH;
    let RA, RB = 0, MA = 0;
    const brazo = (d) => (d < 0 ? `(${t(d)})` : t(d));
    const terminos = [
      ...P.map((c) => `${t(c.Pv)}\\cdot ${brazo(c.x - xA)}`),
      ...QR.map((c) => `${t(c.R)}\\cdot ${brazo(c.xc - xA)}`),
    ];
    const termM = Ms.map((c) => ` ${c.M >= 0 ? '+' : '-'} ${t(Math.abs(c.M))}`).join('');
    const listaF = [...P.map((c) => t(c.Pv)), ...QR.map((c) => t(c.R))].join(' + ') || '0';

    let MB = 0, HB = 0, Hr = H, saltos = [], th0 = null, y0 = null;
    let reacG = null; // reacciones de la viga continua o con rótulas
    if (tipo === 'biapoyada') {
      pasos.push('<h4>2. Reacciones (equilibrio)</h4>');
      const d = xB - xA;
      RB = sumMom / d;
      RA = sumF - RB;
      pasos.push(`Apoyo fijo A en $x = ${t(xA)}${m_}$, apoyo móvil B en $x = ${t(xB)}${m_}$. Momentos respecto a A, antihorario positivo:`);
      pasos.push(`$$\\sum M_A = 0:\\quad R_B\\cdot ${t(d)} - \\left(${terminos.join(' + ') || '0'}\\right)${termM} = 0 \\;\\Rightarrow\\; R_B = \\frac{${t(sumMom, 3)}}{${t(d)}} = \\mathbf{${t(RB)}}${kN}$$`);
      pasos.push(`$$\\sum F_y = 0:\\quad R_A + R_B = ${listaF} = ${t(sumF)} \\;\\Rightarrow\\; R_A = ${t(sumF)} - ${brazo(RB)} = \\mathbf{${t(RA)}}${kN}$$`);
    } else if (tipo === 'voladizo') {
      pasos.push('<h4>2. Reacciones (equilibrio)</h4>');
      RA = sumF;
      MA = sumMom;
      pasos.push(`Empotramiento A en el extremo ${lado === 'izq' ? 'izquierdo' : 'derecho'} ($x = ${t(xA)}${m_}$). Momentos respecto a A, antihorario positivo:`);
      pasos.push(`$$\\sum F_y = 0:\\quad R_A = ${listaF} = \\mathbf{${t(RA)}}${kN}$$`);
      pasos.push(`$$\\sum M_A = 0:\\quad M_A - \\left(${terminos.join(' + ') || '0'}\\right)${termM} = 0 \\;\\Rightarrow\\; M_A = \\mathbf{${t(MA)}}${kNm} \\;\\text{(${MA >= 0 ? 'antihorario' : 'horario'})}$$`);
    } else if (general) {
      const h = resolverHiper();
      if (!h) {
        const nR = apoyos.reduce((s, a) => s + (a.t === 'empotr' ? 2 : 1), 0);
        return { ok: false, errores: [nR < 2 + rotulas.length ? `La viga es un mecanismo: tiene ${nR} ${nR === 1 ? 'reacción' : 'reacciones'} (verticales y de momento) y hacen falta al menos ${2 + rotulas.length}${rotulas.length ? ', dos más una por cada rótula' : ''}. Añade apoyos o quita rótulas.` : 'La viga es un mecanismo: tiene apoyos suficientes, pero alguna parte puede girar o moverse. Cambia de sitio una rótula o un apoyo.'] };
      }
      reacG = apoyos.map((a) => ({ ...a, R: h.R['R' + a.n], M: h.R['M' + a.n] || 0, H: 0 }));
      RA = reacG[0].R; MA = reacG[0].M;
    } else {
      const h = resolverHiper();
      RA = h.R.RA; MA = h.R.MA || 0; RB = h.R.RB; MB = h.R.MB || 0;
    }
    if (sumH || (general && P.some((c) => Math.abs(c.Ph) > 1e-12))) {
      if (general) horizontales();
      else if (tipo === 'biempotrada') {
        // Axil hiperestático: alargamiento total nulo, ∫N dx = 0 con EA constante
        Hr = -P.reduce((s, c) => s + c.Ph * (L - c.x), 0) / L;
        if (Math.abs(Hr) < 1e-12) Hr = 0;
        HB = -sumH - Hr;
        if (Math.abs(HB) < 1e-12) HB = 0;
        pasos.push('En dirección horizontal hay dos incógnitas (H<sub>A</sub>, H<sub>B</sub>) y una ecuación. Como los dos empotramientos impiden que la viga se alargue, con EA constante el alargamiento total es nulo: $\\int_0^L N\\,dx = 0$.');
        pasos.push(`$$\\int_0^L N\\,dx = -H_A L - \\sum P_{x,i}\\,(L - x_i) = 0 \\;\\Rightarrow\\; H_A = \\mathbf{${t(Hr)}}${kN} \\qquad \\sum F_x = 0 \\;\\Rightarrow\\; H_B = \\mathbf{${t(HB)}}${kN}$$`);
      } else pasos.push(`$$\\sum F_x = 0:\\quad H_A ${sg(sumH)} = 0 \\;\\Rightarrow\\; H_A = \\mathbf{${t(H)}}${kN} \\;\\text{(${H >= 0 ? 'hacia la derecha' : 'hacia la izquierda'})}$$`);
    }
    if (general ? reacG.some((a) => a.R < -EPS) : RA < -EPS || RB < -EPS) pasos.push('Una reacción vertical negativa significa que actúa hacia abajo.');

    // Reacciones horizontales de la viga continua: una por apoyo fijo o empotramiento
    function horizontales() {
      const F = reacG.filter((a) => a.t !== 'movil');
      const Ph = (a, b) => P.filter((c) => c.x > a - 1e-12 && c.x < b);
      if (F.length === 1) {
        F[0].H = -sumH;
        pasos.push(`$$\\sum F_x = 0:\\quad H_${F[0].n} ${sg(sumH)} = 0 \\;\\Rightarrow\\; H_${F[0].n} = \\mathbf{${t(-sumH)}}${kN}$$`);
        return;
      }
      // Entre dos apoyos fijos seguidos el alargamiento es nulo: ∫N dx = 0 con EA constante
      const izqN = -P.filter((c) => c.x < F[0].x).reduce((s, c) => s + c.Ph, 0);
      let Nant = izqN;
      const ecs = [];
      F.forEach((a, i) => {
        const b = F[i + 1];
        const Nd = b ? Ph(a.x, b.x).reduce((s, c) => s + c.Ph * (b.x - c.x), 0) / (b.x - a.x) : Ph(a.x, Infinity).reduce((s, c) => s + c.Ph, 0);
        a.H = Nant - Nd; // N salta −H al pasar por el apoyo
        if (Math.abs(a.H) < 1e-12) a.H = 0;
        Nant = b ? Nd - Ph(a.x, b.x).reduce((s, c) => s + c.Ph, 0) : 0;
        if (b) ecs.push(`N_{${a.n}^+} &= \\frac{\\sum P_{x,i}\\,(x_${b.n} - x_i)}{x_${b.n} - x_${a.n}} = ${t(Nd)}${kN}`);
      });
      pasos.push(`En horizontal hay ${F.length} reacciones y una ecuación. Entre dos apoyos fijos seguidos la viga no puede alargarse, así que con EA constante $\\int N\\,dx = 0$ en ese tramo. De ahí sale el axil justo a la derecha del primero de los dos:`);
      pasos.push(`$$\\begin{aligned}${ecs.join('\\\\ ')}\\end{aligned}$$`);
      pasos.push(`Cada reacción es la diferencia de axiles a los dos lados del apoyo: $${F.map((a) => `H_${a.n} = \\mathbf{${t(a.H)}}${kN}`).join(',\\; ')}$.`);
    }

    // Viga hiperestática: equilibrio + compatibilidad (método de la doble integración).
    // También resuelve la viga continua o con rótulas, isostática o no; null si es un mecanismo.
    function resolverHiper() {
      const xs0 = [0, L, ...apoyos.map((a) => a.x), ...rotulas, ...P.map((c) => c.x), ...Ms.map((c) => c.x), ...Q.flatMap((c) => [c.a, c.b])];
      const cortes = [...new Set(xs0.map((x) => +x.toFixed(9)))].sort((a, b) => a - b);
      // Flector de las cargas solas (corte por la izquierda)
      const M0 = (x) => {
        let m = 0;
        P.forEach((c) => { if (c.x < x) m -= c.Pv * (x - c.x); });
        Q.forEach((c) => { m -= qM(c, x); });
        Ms.forEach((c) => { if (c.x < x) m -= c.M; });
        return m;
      };
      // ∫0^X f(s) ds por Gauss de 3 puntos en cada subtramo (exacto hasta grado 5 y sin evaluar en los saltos)
      const integra = (f, X) => {
        let r = 0;
        const pts = [...cortes.filter((x) => x > 0 && x < X), X];
        let a = 0;
        for (const b of pts) {
          if (b - a > 1e-12) { const c = (a + b) / 2, d = ((b - a) / 2) * Math.sqrt(0.6); r += ((b - a) / 18) * (5 * f(c - d) + 8 * f(c) + 5 * f(c + d)); }
          a = b;
        }
        return r;
      };
      const I1c = (X) => integra(M0, X), I2c = (X) => integra((s) => (X - s) * M0(s), X);
      // Incógnitas: reacciones verticales, momentos de empotramiento, EIθ0 y EIy0
      const inc = [];
      apoyos.forEach((a) => {
        inc.push({ k: 'R' + a.n, tex: `R_${a.n}`, x: a.x, f: 1 });
        if (a.t === 'empotr') inc.push({ k: 'M' + a.n, tex: `M_${a.n}`, x: a.x, f: 0 });
      });
      inc.push({ k: 'th0', tex: 'EI\\theta_0' }, { k: 'y0', tex: 'EIy_0' });
      // En cada rótula el giro da un salto Δθ
      rotulas.forEach((x, i) => inc.push({ k: 'd' + i, tex: rotulas.length > 1 ? `EI\\Delta\\theta_${i + 1}` : 'EI\\Delta\\theta', x, salto: true }));
      const n = inc.length;
      // Contribución de una reacción a ∫M (I1) y a ∫(X−s)M (I2)
      const I1j = (u, X) => { if (u.k === 'th0') return 1; if (u.k === 'y0') return 0; if (u.salto) return X > u.x ? 1 : 0; const d = Math.max(0, X - u.x); return u.f ? d * d / 2 : -d; };
      const I2j = (u, X) => { if (u.k === 'th0') return X; if (u.k === 'y0') return 1; if (u.salto) return Math.max(0, X - u.x); const d = Math.max(0, X - u.x); return u.f ? d ** 3 / 6 : -(d * d) / 2; };
      const filas = [];
      const sumMom0 = P.reduce((s, c) => s + c.Pv * c.x, 0) + QR.reduce((s, c) => s + c.R * c.xc, 0) - Ms.reduce((s, c) => s + c.M, 0);
      filas.push({ c: inc.map((u) => (u.f === 1 ? 1 : 0)), b: sumF, nom: '{\\textstyle\\sum} F_y = 0' });
      filas.push({ c: inc.map((u) => (u.f === 1 ? u.x : u.f === 0 ? 1 : 0)), b: sumMom0, nom: '{\\textstyle\\sum} M_{x=0} = 0' });
      rotulas.forEach((h) => filas.push({ c: inc.map((u) => (u.f === 1 ? Math.max(0, h - u.x) : u.f === 0 && u.x < h ? -1 : 0)), b: -M0(h), nom: `M(${t(h)}) = 0`, rot: true }));
      const nEq = 2 + rotulas.length;
      apoyos.forEach((a) => {
        filas.push({ c: inc.map((u) => I2j(u, a.x)), b: -I2c(a.x), nom: `y(${t(a.x)}) = 0`, int: I2c(a.x), tipo: 'y', x: a.x });
        if (a.t === 'empotr') filas.push({ c: inc.map((u) => I1j(u, a.x)), b: -I1c(a.x), nom: `\\theta(${t(a.x)}) = 0`, int: I1c(a.x), tipo: 'th', x: a.x });
      });
      let sol;
      if (general) {
        // longitudes en unidades de L para que la prueba de mecanismo no dependa de la escala
        const esc = inc.map((u) => (u.f === 1 ? 1 : u.k === 'y0' ? L ** 3 : u.f === 0 ? L : L * L));
        const A = filas.map((f) => f.c.map((v, i) => v * esc[i])), fila = A.map((r) => Math.max(...r.map(Math.abs)));
        if (fila.some((m) => !m)) return null;
        sol = gauss(A.map((r, i) => r.map((v) => v / fila[i])), filas.map((f, i) => f.b / fila[i]), 1e-9);
        if (!sol) return null;
        sol = sol.map((v, i) => v * esc[i]);
      } else sol = gauss(filas.map((f) => f.c), filas.map((f) => f.b));
      const R = {};
      inc.forEach((u, i) => { R[u.k] = Math.abs(sol[i]) < 1e-10 ? 0 : sol[i]; });

      const ap = apoyos.map((a) => (a.t === 'empotr' ? `empotramiento ${a.n} en $x = ${t(a.x)}${m_}$` : `apoyo móvil ${a.n} en $x = ${t(a.x)}${m_}$`)).join(' y ');
      const nR = inc.length - 2 - rotulas.length;
      if (general) {
        th0 = R.th0; y0 = R.y0; grado = nR - nEq; hiper = grado > 0;
        saltos = rotulas.map((x, i) => ({ x, d: R['d' + i] }));
        const rotTxt = rotulas.length ? ` y ${rotulas.length > 1 ? 'rótulas' : 'una rótula'} en ${rotulas.map((x) => `$x = ${t(x)}${m_}$`).join(' y ')}` : '';
        const apTxt = apoyos.map((a) => `${a.t === 'empotr' ? 'empotramiento' : a.t === 'fijo' ? 'apoyo fijo' : 'apoyo móvil'} ${a.n} en $x = ${t(a.x)}${m_}$`).join(', ');
        pasos.push(`<h4>2. Reacciones (viga ${hiper ? 'hiperestática' : 'isostática'})</h4>`);
        pasos.push(`Viga con ${apTxt}${rotTxt}. Incógnitas: ${nR} reacciones verticales y de momento (${inc.slice(0, nR).map((u) => '$' + u.tex + '$').join(', ')}). Ecuaciones: 2 de equilibrio${rotulas.length ? ` y ${rotulas.length} más, porque una rótula no transmite momento` : ''}. ${hiper ? `<b>Grado de hiperestatismo ${grado}</b>: las que faltan salen de la deformada (método de la doble integración).` : 'Hay tantas como incógnitas: es <b>isostática</b>.'}`);
      } else {
      pasos.push('<h4>2. Reacciones (viga hiperestática)</h4>');
      pasos.push(`Viga con ${ap}. Hay ${nR} reacciones verticales y de momento (${inc.slice(0, nR).map((u) => '$' + u.tex + '$').join(', ')}) y solo 2 ecuaciones de equilibrio: <b>grado de hiperestatismo ${nR - 2}</b>. Las ecuaciones que faltan salen de la deformada (método de la doble integración).`);
      }
      const lin = (c, b) => {
        const tz = [];
        c.forEach((v, i) => {
          if (Math.abs(v) < 1e-12) return;
          const coef = Math.abs(Math.abs(v) - 1) < 1e-12 ? '' : t(Math.abs(v)) + '\\,';
          tz.push(`${v < 0 ? '-' : tz.length ? '+' : ''} ${coef}${inc[i].tex}`);
        });
        return `${tz.join(' ') || '0'} = ${t(b)}`;
      };
      pasos.push('Equilibrio (momentos respecto al extremo izquierdo $x = 0$, antihorario positivo):');
      pasos.push(`$$\\begin{aligned}${filas.slice(0, 2).map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      if (rotulas.length) {
        pasos.push(`Momento nulo en ${rotulas.length > 1 ? 'cada rótula' : 'la rótula'}: solo cuenta lo que hay a su izquierda (reacciones en el primer miembro, cargas en el segundo).`);
        pasos.push(`$$\\begin{aligned}${filas.slice(2, nEq).map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      }
      const verRes = () => {
        const lista = inc.slice(0, nR).map((u) => `${u.tex} &= \\mathbf{${t(R[u.k])}}${u.f ? kN : kNm}`);
        pasos.push(`$$\\begin{aligned}${lista.join('\\\\ ')}\\end{aligned}$$`);
      };
      if (general && !hiper) {
        pasos.push(`Resolviendo el sistema de ${nEq} ecuaciones:`);
        verRes();
        momentosTxt();
        return { R };
      }
      const termsR = inc.slice(0, nR).filter((u) => u.x < L - 1e-12).map((u) => (u.f ? `+ ${u.tex}\\,${u.x ? `(x - ${t(u.x)})` : 'x'}` : `- ${u.tex}`));
      pasos.push(`Ley de momentos cortando a la izquierda, con $M_0(x)$ el flector que producen solo las cargas${apoyos.some((a) => a.x > 1e-12 && a.x < L - 1e-12) ? ' (cada reacción cuenta a partir de su posición)' : ''}:`);
      pasos.push(`$$M(x) = M_0(x) ${termsR.join(' ')}$$`);
      pasos.push('Integrando dos veces $EI\\,y\'\' = M(x)$ desde $x = 0$:');
      pasos.push('$$\\begin{aligned}EI\\,\\theta(X) &= EI\\theta_0 + \\int_0^X M\\,dx\\\\ EI\\,y(X) &= EIy_0 + EI\\theta_0\\,X + \\int_0^X (X - x)\\,M(x)\\,dx\\end{aligned}$$');
      if (rotulas.length) pasos.push(`En ${rotulas.length > 1 ? 'cada rótula' : 'la rótula'} el giro da un salto $\\Delta\\theta$: a su derecha se suma $\\Delta\\theta$ al giro y $\\Delta\\theta\\,(X - x_r)$ a la flecha.`);
      const cond = filas.slice(nEq);
      const ints = cond.filter((f) => f.x > 1e-12);
      if (ints.length) {
        pasos.push('Integrales de las cargas:');
        pasos.push(`$$\\begin{aligned}${ints.map((f) => (f.tipo === 'y' ? `\\int_0^{${t(f.x)}}(${t(f.x)} - x)\\,M_0\\,dx &= ${t(f.int)}` : `\\int_0^{${t(f.x)}} M_0\\,dx &= ${t(f.int)}`)).join('\\\\ ')}\\end{aligned}$$`);
      }
      pasos.push('Condiciones de contorno en los apoyos:');
      pasos.push(`$$\\begin{aligned}${cond.map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      const res = inc.slice(0, nR).map((u) => `${u.tex} = \\mathbf{${t(R[u.k])}}${u.f ? kN : kNm}`);
      pasos.push(`Resolviendo el sistema de ${n} ecuaciones:`);
      if (general) verRes(); else pasos.push(`$$${res.join('\\qquad ')}$$`);
      momentosTxt();
      return { R };
      function momentosTxt() {
      const mom = inc.slice(0, nR).filter((u) => !u.f);
      if (mom.length) pasos.push(`Momentos de empotramiento positivos en sentido antihorario: ${mom.map((u) => `$${u.tex}$ es ${R[u.k] >= 0 ? 'antihorario' : 'horario'}`).join(', ')}.`);
      }
    }

    // Fuerzas concentradas verticales (hacia arriba +) y momentos (antihorario +) que actúan sobre la viga
    const fuerzas = [...(general ? reacG.map((a) => ({ x: a.x, F: a.R })) : [{ x: xA, F: RA }]), ...P.map((c) => ({ x: c.x, F: -c.Pv }))];
    if (xB !== null) fuerzas.push({ x: xB, F: RB });
    const momentos = [...Ms.map((c) => ({ x: c.x, M: c.M })), ...(general ? reacG.map((a) => ({ x: a.x, M: a.M })) : [{ x: xA, M: MA }])];
    if (tipo === 'biempotrada') momentos.push({ x: xB, M: MB });
    const horiz = [...(general ? reacG.map((a) => ({ x: a.x, F: a.H })) : [{ x: xA, F: Hr }]), ...P.map((c) => ({ x: c.x, F: c.Ph }))];

    // Esfuerzos internos: equilibrio del trozo a la izquierda de x
    const izq = (xf, x) => xf < x || (x <= 0 && xf <= 0);
    function V(x) {
      let v = 0;
      fuerzas.forEach((f) => { if (izq(f.x, x)) v += f.F; });
      Q.forEach((c) => { v -= qV(c, x); });
      return v;
    }
    function M(x) {
      let m = 0;
      fuerzas.forEach((f) => { if (izq(f.x, x)) m += f.F * (x - f.x); });
      Q.forEach((c) => { m -= qM(c, x); });
      momentos.forEach((c) => { if (izq(c.x, x)) m -= c.M; });
      return m;
    }
    function N(x) {
      let n = 0;
      horiz.forEach((f) => { if (izq(f.x, x)) n -= f.F; });
      return Math.abs(n) < 1e-12 ? 0 : n;
    }

    // 3. Tramos
    const puntos = [0, L, xA, ...(xB !== null ? [xB] : []), ...(general ? apoyos.map((a) => a.x) : []), ...rotulas, ...P.map((c) => c.x), ...Ms.map((c) => c.x), ...Q.flatMap((c) => [c.a, c.b])];
    const xs = [...new Set(puntos.map((x) => +x.toFixed(9)))].sort((a, b) => a - b);
    const tramos = [];
    pasos.push('<h4>3. Cortante y flector por tramos</h4>');
    pasos.push('Se corta la viga en $x$ y se plantea el equilibrio del trozo de la izquierda.');
    for (let i = 0; i < xs.length - 1; i++) {
      const x1 = xs[i], x2 = xs[i + 1];
      const xm = (x1 + x2) / 2;
      // carga repartida del tramo: w(x) = w0 + w1·x
      const act = Q.filter((c) => c.a <= xm && xm <= c.b);
      const w1 = act.reduce((s, c) => s + c.k, 0), w0 = act.reduce((s, c) => s + c.q1 - c.k * c.a, 0), w = w0 + w1 * xm;
      const hayQ = act.length > 0, lineal = Math.abs(w1) > 1e-12;
      const Vp = [0, -w0, -w1 / 2]; Vp[0] = V(xm) - pol(Vp, xm);
      const Mp = [0, Vp[0], -w0 / 2, -w1 / 6]; Mp[0] = M(xm) - pol(Mp, xm);
      const Nt = N(xm);
      tramos.push({ x1, x2, V: Vp, M: Mp, N: Nt });
      const poli = (c) => {
        let r = '';
        c.forEach((v, k) => { if (Math.abs(v) > 1e-12) r += (r ? sg(v) : t(v)) + (k ? '\\,x' + (k > 1 ? `^${k}` : '') : '') + ' '; });
        return r.trim() || '0';
      };
      pasos.push(`<b>Tramo ${i + 1}:</b> $${t(x1)} < x < ${t(x2)}${m_}$${!hayQ ? '' : lineal ? `, con carga repartida $q(x) = ${poli([w0, w1])}\\,\\text{kN/m}$` : w ? `, con carga repartida $${t(w)}\\,\\text{kN/m}$` : ''}`);
      pasos.push(`$$\\begin{aligned}${sumH || (general && P.some((c) => Math.abs(c.Ph) > 1e-12)) ? `N(x) &= ${t(Nt)}${kN}\\;\\text{(${Nt > 0 ? 'tracción' : Nt < 0 ? 'compresión' : 'nulo'})}\\\\ ` : ''}V(x) &= ${poli(Vp)}${kN} &\\quad V(${t(x1)}^+) &= ${t(pol(Vp, x1))}, & V(${t(x2)}^-) &= ${t(pol(Vp, x2))}\\\\ M(x) &= ${poli(Mp)}${kNm} &\\quad M(${t(x1)}^+) &= ${t(pol(Mp, x1))}, & M(${t(x2)}^-) &= ${t(pol(Mp, x2))}\\end{aligned}$$`);
      if (hayQ) raices(Vp, x1, x2).forEach((x0) => {
        const wx = w0 + w1 * x0;
        pasos.push(`$$V(x_0) = 0 \\;\\Rightarrow\\; ${lineal ? `${poli(Vp)} = 0 \\;\\Rightarrow\\; x_0 = ${t(x0)}` : `x_0 = \\frac{${t(Vp[0])}}{${t(w)}} = ${t(x0)}`}${m_} \\;\\Rightarrow\\; M(x_0) = ${t(pol(Mp, x0))}${kNm}${Math.abs(wx) > 1e-9 ? ` \\;\\text{(${wx > 0 ? 'máximo' : 'mínimo'} relativo)}` : ''}$$`);
      });
    }

    // 4. Máximos (malla + valores a ambos lados de los puntos singulares)
    const NM = 2000;
    const muestras = [];
    for (let i = 0; i <= NM; i++) muestras.push((L * i) / NM);
    xs.forEach((x) => { muestras.push(Math.max(0, x - 1e-9), Math.min(L, x + 1e-9)); });
    // en estos puntos están los máximos de M (V = 0) y los de V bajo carga triangular (q = 0)
    tramos.forEach((t) => { muestras.push(...raices(t.V, t.x1, t.x2), ...raices([t.V[1], 2 * t.V[2]], t.x1, t.x2)); });
    let Mmax = { valor: 0, x: 0 }, Vmax = { valor: 0, x: 0 };
    const Meval = (x) => (x <= 0 ? M(1e-12) : M(x));
    const Veval = (x) => (x <= 0 ? V(1e-12) : V(x));
    muestras.forEach((x) => {
      const m = Meval(x), v = Veval(x);
      if (Math.abs(m) > Math.abs(Mmax.valor) + 1e-9) Mmax = { valor: m, x };
      if (Math.abs(v) > Math.abs(Vmax.valor) + 1e-9) Vmax = { valor: v, x };
    });
    if (Math.abs(Mmax.valor) < 1e-9) Mmax.valor = 0;
    Mmax.x = +Mmax.x.toFixed(6); Vmax.x = +Vmax.x.toFixed(6);
    pasos.push('<h4>4. Resultados</h4>');
    pasos.push(`$$M_{\\text{máx}} = \\mathbf{${t(Mmax.valor)}}${kNm} \\;\\text{en } x = ${t(Mmax.x)}${m_} \\qquad V_{\\text{máx}} = \\mathbf{${t(Vmax.valor)}}${kN} \\;\\text{en } x = ${t(Vmax.x)}${m_}$$`);

    // 5. Flecha: y'' = M/EI, integración exacta por tramos
    let nh = 5;
    if (Array.isArray(viga.pasosSeccion) && viga.pasosSeccion.length) {
      pasos.push(`<h4>${nh++}. Sección${viga.nombreSeccion ? ': ' + viga.nombreSeccion : ''}</h4>`);
      viga.pasosSeccion.forEach((p) => pasos.push(p));
    }
    let flecha = null, y = null;
    const E = viga.E, I = viga.I;
    if (typeof E === 'number' && typeof I === 'number' && E > 0 && I > 0) {
      const EI = E * 1e6 * I * 1e-8; // kN·m²
      // Integración exacta tramo a tramo: en cada tramo M(x) es un polinomio
      const ini = [];
      const salto = (x) => saltos.reduce((s, r) => s + (Math.abs(r.x - x) < 1e-8 ? r.d / EI : 0), 0);
      let thc = 0, yc = 0;
      const prim = (tr) => {
        return [(x) => pol(int1(tr.M), x) / EI, (x) => pol(int1(int1(tr.M)), x) / EI];
      };
      tramos.forEach((tr) => {
        thc += salto(tr.x1);
        ini.push({ th: thc, y: yc });
        const [P1, P2] = prim(tr), d = tr.x2 - tr.x1;
        yc = yc + thc * d + P2(tr.x2) - P2(tr.x1) - P1(tr.x1) * d;
        thc = thc + P1(tr.x2) - P1(tr.x1);
      });
      const exacta = (x) => {
        let i = tramos.findIndex((tr) => x <= tr.x2 + 1e-12);
        if (i < 0) i = tramos.length - 1;
        const tr = tramos[i], [P1, P2] = prim(tr), d = x - tr.x1;
        return [ini[i].th + P1(x) - P1(tr.x1), ini[i].y + ini[i].th * d + P2(x) - P2(tr.x1) - P1(tr.x1) * d];
      };
      // Constantes de integración globales: giro C1 y desplazamiento C0 que cumplen las condiciones de apoyo
      let C0, C1;
      const [tA, yA] = exacta(xA);
      if (general) { C1 = th0 / EI; C0 = y0 / EI; }
      else if (tipo === 'biapoyada') {
        C1 = -(exacta(xB)[1] - yA) / (xB - xA); C0 = -yA - C1 * xA;
      } else { C1 = -tA; C0 = -yA - C1 * xA; }
      const giro = (x) => exacta(x)[0] + C1;
      const flex = (x) => exacta(x)[1] + C0 + C1 * x;
      // Constantes de cada tramo en EI·y' y EI·y, con x medida desde el extremo izquierdo
      const cte = tramos.map((tr, k) => {
        const [P1, P2] = prim(tr);
        return { a: EI * (ini[k].th + C1 - P1(tr.x1)), b: EI * (ini[k].y - ini[k].th * tr.x1 - P2(tr.x1) + P1(tr.x1) * tr.x1 + C0) };
      });
      // La flecha máxima está en un extremo de la viga, en una rótula o donde y' = 0. Los límites de tramo se
      // añaden aparte: si y' = 0 cae justo en uno, la búsqueda por cambio de signo puede no verlo
      const cand = [0, L, ...rotulas, ...tramos.map((tr) => tr.x2)];
      tramos.forEach((tr) => {
        const m = 60, dx = (tr.x2 - tr.x1) / m;
        for (let q = 0; q < m; q++) {
          // el giro salta en las rótulas: se evalúa dentro del tramo
          let a = tr.x1 + q * dx + (q ? 0 : dx * 1e-7), b = tr.x1 + (q + 1) * dx, fa = giro(a);
          const fb = giro(b);
          if (Math.abs(fa) < 1e-15) { cand.push(a); continue; }
          if (fa * fb >= 0) continue;
          for (let it = 0; it < 60; it++) { const c = (a + b) / 2, fc = giro(c); if (fa * fc <= 0) b = c; else { a = c; fa = fc; } }
          cand.push((a + b) / 2);
        }
      });
      const xf = cand.reduce((m, x) => (Math.abs(flex(x)) > Math.abs(flex(m)) * (1 + 1e-9) + 1e-15 ? x : m), cand[0]);
      flecha = { valor_mm: flex(xf) * 1000, x: xf };
      if (Math.abs(flecha.valor_mm) < 1e-9) flecha.valor_mm = 0;
      y = (x) => flex(x) * 1000;

      pasos.push(`<h4>${nh++}. Flecha</h4>`);
      pasos.push(`$$EI = ${t(E, 0)}\\cdot 10^{6}\\,\\tfrac{\\text{kN}}{\\text{m}^2}\\cdot ${t(I, 1)}\\cdot 10^{-8}\\,\\text{m}^4 = ${t(EI, 1)}\\,\\text{kN}\\cdot\\text{m}^2$$`);
      if (!flecha.valor_mm) pasos.push('El momento flector es nulo en toda la viga, así que no hay flecha.');
      else pasosFlecha(cte, xf, EI);
      pasos.push(`$$|y|_{\\text{máx}} = \\mathbf{${t(Math.abs(flecha.valor_mm), 3)}}\\,\\text{mm} \\;\\text{${flecha.valor_mm < 0 ? 'hacia abajo' : flecha.valor_mm > 0 ? 'hacia arriba' : ''} en } x = ${t(flecha.x)}${m_} $$`);

      // Flecha relativa de cada vano o voladizo: la peor manda
      const xa = apoyos.map((a) => a.x).sort((a, b) => a - b), vanos = [];
      if (xa[0] > 1e-9) vanos.push({ a: 0, b: xa[0], vol: true });
      for (let i = 0; i < xa.length - 1; i++) vanos.push({ a: xa[i], b: xa[i + 1], vol: false });
      if (xa[xa.length - 1] < L - 1e-9) vanos.push({ a: xa[xa.length - 1], b: L, vol: true });
      vanos.forEach((v) => {
        v.x = cand.filter((x) => x >= v.a - 1e-9 && x <= v.b + 1e-9).reduce((m, x) => (Math.abs(flex(x)) > Math.abs(flex(m)) ? x : m), v.a);
        v.mm = Math.abs(flex(v.x)) * 1000; v.luz = (v.vol ? 2 : 1) * (v.b - v.a); v.rel = v.mm / (v.luz * 1000);
      });
      const peor = vanos.reduce((m, v) => (v.rel > m.rel * (1 + 1e-9) ? v : m), vanos[0]);
      flecha.luz = peor.luz; flecha.rel = peor.rel; flecha.vano = peor;
      if (viga.lim > 0 && flecha.valor_mm) {
        const adm = (peor.luz * 1000) / viga.lim, cumple = peor.mm <= adm * (1 + 1e-9);
        flecha.adm = { lim: viga.lim, mm: adm, cumple };
        pasos.push(`<h4>${nh++}. Comprobación de la flecha</h4>`);
        pasos.push(`${vanos.length > 1 ? `De los ${vanos.length} vanos y voladizos, el más desfavorable va de $x = ${t(peor.a)}$ a $x = ${t(peor.b)}${m_}$. ` : ''}${peor.vol ? 'Es un voladizo, así que se toma como luz el doble de su longitud, como hace el CTE DB-SE' : 'La luz es la distancia entre apoyos'}: $L_v = ${t(peor.luz)}${m_}$.`);
        pasos.push(`$$y_{\\text{adm}} = \\frac{L_v}{${viga.lim}} = \\frac{${t(peor.luz * 1000, 0)}}{${viga.lim}} = ${t(adm)}\\,\\text{mm} \\qquad |y| = ${t(peor.mm)}\\,\\text{mm} ${cumple ? '\\le' : '>'} y_{\\text{adm}} \\;\\Rightarrow\\; \\textbf{${cumple ? 'CUMPLE' : 'NO CUMPLE'}}$$`);
        pasos.push(`La flecha es de $L_v/${Math.round(1 / peor.rel)}$.`);
      }
    }

    // Doble integración escrita tramo a tramo: primitivas, condiciones y constantes
    function pasosFlecha(cte, xf, EI) {
      const nt = tramos.length, Ci = (k) => `C_{${2 * k + 1}}`, Di = (k) => `C_{${2 * k + 2}}`;
      // términos de una primitiva, de mayor a menor grado
      const term = (c) => c.map((v, k) => [v, k > 1 ? `x^${k}` : k ? 'x' : '']).slice(1).reverse();
      const p1 = (tr) => term(int1(tr.M)), p2 = (tr) => term(int1(int1(tr.M)));
      const v1 = (k, x) => pol(int1(tramos[k].M), x), v2 = (k, x) => pol(int1(int1(tramos[k].M)), x);
      const mas = (txt, c) => (txt === '0' ? c : `${txt} + ${c}`);
      // expresión numérica de EI·y' y EI·y en x para el tramo k, con sus constantes como incógnitas
      const e1 = (k, x) => suma([[v1(k, x), ''], [1, Ci(k)]]);
      const e2 = (k, x) => suma([[v2(k, x), ''], [x, Ci(k)], [1, Di(k)]]);
      const donde = (x) => Math.max(0, tramos.findIndex((tr) => x <= tr.x2 + 1e-9));
      const X = (x) => tsig(x, 6);

      pasos.push(`Se integra dos veces la ecuación de la elástica${nt > 1 ? ', tramo a tramo,' : ''} con la ley $M(x)$ del paso 3. Cada integración añade una constante${nt > 1 ? ': dos por tramo' : ''}.`);
      pasos.push("$$EI\\,y'' = M(x) \\qquad EI\\,y' = \\int M\\,dx + C_1 \\qquad EI\\,y = \\iint M\\,dx\\,dx + C_1\\,x + C_2$$");
      tramos.forEach((tr, k) => {
        if (nt > 1) pasos.push(`<b>Tramo ${k + 1}:</b> $${t(tr.x1)} < x < ${t(tr.x2)}${m_}$`);
        pasos.push(`$$\\begin{aligned}EI\\,y' &= ${mas(suma(p1(tr)), Ci(k))}\\\\ EI\\,y &= ${mas(suma(p2(tr)), `${Ci(k)}\\,x + ${Di(k)}`)}\\end{aligned}$$`);
      });

      const kA = donde(xA), cond = [];
      if (general) apoyos.forEach((a) => {
        const k = donde(a.x);
        if (a.t === 'empotr') cond.push(`y'(${X(a.x)}) = 0:&\\quad ${e1(k, a.x)} = 0`);
        cond.push(`y(${X(a.x)}) = 0:&\\quad ${e2(k, a.x)} = 0`);
      });
      else {
        cond.push(`y(${X(xA)}) = 0:&\\quad ${e2(kA, xA)} = 0`);
        if (tipo === 'biapoyada') { const kB = donde(xB); cond.push(`y(${X(xB)}) = 0:&\\quad ${e2(kB, xB)} = 0`); }
        else cond.unshift(`y'(${X(xA)}) = 0:&\\quad ${e1(kA, xA)} = 0`);
      }
      pasos.push(general ? `Condiciones de contorno: la flecha es nula en cada apoyo${apoyos.some((a) => a.t === 'empotr') ? ', y el giro en cada empotramiento' : ''}.` : tipo === 'biapoyada' ? 'Condiciones de contorno: la flecha es nula en los dos apoyos.' : 'Condiciones de contorno: en el empotramiento A son nulos el giro y la flecha.');
      pasos.push(`$$\\begin{aligned}${cond.join('\\\\ ')}\\end{aligned}$$`);
      if (general && hiper) pasos.push(`Hay ${grado} ${grado > 1 ? 'condiciones' : 'condición'} de más: ya se ${grado > 1 ? 'usaron' : 'usó'} en el paso 2 para hallar las reacciones, así que se ${grado > 1 ? 'cumplen solas' : 'cumple sola'}.`);
      else if (hiper) pasos.push('Las condiciones de los demás apoyos ya se usaron en el paso 2 para hallar las reacciones, así que se cumplen solas.');
      if (nt > 1) {
        pasos.push('Condiciones de continuidad: en la unión de dos tramos, el giro y la flecha valen lo mismo por los dos lados.' + (rotulas.length ? ' En una rótula solo es continua la flecha: el giro puede ser distinto a cada lado.' : ''));
        const esRot = (x) => rotulas.some((h) => Math.abs(h - x) < 1e-8);
        pasos.push(`$$\\begin{aligned}${tramos.slice(0, -1).map((tr, k) => `x = ${X(tr.x2)}:&\\quad ${esRot(tr.x2) ? '' : `${e1(k, tr.x2)} = ${e1(k + 1, tr.x2)}\\\\ &\\quad `}${e2(k, tr.x2)} = ${e2(k + 1, tr.x2)}`).join('\\\\ ')}\\end{aligned}$$`);
      }
      pasos.push(`${general && hiper ? `Con ellas se obtienen las ${2 * nt} constantes` : `Son ${2 * nt} ecuaciones con ${2 * nt} constantes`} (en $\\text{kN}\\cdot\\text{m}^2$ las impares y en $\\text{kN}\\cdot\\text{m}^3$ las pares):`);
      pasos.push(`$$\\begin{aligned}${cte.map((c, k) => `${Ci(k)} &= ${tsig(c.a)} & ${Di(k)} &= ${tsig(c.b)}`).join('\\\\ ')}\\end{aligned}$$`);

      const k = donde(xf), tr = tramos[k], c = cte[k], val = (flecha.valor_mm / 1000) * EI;
      const enRot = rotulas.some((h) => Math.abs(h - xf) < 1e-9), extremo = (xf <= 1e-9 || xf >= L - 1e-9), sitios = `en un extremo de la viga${rotulas.length ? ', en una rótula' : ''} o en un punto con $y' = 0$`;
      if (extremo || enRot) pasos.push(`La flecha máxima está ${sitios}. Aquí la mayor es la ${enRot ? 'de la rótula' : 'del extremo'} $x = ${t(xf)}${m_}$:`);
      else {
        pasos.push(`La flecha máxima está ${sitios}. Aquí la mayor es la del punto del tramo ${k + 1} con giro nulo:`);
        pasos.push(`$$EI\\,y' = ${suma([...p1(tr), [c.a, '']])} = 0 \\;\\Rightarrow\\; x = ${t(xf, 3)}${m_}$$`);
      }
      pasos.push(`$$EI\\,y(${t(xf, 3)}) = ${suma([...p2(tr), [c.a, 'x'], [c.b, '']])} = ${tsig(val)}\\,\\text{kN}\\cdot\\text{m}^3$$`);
      pasos.push(`$$y = \\frac{${tsig(val)}}{${t(EI, 1)}} = ${tsig(val / EI, 4)}${m_}$$`);
    }

    const hayAxil = general ? P.some((c) => Math.abs(c.Ph) > 1e-12) : !!sumH;
    // Tensión normal: axil y flexión en la fibra superior e inferior de cada sección
    let sigma = null;
    const hayN = hayAxil, sinArea = hayN && !(viga.A > 0);
    if (typeof viga.W === 'number' && viga.W > 0) {
      const conN = hayN && viga.A > 0;
      const ymax = Math.max(viga.ySup || 0, viga.yInf || 0);
      // módulo resistente de cada fibra, en cm³ (sección simétrica si no se dan las distancias)
      const Ws = ymax ? (viga.W * ymax) / viga.ySup : viga.W, Wi = ymax ? (viga.W * ymax) / viga.yInf : viga.W;
      if (conN) {
        muestras.forEach((x) => {
          const n = N(Math.max(x, 1e-12)), m = Meval(x), sn = (n * 10) / viga.A;
          [['superior', -1, Ws], ['inferior', 1, Wi]].forEach(([fibra, sgn, Wf]) => {
            const v = sn + (sgn * m * 1e3) / Wf;
            if (!sigma || Math.abs(v) > Math.abs(sigma.conSigno) + 1e-9) sigma = { valor: Math.abs(v), conSigno: v, x: +x.toFixed(6), fibra, sgn, Wf, N: n, M: m, sn, sm: (sgn * m * 1e3) / Wf, conAxil: true };
          });
        });
        pasos.push(`<h4>${nh++}. Tensión normal máxima (axil y flexión)</h4>`);
        pasos.push('Las cargas inclinadas producen axil, así que en cada sección se suman la tensión del axil, uniforme, y la de la flexión, de signo contrario en las dos fibras extremas (tracción positiva):');
        pasos.push(`$$\\sigma = \\frac{N}{A} \\pm \\frac{M}{W}$$`);
        pasos.push(`La mayor en valor absoluto está en $x = ${t(sigma.x)}${m_}$, en la fibra ${sigma.fibra}, con $N = ${t(sigma.N)}${kN}$ y $M = ${t(sigma.M)}${kNm}$${Math.abs(Ws - Wi) > 1e-6 * viga.W ? ` ($W$ de esa fibra)` : ''}:`);
        pasos.push(`$$\\sigma = \\frac{${t(sigma.N)}\\cdot 10^{3}\\,\\text{N}}{${t(viga.A)}\\cdot 10^{2}\\,\\text{mm}^2} ${sigma.sgn < 0 ? '-' : '+'} \\frac{${sigma.M < 0 ? `(${t(sigma.M)})` : t(sigma.M)}\\cdot 10^{6}\\,\\text{N}\\cdot\\text{mm}}{${t(sigma.Wf, 1)}\\cdot 10^{3}\\,\\text{mm}^3} = ${t(sigma.sn, 1)} ${sg(sigma.sm, 1)} = ${t(sigma.conSigno, 1)}\\,\\text{MPa}$$`);
        pasos.push(`$$\\sigma_{\\text{máx}} = \\mathbf{${t(sigma.valor, 1)}}\\,\\text{MPa} \\;\\text{(${sigma.conSigno < 0 ? 'compresión' : 'tracción'})}$$`);
        if (Math.abs(sigma.sn) < 1e-9 && Math.abs(Ws - Wi) < 1e-6 * viga.W) pasos.push('En esa sección no hay axil, así que la otra fibra tiene la misma tensión con el signo contrario.');
      } else {
        sigma = { valor: (Math.abs(Mmax.valor) * 1e3) / viga.W, x: Mmax.x };
        pasos.push(`<h4>${nh++}. Tensión máxima de flexión</h4>`);
        pasos.push(`$$\\sigma_{\\text{máx}} = \\frac{|M|_{\\text{máx}}}{W} = \\frac{${t(Math.abs(Mmax.valor))}\\cdot 10^{6}\\,\\text{N}\\cdot\\text{mm}}{${t(viga.W, 1)}\\cdot 10^{3}\\,\\text{mm}^3} = \\mathbf{${t(sigma.valor, 1)}}\\,\\text{MPa} \\;\\text{en } x = ${t(Mmax.x)}${m_}$$`);
        if (sinArea) pasos.push('<b>Falta la tensión del axil.</b> Hay cargas inclinadas, pero no se conoce el área de la sección: escríbela para sumar $N/A$ y poder comprobar la viga.');
      }
    }
    // Tensión cortante máxima (Collignon-Zhuravski): τ = V·S / (I·b)
    let tau = null;
    if (viga.S > 0 && viga.bw > 0 && I > 0) {
      const Va = Math.abs(Vmax.valor);
      tau = { valor: (Va * viga.S * 100) / (I * viga.bw), x: Vmax.x };
      pasos.push(`<h4>${nh++}. Tensión cortante máxima</h4>`);
      pasos.push(`Fórmula de Collignon-Zhuravski, ${viga.puntoTau || 'en el eje neutro'}: $S$ es el momento estático de la parte de la sección que queda a un lado de ese punto y $b$ el ancho que la une al resto. ${viga.pasoS || ''}`);
      pasos.push(`$$\\tau_{\\text{máx}} = \\frac{|V|_{\\text{máx}}\\,S}{I\\,b} = \\frac{${t(Va)}\\cdot 10^{3}\\,\\text{N}\\cdot ${t(viga.S, 1)}\\cdot 10^{3}\\,\\text{mm}^3}{${t(I, 1)}\\cdot 10^{4}\\,\\text{mm}^4\\cdot ${t(viga.bw, 1)}\\,\\text{mm}} = \\mathbf{${t(tau.valor, 1)}}\\,\\text{MPa} \\;\\text{en } x = ${t(tau.x)}${m_}$$`);
    }
    let comprobacion = null;
    if (sigma && !sinArea && typeof viga.fy === 'number' && viga.fy > 0) {
      const fy = viga.fy, gM = viga.gM ?? 1, fyd = fy / gM, eta = sigma.valor / fyd, cumple = eta <= 1 + 1e-9;
      comprobacion = { fy, gM, fyd, eta, n: sigma.valor > 0 ? fy / sigma.valor : Infinity, cumple };
      pasos.push(`<h4>${nh++}. Comprobación frente al límite elástico</h4>`);
      pasos.push(`${viga.nombreMaterial ? viga.nombreMaterial + ': ' : ''}límite elástico $f_y = ${t(fy, 0)}\\,\\text{MPa}$, coeficiente parcial $\\gamma_M = ${t(gM)}$. Comprobación elástica de la fibra más alejada:`);
      pasos.push(`$$f_{yd} = \\frac{f_y}{\\gamma_M} = \\frac{${t(fy, 0)}}{${t(gM)}} = ${t(fyd, 1)}\\,\\text{MPa} \\qquad \\eta = \\frac{\\sigma_{\\text{máx}}}{f_{yd}} = \\frac{${t(sigma.valor, 1)}}{${t(fyd, 1)}} = \\mathbf{${t(eta * 100, 1)}\\,\\%}$$`);
      pasos.push(`$$\\sigma_{\\text{máx}} = ${t(sigma.valor, 1)}\\,\\text{MPa} ${cumple ? '\\le' : '>'} f_{yd} = ${t(fyd, 1)}\\,\\text{MPa} \\;\\Rightarrow\\; \\textbf{${cumple ? 'CUMPLE' : 'NO CUMPLE'}} \\qquad n = \\frac{f_y}{\\sigma_{\\text{máx}}} = ${sigma.valor > 0 ? t(fy / sigma.valor) : '\\infty'}$$`);
      if (tau) {
        const fv = viga.fv > 0 ? viga.fv / gM : fyd / Math.sqrt(3);
        Object.assign(tau, { adm: fv, eta: tau.valor / fv, cumple: tau.valor <= fv * (1 + 1e-9) });
        pasos.push(viga.fv > 0 ? `Cortante, con la resistencia característica a cortante de la madera $f_{v,k} = ${t(viga.fv, 1)}\\,\\text{MPa}$:` : 'Cortante, con el criterio de von Mises (en cortante puro el material plastifica a $f_y/\\sqrt{3}$):');
        pasos.push(`$$\\tau_{Rd} = ${viga.fv > 0 ? `\\frac{f_{v,k}}{\\gamma_M}` : '\\frac{f_{yd}}{\\sqrt{3}}'} = ${t(fv, 1)}\\,\\text{MPa} \\qquad \\tau_{\\text{máx}} = ${t(tau.valor, 1)}\\,\\text{MPa} ${tau.cumple ? '\\le' : '>'} \\tau_{Rd} \\;\\Rightarrow\\; \\textbf{${tau.cumple ? 'CUMPLE' : 'NO CUMPLE'}}$$`);
      }
      pasos.push('Las cargas se usan tal como se introducen. Para una comprobación en estado límite último según el CTE o los Eurocódigos, mayóralas antes (1,35 las permanentes y 1,50 las variables). ' + (tau ? `Se comprueban por separado la tensión normal y la cortante: no se combinan en un mismo punto${viga.fv > 0 ? ', no se aplican $k_{mod}$ ni $k_{cr}$' : ''} ni se estudia el pandeo o el vuelco lateral.` : 'Solo se comprueba la tensión normal: no incluye cortante, pandeo ni vuelco lateral.'));
    }
    return { ok: true, sigma, tau, comprobacion, apoyos, rotulas, reac: reacG, hiper, grado, tipo, L, xA, xB, lado, reacciones: { RA, RB, MA, MB, H: Hr, HB }, tramos, V, M, N, hayAxil, Mmax, Vmax, flecha, y, puntos: xs, pasos, fmt };
  }

  const api = { resolver, fmt, pol };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Vigas = api;
})(this);
