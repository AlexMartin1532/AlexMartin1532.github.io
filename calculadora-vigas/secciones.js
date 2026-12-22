// Propiedades de secciones. Dimensiones en mm; resultados: A en cm², I en cm⁴, W en cm³, yc e ymax en cm.
(function (root) {
  const fmt = (v, d = 2) => { let s = v.toFixed(d); if (/^-0(\.0*)?$/.test(s)) s = s.slice(1); return s.replace('.', ','); };
  const tx = (v, d = 2) => fmt(v, d).replace(',', '{,}');

  // [h, b, tw, tf, r] en mm (series europeas laminadas)
  const PERFILES = {
    IPE: { 100: [100, 55, 4.1, 5.7, 7], 120: [120, 64, 4.4, 6.3, 7], 140: [140, 73, 4.7, 6.9, 7], 160: [160, 82, 5, 7.4, 9], 180: [180, 91, 5.3, 8, 9], 200: [200, 100, 5.6, 8.5, 12], 220: [220, 110, 5.9, 9.2, 12], 240: [240, 120, 6.2, 9.8, 15], 270: [270, 135, 6.6, 10.2, 15], 300: [300, 150, 7.1, 10.7, 15], 330: [330, 160, 7.5, 11.5, 18], 360: [360, 170, 8, 12.7, 18], 400: [400, 180, 8.6, 13.5, 21], 450: [450, 190, 9.4, 14.6, 21], 500: [500, 200, 10.2, 16, 21], 550: [550, 210, 11.1, 17.2, 24], 600: [600, 220, 12, 19, 24] },
    HEA: { 100: [96, 100, 5, 8, 12], 120: [114, 120, 5, 8, 12], 140: [133, 140, 5.5, 8.5, 12], 160: [152, 160, 6, 9, 15], 180: [171, 180, 6, 9.5, 15], 200: [190, 200, 6.5, 10, 18], 220: [210, 220, 7, 11, 18], 240: [230, 240, 7.5, 12, 21], 260: [250, 260, 7.5, 12.5, 24], 280: [270, 280, 8, 13, 24], 300: [290, 300, 8.5, 14, 27], 320: [310, 300, 9, 15.5, 27], 340: [330, 300, 9.5, 16.5, 27], 360: [350, 300, 10, 17.5, 27], 400: [390, 300, 11, 19, 27], 450: [440, 300, 11.5, 21, 27], 500: [490, 300, 12, 23, 27], 550: [540, 300, 12.5, 24, 27], 600: [590, 300, 13, 25, 27], 650: [640, 300, 13.5, 26, 27], 700: [690, 300, 14.5, 27, 27], 800: [790, 300, 15, 28, 30], 900: [890, 300, 16, 30, 30], 1000: [990, 300, 16.5, 31, 30] },
    HEB: { 100: [100, 100, 6, 10, 12], 120: [120, 120, 6.5, 11, 12], 140: [140, 140, 7, 12, 12], 160: [160, 160, 8, 13, 15], 180: [180, 180, 8.5, 14, 15], 200: [200, 200, 9, 15, 18], 220: [220, 220, 9.5, 16, 18], 240: [240, 240, 10, 17, 21], 260: [260, 260, 10, 17.5, 24], 280: [280, 280, 10.5, 18, 24], 300: [300, 300, 11, 19, 27], 320: [320, 300, 11.5, 20.5, 27], 340: [340, 300, 12, 21.5, 27], 360: [360, 300, 12.5, 22.5, 27], 400: [400, 300, 13.5, 24, 27], 450: [450, 300, 14, 26, 27], 500: [500, 300, 14.5, 28, 27], 550: [550, 300, 15, 29, 27], 600: [600, 300, 15.5, 30, 27], 650: [650, 300, 16, 31, 27], 700: [700, 300, 17, 32, 27], 800: [800, 300, 17.5, 33, 30], 900: [900, 300, 18.5, 35, 30], 1000: [1000, 300, 19, 36, 30] },
    // Alas inclinadas: además de las medidas (tf en el centro del ala), A (cm²), I (cm⁴) y S (cm³) de catálogo
    UPN: { 80: [80, 45, 6, 8, 8, 11, 106, 15.9], 100: [100, 50, 6, 8.5, 8.5, 13.5, 206, 24.5], 120: [120, 55, 7, 9, 9, 17, 364, 36.3], 140: [140, 60, 7, 10, 10, 20.4, 605, 51.4], 160: [160, 65, 7.5, 10.5, 10.5, 24, 925, 68.8], 180: [180, 70, 8, 11, 11, 28, 1350, 89.6], 200: [200, 75, 8.5, 11.5, 11.5, 32.2, 1910, 114], 220: [220, 80, 9, 12.5, 12.5, 37.4, 2690, 146], 240: [240, 85, 9.5, 13, 13, 42.3, 3600, 179], 260: [260, 90, 10, 14, 14, 48.3, 4820, 221], 280: [280, 95, 10, 15, 15, 53.3, 6280, 266], 300: [300, 100, 10, 16, 16, 58.8, 8030, 316] },
  };
  // grados: [nombre, límite elástico o resistencia a flexión en MPa]; gM: coeficiente parcial habitual
  const MATERIALES = {
    acero: { nombre: 'Acero', E: 210, gM: 1.05, norma: 'γ_M0 del CTE DB SE-A y del Eurocódigo 3', grados: [['S235', 235], ['S275', 275], ['S355', 355]] },
    aluminio: { nombre: 'Aluminio', E: 70, gM: 1.1, norma: 'γ_M1 del Eurocódigo 9', grados: [['6063-T6', 170], ['6061-T6', 240], ['6082-T6', 250]] },
    hormigon: { nombre: 'Hormigón', E: 30, gM: null, grados: [] },
    madera: { nombre: 'Madera (C24)', E: 11, gM: 1.3, norma: 'γ_M de madera maciza del Eurocódigo 5, sin k_mod', fv: 4, grados: [['C24 (f_m,k)', 24]] },
    otro: { nombre: 'Otro (introducir E)', E: null, gM: 1, grados: [] },
  };
  const CAMPOS = {
    rect: [['b', 'ancho b'], ['h', 'canto h']],
    rhueca: [['b', 'ancho b'], ['h', 'canto h'], ['t', 'espesor t']],
    circ: [['d', 'diámetro d']],
    tubo: [['d', 'diámetro ext. D'], ['t', 'espesor t']],
    dobleT: [['h', 'canto h'], ['b', 'ancho ala b'], ['tf', 'espesor ala tf'], ['tw', 'espesor alma tw']],
    T: [['h', 'canto h'], ['b', 'ancho ala b'], ['tf', 'espesor ala tf'], ['tw', 'espesor alma tw']],
  };
  const NOMBRES = { rect: 'Rectangular', rhueca: 'Rectangular hueca', circ: 'Circular maciza', tubo: 'Tubo circular', dobleT: 'Doble T a medida', T: 'Sección en T', IPE: 'Perfil IPE', HEB: 'Perfil HEB', HEA: 'Perfil HEA', UPN: 'Perfil UPN' };

  function seccion(tipo, d) {
    const ok = (v) => typeof v === 'number' && isFinite(v) && v > 0;
    const err = (m) => ({ ok: false, errores: [m] });
    // S: momento estático de media sección (mm³) y bw: ancho en ese punto, para la tensión cortante
    let A, I, ymax, yc, S, bw, pasoS = '', puntoTau, pasos = [];
    if (PERFILES[tipo]) {
      const p = PERFILES[tipo][d.n];
      if (!p) return err('Perfil no encontrado.');
      const [h, b, tw, tf, r] = p;
      bw = tw;
      if (tipo === 'UPN') {
        A = p[5] * 100; I = p[6] * 1e4; S = p[7] * 1e3; ymax = h / 2; yc = h / 2;
        pasoS = '$S$ es de catálogo.';
        pasos.push(`UPN ${d.n}: $h = ${tx(h, 0)}$, $b = ${tx(b, 0)}$, $t_w = ${tx(tw, 1)}$, $t_f = ${tx(tf, 1)}$ mm. Por la inclinación de las alas, los valores se toman del catálogo: $I = \\mathbf{${tx(p[6], 0)}}\\,\\text{cm}^4$. Se supone que la carga pasa por el centro de esfuerzos cortantes, para que el perfil no se tuerza.`);
      } else {
      // media sección: ala, medio alma y dos acuerdos de radio r
      S = b * tf * (h - tf) / 2 + tw * (h / 2 - tf) ** 2 / 2 + 2 * 0.2146 * r * r * (h / 2 - tf - 0.2234 * r);
      pasoS = `$S = b\\,t_f\\,\\tfrac{h - t_f}{2} + \\tfrac{t_w}{2}\\left(\\tfrac{h}{2} - t_f\\right)^2 + S_{\\text{radios}} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$ y $b = t_w$.`;
      A = 2 * b * tf + (h - 2 * tf) * tw + (4 - Math.PI) * r * r;
      I = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12 + 0.03 * r ** 4 + 0.2146 * r * r * (h - 2 * tf - 0.4468 * r) ** 2;
      ymax = h / 2; yc = h / 2;
      pasos.push(`${tipo} ${d.n}: $h = ${tx(h, 0)}$, $b = ${tx(b, 0)}$, $t_w = ${tx(tw, 1)}$, $t_f = ${tx(tf, 1)}$, $r = ${tx(r, 0)}$ mm (catálogo)`);
      pasos.push(`$$I = \\frac{b\\,h^3 - (b - t_w)(h - 2t_f)^3}{12} + I_{\\text{radios}} = \\mathbf{${tx(I / 1e4, 0)}}\\,\\text{cm}^4$$`);
      }
    } else {
      const campos = CAMPOS[tipo];
      if (!campos) return err('Tipo de sección no válido.');
      for (const [k, l] of campos) if (!ok(d[k])) return err(`Sección: falta ${l} o no es un número positivo.`);
      const { b, h, t, tf, tw } = d;
      if (tipo === 'rect') {
        A = b * h; I = b * h ** 3 / 12; ymax = h / 2;
        S = b * h * h / 8; bw = b; pasoS = `$S = \\tfrac{b\\,h^2}{8} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$.`;
        pasos.push(`$$I = \\frac{b\\,h^3}{12} = \\frac{${tx(b, 1)}\\cdot ${tx(h, 1)}^3}{12} = \\mathbf{${tx(I / 1e4)}}\\,\\text{cm}^4$$`);
      } else if (tipo === 'rhueca') {
        if (2 * t >= Math.min(b, h)) return err('Sección: el espesor es demasiado grande para esas medidas.');
        const bi = b - 2 * t, hi = h - 2 * t;
        A = b * h - bi * hi; I = (b * h ** 3 - bi * hi ** 3) / 12; ymax = h / 2;
        S = (b * h * h - bi * hi * hi) / 8; bw = 2 * t; pasoS = `$S = \\tfrac{B\\,H^2 - b\\,h^2}{8} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$, y el ancho son las dos paredes, $2t$.`;
        pasos.push(`$$I = \\frac{B\\,H^3 - b\\,h^3}{12} = \\frac{${tx(b, 1)}\\cdot ${tx(h, 1)}^3 - ${tx(bi, 1)}\\cdot ${tx(hi, 1)}^3}{12} = \\mathbf{${tx(I / 1e4)}}\\,\\text{cm}^4$$`);
      } else if (tipo === 'circ') {
        const D = d.d; A = Math.PI * D * D / 4; I = Math.PI * D ** 4 / 64; ymax = D / 2;
        S = D ** 3 / 12; bw = D; pasoS = `$S = \\tfrac{d^3}{12} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$ (medio círculo).`;
        pasos.push(`$$I = \\frac{\\pi\\,d^4}{64} = \\frac{\\pi\\cdot ${tx(D, 1)}^4}{64} = \\mathbf{${tx(I / 1e4)}}\\,\\text{cm}^4$$`);
      } else if (tipo === 'tubo') {
        const D = d.d, Di = D - 2 * t;
        if (Di <= 0) return err('Sección: el espesor es demasiado grande para ese diámetro.');
        A = Math.PI * (D * D - Di * Di) / 4; I = Math.PI * (D ** 4 - Di ** 4) / 64; ymax = D / 2;
        S = (D ** 3 - Di ** 3) / 12; bw = 2 * t; pasoS = `$S = \\tfrac{D^3 - d^3}{12} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$, y el ancho son las dos paredes, $2t$.`;
        pasos.push(`$$I = \\frac{\\pi\\,(D^4 - d^4)}{64} = \\frac{\\pi\\,(${tx(D, 1)}^4 - ${tx(Di, 1)}^4)}{64} = \\mathbf{${tx(I / 1e4)}}\\,\\text{cm}^4$$`);
      } else if (tipo === 'dobleT') {
        if (2 * tf >= h || tw > b) return err('Sección: los espesores no caben en esas medidas.');
        A = 2 * b * tf + (h - 2 * tf) * tw; I = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12; ymax = h / 2;
        S = b * tf * (h - tf) / 2 + tw * (h / 2 - tf) ** 2 / 2; bw = tw; pasoS = `$S = b\\,t_f\\,\\tfrac{h - t_f}{2} + \\tfrac{t_w}{2}\\left(\\tfrac{h}{2} - t_f\\right)^2 = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$ y $b = t_w$.`;
        pasos.push(`$$I = \\frac{b\\,h^3 - (b - t_w)(h - 2t_f)^3}{12} = \\frac{${tx(b, 1)}\\cdot ${tx(h, 1)}^3 - ${tx(b - tw, 1)}\\cdot ${tx(h - 2 * tf, 1)}^3}{12} = \\mathbf{${tx(I / 1e4)}}\\,\\text{cm}^4$$`);
      } else if (tipo === 'T') {
        if (tf >= h || tw > b) return err('Sección: los espesores no caben en esas medidas.');
        const A1 = b * tf, y1 = tf / 2, A2 = tw * (h - tf), y2 = tf + (h - tf) / 2;
        A = A1 + A2; yc = (A1 * y1 + A2 * y2) / A;
        const I1 = b * tf ** 3 / 12, I2 = tw * (h - tf) ** 3 / 12;
        I = I1 + A1 * (yc - y1) ** 2 + I2 + A2 * (y2 - yc) ** 2;
        ymax = Math.max(yc, h - yc);
        // El eje neutro puede caer en el alma o en el ala; en este caso manda la unión ala-alma
        if (yc >= tf) { S = tw * (h - yc) ** 2 / 2; bw = tw; pasoS = `$S = \\tfrac{t_w\\,(h - y_G)^2}{2} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$ y $b = t_w$.`; }
        else {
          const Se = b * yc * yc / 2, Su = A2 * (y2 - yc);
          if (Su / tw >= Se / b) { S = Su; bw = tw; puntoTau = 'en la unión del ala con el alma (el eje neutro cae dentro del ala, que es más ancha)'; pasoS = `$S = A_2\\,(y_2 - y_G) = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$ y $b = t_w$.`; }
          else { S = Se; bw = b; pasoS = `$S = \\tfrac{b\\,y_G^2}{2} = ${tx(S / 1e3, 1)}\\,\\text{cm}^3$.`; }
        }
        pasos.push('Centro de gravedad medido desde la cara superior (1: ala, 2: alma):'); pasos.push(`$$y_G = \\frac{A_1 y_1 + A_2 y_2}{A_1 + A_2} = \\frac{${tx(A1, 0)}\\cdot ${tx(y1, 1)} + ${tx(A2, 0)}\\cdot ${tx(y2, 1)}}{${tx(A, 0)}} = \\mathbf{${tx(yc, 2)}}\\,\\text{mm}$$`);
        pasos.push('Teorema de Steiner:'); pasos.push(`$$I = I_1 + A_1 d_1^2 + I_2 + A_2 d_2^2 = ${tx(I1, 0)} + ${tx(A1, 0)}\\cdot ${tx(yc - y1, 2)}^2 + ${tx(I2, 0)} + ${tx(A2, 0)}\\cdot ${tx(y2 - yc, 2)}^2 = ${tx(I, 0)}\\,\\text{mm}^4 = \\mathbf{${tx(I / 1e4)}}\\,\\text{cm}^4$$`);
      }
      if (yc === undefined) yc = ymax;
    }
    const W = I / ymax;
    pasos.push(`$$W = \\frac{I}{y_{\\text{máx}}} = \\frac{${tx(I / 1e4)}\\,\\text{cm}^4}{${tx(ymax / 10, 2)}\\,\\text{cm}} = \\mathbf{${tx(W / 1e3)}}\\,\\text{cm}^3$$`);
    return { ok: true, tipo, nombre: NOMBRES[tipo], A: A / 100, I: I / 1e4, W: W / 1e3, S: S / 1e3, bw, pasoS, puntoTau, ymax: ymax / 10, yc: yc / 10, ySup: yc / 10, yInf: (tipo === 'T' ? d.h - yc : ymax) / 10, pasos };
  }

  const api = { seccion, PERFILES, MATERIALES, CAMPOS, NOMBRES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Secciones = api;
})(this);
