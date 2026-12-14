"use client";

import { useEffect, useRef, useState } from "react";

const LATIDO_MS = 15_000;

/**
 * Visor de PDF sin botón de descarga: dibuja cada página en un lienzo con pdf.js. El PDF llega ya con
 * la marca de agua estampada por el servidor, así que también aparece en capturas de pantalla.
 * Mientras la pestaña está visible envía un latido para medir cuánto tiempo se miró.
 */
export function VisorPdf({ versionId }: { versionId: string }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<{ cargando: boolean; error: string | null; paginas: number }>({
    cargando: true,
    error: null,
    paginas: 0,
  });

  useEffect(() => {
    let cancelado = false;
    let latido: ReturnType<typeof setInterval> | undefined;
    let documento: { destroy: () => unknown } | undefined;

    (async () => {
      try {
        const res = await fetch(`/api/sala/archivo/${versionId}?modo=ver`, { cache: "no-store" });
        if (!res.ok) {
          const cuerpo = await res.json().catch(() => ({}));
          throw new Error(cuerpo.error ?? "No se pudo abrir el documento.");
        }
        const vistaId = res.headers.get("X-Vista");
        const datos = new Uint8Array(await res.arrayBuffer());
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
          type: "module",
        });
        const tarea = pdfjs.getDocument({ data: datos });
        documento = tarea;
        const pdf = await tarea.promise;
        if (cancelado) return;
        setEstado({ cargando: false, error: null, paginas: pdf.numPages });

        const caja = contenedor.current!;
        const ancho = Math.min(caja.clientWidth, 1000);
        const densidad = Math.min(window.devicePixelRatio || 1, 2);
        for (let n = 1; n <= pdf.numPages && !cancelado; n++) {
          const pagina = await pdf.getPage(n);
          const base = pagina.getViewport({ scale: 1 });
          const vista = pagina.getViewport({ scale: (ancho / base.width) * densidad });
          const lienzo = document.createElement("canvas");
          lienzo.width = vista.width;
          lienzo.height = vista.height;
          lienzo.style.width = `${vista.width / densidad}px`;
          lienzo.className = "mx-auto mb-4 block shadow-md bg-white";
          caja.appendChild(lienzo);
          await pagina.render({ canvas: lienzo, viewport: vista }).promise;
        }

        if (vistaId) {
          const latir = () => {
            if (document.visibilityState === "visible") {
              fetch(`/api/sala/vistas/${vistaId}`, { method: "POST", keepalive: true }).catch(() => {});
            }
          };
          latido = setInterval(latir, LATIDO_MS);
        }
      } catch (e) {
        if (!cancelado) setEstado({ cargando: false, error: e instanceof Error ? e.message : "Error al abrir.", paginas: 0 });
      }
    })();

    const caja = contenedor.current;
    return () => {
      cancelado = true;
      if (latido) clearInterval(latido);
      documento?.destroy();
      if (caja) caja.innerHTML = "";
    };
  }, [versionId]);

  return (
    <div onContextMenu={(e) => e.preventDefault()} className="select-none">
      {estado.cargando && <p className="py-10 text-center text-sm text-tinta-suave">Abriendo documento…</p>}
      {estado.error && <p className="rounded bg-alerta/10 p-4 text-sm text-alerta">{estado.error}</p>}
      {estado.paginas > 0 && <p className="mb-3 text-center text-xs text-tinta-suave">{estado.paginas} páginas</p>}
      <div ref={contenedor} />
    </div>
  );
}
