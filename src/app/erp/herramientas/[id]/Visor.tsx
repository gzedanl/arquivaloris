"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { aplicarCambios, type EstadoHerramienta, type VersionActual } from "@/lib/erp/herramientas";
import { guardarEstadoHerramienta, versionActualHerramienta } from "../acciones";

type Aviso =
  | { tipo: "guardado"; at: string }
  | { tipo: "guardando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "conflicto"; actual: VersionActual }
  | { tipo: "nueva"; actual: VersionActual }
  | null;

const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" }) : "";

/**
 * Muestra la herramienta en un marco aislado (sin acceso a la sesión ni a las cookies del ERP) y guarda en el ERP
 * lo que la herramienta escribe en su localStorage.
 */
export function Visor({
  id,
  nombre,
  documento,
  estadoInicial,
  versionInicial,
}: {
  id: string;
  nombre: string;
  documento: string;
  estadoInicial: EstadoHerramienta;
  versionInicial: number;
}) {
  // El documento se fija al montar: si la página se vuelve a armar, el marco no se recarga.
  const [doc] = useState(documento);
  const marco = useRef<HTMLIFrameElement>(null);
  const contenedor = useRef<HTMLDivElement>(null);
  const estado = useRef<EstadoHerramienta>(estadoInicial);
  const version = useRef(versionInicial);
  const guardando = useRef(false);
  const sucio = useRef(false);
  const bloqueado = useRef(false);
  const [aviso, setAviso] = useState<Aviso>(null);

  const guardar = useCallback(async (forzar = false) => {
    if (guardando.current || (bloqueado.current && !forzar)) return;
    guardando.current = true;
    setAviso({ tipo: "guardando" });
    try {
      while (sucio.current) {
        sucio.current = false;
        let r = await guardarEstadoHerramienta(id, version.current, estado.current);
        if (!r.ok && r.conflicto && forzar) {
          version.current = r.actual.version;
          r = await guardarEstadoHerramienta(id, version.current, estado.current);
        }
        if (r.ok) {
          version.current = r.version;
          bloqueado.current = false;
          setAviso({ tipo: "guardado", at: r.at });
        } else if (r.conflicto) {
          sucio.current = true;
          bloqueado.current = true;
          setAviso({ tipo: "conflicto", actual: r.actual });
          return;
        } else {
          sucio.current = true;
          setAviso({ tipo: "error", mensaje: r.mensaje });
          return;
        }
      }
    } catch {
      sucio.current = true;
      setAviso({ tipo: "error", mensaje: "Sin conexión con el ERP. Reintentaré con el próximo cambio." });
    } finally {
      guardando.current = false;
    }
  }, [id]);

  // Cambios que manda el marco.
  useEffect(() => {
    function recibir(ev: MessageEvent) {
      if (ev.source !== marco.current?.contentWindow) return;
      const d = ev.data as { arqHerramienta?: number; tipo?: string; cambios?: unknown };
      if (!d || d.arqHerramienta !== 1 || d.tipo !== "cambios" || !d.cambios || typeof d.cambios !== "object") return;
      const cambios: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(d.cambios as Record<string, unknown>)) {
        if (typeof v === "string" || v === null) cambios[k] = v;
      }
      estado.current = aplicarCambios(estado.current, cambios);
      sucio.current = true;
      void guardar();
    }
    window.addEventListener("message", recibir);
    return () => window.removeEventListener("message", recibir);
  }, [guardar]);

  // Cada 20 segundos mira si otra persona guardó una versión más nueva.
  useEffect(() => {
    const t = setInterval(async () => {
      if (guardando.current || bloqueado.current || document.hidden) return;
      try {
        const actual = await versionActualHerramienta(id);
        if (actual && actual.version > version.current) setAviso({ tipo: "nueva", actual });
      } catch {
        // sin conexión: se vuelve a mirar en el próximo ciclo
      }
    }, 20000);
    return () => clearInterval(t);
  }, [id]);

  // Al salir, pide al marco que envíe lo pendiente y avisa si quedó algo sin guardar.
  useEffect(() => {
    function antesDeSalir(e: BeforeUnloadEvent) {
      marco.current?.contentWindow?.postMessage({ arqHerramienta: 1, tipo: "enviar-ya" }, "*");
      if (sucio.current || guardando.current) e.preventDefault();
    }
    window.addEventListener("beforeunload", antesDeSalir);
    return () => window.removeEventListener("beforeunload", antesDeSalir);
  }, []);

  const recargar = () => window.location.reload();
  const pantallaCompleta = () => void contenedor.current?.requestFullscreen?.();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-tinta-suave" aria-live="polite">
          {aviso?.tipo === "guardando" && "Guardando en el ERP…"}
          {aviso?.tipo === "guardado" && `Guardado en el ERP a las ${hora(aviso.at)}`}
          {aviso?.tipo === "error" && <span className="text-alerta">{aviso.mensaje}</span>}
          {aviso === null && "Los cambios se guardan solos en el ERP y los ve todo el equipo."}
        </p>
        <button onClick={pantallaCompleta} className="rounded-md border border-borde px-3 py-1 text-sm">
          Pantalla completa
        </button>
      </div>

      {aviso?.tipo === "conflicto" && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-alerta/40 bg-alerta/10 px-4 py-2 text-sm">
          <span>
            {aviso.actual.por ?? "Otra persona"} guardó cambios en {nombre} ({hora(aviso.actual.at)}) mientras editabas. Tus últimos
            cambios aún no se guardan.
          </span>
          <button onClick={recargar} className="rounded-md bg-tinta px-3 py-1 text-white">
            Ver su versión
          </button>
          <button onClick={() => { sucio.current = true; void guardar(true); }} className="rounded-md border border-borde bg-white px-3 py-1">
            Guardar la mía encima
          </button>
        </div>
      )}
      {aviso?.tipo === "nueva" && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-financiable/40 bg-financiable/10 px-4 py-2 text-sm">
          <span>
            {aviso.actual.por ?? "Otra persona"} guardó una versión más nueva ({hora(aviso.actual.at)}).
          </span>
          <button onClick={recargar} className="rounded-md bg-tinta px-3 py-1 text-white">
            Cargarla
          </button>
        </div>
      )}

      <div ref={contenedor} className="bg-white [&:fullscreen>iframe]:h-screen [&:fullscreen>iframe]:rounded-none">
        <iframe
          ref={marco}
          title={nombre}
          srcDoc={doc}
          // Sin allow-same-origin: la herramienta no puede leer la sesión, las cookies ni la página del ERP.
          sandbox="allow-scripts allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox allow-forms"
          className="block h-[calc(100vh-11rem)] min-h-[600px] w-full rounded-lg border border-borde"
        />
      </div>
    </div>
  );
}
