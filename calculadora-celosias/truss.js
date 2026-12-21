// Motor de cálculo de celosías planas articuladas (método de rigidez + comprobación por nudos). Sin DOM.
// Unidades: coordenadas en m, fuerzas en kN, E en GPa, A en cm², I en cm⁴.
// Convenios: Fx positiva hacia la derecha; P positiva hacia abajo; N positivo = tracción.
(function (root) {
  const fmt = (v, d = 2) => { let s = (+v).toFixed(d); if (/^-0(\.0*)?$/.test(s)) s = s.slice(1); return s.replace('.', ','); };
  const t = (v, d = 2) => fmt(v, d).replace(',', '{,}');
  const sg = (v, d) => (v < 0 ? '- ' + t(-v, d) : '+ ' + t(v, d));
  const APOYOS = { libre: [0, 0], fijo: [1, 1], rodillo: [0, 1], rodilloV: [1, 0] }; // [restringe x, restringe y]

  function plantilla(tipo, L, h, n, P) {
    const nodos = [], barras = [];
    const nodo = (x, y) => (nodos.push({ x: +x.toFixed(6), y: +y.toFixed(6), apoyo: 'libre', Fx: 0, P: 0 }), nodos.length - 1);
    const barra = (i, j, g = 'alma') => barras.push({ i, j, g });
    const B = []; for (let i = 0; i <= n; i++) B.push(nodo((L * i) / n, 0));
    for (let i = 0; i < n; i++) barra(B[i], B[i + 1], 'inf');
    let T = [];
    if (tipo === 'pratt' || tipo === 'howe') {
      for (let i = 0; i <= n; i++) T.push(nodo((L * i) / n, h));
      for (let i = 0; i < n; i++) barra(T[i], T[i + 1], 'sup');
      for (let i = 0; i <= n; i++) barra(B[i], T[i]);
      for (let i = 0; i < n; i++) {
        const izq = i + 0.5 < n / 2;
        const pratt = tipo === 'pratt';
        // Pratt: diagonales que bajan hacia el centro; Howe: al revés
        if (izq === pratt) barra(T[i], B[i + 1]); else barra(B[i], T[i + 1]);
      }
    } else if (tipo === 'warren') {
      for (let i = 0; i < n; i++) T.push(nodo((L * (i + 0.5)) / n, h));
      for (let i = 0; i < n - 1; i++) barra(T[i], T[i + 1], 'sup');
      for (let i = 0; i < n; i++) { barra(B[i], T[i]); barra(T[i], B[i + 1]); }
    } else if (tipo === 'dosaguas') {
      T = [B[0]];
      for (let i = 1; i < n; i++) { const x = (L * i) / n; T.push(nodo(x, h * (1 - Math.abs(x - L / 2) / (L / 2)))); }
      T.push(B[n]);
      for (let i = 0; i < n; i++) barra(T[i], T[i + 1], 'sup');
      for (let i = 1; i < n; i++) barra(B[i], T[i]);
      for (let i = 1; i < n - 1; i++) {
        if (i < n / 2) barra(T[i], B[i + 1]); else barra(B[i], T[i + 1]);
      }
      T = T.slice(1, -1);
    }
    nodos[B[0]].apoyo = 'fijo';
    nodos[B[n]].apoyo = 'rodillo';
    T.forEach((k) => { nodos[k].P = P; });
    return { nodos, barras };
  }

  // Perfiles: c.perfiles = [{ A, I }] y cada barra lleva p (índice). Por compatibilidad, sin perfiles se usan c.A y c.I.
  function perfilesDe(c) { return Array.isArray(c.perfiles) && c.perfiles.length ? c.perfiles : [{ A: c.A, I: c.I }]; }


  function validar(c) {
    const e = [], num = (v) => typeof v === 'number' && isFinite(v);
    const nn = c.nodos.length, P = perfilesDe(c);
    if (nn < 2) e.push('Hace falta al menos 2 nudos.');
    c.nodos.forEach((n, k) => {
      if (![n.x, n.y].every(num)) e.push(`Nudo ${k + 1}: coordenadas no válidas.`);
      if (!(n.apoyo in APOYOS)) e.push(`Nudo ${k + 1}: tipo de apoyo no válido.`);
      if (![n.Fx ?? 0, n.P ?? 0].every(num)) e.push(`Nudo ${k + 1}: carga no válida.`);
    });
    const malos = new Set();
    c.barras.forEach((b, k) => {
      if (!Number.isInteger(b.i) || !Number.isInteger(b.j) || b.i < 0 || b.j < 0 || b.i >= nn || b.j >= nn) e.push(`Barra ${k + 1}: los nudos deben estar entre 1 y ${nn}.`);
      else if (b.i === b.j) e.push(`Barra ${k + 1}: une un nudo consigo mismo.`);
      else { const a = c.nodos[b.i], d = c.nodos[b.j]; if (Math.hypot(d.x - a.x, d.y - a.y) < 1e-9) e.push(`Barra ${k + 1}: longitud nula.`); }
      if (!num(b.q ?? 0)) e.push(`Barra ${k + 1}: carga repartida no válida.`);
      if (b.cable && b.q) e.push(`Barra ${k + 1}: un cable no puede llevar carga repartida (pásala a barra o pon q = 0).`);
      if (!b.cable) {
        const p = Number.isInteger(b.p) ? b.p : 0;
        if (p < 0 || p >= P.length) e.push(`Barra ${k + 1}: el perfil debe estar entre 1 y ${P.length}.`);
        else if (!(P[p].A > 0)) malos.add(p);
      }
    });
    malos.forEach((p) => e.push(P.length > 1 ? `Perfil ${p + 1}: el área A debe ser positiva.` : 'El área A de las barras debe ser positiva.'));
    if (!(c.E > 0)) e.push('E debe ser positivo.');
    if (c.barras.some((b) => b.cable) && !(c.cable && c.cable.A > 0 && c.cable.E > 0)) e.push('Faltan el diámetro o el módulo E de los cables.');
    return e;
  }
  function gauss(K, f) {
    const n = f.length, A = K.map((r, i) => [...r, f[i]]);
    const scale = Math.max(1e-30, ...K.map((r) => Math.max(...r.map(Math.abs))));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-9 * scale) return null;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = c + 1; r < n; r++) { const m = A[r][c] / A[c][c]; if (m) for (let k = c; k <= n; k++) A[r][k] -= m * A[c][k]; }
    }
    const x = new Array(n);
    for (let r = n - 1; r >= 0; r--) { let s = A[r][n]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
    return x;
  }

  function resolver(c) {
    const errores = validar(c);
    if (errores.length) return { ok: false, errores };
    const nn = c.nodos.length, nb = c.barras.length, PERF = perfilesDe(c);
    const esCable = (k) => !!c.barras[k].cable;
    const pIdx = (k) => (Number.isInteger(c.barras[k].p) ? c.barras[k].p : 0);
    const propA = (k) => (esCable(k) ? c.cable.A : PERF[pIdx(k)].A);
    const propI = (k) => (esCable(k) ? 0 : PERF[pIdx(k)].I);
    const propE = (k) => (esCable(k) ? c.cable.E : c.E);
    const geo = c.barras.map((b) => {
      const a = c.nodos[b.i], d = c.nodos[b.j];
      const dx = d.x - a.x, dy = d.y - a.y, L = Math.hypot(dx, dy);
      return { L, cs: dx / L, sn: dy / L };
    });
    const r = c.nodos.reduce((s, n) => s + APOYOS[n.apoyo][0] + APOYOS[n.apoyo][1], 0);
    const grado = nb + r - 2 * nn;
    const pasos = [];
    let nsec = 0;
    const h4 = (txt) => pasos.push(`<h4>${++nsec}. ${txt}</h4>`);
    const ncab = c.barras.filter((b) => b.cable).length;
    h4('Clasificación');
    pasos.push(`$$b + r = ${nb} + ${r} = ${nb + r} \\;${grado === 0 ? '=' : grado > 0 ? '>' : '<'}\\; 2n = 2\\cdot ${nn} = ${2 * nn}$$`);
    if (ncab) pasos.push(`Incluye ${ncab} cable${ncab > 1 ? 's' : ''}: ${ncab > 1 ? 'solo resisten' : 'solo resiste'} tracción. Si un cable fuera a quedar comprimido, se destensa (N = 0) y se vuelve a calcular sin él.`);
    let clase = grado === 0 ? 'isostática' : grado > 0 ? `hiperestática de grado ${grado}` : 'mecanismo';
    if (grado < 0) {
      pasos.push('Faltan barras o apoyos: la estructura es un <b>mecanismo</b> y no puede equilibrar cargas cualesquiera.');
      return { ok: false, errores: [`La estructura es un mecanismo (b + r = ${nb + r} < 2n = ${2 * nn}). Añade barras o apoyos.`], clase, pasos };
    }
    // Cargas repartidas → cargas equivalentes en los nudos (q·L/2 a cada extremo)
    const proy = c.qModo === 'proy';
    const Lq = (k) => (proy ? Math.abs(geo[k].L * geo[k].cs) : geo[k].L);
    const Pq = new Array(nn).fill(0);
    const cargadas = c.barras.map((b, k) => (b.q ? k : -1)).filter((k) => k >= 0);
    cargadas.forEach((k) => { const b = c.barras[k], R = b.q * Lq(k); Pq[b.i] += R / 2; Pq[b.j] += R / 2; });
    const Pt = c.nodos.map((n, k) => (n.P || 0) + Pq[k]);

    const nd = 2 * nn;
    const F = new Array(nd).fill(0);
    c.nodos.forEach((n, k) => { F[2 * k] = n.Fx || 0; F[2 * k + 1] = -Pt[k]; });
    const libres = [];
    c.nodos.forEach((n, k) => { const ap = APOYOS[n.apoyo]; if (!ap[0]) libres.push(2 * k); if (!ap[1]) libres.push(2 * k + 1); });
    const alarg = (k, u) => { const b = c.barras[k], { cs, sn } = geo[k]; return cs * (u[2 * b.j] - u[2 * b.i]) + sn * (u[2 * b.j + 1] - u[2 * b.i + 1]); };
    // Análisis lineal con las barras activas
    function analizar(activa) {
      const K = Array.from({ length: nd }, () => new Array(nd).fill(0));
      c.barras.forEach((b, k) => {
        if (!activa[k]) return;
        const { L, cs, sn } = geo[k], kk = (propE(k) * 1e6 * propA(k) * 1e-4) / L;
        const m = [[cs * cs, cs * sn], [cs * sn, sn * sn]];
        const dofs = [2 * b.i, 2 * b.i + 1, 2 * b.j, 2 * b.j + 1];
        for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) {
          const sgn = (p < 2) === (q < 2) ? 1 : -1;
          K[dofs[p]][dofs[q]] += sgn * kk * m[p % 2][q % 2];
        }
      });
      const Kr = libres.map((i) => libres.map((j) => K[i][j])), Fr = libres.map((i) => F[i]);
      const ur = libres.length ? gauss(Kr, Fr) : [];
      if (!ur) return null;
      const u = new Array(nd).fill(0); libres.forEach((i, k) => { u[i] = ur[k]; });
      const N = c.barras.map((b, k) => {
        if (!activa[k]) return 0;
        const v = ((propE(k) * 1e6 * propA(k) * 1e-4) / geo[k].L) * alarg(k, u);
        return Math.abs(v) < 1e-9 ? 0 : v;
      });
      const reac = c.nodos.map((n, k) => {
        const ap = APOYOS[n.apoyo];
        const R = [0, 1].map((d) => { const i = 2 * k + d; if (!ap[d]) return 0; let s = -F[i]; for (let j = 0; j < nd; j++) s += K[i][j] * u[j]; return Math.abs(s) < 1e-9 ? 0 : s; });
        return { Rx: R[0], Ry: R[1], apoyo: n.apoyo };
      });
      return { u, N, reac };
    }
    // Iteración de cables: se destensa el más comprimido; se vuelve a tensar uno destensado que se alargaría
    const activa = c.barras.map(() => true);
    let sol = null, iter = 0;
    for (; iter < 60; iter++) {
      sol = analizar(activa);
      if (!sol) break;
      let peorC = -1, vmin = -1e-7;
      c.barras.forEach((b, k) => { if (b.cable && activa[k] && sol.N[k] < vmin) { vmin = sol.N[k]; peorC = k; } });
      if (peorC >= 0) { activa[peorC] = false; continue; }
      let ret = -1;
      c.barras.forEach((b, k) => { if (b.cable && !activa[k] && ret < 0 && alarg(k, sol.u) > 1e-9) ret = k; });
      if (ret >= 0) { activa[ret] = true; continue; }
      break;
    }
    const flojos = c.barras.map((b, k) => (b.cable && !activa[k] ? k : -1)).filter((k) => k >= 0);
    if (!sol) {
      clase = 'mecanismo (inestable)';
      const extra = flojos.length ? ` Con cargas así, ${flojos.length > 1 ? 'los cables' : 'el cable'} ${flojos.map((k) => k + 1).join(', ')} ${flojos.length > 1 ? 'quedarían destensados' : 'quedaría destensado'} y la estructura no se sostiene: cámbialo por una barra o cambia su posición.` : '';
      return { ok: false, errores: [(flojos.length ? 'La estructura es inestable con los cables destensados.' : 'La estructura es inestable aunque el recuento b + r = 2n se cumpla: revisa que no haya cuadriláteros sin diagonal o apoyos alineados.') + extra], clase, pasos };
    }
    const { u, N, reac } = sol;
    if (flojos.length) {
      const g2 = nb - flojos.length + r - 2 * nn;
      clase = g2 === 0 ? 'isostática' : `hiperestática de grado ${g2}`;
      pasos.push(`Cable${flojos.length > 1 ? 's' : ''} destensado${flojos.length > 1 ? 's' : ''}: ${flojos.map((k) => `$N_{${k + 1}} = 0$`).join(', ')}. Con los elementos que quedan activos: $b + r = ${nb - flojos.length + r}$ frente a $2n = ${2 * nn}$.`);
    }

    pasos.push(`La celosía es <b>${clase}</b>.${grado > 0 ? ' Los esfuerzos se obtienen por el método de rigidez (compatibilidad de desplazamientos con EA).' : ''}`);

    const hiperest = nb - flojos.length + r - 2 * nn > 0;

    // Cargas repartidas
    if (cargadas.length) {
      h4('Cargas repartidas pasadas a los nudos');
      pasos.push(`Las barras de una celosía solo pueden recibir cargas en los nudos, así que cada carga repartida $q$ se sustituye por su resultante repartida a partes iguales entre los dos extremos de la barra${proy ? ', con $q$ medida por metro de proyección horizontal ($L_x$)' : ', con $q$ medida por metro de barra'}:`);
      pasos.push(`$$P_i = P_j = \\frac{q\\,${proy ? 'L_x' : 'L'}}{2}$$`);
      cargadas.forEach((k) => {
        const b = c.barras[k], Lr = Lq(k), R2 = (b.q * Lr) / 2;
        pasos.push(`$$\\text{Barra } ${k + 1}\\;(${b.i + 1}\\text{-}${b.j + 1}):\\quad \\frac{${t(b.q)}\\cdot ${t(Lr, 3)}}{2} = \\mathbf{${t(R2)}}\\,\\text{kN} \\text{ en los nudos } ${b.i + 1} \\text{ y } ${b.j + 1}$$`);
      });
      const tocados = c.nodos.map((n, k) => (Math.abs(Pq[k]) > 1e-12 ? k : -1)).filter((k) => k >= 0);
      pasos.push('Carga vertical total en cada nudo afectado (la propia del nudo más la que le llega de las barras):');
      pasos.push(`$$\\begin{aligned}${tocados.map((k) => `P_{${k + 1}} &= ${t(c.nodos[k].P || 0)} ${sg(Pq[k])} = \\mathbf{${t(Pt[k])}}\\,\\text{kN}`).join('\\\\ ')}\\end{aligned}$$`);
      const Mq = cargadas.map((k) => ({ k, M: (Math.abs(c.barras[k].q) * Lq(k) * geo[k].L) / 8 }));
      const mm = Mq.reduce((a, x) => (x.M > a.M ? x : a), Mq[0]);
      pasos.push(`Ojo: además, cada barra cargada trabaja a flexión entre sus extremos, como una viga biapoyada (en la barra ${mm.k + 1}, $M_{\\text{máx}} \\approx q\\,${proy ? 'L_x' : 'L'}\\,L/8 = ${t(mm.M)}\\,\\text{kN}\\cdot\\text{m}$). Esa flexión no se incluye en este cálculo de celosía.`);
    }

    // Reacciones con equilibrio global
    h4('Reacciones (equilibrio global)');
    const sopo = reac.map((R, k) => ({ ...R, k })).filter((R) => R.apoyo !== 'libre');
    const sFx = c.nodos.reduce((s, n) => s + (n.Fx || 0), 0), sP = Pt.reduce((s, v) => s + v, 0);
    if (sopo.length) {
      pasosReacciones();
      const sRx = sopo.reduce((s, R) => s + R.Rx, 0), sRy = sopo.reduce((s, R) => s + R.Ry, 0);
      pasos.push('Comprobación del equilibrio global:');
      pasos.push(`$$\\begin{aligned}\\textstyle\\sum R_x + \\sum F_x &= ${t(sRx)} ${sg(sFx)} = ${t(sRx + sFx)} \\;\\checkmark\\\\ \\textstyle\\sum R_y - \\sum P &= ${t(sRy)} - ${t(sP)} = ${t(sRy - sP)} \\;\\checkmark\\end{aligned}$$`);
    }

    h4('Método de los nudos');
    pasosNudos();

    // Reacciones: ecuaciones de equilibrio global con las reacciones como incógnitas
    function pasosReacciones() {
      const inc = [];
      sopo.forEach((R) => { const ap = APOYOS[R.apoyo]; if (ap[0]) inc.push({ k: R.k, d: 'x', v: R.Rx }); if (ap[1]) inc.push({ k: R.k, d: 'y', v: R.Ry }); });
      const nom = (q) => `R_{${q.d}${q.k + 1}}`, res = (q) => `${nom(q)} = \\mathbf{${t(q.v)}}\\,\\text{kN}`;
      // Momentos respecto al apoyo fijo si lo hay: así desaparecen sus dos reacciones
      const O = (sopo.find((R) => R.apoyo === 'fijo') || sopo[0]).k, o = c.nodos[O];
      const brazo = (q) => (q.d === 'y' ? c.nodos[q.k].x - o.x : -(c.nodos[q.k].y - o.y));
      const signo = (coef, sim, prim) => `${coef < 0 ? '-' : prim ? '' : '+'} ${Math.abs(Math.abs(coef) - 1) < 1e-9 ? '' : t(Math.abs(coef)) + '\\,'}${sim}`;
      const terminos = (d) => inc.filter((q) => q.d === d).map((q, i) => signo(1, nom(q), !i)).join(' ');
      const conM = inc.filter((q) => Math.abs(brazo(q)) > 1e-9);
      const cargasM = [];
      let sM = 0;
      c.nodos.forEach((n, k) => {
        const dx = n.x - o.x, dy = n.y - o.y, fx = n.Fx || 0;
        const pon = (f, b) => { if (Math.abs(f * b) < 1e-9) return; const m = -f * b; sM += m; cargasM.push(`${m < 0 ? '-' : '+'} ${t(Math.abs(f))}\\cdot ${t(Math.abs(b))}`); };
        pon(Pt[k], dx); pon(fx, dy);
      });
      pasos.push(`Se aísla la celosía completa. ${sopo.map((R) => `El nudo ${R.k + 1} es ${R.apoyo === 'fijo' ? 'un apoyo fijo, con reacción horizontal y vertical' : R.apoyo === 'rodillo' ? 'un rodillo, con reacción solo vertical' : 'un rodillo vertical, con reacción solo horizontal'}`).join('. ')}. Las reacciones se suponen hacia la derecha y hacia arriba; los momentos, positivos en sentido antihorario.`);
      const izqM = conM.map((q, i) => signo(brazo(q), nom(q), !i)).join(' ') || '0';
      const filas = [];
      for (let i = 0; i < cargasM.length; i += 4) filas.push(cargasM.slice(i, i + 4).join(' '));
      const eqM = `\\textstyle\\sum M_{${O + 1}} = 0:&\\quad ${izqM}${filas.length ? ' ' + filas.join('\\\\ &\\quad ') : ''} = 0`;
      const eqF = (d, F0) => `\\textstyle\\sum F_${d} = 0:&\\quad ${terminos(d) || '0'}${Math.abs(F0) > 1e-9 ? ' ' + sg(F0) : ''} = 0`;
      if (inc.length === 3 && conM.length === 1) {
        const q = conM[0], b = brazo(q);
        pasos.push(`Momentos respecto al nudo ${O + 1}: solo queda una incógnita, $${nom(q)}$.`);
        pasos.push(`$$\\begin{aligned}${eqM}\\end{aligned}$$`);
        pasos.push(`$$${t(b)}\\,${nom(q)} ${sg(sM)} = 0 \\;\\Rightarrow\\; ${res(q)}$$`);
        const uno = (d, F0) => {
          const qs = inc.filter((w) => w.d === d);
          if (!qs.length) return;
          const resto = qs.filter((w) => w !== q);
          pasos.push(`$$\\begin{aligned}${eqF(d, F0)}${resto.length ? ` \\;\\Rightarrow\\; ${resto.map(res).join(',\\; ')}` : ' \\;\\checkmark'}\\end{aligned}$$`);
        };
        uno('x', sFx); uno('y', -sP);
      } else {
        pasos.push(`Hay ${inc.length} reacciones y 3 ecuaciones de equilibrio global:`);
        pasos.push(`$$\\begin{aligned}${eqF('x', sFx)}\\\\ ${eqF('y', -sP)}\\\\ ${eqM}\\end{aligned}$$`);
        pasos.push(inc.length === 3 ? 'Resolviendo el sistema:' : inc.length > 3 ? `${inc.length === 4 ? 'Falta 1 ecuación, que no sale' : `Faltan ${inc.length - 3} ecuaciones, que no salen`} de la celosía completa. Las reacciones se obtienen resolviendo a la vez el equilibrio de todos los nudos${hiperest ? ' y la compatibilidad de desplazamientos (método de rigidez)' : ''}:` : 'Resolviendo:');
        pasos.push(`$$\\begin{aligned}${inc.map((q) => res(q).replace(' = ', ' &= ')).join('\\\\ ')}\\end{aligned}$$`);
      }
    }

    // Nudos en un orden que se puede seguir a mano: barras nulas y luego nudos con dos incógnitas como máximo
    function pasosNudos() {
      const sabida = new Array(nb).fill(false);
      flojos.forEach((k) => { sabida[k] = true; });
      const conc = c.nodos.map((n, k) => c.barras.map((b, m) => (b.i === k || b.j === k ? m : -1)).filter((m) => m >= 0));
      const dir = (k, m) => { const { cs, sn } = geo[m], s = c.barras[m].i === k ? 1 : -1; return [s * cs, s * sn]; };
      const paral = (a, b) => Math.abs(a[0] * b[1] - a[1] * b[0]) < 1e-7;
      const fext = c.nodos.map((n, k) => [(n.Fx || 0) + reac[k].Rx, -Pt[k] + reac[k].Ry]);
      const Nm = (m) => `N_{${m + 1}}`;
      const lista = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} y ${v[v.length - 1]}`);
      pasos.push('Cada barra se supone a tracción: tira del nudo hacia fuera con su esfuerzo $N$. Si sale negativo, está comprimida.');

      // Barras de esfuerzo nulo que se ven sin calcular
      const nulas = [];
      for (let cambio = true; cambio;) {
        cambio = false;
        for (let k = 0; k < nn; k++) {
          const viv = conc[k].filter((m) => !sabida[m]);
          if (!viv.length || viv.length > 3 || conc[k].some((m) => sabida[m] && Math.abs(N[m]) > 1e-7)) continue;
          const d = viv.map((m) => dir(k, m)), F0 = fext[k], libre = Math.hypot(...F0) < 1e-7;
          const nula = (ms, por) => { ms.forEach((m) => { sabida[m] = true; }); nulas.push(`Nudo ${k + 1}: ${por}, así que ${ms.map((m) => `$${Nm(m)} = 0$`).join(' y ')}.`); cambio = true; };
          if (viv.length === 1 && libre) nula(viv, 'solo queda una barra y no hay fuerza exterior');
          else if (viv.length === 2 && !paral(d[0], d[1])) {
            if (libre) nula(viv, 'dos barras no alineadas y ninguna fuerza exterior');
            else for (const i of [0, 1]) if (paral(d[1 - i], F0)) { nula([viv[i]], `la fuerza exterior lleva la dirección de la barra ${viv[1 - i] + 1}`); break; }
          } else if (viv.length === 3 && libre) {
            for (const i of [0, 1, 2]) { const [a, b] = [0, 1, 2].filter((q) => q !== i); if (paral(d[a], d[b]) && !paral(d[a], d[i])) { nula([viv[i]], `sin fuerza exterior y con las barras ${viv[a] + 1} y ${viv[b] + 1} alineadas`); break; } }
          }
        }
      }
      if (nulas.length) {
        pasos.push('<b>Barras de esfuerzo nulo.</b> Se ven antes de calcular, mirando el equilibrio de algunos nudos (fuerza exterior = carga más reacción):');
        nulas.forEach((x) => pasos.push(x));
      }
      pasos.push('<b>Orden de resolución.</b> Cada nudo da dos ecuaciones, así que se avanza siempre por uno con dos barras desconocidas como máximo.');

      // Ecuación de un nudo en una dirección: incógnitas con símbolo y valores conocidos ya sustituidos
      const ecuacion = (k, d, inc) => {
        const tz = [];
        const pon = (v, cuerpo) => tz.push(`${v < 0 ? '-' : tz.length ? '+' : ''} ${cuerpo}`.trim());
        const coef = (v) => (Math.abs(Math.abs(v) - 1) < 1e-9 ? '' : t(Math.abs(v), 3));
        inc.forEach((m) => { const v = dir(k, m)[d]; if (Math.abs(v) > 1e-9) pon(v, `${coef(v)}${coef(v) ? '\\,' : ''}${Nm(m)}`); });
        conc[k].forEach((m) => {
          if (inc.includes(m) || Math.abs(N[m]) < 1e-7) return;
          const v = dir(k, m)[d]; if (Math.abs(v) < 1e-9) return;
          const val = N[m] < 0 ? `(${t(N[m])})` : t(N[m]);
          pon(v, `${coef(v)}${coef(v) ? '\\cdot ' : ''}${val}`);
        });
        if (Math.abs(fext[k][d]) > 1e-9) pon(fext[k][d], t(Math.abs(fext[k][d])));
        return `\\textstyle\\sum F_${'xy'[d]} &= ${tz.length ? tz.join(' ') + ' = 0' : '0 \\;\\checkmark'}`;
      };
      const hecho = new Array(nn).fill(false);
      let pend = nb - sabida.filter(Boolean).length;
      while (pend > 0) {
        let sig = -1, inc = [];
        for (let k = 0; k < nn && sig < 0; k++) {
          const v = conc[k].filter((m) => !sabida[m]);
          if (v.length === 1 || (v.length === 2 && !paral(dir(k, v[0]), dir(k, v[1])))) { sig = k; inc = v; }
        }
        if (sig < 0) {
          // Ningún nudo se puede despejar solo: hace falta una barra obtenida por otro camino
          let m = -1;
          const cands = c.nodos.map((n, k) => conc[k].filter((q) => !sabida[q])).filter((v) => v.length).sort((a, b) => a.length - b.length).flat();
          if (!hiperest) m = cands.find((q) => buscarCorte(c, { flojos }, q)) ?? -1;
          const porRitter = m >= 0;
          if (m < 0) m = cands[0];
          pasos.push(`Todos los nudos que quedan tienen más incógnitas que ecuaciones útiles. ${hiperest ? 'La celosía es hiperestática y el equilibrio no basta: el esfuerzo de una barra se toma del método de rigidez' : porRitter ? `Se obtiene antes una barra por el método de las secciones (elige la barra ${m + 1} en el apartado de Ritter para ver el corte)` : 'Hay que plantear a la vez las ecuaciones de varios nudos; al resolver ese sistema se obtiene'}: $${Nm(m)} = \\mathbf{${t(N[m])}}\\,\\text{kN}$.`);
          sabida[m] = true; pend--;
          continue;
        }
        const n = c.nodos[sig], ya = conc[sig].filter((m) => sabida[m]);
        const usa = (d) => inc.filter((m) => Math.abs(dir(sig, m)[d]) > 1e-9).length;
        // primero la ecuación con una sola incógnita
        const orden = usa(1) === 1 && usa(0) !== 1 ? [1, 0] : [0, 1];
        pasos.push(`<b>Nudo ${sig + 1}</b> $(${t(n.x)};\\,${t(n.y)})$. ${inc.length > 1 ? 'Incógnitas' : 'Incógnita'}: ${lista(inc.map((m) => `$${Nm(m)}$`))}.${ya.length ? ` Ya se conocen: ${ya.map((m) => `$${Nm(m)} = ${t(N[m])}$`).join(', ')}.` : ''}`);
        pasos.push(`$$\\begin{aligned}${orden.map((d) => ecuacion(sig, d, inc)).join('\\\\ ')}\\end{aligned}$$`);
        const sale = inc.slice().sort((a, b) => (Math.abs(dir(sig, b)[orden[0]]) > 1e-9) - (Math.abs(dir(sig, a)[orden[0]]) > 1e-9));
        pasos.push(`$$\\Rightarrow\\quad ${sale.map((m) => `${Nm(m)} = \\mathbf{${t(N[m])}}\\,\\text{kN}${Math.abs(N[m]) < 5e-3 ? '' : N[m] > 0 ? '\\;\\text{(tracción)}' : '\\;\\text{(compresión)}'}`).join(',\\quad ')}$$`);
        inc.forEach((m) => { sabida[m] = true; pend--; });
        hecho[sig] = true;
      }
      const resto = hecho.map((h, k) => (!h && conc[k].length ? k + 1 : 0)).filter(Boolean);
      if (resto.length) pasos.push(`Comprobación: en ${resto.length > 1 ? 'los nudos' : 'el nudo'} ${lista(resto)} ya se conocen todas las barras, y sus dos ecuaciones de equilibrio también se cumplen $\\checkmark$`);
    }

    // Dimensionado
    const res = { ok: true, clase, grado, N, geo, reac, flojos, Pt, Pq, u: u.map((v) => v * 1000), pasos };
    const usados = [...new Set(c.barras.map((b, k) => (b.cable ? -1 : pIdx(k))).filter((p) => p >= 0))].sort((a, b) => a - b);
    const conI = usados.some((p) => PERF[p].I > 0);
    if (c.fy > 0 || conI) {
      h4('Comprobación de las barras');
      const nomP = (p) => (PERF.length > 1 ? `\\text{P}${p + 1}` : '');
      pasos.push(`Tensión normal${conI ? ' y pandeo de Euler de las barras comprimidas (biarticuladas)' : ''}, con el perfil de cada barra:`);
      pasos.push(`$$\\sigma = \\frac{N}{A} \\qquad${conI ? ' N_{cr} = \\frac{\\pi^2 E\\, I_{\\text{mín}}}{L^2}' : ''}$$`);
      usados.forEach((p) => pasos.push(`${PERF.length > 1 ? `Perfil ${p + 1}: ` : 'Perfil: '}$A${nomP(p) ? `_{${nomP(p)}}` : ''} = ${t(PERF[p].A)}\\,\\text{cm}^2$${PERF[p].I > 0 ? `, $I_{\\text{mín}${nomP(p) ? ',' + nomP(p) : ''}} = ${t(PERF[p].I)}\\,\\text{cm}^4$` : ''}${PERF.length > 1 ? ` (barras ${c.barras.map((b, k) => (!b.cable && pIdx(k) === p ? k + 1 : 0)).filter(Boolean).join(', ')})` : ''}.`));
      if (ncab) pasos.push(`Cables: $A = ${t(c.cable.A, 3)}\\,\\text{cm}^2$, comprobados frente a su resistencia $f_u = ${t(c.cable.fu, 0)}\\,\\text{MPa}$ y sin pandeo.`);
      res.barras = c.barras.map((b, k) => {
        const cab = esCable(k), A = propA(k), I = propI(k), lim = cab ? c.cable.fu : c.fy;
        const sigma = (N[k] * 10) / A; // MPa (kN/cm² ×10)
        const Ncr = !cab && I > 0 ? (Math.PI ** 2 * c.E * 1e6 * I * 1e-8) / geo[k].L ** 2 : null;
        const uT = lim > 0 ? Math.abs(sigma) / lim : null;
        const uP = N[k] < 0 && Ncr ? -N[k] / Ncr : null;
        const util = Math.max(uT || 0, uP || 0);
        return { sigma, Ncr, uT, uP, util, A, I, perfil: cab ? null : pIdx(k) };
      });
      let peor = 0; res.barras.forEach((x, k) => { if (x.util > res.barras[peor].util) peor = k; });
      const x = res.barras[peor];
      if (nb) {
        const pc = esCable(peor), fl = pc ? 'f_u' : 'f_y', lim = pc ? c.cable.fu : c.fy;
        pasos.push(`${pc ? 'Elemento más solicitado (cable)' : 'Barra más solicitada'}: <b>${peor + 1}</b>${!pc && PERF.length > 1 ? ` (perfil ${pIdx(peor) + 1})` : ''}, con $N = ${t(N[peor])}\\,\\text{kN}$ y $L = ${t(geo[peor].L, 3)}\\,\\text{m}$:`);
        pasos.push(`$$\\sigma = \\frac{${t(N[peor])}\\cdot 10^{3}\\,\\text{N}}{${t(propA(peor), 3)}\\cdot 10^{2}\\,\\text{mm}^2} = \\mathbf{${t(x.sigma, 1)}}\\,\\text{MPa}${x.uT !== null ? ` \\;\\Rightarrow\\; \\frac{|\\sigma|}{${fl}} = \\frac{${t(Math.abs(x.sigma), 1)}}{${t(lim, 0)}} = ${t(x.uT * 100, 0)}\\,\\%` : ''}$$`);
        if (x.Ncr !== null && N[peor] < 0) pasos.push(`$$N_{cr} = \\frac{\\pi^2\\cdot ${t(c.E, 0)}\\cdot 10^{6}\\cdot ${t(x.I)}\\cdot 10^{-8}}{${t(geo[peor].L, 3)}^2} = \\mathbf{${t(x.Ncr, 1)}}\\,\\text{kN} \\;\\Rightarrow\\; \\frac{|N|}{N_{cr}} = ${t(x.uP * 100, 0)}\\,\\%$$`);
        pasos.push(x.util <= 1 ? 'Todas las barras cumplen (utilización $\\le 100\\,\\%$), sin coeficientes de seguridad.' : `<b>Hay barras que no cumplen</b> (utilización $> 100\\,\\%$): aumenta ${PERF.length > 1 ? 'su perfil' : 'la sección'}.`);
      }
      res.peor = peor;
    }
    return res;
  }

  // ---- Método de las secciones (Ritter) ----
  // Busca un corte que atraviese exactamente 3 barras activas, incluida m, y que permita despejar N_m con una sola ecuación.
  const cruz = (ax, ay, bx, by) => ax * by - ay * bx;
  function rectas(c, k) { const b = c.barras[k], a = c.nodos[b.i], d = c.nodos[b.j]; return { p: [a.x, a.y], v: [d.x - a.x, d.y - a.y] }; }
  // Intersección de las rectas de dos barras (null si son paralelas)
  function cruce(c, a, b) {
    const A = rectas(c, a), B = rectas(c, b), den = cruz(A.v[0], A.v[1], B.v[0], B.v[1]);
    const la = Math.hypot(...A.v), lb = Math.hypot(...B.v);
    if (Math.abs(den) < 1e-9 * la * lb) return null;
    const s = cruz(B.p[0] - A.p[0], B.p[1] - A.p[1], B.v[0], B.v[1]) / den;
    return [A.p[0] + s * A.v[0], A.p[1] + s * A.v[1]];
  }
  // ¿Se puede despejar la barra x con las otras dos y, z cortadas?
  function despejable(c, x, y, z) {
    const O = cruce(c, y, z), X = rectas(c, x), lx = Math.hypot(...X.v);
    if (O) return Math.abs(cruz(X.p[0] - O[0], X.p[1] - O[1], X.v[0] / lx, X.v[1] / lx)) > 1e-6;
    const Y = rectas(c, y), ly = Math.hypot(...Y.v);
    return Math.abs(cruz(Y.v[0] / ly, Y.v[1] / ly, X.v[0] / lx, X.v[1] / lx)) > 1e-6;
  }
  function buscarCorte(c, res, m) {
    const nn = c.nodos.length, act = c.barras.map((b, k) => !res.flojos.includes(k));
    if (!act[m]) return null;
    const ady = c.nodos.map(() => []);
    c.barras.forEach((b, k) => { if (act[k]) { ady[b.i].push([b.j, k]); ady[b.j].push([b.i, k]); } });
    const mid = (k) => { const b = c.barras[k], a = c.nodos[b.i], d = c.nodos[b.j]; return [(a.x + d.x) / 2, (a.y + d.y) / 2]; };
    const M0 = mid(m);
    let mejor = null;
    for (let a = 0; a < c.barras.length; a++) {
      if (a === m || !act[a]) continue;
      for (let b = a + 1; b < c.barras.length; b++) {
        if (b === m || !act[b]) continue;
        const fuera = new Set([m, a, b]), lado = new Array(nn).fill(false), pila = [c.barras[m].i];
        lado[c.barras[m].i] = true;
        while (pila.length) { const v = pila.pop(); for (const [w, k] of ady[v]) if (!fuera.has(k) && !lado[w]) { lado[w] = true; pila.push(w); } }
        if (lado[c.barras[m].j]) continue;
        if (lado[c.barras[a].i] === lado[c.barras[a].j] || lado[c.barras[b].i] === lado[c.barras[b].j]) continue;
        if (!despejable(c, m, a, b)) continue;
        const nS = lado.filter(Boolean).length, nO = nn - nS;
        const da = Math.hypot(mid(a)[0] - M0[0], mid(a)[1] - M0[1]), db = Math.hypot(mid(b)[0] - M0[0], mid(b)[1] - M0[1]);
        const score = da + db + (Math.min(nS, nO) === 1 ? 1e6 : 0);
        if (!mejor || score < mejor.score - 1e-9) mejor = { score, barras: [m, a, b], lado };
      }
    }
    return mejor;
  }

  function ritter(c, res, m) {
    if (!res || !res.ok || !(m >= 0 && m < c.barras.length)) return { ok: false, pasos: [] };
    const pasos = [`<h4>Barra ${m + 1} por el método de las secciones (Ritter)</h4>`];
    if (res.flojos.includes(m)) { pasos.push(`La barra ${m + 1} es un cable destensado: $N_{${m + 1}} = 0$.`); return { ok: false, pasos }; }
    const corte = buscarCorte(c, res, m);
    if (!corte) {
      pasos.push(`No hay ningún corte que atraviese solo tres barras, una de ellas la ${m + 1}, y que permita despejarla con una ecuación. Para esta barra usa el método de los nudos.`);
      return { ok: false, pasos };
    }
    // Se estudia la parte con menos fuerzas exteriores
    const nn = c.nodos.length;
    const fext = (k) => { const n = c.nodos[k], R = res.reac[k]; return [(n.Fx || 0) + R.Rx, -res.Pt[k] + R.Ry]; };
    const cuenta = (S) => S.reduce((s, k) => s + fext(k).filter((v) => Math.abs(v) > 1e-9).length, 0);
    const A = [], B = []; for (let k = 0; k < nn; k++) (corte.lado[k] ? A : B).push(k);
    const S = cuenta(B) < cuenta(A) || (cuenta(B) === cuenta(A) && B.length < A.length) ? B : A;
    const enS = new Array(nn).fill(false); S.forEach((k) => { enS[k] = true; });
    const ext = S.map((k) => ({ k, n: c.nodos[k], f: fext(k) })).filter((e) => Math.abs(e.f[0]) > 1e-9 || Math.abs(e.f[1]) > 1e-9);
    // Para cada barra cortada: nudo en la parte (s) y vector unitario hacia fuera (hacia el nudo del otro lado)
    const info = (k) => { const b = c.barras[k], si = enS[b.i], s = si ? b.i : b.j, o = si ? b.j : b.i, a = c.nodos[s], d = c.nodos[o], L = Math.hypot(d.x - a.x, d.y - a.y); return { s, o, e: [(d.x - a.x) / L, (d.y - a.y) / L] }; };
    const [x0, a0, b0] = corte.barras;
    const nomS = S.length === 1 ? `el nudo ${S[0] + 1}` : `los nudos ${S.map((k) => k + 1).join(', ')}`;
    pasos.push(`Se corta la celosía por las barras <b>${x0 + 1}</b>, ${a0 + 1} y ${b0 + 1}, y se aísla la parte formada por ${nomS}. Esa parte está en equilibrio con las cargas y reacciones que actúan sobre ella y con los esfuerzos de las tres barras cortadas. Cada barra cortada se supone a <b>tracción</b>: tira de la parte hacia fuera, hacia el nudo del otro lado. Si sale negativo, está comprimida.`);
    if (ext.length) pasos.push(`Fuerzas exteriores sobre esta parte (cargas en los nudos${res.Pq.some((v) => v) ? ', incluidas las de las cargas repartidas,' : ''} más reacciones), en kN:`);
    if (ext.length) pasos.push(`$$\\begin{aligned}${ext.map((e) => `\\text{Nudo } ${e.k + 1}\\;(${t(e.n.x)};\\,${t(e.n.y)}):&\\quad ${[Math.abs(e.f[0]) > 1e-9 ? `F_x = ${t(e.f[0])}` : '', Math.abs(e.f[1]) > 1e-9 ? `F_y = ${t(e.f[1])}` : ''].filter(Boolean).join(',\\; ')}`).join('\\\\ ')}\\end{aligned}$$`);
    else pasos.push('Sobre esta parte no actúa ninguna carga ni reacción.');
    const par = (v) => (v < 0 ? `(${t(v)})` : t(v));
    const valores = {};
    const orden = [x0, a0, b0];
    orden.forEach((x, idx) => {
      const [y, z] = orden.filter((w) => w !== x);
      if (idx === 1) pasos.push('Con el mismo corte se obtienen también las otras dos barras cortadas:');
      if (!despejable(c, x, y, z)) { pasos.push(`$N_{${x + 1}}$ no se puede despejar con una sola ecuación de este corte: las barras ${y + 1} y ${z + 1} se cruzan sobre la recta de la barra ${x + 1}.`); return; }
      const O = cruce(c, y, z), I = info(x), sx = c.nodos[I.s];
      let val;
      if (O) {
        const terms = [];
        let Mext = 0;
        ext.forEach((e) => {
          const dx = e.n.x - O[0], dy = e.n.y - O[1];
          if (Math.abs(e.f[1]) > 1e-9 && Math.abs(dx) > 1e-9) { terms.push(['+', `${par(e.f[1])}\\cdot ${par(dx)}`]); Mext += e.f[1] * dx; }
          if (Math.abs(e.f[0]) > 1e-9 && Math.abs(dy) > 1e-9) { terms.push(['-', `${par(e.f[0])}\\cdot ${par(dy)}`]); Mext -= e.f[0] * dy; }
        });
        const dxs = sx.x - O[0], dys = sx.y - O[1], arm = cruz(dxs, dys, I.e[0], I.e[1]);
        val = -Mext / arm;
        const sum = terms.length ? terms.map(([sgn, s], j) => (j ? ` ${sgn} ${s}` : sgn === '-' ? `-${s}` : s)).join('') + ` = ${t(Mext)}` : '0';
        pasos.push(`<b>Barra ${x + 1}</b>: momentos respecto al <b>punto de Ritter</b> $O = (${t(O[0])};\\,${t(O[1])})\\,\\text{m}$, donde se cruzan las rectas de las barras ${y + 1} y ${z + 1}, que así no dan momento (antihorario positivo, $M = F_y\\,\\Delta x - F_x\\,\\Delta y$):`);
        pasos.push(`$$\\textstyle\\sum M_O^{\\text{ext}} = ${sum}\\,\\text{kN}\\cdot\\text{m}$$`);
        pasos.push(`Brazo con signo de $N_{${x + 1}}$, que actúa en el nudo ${I.s + 1} con dirección $\\vec e = (${t(I.e[0], 3)};\\,${t(I.e[1], 3)})$:`);
        pasos.push(`$$d_{${x + 1}} = (x_{${I.s + 1}} - x_O)\\,e_y - (y_{${I.s + 1}} - y_O)\\,e_x = ${par(dxs)}\\cdot ${par(I.e[1])} - ${par(dys)}\\cdot ${par(I.e[0])} = ${t(arm, 3)}\\,\\text{m}$$`);
        pasos.push(`$$\\textstyle\\sum M_O = 0:\\quad ${t(arm, 3)}\\,N_{${x + 1}} ${sg(Mext)} = 0 \\;\\Rightarrow\\; N_{${x + 1}} = \\mathbf{${t(val)}}\\,\\text{kN}$$`);
      } else {
        const Y = rectas(c, y), ly = Math.hypot(...Y.v);
        let n = [-Y.v[1] / ly, Y.v[0] / ly];
        if (Math.abs(n[1]) > 1e-9 ? n[1] < 0 : n[0] < 0) n = [-n[0], -n[1]];
        const vert = Math.abs(n[0]) < 1e-9, hor = Math.abs(n[1]) < 1e-9;
        const nom = vert ? 'F_y' : hor ? 'F_x' : 'F_{\\perp}';
        let Fn = 0; const terms = [];
        ext.forEach((e) => { const v = e.f[0] * n[0] + e.f[1] * n[1]; if (Math.abs(v) > 1e-9) { Fn += v; terms.push(par(v)); } });
        const en = I.e[0] * n[0] + I.e[1] * n[1];
        val = -Fn / en;
        pasos.push(`<b>Barra ${x + 1}</b>: las barras ${y + 1} y ${z + 1} son paralelas, así que no hay punto de Ritter. Se proyectan las fuerzas en la dirección perpendicular a ellas${vert ? ' (vertical)' : hor ? ' (horizontal)' : `, $\\vec n = (${t(n[0], 3)};\\,${t(n[1], 3)})$`}, en la que esas dos barras no dan componente:`);
        pasos.push(`$$\\textstyle\\sum ${nom} = 0:\\quad ${t(en, 3)}\\,N_{${x + 1}} ${terms.length ? '+ ' + terms.join(' + ') : ''} = 0 \\;\\Rightarrow\\; N_{${x + 1}} = \\mathbf{${t(val)}}\\,\\text{kN}$$`);
      }
      valores[x] = val;
      const ok = Math.abs(val - res.N[x]) <= 1e-3 * Math.max(1, Math.abs(res.N[x]));
      pasos.push(`${Math.abs(val) < 1e-6 ? 'Barra sin esfuerzo' : val > 0 ? 'Tracción' : 'Compresión'}. ${ok ? `Coincide con el método de los nudos ($N_{${x + 1}} = ${t(res.N[x])}$) $\\checkmark$` : `<b>No coincide</b> con el método de los nudos ($N_{${x + 1}} = ${t(res.N[x])}$).`}`);
    });
    const O = cruce(c, a0, b0);
    return { ok: true, pasos, corte: { barras: corte.barras, lado: S, O }, valores };
  }
  const api = { resolver, ritter, plantilla, APOYOS, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Cerchas = api;
})(this);
