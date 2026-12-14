"use client";

import { useRef, useState, useTransition } from "react";
import { confirmarSubida, prepararSubida } from "../acciones";

/**
 * Sube una versión nueva directo al almacenamiento privado con una URL firmada de un solo uso
 * (el servidor de la app no recibe el archivo) y luego la registra.
 */
export function Subida({
  salaId,
  documentoId,
  clavePublica,
  acepta,
}: {
  salaId: string;
  documentoId: string;
  clavePublica: string;
  acepta?: string;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  const [nota, setNota] = useState("");
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();

  const subir = () =>
    iniciar(async () => {
      const f = archivo.current?.files?.[0];
      if (!f) return setMensaje({ ok: false, texto: "Elige un archivo." });
      setMensaje({ ok: true, texto: "Subiendo…" });
      const prep = await prepararSubida(salaId, documentoId, { nombre: f.name, bytes: f.size });
      if (!prep.ok) return setMensaje({ ok: false, texto: prep.mensaje });
      const res = await fetch(prep.url, {
        method: "PUT",
        headers: { "Content-Type": f.type || "application/octet-stream", "x-upsert": "false", apikey: clavePublica },
        body: f,
      });
      if (!res.ok) return setMensaje({ ok: false, texto: "No se pudo subir el archivo." });
      const r = await confirmarSubida(salaId, documentoId, { ruta: prep.ruta, nombre: f.name, nota });
      setMensaje(r ? { ok: r.ok, texto: r.mensaje } : null);
      if (r?.ok && archivo.current) {
        archivo.current.value = "";
        setNota("");
      }
    });

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <input ref={archivo} type="file" accept={acepta} className="max-w-56 text-xs" />
      <input
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        placeholder="Nota de la versión (opcional)"
        maxLength={1000}
        className="w-48 rounded border border-borde px-2 py-1"
      />
      <button disabled={pendiente} onClick={subir} className="rounded-md bg-tinta px-2.5 py-1 font-medium text-white disabled:opacity-50">
        {pendiente ? "Subiendo…" : "Subir versión"}
      </button>
      {mensaje && <span className={mensaje.ok ? "text-operable" : "text-alerta"}>{mensaje.texto}</span>}
    </div>
  );
}
