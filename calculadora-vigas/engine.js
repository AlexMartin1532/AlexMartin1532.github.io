// Motor de cálculo de vigas isostáticas e hiperestáticas (biempotrada, empotrada-apoyada). Sin DOM.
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
    if (!['biapoyada', 'voladizo', 'empapoyada', 'biempotrada'].includes(v.tipo)) errores.push('Tipo de viga no válido.');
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
    if (v.fy !== undefined && (!num(v.fy) || v.fy <= 0)) errores.push('El límite elástico f<sub>y</sub> debe ser un número mayor que 0.');
    if (v.gM !== undefined && (!num(v.gM) || v.gM < 1)) errores.push('El coeficiente parcial γ<sub>M</sub> debe ser un número mayor o igual que 1.');
    (v.cargas || []).forEach((c, i) => {
      const n = `Carga ${i + 1}`;
      if (c.tipo === 'P' || c.tipo === 'M') {
        const val = c.tipo === 'P' ? c.P : c.M;
        if (!num(val) || !num(c.x)) errores.push(`${n}: falta un valor o no es un número.`);
        else if (c.x < 0 || c.x > v.L) errores.push(`${n}: la posición x debe estar entre 0 y L (${fmt(v.L)} m).`);
        else if (c.tipo === 'P' && c.ang !== undefined && (!num(c.ang) || c.ang < 0 || c.ang > 180)) errores.push(`${n}: el ángulo debe estar entre 0° y 180°.`);
      } else if (c.tipo === 'q') {
        if (!num(c.q) || !num(c.a) || !num(c.b)) errores.push(`${n}: falta un valor o no es un número.`);
        else if (c.a < 0 || c.b > v.L || c.a >= c.b) errores.push(`${n}: el tramo debe cumplir 0 ≤ inicio < fin ≤ L (${fmt(v.L)} m).`);
      } else errores.push(`${n}: tipo de carga no válido.`);
    });
    return errores;
  }

  // Eliminación de Gauss con pivotaje parcial
  function gauss(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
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
    const hiper = tipo === 'empapoyada' || tipo === 'biempotrada';
    const xA = tipo === 'biapoyada' ? (viga.xA ?? 0) : tipo === 'biempotrada' ? 0 : lado === 'izq' ? 0 : L;
    const xB = tipo === 'biapoyada' ? (viga.xB ?? L) : tipo === 'biempotrada' ? L : tipo === 'empapoyada' ? (viga.xB ?? (lado === 'der' ? 0 : L)) : null;
    // Apoyos: fijo (articulación), movil (rodillo) o empotr (empotramiento)
    const apoyos = tipo === 'biapoyada' ? [{ n: 'A', x: xA, t: 'fijo' }, { n: 'B', x: xB, t: 'movil' }]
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
    const Q = cargas.filter((c) => c.tipo === 'q').map((c) => ({ ...c, R: c.q * (c.b - c.a), xc: (c.a + c.b) / 2 }));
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
      pasos.push(`Carga repartida de $${t(c.q)}\\,\\text{kN/m}$ entre $x = ${t(c.a)}$ y $x = ${t(c.b)}${m_}$:`);
      pasos.push(`$$R = q\\,(b - a) = ${t(c.q)}\\cdot ${t(c.b - c.a)} = \\mathbf{${t(c.R)}}${kN} \\quad\\text{aplicada en } x = \\tfrac{a+b}{2} = ${t(c.xc)}${m_}$$`);
    });
    if (!incl.length && !Q.length) pasos.push('No hay cargas inclinadas ni repartidas: todas las cargas son verticales y puntuales.');

    // 2. Reacciones
    const sumF = P.reduce((s, c) => s + c.Pv, 0) + Q.reduce((s, c) => s + c.R, 0);
    const sumMom = P.reduce((s, c) => s + c.Pv * (c.x - xA), 0) + Q.reduce((s, c) => s + c.R * (c.xc - xA), 0) - Ms.reduce((s, c) => s + c.M, 0);
    const sumH = P.reduce((s, c) => s + c.Ph, 0);
    const H = Math.abs(sumH) < 1e-12 ? 0 : -sumH;
    let RA, RB = 0, MA = 0;
    const brazo = (d) => (d < 0 ? `(${t(d)})` : t(d));
    const terminos = [
      ...P.map((c) => `${t(c.Pv)}\\cdot ${brazo(c.x - xA)}`),
      ...Q.map((c) => `${t(c.R)}\\cdot ${brazo(c.xc - xA)}`),
    ];
    const termM = Ms.map((c) => ` ${c.M >= 0 ? '+' : '-'} ${t(Math.abs(c.M))}`).join('');
    const listaF = [...P.map((c) => t(c.Pv)), ...Q.map((c) => t(c.R))].join(' + ') || '0';

    let MB = 0, HB = 0, Hr = H;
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
    } else {
      const h = resolverHiper();
      RA = h.R.RA; MA = h.R.MA || 0; RB = h.R.RB; MB = h.R.MB || 0;
    }
    if (sumH) {
      if (tipo === 'biempotrada') {
        // Axil hiperestático: alargamiento total nulo, ∫N dx = 0 con EA constante
        Hr = -P.reduce((s, c) => s + c.Ph * (L - c.x), 0) / L;
        if (Math.abs(Hr) < 1e-12) Hr = 0;
        HB = -sumH - Hr;
        if (Math.abs(HB) < 1e-12) HB = 0;
        pasos.push('En dirección horizontal hay dos incógnitas (H<sub>A</sub>, H<sub>B</sub>) y una ecuación. Como los dos empotramientos impiden que la viga se alargue, con EA constante el alargamiento total es nulo: $\\int_0^L N\\,dx = 0$.');
        pasos.push(`$$\\int_0^L N\\,dx = -H_A L - \\sum P_{x,i}\\,(L - x_i) = 0 \\;\\Rightarrow\\; H_A = \\mathbf{${t(Hr)}}${kN} \\qquad \\sum F_x = 0 \\;\\Rightarrow\\; H_B = \\mathbf{${t(HB)}}${kN}$$`);
      } else pasos.push(`$$\\sum F_x = 0:\\quad H_A ${sg(sumH)} = 0 \\;\\Rightarrow\\; H_A = \\mathbf{${t(H)}}${kN} \\;\\text{(${H >= 0 ? 'hacia la derecha' : 'hacia la izquierda'})}$$`);
    }
    if (RA < -EPS || RB < -EPS) pasos.push('Una reacción vertical negativa significa que actúa hacia abajo.');

    // Viga hiperestática: equilibrio + compatibilidad (método de la doble integración)
    function resolverHiper() {
      const xs0 = [0, L, ...apoyos.map((a) => a.x), ...P.map((c) => c.x), ...Ms.map((c) => c.x), ...Q.flatMap((c) => [c.a, c.b])];
      const cortes = [...new Set(xs0.map((x) => +x.toFixed(9)))].sort((a, b) => a - b);
      // Flector de las cargas solas (corte por la izquierda)
      const M0 = (x) => {
        let m = 0;
        P.forEach((c) => { if (c.x < x) m -= c.Pv * (x - c.x); });
        Q.forEach((c) => { if (x > c.a) { const l = Math.min(x, c.b) - c.a; m -= c.q * l * (x - (c.a + l / 2)); } });
        Ms.forEach((c) => { if (c.x < x) m -= c.M; });
        return m;
      };
      // ∫0^X f(s) ds por Gauss de 2 puntos en cada subtramo (exacto hasta grado 3 y sin evaluar en los saltos)
      const integra = (f, X) => {
        let r = 0;
        const pts = [...cortes.filter((x) => x > 0 && x < X), X];
        let a = 0;
        for (const b of pts) {
          if (b - a > 1e-12) { const c = (a + b) / 2, d = (b - a) / 2 / Math.sqrt(3); r += ((b - a) / 2) * (f(c - d) + f(c + d)); }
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
      const n = inc.length;
      // Contribución de una reacción a ∫M (I1) y a ∫(X−s)M (I2)
      const I1j = (u, X) => { if (u.k === 'th0') return 1; if (u.k === 'y0') return 0; const d = Math.max(0, X - u.x); return u.f ? d * d / 2 : -d; };
      const I2j = (u, X) => { if (u.k === 'th0') return X; if (u.k === 'y0') return 1; const d = Math.max(0, X - u.x); return u.f ? d ** 3 / 6 : -(d * d) / 2; };
      const filas = [];
      const sumMom0 = P.reduce((s, c) => s + c.Pv * c.x, 0) + Q.reduce((s, c) => s + c.R * c.xc, 0) - Ms.reduce((s, c) => s + c.M, 0);
      filas.push({ c: inc.map((u) => (u.f === 1 ? 1 : 0)), b: sumF, nom: '{\\textstyle\\sum} F_y = 0' });
      filas.push({ c: inc.map((u) => (u.f === 1 ? u.x : u.f === 0 ? 1 : 0)), b: sumMom0, nom: '{\\textstyle\\sum} M_{x=0} = 0' });
      apoyos.forEach((a) => {
        filas.push({ c: inc.map((u) => I2j(u, a.x)), b: -I2c(a.x), nom: `y(${t(a.x)}) = 0`, int: I2c(a.x), tipo: 'y', x: a.x });
        if (a.t === 'empotr') filas.push({ c: inc.map((u) => I1j(u, a.x)), b: -I1c(a.x), nom: `\\theta(${t(a.x)}) = 0`, int: I1c(a.x), tipo: 'th', x: a.x });
      });
      const sol = gauss(filas.map((f) => f.c), filas.map((f) => f.b));
      const R = {};
      inc.forEach((u, i) => { R[u.k] = Math.abs(sol[i]) < 1e-10 ? 0 : sol[i]; });

      const ap = apoyos.map((a) => (a.t === 'empotr' ? `empotramiento ${a.n} en $x = ${t(a.x)}${m_}$` : `apoyo móvil ${a.n} en $x = ${t(a.x)}${m_}$`)).join(' y ');
      const nR = inc.length - 2;
      pasos.push('<h4>2. Reacciones (viga hiperestática)</h4>');
      pasos.push(`Viga con ${ap}. Hay ${nR} reacciones verticales y de momento (${inc.slice(0, nR).map((u) => '$' + u.tex + '$').join(', ')}) y solo 2 ecuaciones de equilibrio: <b>grado de hiperestatismo ${nR - 2}</b>. Las ecuaciones que faltan salen de la deformada (método de la doble integración).`);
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
      const termsR = inc.slice(0, nR).filter((u) => u.x < L - 1e-12).map((u) => (u.f ? `+ ${u.tex}\\,${u.x ? `(x - ${t(u.x)})` : 'x'}` : `- ${u.tex}`));
      pasos.push(`Ley de momentos cortando a la izquierda, con $M_0(x)$ el flector que producen solo las cargas${apoyos.some((a) => a.x > 1e-12 && a.x < L - 1e-12) ? ' (cada reacción cuenta a partir de su posición)' : ''}:`);
      pasos.push(`$$M(x) = M_0(x) ${termsR.join(' ')}$$`);
      pasos.push('Integrando dos veces $EI\\,y\'\' = M(x)$ desde $x = 0$:');
      pasos.push('$$\\begin{aligned}EI\\,\\theta(X) &= EI\\theta_0 + \\int_0^X M\\,dx\\\\ EI\\,y(X) &= EIy_0 + EI\\theta_0\\,X + \\int_0^X (X - x)\\,M(x)\\,dx\\end{aligned}$$');
      const cond = filas.slice(2);
      const ints = cond.filter((f) => f.x > 1e-12);
      if (ints.length) {
        pasos.push('Integrales de las cargas:');
        pasos.push(`$$\\begin{aligned}${ints.map((f) => (f.tipo === 'y' ? `\\int_0^{${t(f.x)}}(${t(f.x)} - x)\\,M_0\\,dx &= ${t(f.int)}` : `\\int_0^{${t(f.x)}} M_0\\,dx &= ${t(f.int)}`)).join('\\\\ ')}\\end{aligned}$$`);
      }
      pasos.push('Condiciones de contorno en los apoyos:');
      pasos.push(`$$\\begin{aligned}${cond.map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      const res = inc.slice(0, nR).map((u) => `${u.tex} = \\mathbf{${t(R[u.k])}}${u.f ? kN : kNm}`);
      pasos.push(`Resolviendo el sistema de ${n} ecuaciones:`);
      pasos.push(`$$${res.join('\\qquad ')}$$`);
      const mom = inc.slice(0, nR).filter((u) => !u.f);
      if (mom.length) pasos.push(`Momentos de empotramiento positivos en sentido antihorario: ${mom.map((u) => `$${u.tex}$ es ${R[u.k] >= 0 ? 'antihorario' : 'horario'}`).join(', ')}.`);
      return { R };
    }

    // Fuerzas concentradas verticales (hacia arriba +) y momentos (antihorario +) que actúan sobre la viga
    const fuerzas = [{ x: xA, F: RA }, ...P.map((c) => ({ x: c.x, F: -c.Pv }))];
    if (xB !== null) fuerzas.push({ x: xB, F: RB });
    const momentos = [...Ms.map((c) => ({ x: c.x, M: c.M })), { x: xA, M: MA }];
    if (tipo === 'biempotrada') momentos.push({ x: xB, M: MB });
    const horiz = [{ x: xA, F: Hr }, ...P.map((c) => ({ x: c.x, F: c.Ph }))];

    // Esfuerzos internos: equilibrio del trozo a la izquierda de x
    const izq = (xf, x) => xf < x || (x <= 0 && xf <= 0);
    function V(x) {
      let v = 0;
      fuerzas.forEach((f) => { if (izq(f.x, x)) v += f.F; });
      Q.forEach((c) => { if (x > c.a) v -= c.q * (Math.min(x, c.b) - c.a); });
      return v;
    }
    function M(x) {
      let m = 0;
      fuerzas.forEach((f) => { if (izq(f.x, x)) m += f.F * (x - f.x); });
      Q.forEach((c) => {
        if (x > c.a) { const l = Math.min(x, c.b) - c.a; m -= c.q * l * (x - (c.a + l / 2)); }
      });
      momentos.forEach((c) => { if (izq(c.x, x)) m -= c.M; });
      return m;
    }
    function N(x) {
      let n = 0;
      horiz.forEach((f) => { if (izq(f.x, x)) n -= f.F; });
      return Math.abs(n) < 1e-12 ? 0 : n;
    }

    // 3. Tramos
    const puntos = [0, L, xA, ...(xB !== null ? [xB] : []), ...P.map((c) => c.x), ...Ms.map((c) => c.x), ...Q.flatMap((c) => [c.a, c.b])];
    const xs = [...new Set(puntos.map((x) => +x.toFixed(9)))].sort((a, b) => a - b);
    const tramos = [];
    pasos.push('<h4>3. Cortante y flector por tramos</h4>');
    pasos.push('Se corta la viga en $x$ y se plantea el equilibrio del trozo de la izquierda.');
    for (let i = 0; i < xs.length - 1; i++) {
      const x1 = xs[i], x2 = xs[i + 1];
      const xm = (x1 + x2) / 2;
      const w = Q.reduce((s, c) => s + (c.a <= xm && xm <= c.b ? c.q : 0), 0);
      const Vexact1 = V(xm) + w * (xm - x1);
      const Mexact1 = M(xm) - Vexact1 * (xm - x1) + w * (xm - x1) ** 2 / 2;
      const A = Vexact1 + w * x1, B = -w;
      const C = Mexact1 - Vexact1 * x1 - (w * x1 * x1) / 2, D = Vexact1 + w * x1, Ec = -w / 2;
      const Nt = N(xm);
      tramos.push({ x1, x2, V: [A, B], M: [C, D, Ec], N: Nt });
      const poli = (c0, c1, c2) => {
        const tz = [];
        if (Math.abs(c0) > 1e-12) tz.push(t(c0));
        if (Math.abs(c1) > 1e-12) tz.push(`${tz.length ? sg(c1) : t(c1)}\\,x`);
        if (c2 !== undefined && Math.abs(c2) > 1e-12) tz.push(`${tz.length ? sg(c2) : t(c2)}\\,x^2`);
        return tz.join(' ') || '0';
      };
      pasos.push(`<b>Tramo ${i + 1}:</b> $${t(x1)} < x < ${t(x2)}${m_}$${w ? `, con carga repartida $${t(w)}\\,\\text{kN/m}$` : ''}`);
      pasos.push(`$$\\begin{aligned}${sumH ? `N(x) &= ${t(Nt)}${kN}\\;\\text{(${Nt > 0 ? 'tracción' : Nt < 0 ? 'compresión' : 'nulo'})}\\\\ ` : ''}V(x) &= ${poli(A, B)}${kN} &\\quad V(${t(x1)}^+) &= ${t(A + B * x1)}, & V(${t(x2)}^-) &= ${t(A + B * x2)}\\\\ M(x) &= ${poli(C, D, Ec)}${kNm} &\\quad M(${t(x1)}^+) &= ${t(C + D * x1 + Ec * x1 * x1)}, & M(${t(x2)}^-) &= ${t(C + D * x2 + Ec * x2 * x2)}\\end{aligned}$$`);
      if (w && Math.abs(B) > 0) {
        const x0 = A / w;
        if (x0 > x1 + 1e-9 && x0 < x2 - 1e-9) pasos.push(`$$V(x_0) = 0 \\;\\Rightarrow\\; x_0 = \\frac{${t(A)}}{${t(w)}} = ${t(x0)}${m_} \\;\\Rightarrow\\; M(x_0) = ${t(C + D * x0 + Ec * x0 * x0)}${kNm} \\;\\text{(${w > 0 ? 'máximo' : 'mínimo'} relativo)}$$`);
      }
    }

    // 4. Máximos (malla + valores a ambos lados de los puntos singulares)
    const NM = 2000;
    const muestras = [];
    for (let i = 0; i <= NM; i++) muestras.push((L * i) / NM);
    xs.forEach((x) => { muestras.push(Math.max(0, x - 1e-9), Math.min(L, x + 1e-9)); });
    tramos.forEach((t) => { if (t.V[1]) { const x0 = -t.V[0] / t.V[1]; if (x0 > t.x1 && x0 < t.x2) muestras.push(x0); } });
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
      // Integración exacta tramo a tramo: en cada tramo M(x) = C + D·x + E·x²
      const ini = [];
      let thc = 0, yc = 0;
      const prim = (tr) => {
        const [C, D, Ec] = tr.M;
        return [(x) => (C * x + (D * x * x) / 2 + (Ec * x ** 3) / 3) / EI, (x) => ((C * x * x) / 2 + (D * x ** 3) / 6 + (Ec * x ** 4) / 12) / EI];
      };
      tramos.forEach((tr) => {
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
      if (tipo === 'biapoyada') {
        C1 = -(exacta(xB)[1] - yA) / (xB - xA); C0 = -yA - C1 * xA;
      } else { C1 = -tA; C0 = -yA - C1 * xA; }
      const giro = (x) => exacta(x)[0] + C1;
      const flex = (x) => exacta(x)[1] + C0 + C1 * x;
      // Constantes de cada tramo en EI·y' y EI·y, con x medida desde el extremo izquierdo
      const cte = tramos.map((tr, k) => {
        const [P1, P2] = prim(tr);
        return { a: EI * (ini[k].th + C1 - P1(tr.x1)), b: EI * (ini[k].y - ini[k].th * tr.x1 - P2(tr.x1) + P1(tr.x1) * tr.x1 + C0) };
      });
      // La flecha máxima está en un extremo de la viga o donde y' = 0
      const cand = [0, L];
      tramos.forEach((tr) => {
        const m = 60, dx = (tr.x2 - tr.x1) / m;
        for (let q = 0; q < m; q++) {
          let a = tr.x1 + q * dx, b = a + dx, fa = giro(a);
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
      pasos.push(`$$|y|_{\\text{máx}} = \\mathbf{${t(Math.abs(flecha.valor_mm), 3)}}\\,\\text{mm} \\;\\text{${flecha.valor_mm < 0 ? 'hacia abajo' : flecha.valor_mm > 0 ? 'hacia arriba' : ''} en } x = ${t(flecha.x)}${m_} \\;\\left(L/${flecha.valor_mm ? Math.round((L * 1000) / Math.abs(flecha.valor_mm)) : '\\infty'}\\right)$$`);
    }

    // Doble integración escrita tramo a tramo: primitivas, condiciones y constantes
    function pasosFlecha(cte, xf, EI) {
      const nt = tramos.length, Ci = (k) => `C_{${2 * k + 1}}`, Di = (k) => `C_{${2 * k + 2}}`;
      const p1 = (tr) => { const [C, D, F] = tr.M; return [[F / 3, 'x^3'], [D / 2, 'x^2'], [C, 'x']]; };
      const p2 = (tr) => { const [C, D, F] = tr.M; return [[F / 12, 'x^4'], [D / 6, 'x^3'], [C / 2, 'x^2']]; };
      const v1 = (k, x) => { const [C, D, F] = tramos[k].M; return C * x + (D * x * x) / 2 + (F * x ** 3) / 3; };
      const v2 = (k, x) => { const [C, D, F] = tramos[k].M; return (C * x * x) / 2 + (D * x ** 3) / 6 + (F * x ** 4) / 12; };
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

      const kA = donde(xA), cond = [`y(${X(xA)}) = 0:&\\quad ${e2(kA, xA)} = 0`];
      if (tipo === 'biapoyada') { const kB = donde(xB); cond.push(`y(${X(xB)}) = 0:&\\quad ${e2(kB, xB)} = 0`); }
      else cond.unshift(`y'(${X(xA)}) = 0:&\\quad ${e1(kA, xA)} = 0`);
      pasos.push(tipo === 'biapoyada' ? 'Condiciones de contorno: la flecha es nula en los dos apoyos.' : 'Condiciones de contorno: en el empotramiento A son nulos el giro y la flecha.');
      pasos.push(`$$\\begin{aligned}${cond.join('\\\\ ')}\\end{aligned}$$`);
      if (hiper) pasos.push('Las condiciones de los demás apoyos ya se usaron en el paso 2 para hallar las reacciones, así que se cumplen solas.');
      if (nt > 1) {
        pasos.push('Condiciones de continuidad: en la unión de dos tramos, el giro y la flecha valen lo mismo por los dos lados.');
        pasos.push(`$$\\begin{aligned}${tramos.slice(0, -1).map((tr, k) => `x = ${X(tr.x2)}:&\\quad ${e1(k, tr.x2)} = ${e1(k + 1, tr.x2)}\\\\ &\\quad ${e2(k, tr.x2)} = ${e2(k + 1, tr.x2)}`).join('\\\\ ')}\\end{aligned}$$`);
      }
      pasos.push(`Son ${2 * nt} ecuaciones con ${2 * nt} constantes (en $\\text{kN}\\cdot\\text{m}^2$ las impares y en $\\text{kN}\\cdot\\text{m}^3$ las pares):`);
      pasos.push(`$$\\begin{aligned}${cte.map((c, k) => `${Ci(k)} &= ${tsig(c.a)} & ${Di(k)} &= ${tsig(c.b)}`).join('\\\\ ')}\\end{aligned}$$`);

      const k = donde(xf), tr = tramos[k], c = cte[k], val = (flecha.valor_mm / 1000) * EI;
      const extremo = (xf <= 1e-9 || xf >= L - 1e-9);
      if (extremo) pasos.push(`La flecha máxima está en un extremo de la viga o en un punto con $y' = 0$. Aquí la mayor es la del extremo $x = ${t(xf)}${m_}$:`);
      else {
        pasos.push(`La flecha máxima está en un extremo de la viga o en un punto con $y' = 0$. Aquí la mayor es la del punto del tramo ${k + 1} con giro nulo:`);
        pasos.push(`$$EI\\,y' = ${suma([...p1(tr), [c.a, '']])} = 0 \\;\\Rightarrow\\; x = ${t(xf, 3)}${m_}$$`);
      }
      pasos.push(`$$EI\\,y(${t(xf, 3)}) = ${suma([...p2(tr), [c.a, 'x'], [c.b, '']])} = ${tsig(val)}\\,\\text{kN}\\cdot\\text{m}^3$$`);
      pasos.push(`$$y = \\frac{${tsig(val)}}{${t(EI, 1)}} = ${tsig(val / EI, 4)}${m_}$$`);
    }

    // Tensión normal: axil y flexión en la fibra superior e inferior de cada sección
    let sigma = null;
    const hayN = !!sumH, sinArea = hayN && !(viga.A > 0);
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
    let comprobacion = null;
    if (sigma && !sinArea && typeof viga.fy === 'number' && viga.fy > 0) {
      const fy = viga.fy, gM = viga.gM ?? 1, fyd = fy / gM, eta = sigma.valor / fyd, cumple = eta <= 1 + 1e-9;
      comprobacion = { fy, gM, fyd, eta, n: sigma.valor > 0 ? fy / sigma.valor : Infinity, cumple };
      pasos.push(`<h4>${nh++}. Comprobación frente al límite elástico</h4>`);
      pasos.push(`${viga.nombreMaterial ? viga.nombreMaterial + ': ' : ''}límite elástico $f_y = ${t(fy, 0)}\\,\\text{MPa}$, coeficiente parcial $\\gamma_M = ${t(gM)}$. Comprobación elástica de la fibra más alejada:`);
      pasos.push(`$$f_{yd} = \\frac{f_y}{\\gamma_M} = \\frac{${t(fy, 0)}}{${t(gM)}} = ${t(fyd, 1)}\\,\\text{MPa} \\qquad \\eta = \\frac{\\sigma_{\\text{máx}}}{f_{yd}} = \\frac{${t(sigma.valor, 1)}}{${t(fyd, 1)}} = \\mathbf{${t(eta * 100, 1)}\\,\\%}$$`);
      pasos.push(`$$\\sigma_{\\text{máx}} = ${t(sigma.valor, 1)}\\,\\text{MPa} ${cumple ? '\\le' : '>'} f_{yd} = ${t(fyd, 1)}\\,\\text{MPa} \\;\\Rightarrow\\; \\textbf{${cumple ? 'CUMPLE' : 'NO CUMPLE'}} \\qquad n = \\frac{f_y}{\\sigma_{\\text{máx}}} = ${sigma.valor > 0 ? t(fy / sigma.valor) : '\\infty'}$$`);
      pasos.push('Las cargas se usan tal como se introducen. Para una comprobación en estado límite último según el CTE o los Eurocódigos, mayóralas antes (1,35 las permanentes y 1,50 las variables). Solo se comprueba la tensión normal: no incluye cortante, pandeo ni vuelco lateral.');
    }
    return { ok: true, sigma, comprobacion, apoyos, hiper, tipo, L, xA, xB, lado, reacciones: { RA, RB, MA, MB, H: Hr, HB }, tramos, V, M, N, hayAxil: !!sumH, Mmax, Vmax, flecha, y, puntos: xs, pasos, fmt };
  }

  const api = { resolver, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Vigas = api;
})(this);
