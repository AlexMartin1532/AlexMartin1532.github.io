// Tema claro por defecto; el botón de la esquina superior cambia a oscuro y se recuerda.
(function () {
  var r = document.documentElement, t = 'light';
  try { t = localStorage.getItem('tema') || 'light'; } catch (_) {}
  r.dataset.theme = t;
  // ayudas de teclado y lectores de pantalla, en todas las páginas
  var a = document.createElement('script'); a.src = new URL('accesible.js', document.currentScript.src); document.head.appendChild(a);
  function boton() {
    var bar = document.querySelector('.sitebar .wrap');
    if (!bar || bar.querySelector('.tema')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tema';
    function pinta() {
      var osc = r.dataset.theme === 'dark';
      b.innerHTML = osc ? '<span aria-hidden="true">☀</span><span class="tx"> Claro</span>' : '<span aria-hidden="true">☾</span><span class="tx"> Oscuro</span>';
      b.setAttribute('aria-label', osc ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
    b.addEventListener('click', function () {
      r.dataset.theme = r.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('tema', r.dataset.theme); } catch (_) {}
      pinta();
    });
    pinta(); bar.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boton); else boton();
})();
