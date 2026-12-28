"use client";

import { useEffect, useSyncExternalStore } from "react";
import { permiteInstalar } from "@/lib/sitio";

function suscribir(avisar: () => void) {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

/**
 * Registra el service worker de la app (public/erp-sw.js) y avisa cuando se corta internet con una pantalla abierta.
 * El service worker solo guarda la página "Sin conexión": ningún dato del ERP queda en el dispositivo.
 */
export function AppInstalable() {
  const conectado = useSyncExternalStore(suscribir, () => navigator.onLine, () => true);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !permiteInstalar(window.location.hostname)) return;
    // Sin service worker el ERP funciona igual; solo falta el aviso al abrir sin internet.
    navigator.serviceWorker.register("/erp-sw.js").catch(() => {});
  }, []);

  if (conectado) return null;
  return (
    <p role="status" className="sticky top-0 z-50 bg-alerta px-5 py-2 text-center text-sm text-white">
      Sin conexión a internet. Lo que ves puede estar desactualizado y los cambios no se guardarán.
    </p>
  );
}
