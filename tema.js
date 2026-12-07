// Modo noche. Va primero de todo para que la página no arranque de día y cambie de golpe.
// Se guarda en este aparato como pelis.noche: "auto" (de 20 a 7 se pone sola), "si" o "no".
// Se cambia con el botón de la luna, arriba. Para probar: ?noche o ?dia al final de la dirección.
(() => {
  let modo = 'auto';
  try { modo = JSON.parse(localStorage.getItem('pelis.noche')) || 'auto'; } catch (e) { /* sin memoria queda en auto */ }
  if (/[?&]noche\b/.test(location.search)) modo = 'si';
  if (/[?&]dia\b/.test(location.search)) modo = 'no';
  const h = new Date().getHours();
  window.PELIS_NOCHE = { modo, esDeNoche: h >= 20 || h < 7 };
  if (modo === 'si' || (modo !== 'no' && window.PELIS_NOCHE.esDeNoche)) document.documentElement.classList.add('noche');
})();
