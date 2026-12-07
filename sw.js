// Guarda en el teléfono una copia de la página para que la app abra aunque no haya señal.
// Con señal siempre trae lo último de internet; la copia solo se usa si internet no contesta o tarda.
// Los afiches no se guardan (son de Letterboxd y pesan): sin señal salen los cartelitos con el título.
const COPIA = 'pelis-1';
const BASE = ['./', 'app.js', 'tema.js', 'sonidos.js', 'datos.js', 'icono.svg', 'icono-192.png', 'sitio.webmanifest'];
const ESPERA = 3500;   // milisegundos que se le da a internet antes de mostrar la copia

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(COPIA)
      .then(c => Promise.all(BASE.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(todas => Promise.all(todas.filter(k => k !== COPIA).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const pedido = e.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== location.origin) return;     // lo de afuera (afiches, YouTube) sigue de largo
  const clave = url.origin + url.pathname;         // ?random y ?buscar son la misma página

  let guardar = null;
  const deInternet = fetch(pedido).then(r => {
    if (r.ok && r.type === 'basic') {
      const otra = r.clone();
      guardar = caches.open(COPIA).then(c => c.put(clave, otra));
    }
    return r;
  });
  e.waitUntil(deInternet.then(() => guardar).catch(() => {}));   // aunque se muestre la copia, lo nuevo se termina de bajar y se guarda

  e.respondWith((async () => {
    const guardada = await caches.match(clave);
    if (!guardada) return deInternet;
    const lenta = new Promise(listo => setTimeout(listo, ESPERA, guardada));
    return Promise.race([deInternet.catch(() => guardada), lenta]);
  })());
});
