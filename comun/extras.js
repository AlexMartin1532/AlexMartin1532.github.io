// Compartir un problema con un enlace, volver a los datos propios tras abrir un ejemplo o un enlace
// y deshacer (Ctrl+Z) y rehacer (Ctrl+Y o Ctrl+Mayús+Z) los cambios, también con dos botones.
// Los datos van detrás de # en la dirección, así que el navegador no los envía al servidor.
(function () {
  var MAX = 200000;
  var aB64 = function (u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var deB64 = function (t) { return Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); };

  async function pasar(bytes, flujo) {
    var r = new Blob([bytes]).stream().pipeThrough(flujo).getReader(), trozos = [], n = 0;
    for (;;) {
      var p = await r.read();
      if (p.done) break;
      n += p.value.length;
      if (n > MAX) { r.cancel(); throw new Error('demasiado grande'); }
      trozos.push(p.value);
    }
    return new Uint8Array(await new Blob(trozos).arrayBuffer());
  }
  async function codificar(o) {
    var b = new TextEncoder().encode(JSON.stringify(o));
    if (window.CompressionStream) { try { return 'z' + aB64(await pasar(b, new CompressionStream('deflate-raw'))); } catch (_) { /* sin comprimir */ } }
    return 'j' + aB64(b);
  }
  async function descodificar(t) {
    var b = deB64(t.slice(1));
    if (t[0] === 'z') b = await pasar(b, new DecompressionStream('deflate-raw'));
    return limpiar(JSON.parse(new TextDecoder().decode(b)), 0);
  }
  // Un enlace lo puede escribir cualquiera: solo se aceptan datos simples, sin caracteres de HTML
  function limpiar(v, prof) {
    if (v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) return v;
    if (typeof v === 'string' && v.length <= 80 && !/[<>&"'`\\]/.test(v)) return v;
    if (prof < 6 && Array.isArray(v) && v.length <= 500) return v.map(function (x) { return limpiar(x, prof + 1); });
    if (prof < 6 && v && typeof v === 'object' && !Array.isArray(v)) {
      var o = {};
      Object.keys(v).forEach(function (k) { if (!/^[\w-]{1,24}$/.test(k) || k === '__proto__') throw new Error('dato no válido'); o[k] = limpiar(v[k], prof + 1); });
      return o;
    }
    throw new Error('dato no válido');
  }

  // Historial: tras cada gesto se compara el estado con el anterior y, si ha cambiado, se guarda un paso
  function historial(op) {
    var TOPE = 200, pasado = [], futuro = [], actual = null, quien = null, cuando = 0, suelto = null, previa = null, aviso = null, reloj, bots = [];
    var foto = function () { try { return JSON.stringify(op.estado()) || null; } catch (_) { return null; } };
    var ref = function (e) { return e && (e.id || e); };
    function mirar(e) {
      var s = foto(), t = e && /^(input|keyup)$/.test(e.type) ? ref(e.target) : null, ahora = Date.now();
      if (s === null) return;
      if (actual === null) { actual = s; return; }
      if (s === actual) return;
      suelto = null;
      // lo que se escribe seguido en un mismo campo es un solo paso
      if (!(t && t === quien && ahora - cuando < 1000 && pasado.length)) { pasado.push(actual); if (pasado.length > TOPE) pasado.shift(); }
      quien = t; cuando = ahora; actual = s; futuro = [];
      pintar();
    }
    // Botones para quien no tiene Ctrl+Z a mano (móvil); aria-disabled y no disabled, para no perder el foco
    function pintar() {
      if (!bots.length) return;
      var hay = pasado.length || suelto; // lo escrito sin confirmar se confirma al pulsar el botón
      bots[0].setAttribute('aria-disabled', !hay); bots[1].setAttribute('aria-disabled', !futuro.length);
      bots[0].parentNode.classList.toggle('vacio', !hay && !futuro.length);
    }
    function botones(barra) {
      if (document.getElementById('deshacer')) return; // la página ya tiene los suyos
      var caja = document.createElement('div');
      caja.className = 'hist'; caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', 'Historial de cambios');
      bots = [['deshacer', 'Deshacer', 'Ctrl+Z', 'M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3'], ['rehacer', 'Rehacer', 'Ctrl+Y', 'M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3']].map(function (d) {
        var b = document.createElement('button');
        b.type = 'button'; b.id = d[0]; b.title = d[1] + ' (' + d[2] + ')'; b.setAttribute('aria-label', d[1]);
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d[3] + '"/></svg>';
        b.addEventListener('click', function () { mirar(); if (d[0] === 'deshacer') mover(pasado, futuro, 'deshacer'); else mover(futuro, pasado, 'rehacer'); });
        caja.appendChild(b);
        return b;
      });
      barra.prepend(caja);
      pintar();
    }
    function decir(t) {
      if (!aviso) { aviso = document.createElement('div'); aviso.className = 'aviso-hist'; aviso.setAttribute('role', 'status'); document.body.appendChild(aviso); }
      aviso.textContent = ''; clearTimeout(reloj);
      requestAnimationFrame(function () { aviso.textContent = t; });
      reloj = setTimeout(function () { aviso.textContent = ''; }, 1800);
    }
    function mover(de, a, t) {
      if (!de.length) { decir('No hay nada que ' + t + '.'); return; }
      var foco = document.activeElement, id = foco && foco.id;
      a.push(actual);
      if (foco && foco.blur) foco.blur(); // hay páginas que no reescriben el campo que tiene el cursor
      (op.restaurar || op.poner)(JSON.parse(de.pop()));
      actual = foto(); quien = null; suelto = null;
      pintar();
      if (id && document.activeElement !== foco) { var n = document.getElementById(id); if (n) n.focus({ preventScroll: true }); }
      decir(t === 'deshacer' ? 'Cambio deshecho.' : 'Cambio rehecho.');
    }
    ['pointerdown', 'keydown', 'beforeinput', 'change', 'click'].forEach(function (n) { addEventListener(n, function () { if (actual === null) actual = foto(); }, true); });
    // texto escrito que la página aún no ha recogido (espera a «change»): lo deshace el propio campo
    addEventListener('input', function () { previa = foto(); }, true);
    addEventListener('input', function (e) { suelto = foto() === previa ? e.target : null; pintar(); });
    ['input', 'change', 'click', 'pointerup', 'keyup'].forEach(function (n) { addEventListener(n, function (e) { setTimeout(function () { mirar(e); }, 0); }); });
    addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return;
      var k = e.key.toLowerCase(), re = k === 'y' || (k === 'z' && e.shiftKey);
      if (k !== 'z' && k !== 'y') return;
      if (suelto && suelto === document.activeElement) return; // lo deshace el propio campo
      e.preventDefault();
      mirar();
      if (re) mover(futuro, pasado, 'rehacer'); else mover(pasado, futuro, 'deshacer');
    });
    return { mirar: mirar, botones: botones, antes: function () { if (actual === null) actual = foto(); else mirar(); } };
  }

  // op: { clave, estado(), poner(d), valido(d), huella(d), vacio(d), barra, restaurar(d) }
  // restaurar: como poner, para deshacer sin perder la herramienta elegida (si falta, se usa poner)
  function iniciar(op) {
    var previo = op.clave + '-previo', huella = op.huella || function (s) { return s; };
    var h = function (s) { return JSON.stringify(huella(s)); };
    var hist = historial(op);
    var ejemplo = null; // último ejemplo cargado sin tocar: no son datos del usuario
    var volver = document.createElement('button');
    volver.type = 'button'; volver.className = 'volver'; volver.textContent = '↩ Volver a mis datos'; volver.hidden = true;
    var probar = document.getElementById('probar');
    if (probar) probar.after(volver);
    var leerPrevio = function () { try { var d = JSON.parse(localStorage.getItem(previo) || 'null'); return d && op.valido(d) ? d : null; } catch (_) { return null; } };
    var ver = function () { volver.hidden = !leerPrevio(); };
    volver.addEventListener('click', function () {
      var d = leerPrevio();
      try { localStorage.removeItem(previo); } catch (_) { /* sin almacenamiento */ }
      if (d) { hist.antes(); ejemplo = null; op.poner(d); hist.mirar(); }
      ver();
      document.querySelector('.calc,main').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });

    var api = {
      // Ejecuta fn, que sustituye los datos, y guarda los anteriores si eran del usuario
      cambiar: function (fn, esEjemplo) {
        hist.antes();
        var antes = JSON.stringify(op.estado());
        fn();
        hist.mirar();
        var a = h(JSON.parse(antes)), b = h(JSON.parse(JSON.stringify(op.estado())));
        if (a !== b && a !== ejemplo && !(op.vacio && op.vacio(JSON.parse(antes)))) { try { localStorage.setItem(previo, antes); } catch (_) { /* sin almacenamiento */ } }
        ejemplo = esEjemplo ? b : null;
        ver();
      },
      marcarEjemplo: function () { ejemplo = h(JSON.parse(JSON.stringify(op.estado()))); },
    };

    // Botón «Copiar enlace»
    if (op.barra) {
      var b = document.createElement('button'), m = document.createElement('span');
      b.type = 'button'; b.className = 'btn-sec'; b.id = 'compartir'; b.textContent = 'Copiar enlace';
      b.title = 'Copia un enlace que abre este problema con sus datos';
      m.setAttribute('role', 'status'); m.className = 'enlace-msg';
      op.barra.prepend(m, b);
      hist.botones(op.barra);
      b.addEventListener('click', async function () {
        var url = location.origin + location.pathname + '#p=' + await codificar(op.estado());
        try { await navigator.clipboard.writeText(url); m.textContent = 'Enlace copiado: abre este problema con sus datos.'; }
        catch (_) {
          m.textContent = 'Copia este enlace: ';
          var i = document.createElement('input'); i.readOnly = true; i.value = url; i.setAttribute('aria-label', 'Enlace al problema');
          m.appendChild(i); i.select();
          return;
        }
        setTimeout(function () { m.textContent = ''; }, 5000);
      });
      var abrir = async function () {
        var t = /^#p=([zj][\w-]+)$/.exec(location.hash);
        if (!t) return;
        try {
          var d = await descodificar(t[1]);
          if (!op.valido(d)) throw new Error('no válido');
          api.cambiar(function () { op.poner(d); });
          m.textContent = 'Problema abierto desde un enlace.';
        } catch (_) { m.textContent = 'El enlace no contiene un problema válido o está incompleto.'; }
        history.replaceState(null, '', location.pathname); // al recargar se conservan los cambios que hagas
      };
      abrir();
      addEventListener('hashchange', abrir);
    }
    ver();
    return api;
  }
  window.Extras = { iniciar: iniciar, codificar: codificar, descodificar: descodificar };
})();
