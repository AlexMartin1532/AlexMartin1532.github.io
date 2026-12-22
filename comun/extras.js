// Compartir un problema con un enlace y volver a los datos propios tras abrir un ejemplo o un enlace.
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

  // op: { clave, estado(), poner(d), valido(d), huella(d), vacio(d), barra }
  function iniciar(op) {
    var previo = op.clave + '-previo', huella = op.huella || function (s) { return s; };
    var h = function (s) { return JSON.stringify(huella(s)); };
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
      if (d) { ejemplo = null; op.poner(d); }
      ver();
      document.querySelector('main').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    var api = {
      // Ejecuta fn, que sustituye los datos, y guarda los anteriores si eran del usuario
      cambiar: function (fn, esEjemplo) {
        var antes = JSON.stringify(op.estado());
        fn();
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
