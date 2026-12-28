"use client";

import { useActionState, useState } from "react";
import { entrarConCodigo, pedirEnlace } from "./acciones";

const CAMPO = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";

/** Ingreso de invitados: enlace y código al correo. */
export function FormIngreso() {
  const [correo, setCorreo] = useState("");
  const [estado, accion, pendiente] = useActionState(pedirEnlace, null);
  const [estadoCodigo, accionCodigo, entrando] = useActionState(entrarConCodigo, null);
  return (
    <>
      <form action={accion} className="mt-6 space-y-3">
        <label className="block text-sm">
          <span className="font-medium">Correo</span>
          <input name="correo" type="email" autoComplete="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} className={CAMPO} />
        </label>
        <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
          {pendiente ? "Enviando…" : "Enviarme un enlace de ingreso"}
        </button>
        {estado?.mensaje && <p role="status" className={`text-sm ${estado.ok ? "text-tinta-suave" : "text-alerta"}`}>{estado.mensaje}</p>}
      </form>
      {estado?.ok && (
        <form action={accionCodigo} className="mt-6 space-y-3 border-t border-borde pt-6">
          <input type="hidden" name="correo" value={correo} />
          <label className="block text-sm">
            <span className="font-medium">¿Te llegó un código? Escríbelo aquí</span>
            <input name="codigo" inputMode="numeric" autoComplete="one-time-code" required maxLength={12} className={`${CAMPO} tracking-widest`} />
          </label>
          <button disabled={entrando} className="w-full rounded-md border border-tinta bg-white px-4 py-2.5 font-medium disabled:opacity-50">
            {entrando ? "Entrando…" : "Entrar con el código"}
          </button>
          {estadoCodigo?.mensaje && <p role="alert" className="text-sm text-alerta">{estadoCodigo.mensaje}</p>}
        </form>
      )}
      <p className="mt-6 text-xs text-tinta-suave">Si te mandaron un enlace personal, ábrelo directamente: no necesitas escribir nada aquí.</p>
    </>
  );
}
