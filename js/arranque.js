'use strict';
/* Ruta Verde · Arranque de la app (los ficheros de js/ se cargan en orden y comparten variables globales) */
/* ================== Arranque ================== */
// Logo (y título en la portada): volver al inicio recargando la página, por si hay versión nueva
function goHome() {
  try { navigator.serviceWorker?.getRegistration().then(r => r && r.update()); } catch { }
  if (location.hash && location.hash !== '#' && location.hash !== '#/ruta') location.href = location.pathname + location.search; else location.reload();
}
$('#hlogo').addEventListener('click', goHome); $('#hlogo').setAttribute('role', 'button'); $('#hlogo').tabIndex = 0; $('#hlogo').setAttribute('aria-label', 'Inicio (recargar)'); $('#hlogo').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } });
$('#title').addEventListener('click', () => { if (!$('#hlogo').hidden) goHome(); });
(async () => {
  try { await loadBase(); }
  catch (e) { console.warn('API Consorcio', e); toast('No se pudo conectar con el Consorcio; algunas funciones no estarán.'); }
  loadNet().catch(e => console.warn('data/', e));
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
