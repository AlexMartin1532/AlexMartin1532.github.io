// Ayudas para teclado y lectores de pantalla, comunes a todas las páginas (lo carga tema.js):
// filas de tabla que se eligen, zonas que se deslizan y títulos de los desplegables.
(function () {
  var FILAS = 'tr[data-ver],tr[data-n],tr[data-th],tr[data-i],tr[data-r]', ZONAS = '.scroll,.eq,.ec,.pasos';
  var pend = false;

  // Una fila que se elige con el ratón también se elige con Intro o Espacio
  function filas() {
    document.querySelectorAll(FILAS).forEach(function (f) {
      f.tabIndex = 0;
      f.title = 'Pulsa la fila (o Intro) para elegirla';
      if (f.classList.contains('sel')) f.setAttribute('aria-current', 'true'); else f.removeAttribute('aria-current');
    });
  }
  document.addEventListener('keydown', function (e) {
    var f = e.target;
    if (e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ') || !f.matches || !f.matches(FILAS)) return;
    e.preventDefault();
    var t = f.closest('table'), n = t.rows ? [].indexOf.call(t.rows, f) : -1, id = t.id;
    f.click();
    // al elegirla, la página vuelve a escribir la tabla: el foco sigue en la misma fila
    var t2 = id ? document.getElementById(id) : t;
    filas();
    if (t2 && t2.rows[n]) t2.rows[n].focus({ preventScroll: true });
  });

  // Lo que se desliza hacia un lado debe poder moverse con las flechas del teclado
  function zonas() {
    var l = [].map.call(document.querySelectorAll(ZONAS), function (z) { return [z, z.clientWidth > 0 && z.scrollWidth > z.clientWidth + 1]; });
    l.forEach(function (x) {
      var z = x[0];
      if (x[1] === z.hasAttribute('data-foco')) return;
      if (x[1]) {
        z.setAttribute('data-foco', ''); z.tabIndex = 0; z.setAttribute('role', 'group');
        z.setAttribute('aria-label', z.querySelector('table') ? 'Tabla que se desliza hacia los lados' : 'Ecuación que se desliza hacia los lados');
      } else ['data-foco', 'tabindex', 'role', 'aria-label'].forEach(function (a) { z.removeAttribute(a); });
    });
  }

  // El nombre de cada desplegable cuenta como título, para poder saltar de uno a otro
  function titulos() {
    document.querySelectorAll('details>summary').forEach(function (s) {
      if (s.closest('nav') || s.querySelector('h1,h2,h3,h4,[role=heading]')) return;
      var h = document.createElement('span');
      h.setAttribute('role', 'heading');
      h.setAttribute('aria-level', s.parentNode.classList.contains('guia') ? '2' : '3');
      while (s.firstChild) h.appendChild(s.firstChild);
      s.appendChild(h);
    });
  }

  // Los menús de la barra se cierran con Escape, al pulsar fuera y al salir con el tabulador
  function menus() {
    var abiertos = function () { return document.querySelectorAll('.sitebar details[open]'); };
    var cerrar = function (e) { abiertos().forEach(function (d) { if (!d.contains(e.target)) d.open = false; }); };
    document.addEventListener('pointerdown', cerrar);
    document.addEventListener('focusin', cerrar);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') abiertos().forEach(function (d) { var f = d.contains(document.activeElement); d.open = false; if (f) d.firstElementChild.focus(); });
    });
  }

  function todo() { pend = false; filas(); zonas(); }
  function pedir() { if (!pend) { pend = true; setTimeout(todo, 120); } }
  function empezar() {
    titulos(); menus(); todo();
    new MutationObserver(pedir).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', pedir);
    addEventListener('resize', pedir);
    document.addEventListener('toggle', pedir, true);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', pedir);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', empezar); else empezar();
})();
