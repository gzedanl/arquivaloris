/*
 * Service worker de la app del ERP. Hace una sola cosa: si no hay internet al abrir una pantalla privada,
 * muestra /sin-conexion.html. NO guardar aquí respuestas del ERP: son datos financieros y de clientes.
 * Si cambia sin-conexion.html, subir la versión de CACHE.
 */
const CACHE = "arquivaloris-sin-conexion-v1";
const PAGINA = "/sin-conexion.html";
const PRIVADAS = /^\/(erp|panel|sala|tablero)(\/|$)/;

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(PAGINA, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.mode !== "navigate" || !PRIVADAS.test(new URL(request.url).pathname)) return;
  evento.respondWith(
    fetch(request).catch(async () => (await caches.match(PAGINA)) ?? Response.error()),
  );
});
