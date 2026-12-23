// Ciclo Rankine: simple, con recalentamiento y con regeneración (hasta tres calentadores).
// Sin DOM: resuelve estados, fracciones de extracción, balances y la resolución paso a paso en LaTeX.
// Unidades internas: p en MPa, T en K, h en kJ/kg. Propiedades del agua: IAPWS-IF97 (if97.js).
(function (g) {
  const W = g.IF97 || require('../tablas-vapor-agua/if97.js');
  const X = String.raw, C0 = 273.15;
  const KP = { kPa: 1000, bar: 10, MPa: 1 }; // unidades por MPa
  const TIPOS = { ab: 'abierto', cv: 'cerrado, drenaje en cascada', cb: 'cerrado, drenaje bombeado' };
  const NOMBRES = { simple: 'Rankine simple', recal: 'Rankine con recalentamiento', regen: 'Rankine regenerativo', ambos: 'Rankine con recalentamiento y regeneración' };

  // ---------- formato ----------
  function fmt(x, d) {
    if (!isFinite(x)) return '—';
    let s = x.toFixed(d);
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
    return s.replace('.', ',');
  }
  function fsig(x, n) {
    if (!isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a === 0) return '0';
    return fmt(x, Math.min(9, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  const corto = (x, n = 5) => fsig(x, n).replace(/(,\d*?)0+$/, '$1').replace(/,$/, '');
  const lx = (s) => s.replace(/,/g, '{,}');
  const H = (x) => lx(fmt(x, 2)), S = (x) => lx(fmt(x, 4)), Vv = (x) => lx(fsig(x, 5)), Fr = (x) => lx(fmt(x, 4));
  const kJ = X`\,\mathrm{kJ/kg}`, kJK = X`\,\mathrm{kJ/(kg\,K)}`, m3 = X`\,\mathrm{m^3/kg}`;
  const pct = (x) => lx(fmt(100 * x, 2)) + X`\,\%`;
  const igual = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(a, b);

  // ---------- estados ----------
  function satL(p) { const s = W.satP(p); return { ...s.L, T: s.T, p, x: 0 }; }
  function satV(p) { const s = W.satP(p); return { ...s.V, T: s.T, p, x: 1 }; }
  const ph = (p, h) => W.pY(p, 'h', h);

  // Comprueba los datos y devuelve un mensaje de error o ''
  function revisar(c) {
    const pmin = W.psat(C0 + 1), fp = (p) => corto(p * KP[c.up], 4) + ' ' + c.up;
    const ft = (T) => fmt(c.tu === 'C' ? T - C0 : T, 1) + (c.tu === 'C' ? ' °C' : ' K');
    const temp = (T, p, nom) => {
      if (!isFinite(T)) return `Escribe la temperatura ${nom}.`;
      if (T > W.Tmax + 1e-6) return `La temperatura ${nom} no puede pasar de 800 °C, el límite de las tablas.`;
      if (p < W.pc && T <= W.Tsat(p) + 1e-6) return `La temperatura ${nom} debe ser mayor que la de saturación a ${fp(p)}, que es ${ft(W.Tsat(p))}. Si no, no sale vapor sobrecalentado.`;
      if (p >= W.pc && T <= W.Tc) return `A ${fp(p)} (presión supercrítica) la temperatura ${nom} debe superar la crítica, ${ft(W.Tc)}.`;
      return '';
    };
    if (!(c.pcond > 0)) return c.condT ? 'Escribe una temperatura del condensador entre 1 °C y la crítica (374 °C).' : 'Escribe la presión del condensador.';
    if (!(c.pcal > 0)) return 'Escribe la presión de la caldera.';
    if (c.pcond < pmin) return 'La presión del condensador es demasiado baja: el agua se congelaría.';
    if (c.pcond >= W.pc) return 'La presión del condensador debe ser menor que la crítica (22,06 MPa).';
    if (c.pcal > W.pmax) return 'La presión de la caldera no puede pasar de 100 MPa.';
    if (c.pcal <= c.pcond) return 'La presión de la caldera debe ser mayor que la del condensador.';
    if (c.sat && c.pcal >= W.pc) return 'Por encima de la presión crítica no hay vapor saturado: da la temperatura de entrada a la turbina.';
    if (!c.sat) { const e = temp(c.Tcal, c.pcal, 'de entrada a la turbina'); if (e) return e; }
    if (!(c.etat > 0 && c.etat <= 1) || !(c.etab > 0 && c.etab <= 1)) return 'Los rendimientos de la turbina y de la bomba deben estar entre 0 y 100 %.';
    if (c.recal) {
      if (!(c.recal.p > c.pcond && c.recal.p < c.pcal)) return 'La presión de recalentamiento debe estar entre la del condensador y la de la caldera.';
      const e = temp(c.recal.T, c.recal.p, 'de recalentamiento'); if (e) return e;
    }
    const v = [];
    for (const k of c.cal || []) {
      if (!(k.p > c.pcond && k.p < c.pcal)) return 'Cada presión de extracción debe estar entre la del condensador y la de la caldera.';
      if (k.p >= W.pc) return 'La presión de extracción debe ser menor que la crítica (22,06 MPa).';
      if (v.some((q) => igual(q, k.p))) return 'Hay dos calentadores con la misma presión de extracción: usa presiones distintas.';
      if (k.tipo !== 'ab' && !(k.dtt >= 0 && k.dtt < 60)) return 'La diferencia terminal de un calentador cerrado debe estar entre 0 y 60 °C.';
      v.push(k.p);
    }
    return '';
  }

  // ---------- resolución ----------
  function resolver(c) {
    const err = revisar(c);
    if (err) return { err };
    const pasos = [], est = [], ideales = [], avisos = [], proc = [];
    let sec;
    const P = (t) => { sec = { t, b: [] }; pasos.push(sec); };
    const txt = (s) => sec.b.push({ p: s }), eq = (s) => sec.b.push({ eq: s });
    const up = c.up, celsius = c.tu === 'C';
    const pu = (p) => corto(p * KP[up]), LP = (p) => lx(pu(p)) + X`\,\mathrm{${up}}`, kPa = (p) => lx(corto(p * 1000, 6));
    const Tn = (T) => lx(fmt(celsius ? T - C0 : T, 2)), TU = celsius ? X`\,{}^\circ\mathrm{C}` : X`\,\mathrm{K}`, LT = (T) => Tn(T) + TU;
    const nuevo = (o, desc) => { const e = { ...o, n: String(est.length + 1), desc }; est.push(e); return e; };
    const cal = (c.cal || []).slice().sort((a, b) => a.p - b.p).map((k) => ({ ...k })); // de menor a mayor presión
    const N = cal.length;

    P('Datos e hipótesis');
    txt(`${NOMBRES[c.recal ? (N ? 'ambos' : 'recal') : (N ? 'regen' : 'simple')]} en régimen estacionario. Se desprecian las energías cinética y potencial y las pérdidas de carga: la caldera, el condensador y los calentadores trabajan a presión constante. El agua sale del condensador como líquido saturado.`);
    eq(X`p_{\text{caldera}} = ${LP(c.pcal)}, \qquad p_{\text{condensador}} = ${LP(c.pcond)}, \qquad \eta_t = ${lx(corto(100 * c.etat))}\,\%, \qquad \eta_b = ${lx(corto(100 * c.etab))}\,\%`);
    if (c.condT) txt(`La presión del condensador es la de saturación a $${LT(W.Tsat(c.pcond))}$.`);
    if (N) txt('Los cálculos se hacen por kilogramo de vapor que sale de la caldera. En cada extracción se saca una fracción $y$ de ese kilogramo, que se obtiene al final con el balance de energía de su calentador.');

    // ----- línea de agua: del condensador a la caldera -----
    const bombas = [];
    const datosSat = (p, e, campos) => {
      txt(`De la tabla de agua saturada, líquido saturado ($x = 0$) a $${LP(p)}$ ($T_{\\text{sat}} = ${LT(e.T)}$):`);
      eq(campos.map((k) => ({ h: X`h_{${e.n}} = h_f = ${H(e.h)}${kJ}`, v: X`v_{${e.n}} = v_f = ${Vv(e.v)}${m3}`, s: X`s_{${e.n}} = s_f = ${S(e.s)}${kJK}` })[k]).join(X`, \qquad `));
    };
    const bombear = (a, p2, desc, nom) => {
      const ws = a.v * (p2 - a.p) * 1000, w = ws / c.etab, b = nuevo(ph(p2, a.h + w), desc);
      const B = { nom, a, b, w }; bombas.push(B);
      txt(`${nom}: el líquido apenas cambia de volumen, así que el trabajo es $v\\,\\Delta p$${c.etab < 1 ? ', dividido por el rendimiento de la bomba' : ''} (con $p$ en kPa sale en kJ/kg):`);
      const dif = X`(${kPa(p2)} - ${kPa(a.p)})`;
      eq(c.etab < 1 ? X`w_{b,${a.n}} = \frac{v_{${a.n}}\,(p_{${b.n}} - p_{${a.n}})}{\eta_b} = \frac{${Vv(a.v)} \cdot ${dif}}{${lx(corto(c.etab, 4))}} = ${H(w)}${kJ}` : X`w_{b,${a.n}} = v_{${a.n}}\,(p_{${b.n}} - p_{${a.n}}) = ${Vv(a.v)} \cdot ${dif} = ${H(w)}${kJ}`);
      eq(X`h_{${b.n}} = h_{${a.n}} + w_{b,${a.n}} = ${H(a.h)} + ${H(w)} = ${H(b.h)}${kJ}`);
      return b;
    };
    const siguiente = (i) => { const k = cal.slice(i).find((q) => q.tipo === 'ab'); return k ? k.p : c.pcal; };
    const varias = cal.some((k) => k.tipo !== 'cv');
    let nb = 0;
    const nomBomba = () => (varias ? `Bomba ${++nb}` : 'Bomba');
    P('Salida del condensador y bomba');
    const e1 = nuevo(satL(c.pcond), 'Salida del condensador');
    datosSat(c.pcond, e1, ['h', 'v']);
    let cur = bombear(e1, siguiente(0), 'Salida de la bomba', nomBomba());
    const drenajes = [];
    for (let i = 0; i < N; i++) {
      const k = cal[i], ptr = siguiente(i + (k.tipo === 'ab' ? 1 : 0));
      k.nom = N > 1 ? `Calentador ${i + 1}` : 'Calentador';
      k.i = i;
      k.ent = cur;
      P(`${k.nom}: ${TIPOS[k.tipo]}, a ${pu(k.p)} ${up}`);
      if (k.tipo === 'ab') {
        k.sal = nuevo(satL(k.p), `Salida del ${k.nom.toLowerCase()}`);
        if (k.ent.T >= k.sal.T) return { err: `El agua ya llega al ${k.nom.toLowerCase()} más caliente que su temperatura de saturación: sube su presión de extracción.` };
        txt('En un calentador abierto el vapor extraído se mezcla con el agua, y la mezcla sale como líquido saturado a la presión de extracción.');
        datosSat(k.p, k.sal, ['h', 'v']);
        cur = bombear(k.sal, ptr, 'Salida de la bomba', nomBomba());
      } else {
        const Ts = W.Tsat(k.p), To = Ts - k.dtt;
        if (To <= k.ent.T + 0.01) return { err: `El ${k.nom.toLowerCase()} no puede calentar el agua, que ya llega a ${fmt(celsius ? k.ent.T - C0 : k.ent.T, 1)} ${celsius ? '°C' : 'K'}: sube su presión de extracción o baja la diferencia terminal.` };
        k.agua = nuevo({ ...W.pt(To, ptr), p: ptr }, `Agua a la salida del ${k.nom.toLowerCase()}`);
        txt(`En un calentador cerrado las corrientes no se mezclan. El agua sigue a $${LP(ptr)}$ y sale a la temperatura de saturación del vapor extraído, $T_{\\text{sat}} = ${LT(Ts)}$${k.dtt > 0 ? `, menos la diferencia terminal de $${lx(corto(k.dtt))}\\,{}^\\circ\\mathrm{C}$` : ''}:`);
        eq(X`T_{${k.agua.n}} = ${LT(To)}, \quad p_{${k.agua.n}} = ${LP(ptr)} \;\Rightarrow\; h_{${k.agua.n}} = ${H(k.agua.h)}${kJ}`);
        const hf = W.satT(To).L.h;
        txt(`Es líquido comprimido. Si tu tabla no lo trae, la aproximación habitual es $h \\approx h_f(T) = ${H(hf)}${kJ}$, muy parecida.`);
        k.sal = k.agua;
        if (k.tipo === 'cb') { k.mez = k.sal = nuevo({ T: To, p: ptr, h: k.agua.h, s: k.agua.s, v: k.agua.v }, 'Mezcla del agua con el drenaje bombeado'); }
        cur = k.sal;
        drenajes.push(k);
      }
    }
    const eCal = cur; // entrada a la caldera

    // ----- turbina -----
    const HF = (e) => (e.x > 0 && e.x < 1 ? 'vapor húmedo' : e.x === 1 ? 'vapor saturado' : 'vapor sobrecalentado');
    const filasT = (p, T) => {
      const Tm = p < W.pc ? W.Tsat(p) : C0 + 400;
      let a = C0 + Math.floor((T - C0) / 50 + 1e-9) * 50;
      if (a <= Tm + 1e-6) { if (p >= W.pc) return null; a = Tm; }
      const b = Math.min(W.Tmax, C0 + (Math.floor((T - C0) / 50 + 1e-9) + 1) * 50);
      if (b <= Tm || b <= a) return null;
      const f = (t) => (p < W.pc && Math.abs(t - Tm) < 1e-6 ? satV(p) : W.pt(t, p));
      return [f(a), f(b)];
    };
    const tab = (filas) => X`\begin{array}{r|rr} T\,(${celsius ? X`{}^\circ\mathrm{C}` : X`\mathrm{K}`}) & h & s\\\hline ` + filas.map((f) => (f.neg ? X`\mathbf{${Tn(f.T)}} & \mathbf{${H(f.h)}} & \mathbf{${S(f.s)}}` : X`${Tn(f.T)} & ${H(f.h)} & ${S(f.s)}`)).join(X`\\ `) + X`\end{array}`;
    const vivo = (e) => { // vapor sobrecalentado con p y T conocidas
      txt(`De la tabla de vapor sobrecalentado a $${LP(e.p)}$ y $${LT(e.T)}$:`);
      const f = filasT(e.p, e.T);
      if (f && Math.abs(f[0].T - e.T) > 0.01 && Math.abs(f[1].T - e.T) > 0.01) {
        const r = (e.T - f[0].T) / (f[1].T - f[0].T);
        eq(tab([f[0], { T: e.T, h: f[0].h + r * (f[1].h - f[0].h), s: f[0].s + r * (f[1].s - f[0].s), neg: 1 }, f[1]]));
        txt('La fila en negrita se ha interpolado. La calculadora sigue con los valores exactos:');
      }
      eq(X`h_{${e.n}} = ${H(e.h)}${kJ}, \qquad s_{${e.n}} = ${S(e.s)}${kJK}`);
    };
    // expansión desde «a» hasta p, con el rendimiento de la turbina
    const expandir = (a, p, desc) => {
      const id = { ...W.pY(p, 's', a.s) }, real = c.etat < 1;
      const h = a.h - c.etat * (a.h - id.h), e = nuevo(real ? ph(p, h) : id, desc);
      const n = real ? e.n + 's' : e.n;
      if (real) { id.n = n; id.desc = 'Expansión isoentrópica'; ideales.push(id); e.ideal = id; }
      const st = W.satP(p);
      txt(`$${a.n} \\to ${e.n}$, hasta $${LP(p)}$. ${real ? 'Primero, la expansión ideal' : 'Expansión isoentrópica'}: $s_{${n}} = s_{${a.n}} = ${S(a.s)}${kJK}$.`);
      const tex = (x) => X`x_{${x.n || n}}`;
      if (id.x > 0 && id.x < 1) {
        const L = st.L, V = st.V;
        txt(`A esa presión $s_f = ${S(L.s)}$ y $s_g = ${S(V.s)}$. La entropía queda entre las dos, así que es vapor húmedo:`);
        eq(X`x_{${n}} = \frac{s_{${n}} - s_f}{s_g - s_f} = \frac{${S(a.s)} - ${S(L.s)}}{${S(V.s)} - ${S(L.s)}} = ${Fr(id.x)}`);
        eq(X`h_{${n}} = h_f + x_{${n}}\,h_{fg} = ${H(L.h)} + ${Fr(id.x)} \cdot ${H(V.h - L.h)} = ${H(id.h)}${kJ}`);
      } else {
        txt(st ? `A esa presión $s_g = ${S(st.V.s)}$, menor que $s_{${n}}$, así que sigue siendo vapor sobrecalentado. Se busca la entropía en la tabla:` : 'A esa presión, supercrítica, se busca la entropía en la tabla:');
        const f = filasT(p, id.T);
        if (f) {
          const r = (a.s - f[0].s) / (f[1].s - f[0].s), hi = f[0].h + r * (f[1].h - f[0].h);
          eq(tab([f[0], { T: f[0].T + r * (f[1].T - f[0].T), h: hi, s: a.s, neg: 1 }, f[1]]));
          eq(X`h_{${n}} = ${H(f[0].h)} + \frac{${S(a.s)} - ${S(f[0].s)}}{${S(f[1].s)} - ${S(f[0].s)}} \cdot (${H(f[1].h)} - ${H(f[0].h)}) = ${H(hi)}${kJ}`);
          txt(`Valor exacto, con el que se sigue: $h_{${n}} = ${H(id.h)}${kJ}$ y $T_{${n}} = ${LT(id.T)}$.`);
        } else eq(X`T_{${n}} = ${LT(id.T)}, \qquad h_{${n}} = ${H(id.h)}${kJ}`);
      }
      if (real) {
        txt('Con el rendimiento isoentrópico de la turbina:');
        eq(X`h_{${e.n}} = h_{${a.n}} - \eta_t\,(h_{${a.n}} - h_{${n}}) = ${H(a.h)} - ${lx(corto(c.etat, 4))} \cdot (${H(a.h)} - ${H(id.h)}) = ${H(e.h)}${kJ}`);
        if (e.x > 0 && e.x < 1) eq(X`x_{${e.n}} = \frac{h_{${e.n}} - h_f}{h_{fg}} = \frac{${H(e.h)} - ${H(st.L.h)}}{${H(st.V.h - st.L.h)}} = ${Fr(e.x)}, \qquad s_{${e.n}} = ${S(e.s)}${kJK}`);
        else eq(X`T_{${e.n}} = ${LT(e.T)}, \qquad s_{${e.n}} = ${S(e.s)}${kJK}`);
      }
      return e;
    };
    P(c.recal ? 'Turbina de alta presión' : 'Turbina');
    const eT = nuevo(c.sat ? satV(c.pcal) : { ...W.pt(c.Tcal, c.pcal), p: c.pcal }, 'Entrada a la turbina');
    if (c.sat) { txt(`Vapor saturado ($x = 1$) a $${LP(c.pcal)}$ ($T_{\\text{sat}} = ${LT(eT.T)}$):`); eq(X`h_{${eT.n}} = h_g = ${H(eT.h)}${kJ}, \qquad s_{${eT.n}} = s_g = ${S(eT.s)}${kJK}`); }
    else vivo(eT);
    const etapas = [];
    const desc = cal.slice().reverse(); // de mayor a menor presión
    // según el convenio, el rendimiento se aplica desde la entrada de la turbina o tramo a tramo
    const desde = (et) => (c.porTramos && et.ptos.length ? et.ptos[et.ptos.length - 1] : et.ent);
    const extraer = (k, et) => { k.ext = expandir(desde(et), k.p, `Extracción al ${k.nom.toLowerCase()}`); et.ptos.push(k.ext); };
    let e1t = { ent: eT, ptos: [] }; etapas.push(e1t);
    let rIn = null, rOut = null;
    if (c.recal) {
      for (const k of desc) if (k.p > c.recal.p && !igual(k.p, c.recal.p)) extraer(k, e1t);
      rIn = expandir(desde(e1t), c.recal.p, 'Salida de la turbina de alta'); e1t.ptos.push(rIn);
      const m = desc.find((k) => igual(k.p, c.recal.p));
      if (m) { m.ext = rIn; txt(`La extracción al ${m.nom.toLowerCase()} se toma en este mismo punto, antes de recalentar.`); }
      P('Recalentamiento y turbina de baja presión');
      rOut = nuevo({ ...W.pt(c.recal.T, c.recal.p), p: c.recal.p }, 'Salida del recalentador');
      txt(`El vapor vuelve a la caldera y se recalienta a presión constante, $p_{${rOut.n}} = p_{${rIn.n}} = ${LP(c.recal.p)}$.`);
      vivo(rOut);
      e1t = { ent: rOut, ptos: [] }; etapas.push(e1t);
    }
    for (const k of desc) if (!k.ext) extraer(k, e1t);
    const eC = expandir(desde(e1t), c.pcond, 'Entrada al condensador'); e1t.ptos.push(eC);
    if (c.etat < 1 && N) txt(c.porTramos ? 'El rendimiento isoentrópico se aplica a cada tramo: de la entrada a la extracción, de una extracción a la siguiente y de la última al condensador.' : 'El rendimiento isoentrópico se aplica siempre desde la entrada de cada turbina, también en las extracciones.');

    // ----- drenajes de los calentadores cerrados -----
    if (drenajes.length) {
      P(drenajes.length > 1 ? 'Drenajes de los calentadores cerrados' : 'Drenaje del calentador cerrado');
      for (const k of drenajes.slice().reverse()) {
        k.dren = nuevo(satL(k.p), `Drenaje del ${k.nom.toLowerCase()}`);
        txt(`${k.nom}: el vapor extraído se condensa y sale como líquido saturado a $${LP(k.p)}$.`);
        eq(X`h_{${k.dren.n}} = h_f = ${H(k.dren.h)}${kJ}` + (k.tipo === 'cb' ? X`, \qquad v_{${k.dren.n}} = v_f = ${Vv(k.dren.v)}${m3}` : ''));
        if (k.tipo === 'cv') {
          const baja = k.i > 0 ? cal[k.i - 1] : null, pb = baja ? baja.p : c.pcond;
          k.destino = baja;
          k.valv = nuevo(ph(pb, k.dren.h), 'Salida de la válvula');
          txt(`Pasa por una válvula hasta ${baja ? 'el ' + baja.nom.toLowerCase() : 'el condensador'}, a $${LP(pb)}$. En una válvula la entalpía no cambia:`);
          eq(X`h_{${k.valv.n}} = h_{${k.dren.n}} = ${H(k.valv.h)}${kJ}`);
        } else { k.bom = bombear(k.dren, k.agua.p, 'Drenaje bombeado', nomBomba()); }
      }
    }

    // ----- fracciones de extracción -----
    let yD = 0, vD = null; // drenaje que acaba en el condensador
    let Fcond = 1;
    for (let it = 0; it < 80 && N; it++) {
      let F = 1, D = 0, hD = 0, cambio = 0;
      vD = null;
      for (const k of desc) {
        const he = k.ext.h, hi = k.ent.h;
        k.F = F; k.D = D; k.hD = hD;
        if (k.tipo === 'ab') { k.y = (F * (k.sal.h - hi) - D * (hD - hi)) / (he - hi); F -= k.y + D; D = 0; }
        else if (k.tipo === 'cv') { k.y = (F * (k.agua.h - hi) - D * (hD - k.dren.h)) / (he - k.dren.h); D += k.y; hD = k.dren.h; vD = k; }
        else {
          const dh = k.agua.h - hi;
          k.y = ((F - D) * dh - D * (hD - k.dren.h)) / (he - k.dren.h + dh);
          const hm = ((F - k.y - D) * k.agua.h + (k.y + D) * k.bom.h) / F;
          cambio = Math.max(cambio, Math.abs(hm - k.mez.h)); k.mez.h = hm;
          F -= k.y + D; D = 0;
        }
        k.Fi = F; k.Do = D;
      }
      yD = D; Fcond = F;
      if (cambio < 1e-10) break;
    }
    if (!yD) vD = null;
    for (const k of cal) if (k.mez) Object.assign(k.mez, ph(k.mez.p, k.mez.h));
    if (cal.some((k) => !(k.y > 1e-9)) || Fcond - yD <= 0.02) return { err: 'Con estas presiones de extracción los balances de los calentadores no tienen una solución con sentido. Prueba a separarlas más.' };
    const Y = (k) => `y_{${k.ext.n}}`;
    if (N) {
      P(N > 1 ? 'Balances de los calentadores: fracciones de extracción' : 'Balance del calentador: fracción de extracción');
      txt(`Los calentadores son adiabáticos: la energía que entra con las corrientes es la que sale.${N > 1 ? ' Se empieza por el de mayor presión, porque el agua que sale de él es la que va a la caldera (1 kg).' : ''}`);
      let quita = [], cae = [];
      const FS = () => (quita.length ? '(1 - ' + quita.join(' - ') + ')' : '1'), DS = () => (cae.length > 1 ? '(' + cae.join(' + ') + ')' : cae[0]);
      const por = (f, r) => (f === '1' ? r : f + X`\,` + r), porN = (f, r) => (Math.abs(f - 1) < 1e-12 ? r : Fr(f) + X` \cdot ` + r);
      const circular = cal.some((k) => k.tipo === 'cv' && k.i > 0 && cal[k.i - 1].tipo === 'cb');
      // con el agua mezclada de un calentador inferior, h de entrada depende de su fracción
      for (const k of desc) {
        const y = Y(k), h = (e) => `h_{${e.n}}`, i = k.ent, hayD = k.D > 0, F = FS(), d = hayD ? DS() : '', vs = hayD ? cal[k.i + 1].valv : null;
        txt(`<b>${k.nom}</b> (${TIPOS[k.tipo]}).${hayD ? ` También entra el drenaje que cae del ${cal[k.i + 1].nom.toLowerCase()}, estado ${vs.n}.` : ''}${i === (k.i > 0 && cal[k.i - 1].mez) ? ` El agua entra con la entalpía de la mezcla, $h_{${i.n}} = ${H(i.h)}${kJ}$, que se justifica en el ${cal[k.i - 1].nom.toLowerCase()}${circular ? ': los dos balances se resuelven a la vez' : ''}.` : ''}`);
        if (k.tipo === 'ab') {
          const o = k.sal, resto = `(${[F === '1' ? '1' : F.slice(1, -1), y].concat(cae).join(' - ')})`;
          eq(X`${y}\,${h(k.ext)}${hayD ? ` + ${d}\\,${h(vs)}` : ''} + ${resto}\,${h(i)} = ${por(F, h(o))}`);
          eq(X`${y} = \frac{${por(F, `(${h(o)} - ${h(i)})`)}${hayD ? ` - ${d}\\,(${h(vs)} - ${h(i)})` : ''}}{${h(k.ext)} - ${h(i)}} = \frac{${porN(k.F, `(${H(o.h)} - ${H(i.h)})`)}${hayD ? X` - ${Fr(k.D)} \cdot (${H(vs.h)} - ${H(i.h)})` : ''}}{${H(k.ext.h)} - ${H(i.h)}} = ${Fr(k.y)}`);
          quita = quita.concat([y], cae); cae = [];
        } else if (k.tipo === 'cv') {
          const o = k.agua;
          eq(X`${y}\,(${h(k.ext)} - ${h(k.dren)})${hayD ? ` + ${d}\\,(${h(vs)} - ${h(k.dren)})` : ''} = ${por(F, `(${h(o)} - ${h(i)})`)}`);
          eq(X`${y} = \frac{${porN(k.F, `(${H(o.h)} - ${H(i.h)})`)}${hayD ? X` - ${Fr(k.D)} \cdot (${H(vs.h)} - ${H(k.dren.h)})` : ''}}{${H(k.ext.h)} - ${H(k.dren.h)}} = ${Fr(k.y)}`);
          cae = cae.concat([y]);
        } else {
          const o = k.agua, resto = `(${[F === '1' ? '1' : F.slice(1, -1), y].concat(cae).join(' - ')})`, dh = o.h - i.h;
          eq(X`${y}\,(${h(k.ext)} - ${h(k.dren)})${hayD ? ` + ${d}\\,(${h(vs)} - ${h(k.dren)})` : ''} = ${resto}\,(${h(o)} - ${h(i)})`);
          eq(X`${y} = \frac{${porN(k.F - k.D, `(${H(o.h)} - ${H(i.h)})`)}${hayD ? X` - ${Fr(k.D)} \cdot (${H(vs.h)} - ${H(k.dren.h)})` : ''}}{(${H(k.ext.h)} - ${H(k.dren.h)}) + (${H(o.h)} - ${H(i.h)})} = ${Fr(k.y)}`);
          txt(`El drenaje bombeado (${k.bom.n}) se mezcla con el agua (${o.n}):`);
          const a = k.Fi / k.F, b = 1 - a;
          eq(X`h_{${k.mez.n}} = ${k.F < 1 ? X`\frac{${Fr(k.Fi)}\,h_{${o.n}} + ${Fr(k.F - k.Fi)}\,h_{${k.bom.n}}}{${Fr(k.F)}}` : X`${resto}\,h_{${o.n}} + ${hayD ? `(${[y].concat(cae).join(' + ')})` : y}\,h_{${k.bom.n}}`} = ${Fr(a)} \cdot ${H(o.h)} + ${Fr(b)} \cdot ${H(k.bom.h)} = ${H(k.mez.h)}${kJ}`);
          quita = quita.concat([y], cae); cae = [];
        }
      }
    }

    // ----- caudales por kg de vapor de la caldera -----
    for (const B of bombas) B.m = 1;
    const mAgua = (e) => { // caudal de la línea de agua en cada estado
      let F = Fcond; for (const k of cal) { if (e === k.ent) return F; if (e === k.agua) return k.Fi; F = k.F; if (e === k.sal) return F; } return F;
    };
    e1.m = Fcond;
    for (const e of est) { if (e === eT) break; if (e !== e1) e.m = mAgua(e); }
    let f = 1;
    const tramos = [];
    for (const et of etapas) {
      let ant = et.ent; ant.m = f;
      for (const q of et.ptos) {
        tramos.push({ a: ant, b: q, m: f });
        const k = cal.find((z) => z.ext === q);
        q.m = k && q !== rIn ? k.y : f;
        if (k) f -= k.y;
        ant = q;
      }
    }
    for (const k of drenajes) { const m = k.D + k.y; k.dren.m = m; if (k.valv) k.valv.m = m; if (k.bom) k.bom.m = m; }
    for (const B of bombas) B.m = B.a.m;
    const mR = rOut ? rOut.m : 0, mC = eC.m;

    // ----- balance -----
    const wt = tramos.reduce((a, t) => a + t.m * (t.a.h - t.b.h), 0), wb = bombas.reduce((a, b) => a + b.m * b.w, 0);
    const q1 = eT.h - eCal.h, qr = rOut ? mR * (rOut.h - rIn.h) : 0, qin = q1 + qr;
    const qout = mC * (eC.h - e1.h) + (vD ? yD * (vD.valv.h - e1.h) : 0), wnet = wt - wb;
    const hh = (e) => `h_{${e.n}}`;
    // coeficiente simbólico de cada tramo
    const sum = (arr) => arr.join(' + ');
    P('Trabajo de la turbina y de las bombas');
    if (N) txt('Cada tramo de la turbina se multiplica por la fracción de vapor que pasa por él.');
    let quedan = [];
    const coef = () => (quedan.length ? `(1 - ${quedan.join(' - ')})\\,` : '');
    const sym = [], nu = [];
    tramos.forEach((t) => {
      sym.push(X`${coef()}(${hh(t.a)} - ${hh(t.b)})`);
      nu.push(X`${quedan.length ? Fr(t.m) + X` \cdot ` : ''}(${H(t.a.h)} - ${H(t.b.h)})`);
      const k = cal.find((z) => z.ext === t.b); if (k) quedan.push(Y(k));
    });
    eq(X`w_t = ${sum(sym)}`);
    eq(X`w_t = ${sum(nu)} = ${H(wt)}${kJ}`);
    if (bombas.length > 1 || bombas[0].m < 1) {
      eq(X`w_b = ${sum(bombas.map((b) => X`${Math.abs(b.m - 1) < 1e-12 ? '' : Fr(b.m) + X`\cdot `}w_{b,${b.a.n}}`))} = ${sum(bombas.map((b) => (Math.abs(b.m - 1) < 1e-12 ? '' : Fr(b.m) + X` \cdot `) + H(b.w)))} = ${H(wb)}${kJ}`);
    } else eq(X`w_b = w_{b,1} = ${H(wb)}${kJ}`);
    eq(X`w_{\text{neto}} = w_t - w_b = ${H(wt)} - ${H(wb)} = ${H(wnet)}${kJ}`);
    P('Calor aportado y calor cedido');
    const cR = coef.call(null); // solo para símbolos del condensador
    const yR = cal.filter((k) => rIn && (k.p > c.recal.p || k.ext === rIn)).sort((a, b) => b.p - a.p).map(Y);
    eq(X`q_{\text{entra}} = (${hh(eT)} - ${hh(eCal)})${rOut ? X` + ${yR.length ? `(1 - ${yR.join(' - ')})\\,` : ''}(${hh(rOut)} - ${hh(rIn)})` : ''} = (${H(eT.h)} - ${H(eCal.h)})${rOut ? X` + ${yR.length ? Fr(mR) + X` \cdot ` : ''}(${H(rOut.h)} - ${H(rIn.h)})` : ''} = ${H(qin)}${kJ}`);
    eq(X`q_{\text{sale}} = ${cR}(${hh(eC)} - ${hh(e1)})${vD ? X` + ${Fr(yD)}\,(${hh(vD.valv)} - ${hh(e1)})` : ''} = ${N ? Fr(mC) + X` \cdot ` : ''}(${H(eC.h)} - ${H(e1.h)})${vD ? X` + ${Fr(yD)} \cdot (${H(vD.valv.h)} - ${H(e1.h)})` : ''} = ${H(qout)}${kJ}`);
    if (vD) txt('Al condensador llegan el vapor de la turbina y el drenaje de los calentadores, y los dos ceden calor.');
    txt(`Comprobación con el primer principio: $q_{\\text{entra}} - q_{\\text{sale}} = ${H(qin)} - ${H(qout)} = ${H(qin - qout)}${kJ}$, igual que $w_{\\text{neto}}$.`);
    const res = { eta: wnet / qin, wt, wb, wnet, qin, qout, q1, qr, rbw: wb / wt, x: eC.x, xe: 3600 / wnet };
    const Tmax = Math.max(eT.T, rOut ? rOut.T : 0);
    res.Tmax = Tmax; res.etaC = 1 - e1.T / Tmax;
    let grave = '';
    if (wnet <= 0) grave = 'El trabajo neto sale negativo: las bombas consumen más de lo que da la turbina. Revisa los datos.';
    P('Rendimiento');
    eq(X`\eta = \frac{w_{\text{neto}}}{q_{\text{entra}}} = \frac{${H(wnet)}}{${H(qin)}} = ${pct(res.eta)}`);
    eq(X`r_{bw} = \frac{w_b}{w_t} = \frac{${H(wb)}}{${H(wt)}} = ${pct(res.rbw)}` + (wnet > 0 ? X`, \qquad \text{consumo específico} = \frac{3600}{w_{\text{neto}}} = ${lx(fmt(res.xe, 3))}\,\mathrm{kg/(kW\,h)}` : ''));
    txt(`Un ciclo de Carnot entre la temperatura máxima ($${LT(Tmax)}$) y la del condensador ($${LT(e1.T)}$) tendría $\\eta = ${pct(res.etaC)}$ (con las temperaturas en kelvin).`);
    if (wnet > 0 && (c.mdot > 0 || c.Wn > 0)) {
      P('Caudal y potencias');
      if (c.Wn > 0) { res.mdot = c.Wn / wnet; eq(X`\dot m = \frac{\dot W_{\text{neta}}}{w_{\text{neto}}} = \frac{${lx(corto(c.Wn, 6))}\,\mathrm{kW}}{${H(wnet)}${kJ}} = ${lx(fsig(res.mdot, 5))}\,\mathrm{kg/s}`); }
      else { res.mdot = c.mdot; eq(X`\dot W_{\text{neta}} = \dot m\,w_{\text{neto}} = ${lx(corto(c.mdot))} \cdot ${H(wnet)} = ${lx(fsig(c.mdot * wnet, 5))}\,\mathrm{kW}`); }
      res.Wn = res.mdot * wnet; res.Qin = res.mdot * qin; res.Qout = res.mdot * qout;
      eq(X`\dot Q_{\text{entra}} = \dot m\,q_{\text{entra}} = ${lx(fsig(res.Qin, 5))}\,\mathrm{kW}, \qquad \dot Q_{\text{sale}} = \dot m\,q_{\text{sale}} = ${lx(fsig(res.Qout, 5))}\,\mathrm{kW}`);
      if (c.dTw > 0) {
        res.mw = res.Qout / (4.18 * c.dTw);
        txt(`El agua de refrigeración del condensador se calienta $${lx(corto(c.dTw))}\\,{}^\\circ\\mathrm{C}$, con $c = 4{,}18${kJK}$:`);
        eq(X`\dot m_{\text{ref}} = \frac{\dot Q_{\text{sale}}}{c\,\Delta T} = \frac{${lx(fsig(res.Qout, 5))}}{4{,}18 \cdot ${lx(corto(c.dTw))}} = ${lx(fsig(res.mw, 5))}\,\mathrm{kg/s}`);
      }
    }

    // ----- procesos (para la tabla y los diagramas) -----
    const pr = (nom, a, b, m, q, w, col, linea) => proc.push({ nom, a, b, m, q, w, col, linea });
    for (const B of bombas) pr(B.nom, B.a, B.b, B.m, 0, -B.m * B.w, 'ink', 'recta');
    pr('Caldera', eCal, eT, 1, q1, 0, 'red', 'p');
    for (const t of tramos) pr(c.recal ? (etapas[0].ptos.includes(t.b) ? 'Turbina de alta' : 'Turbina de baja') : 'Turbina', t.a, t.b, t.m, 0, t.m * (t.a.h - t.b.h), 'ink', c.etat < 1 ? 'real' : 'recta');
    if (rOut) pr('Recalentador', rIn, rOut, mR, qr, 0, 'red', 'p');
    pr('Condensador', eC, e1, mC, -mC * (eC.h - e1.h), 0, 'blue', 'p');
    if (vD) pr('Condensador (drenaje)', vD.valv, e1, yD, -yD * (vD.valv.h - e1.h), 0, 'blue', 'p');
    const interno = [];
    for (const k of cal) {
      if (k.agua) { interno.push({ a: k.ent, b: k.agua, linea: 'p' }, { a: k.ext, b: k.dren, linea: 'p' }); if (k.valv) interno.push({ a: k.dren, b: k.valv, linea: 'valv' }); }
      else interno.push({ a: k.ent, b: k.sal, linea: 'p' }, { a: k.ext, b: k.sal, linea: 'p' });
    }
    if (eC.x < 0.88 && eC.x > 0) avisos.push(`El vapor sale de la turbina con título ${fmt(eC.x, 3)}. Por debajo de 0,88 aproximadamente las gotas erosionan los álabes${c.recal ? '' : '; el recalentamiento lo evita'}.`);
    if (rIn && rIn.x < 0.88 && rIn.x > 0) avisos.push(`El vapor sale de la turbina de alta con título ${fmt(rIn.x, 3)}, demasiado húmedo: sube la presión de recalentamiento.`);
    if (!(eC.x > 0 && eC.x < 1)) avisos.push('El vapor llega al condensador todavía sobrecalentado.');
    if (Math.abs(wnet - (qin - qout)) > 1e-5 * qin) avisos.push('Aviso: el balance no cierra; revisa los datos.');
    return { est, ideales, proc, interno, cal, bombas, etapas, eCal, eT, e1, eC, rIn, rOut, vD, res, pasos, avisos, grave };
  }

  // El mismo problema sin recalentar, sin regenerar o sin ninguna de las dos cosas
  function comparar(c) {
    const op = [['Simple', { ...c, recal: null, cal: [] }]];
    if (c.recal) op.push(['Con recalentamiento', { ...c, cal: [] }]);
    if (c.cal && c.cal.length) op.push(['Con regeneración', { ...c, recal: null }]);
    if (c.recal && c.cal && c.cal.length) op.push(['Con las dos', c]);
    return op.length < 2 ? [] : op.map(([n, k]) => { const s = resolver(k); return s.err ? null : { n, ...s.res }; }).filter(Boolean);
  }

  // ---------- trayectorias en el diagrama T-s ----------
  function isobara(p, a, b, n = 24) {
    if (a.h > b.h) return isobara(p, b, a, n).reverse();
    const pts = [{ T: a.T, s: a.s }], tramo = (T0, T1) => { for (let i = 1; i < n; i++) { const o = W.pt(T0 + (T1 - T0) * i / n, p); if (o) pts.push({ T: o.T, s: o.s }); } };
    const st = p < W.pc ? W.satP(p) : null;
    if (!st) tramo(a.T, b.T);
    else {
      const hum = (e) => e.h >= st.L.h - 1e-6 && e.h <= st.V.h + 1e-6;
      if (a.h < st.L.h - 1e-6) { tramo(a.T, Math.min(st.T - 1e-6, b.T)); if (b.h > st.L.h) pts.push({ T: st.T, s: st.L.s }); }
      if (b.h > st.V.h + 1e-6) { if (hum(a) || a.h < st.L.h) pts.push({ T: st.T, s: st.V.s }); tramo(Math.max(st.T + 1e-6, a.T), b.T); }
    }
    pts.push({ T: b.T, s: b.s });
    return pts;
  }
  const trayectoria = (q) => (q.linea === 'p' ? isobara(q.a.p, q.a, q.b) : [q.a, q.b]);

  // Líneas de fondo del diagrama, las mismas que en las tablas de vapor
  const P_VER = [0.001, 0.01, 0.1, 0.5, 1, 2, 5, 10, W.pc, 50, 100];
  const H_VER = [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000];
  const V_VER = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  const T_FONDO = [];
  for (let T = 273.16; T < 620; T += 5) T_FONDO.push(T);
  for (let T = 620; T < 700; T += 1) T_FONDO.push(T);
  for (let T = 700; T <= W.Tmax + 1e-9; T += 5) T_FONDO.push(T);
  function isobaraEntera(p) {
    const pts = [], sat = p < W.pc && p >= W.psat(273.16) ? W.satP(p) : null;
    const add = (o) => { if (o) pts.push({ s: o.s, T: o.T, h: o.h, v: o.v }); };
    for (const T of T_FONDO) if (!sat || T < sat.T - 1e-6) add(W.pt(T, p));
    if (sat) { add(sat.L); add(sat.V); for (const T of T_FONDO) if (T > sat.T + 1e-6) add(W.pt(T, p)); }
    return pts;
  }
  function cruces(fam, key, c) { // une los puntos en los que cada isóbara vale c
    const out = [];
    for (const l of fam) for (let i = 0; i < l.length - 1; i++) {
      const a = l[i], b = l[i + 1];
      if ((a[key] - c) * (b[key] - c) <= 0 && a[key] !== b[key]) { const t = (c - a[key]) / (b[key] - a[key]); out.push({ s: a.s + t * (b.s - a.s), T: a.T + t * (b.T - a.T) }); break; }
    }
    return out;
  }
  let fondo = null;
  function lineas() {
    if (fondo) return fondo;
    const ps = [W.pc];
    for (let i = 0; i <= 60; i++) ps.push(1e-4 * 10 ** (i / 10));
    const fam = ps.sort((a, b) => b - a).map(isobaraEntera);
    fondo = { p: P_VER.map((p) => ({ c: p, pts: isobaraEntera(p) })), h: H_VER.map((h) => ({ c: h, pts: cruces(fam, 'h', h) })), v: V_VER.map((v) => ({ c: v, pts: cruces(fam, 'v', v) })) };
    return fondo;
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const plano = (t) => t.replace(/(^|[^\\])%/g, '$1\\%').replace(/→/g, '$\\to$').replace(/°C/g, '$^\\circ$C');
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath}', '\\begin{document}', ''];
    for (const s of sol.pasos) {
      out.push('\\section*{' + plano(s.t) + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.replace(/<b>(.*?)<\/b>/g, '\\textbf{$1}').split('$').map((t, i) => (i % 2 ? t : plano(t))).join('$') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Rankine = { resolver, comparar, trayectoria, isobaraEntera, lineas, latex, fmt, fsig, corto, NOMBRES, TIPOS, KP };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.Rankine;
})(typeof window !== 'undefined' ? window : globalThis);
