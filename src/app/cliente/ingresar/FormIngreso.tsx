"use client";

import { useActionState, useState } from "react";
import { entrarClienteConClave, pedirEnlaceCliente } from "../acciones";

const CAMPO = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";

/** Correo y clave primero; quien no tiene clave o la olvidó entra con un enlace. */
export function FormIngreso() {
  const [porCorreo, setPorCorreo] = useState(false);
  const [correo, setCorreo] = useState("");
  const [clave, conClave, entrando] = useActionState(entrarClienteConClave, null);
  const [enlace, conEnlace, enviando] = useActionState(pedirEnlaceCliente, null);
  return (
    <>
      <form action={porCorreo ? conEnlace : conClave} className="mt-6 space-y-3">
        <label className="block text-sm">
          <span className="font-medium">Correo</span>
          <input name="correo" type="email" required autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} className={CAMPO} />
        </label>
        {!porCorreo && (
          <label className="block text-sm">
            <span className="font-medium">Clave</span>
            <input name="clave" type="password" required autoComplete="current-password" className={CAMPO} />
          </label>
        )}
        <button disabled={entrando || enviando} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
          {porCorreo ? (enviando ? "Enviando…" : "Enviarme un enlace de ingreso") : entrando ? "Entrando…" : "Entrar"}
        </button>
        {porCorreo
          ? enlace && <p role="status" className="text-sm text-tinta-suave">{enlace.mensaje}</p>
          : clave && <p role="alert" className="text-sm text-alerta">{clave.mensaje}</p>}
      </form>
      <button type="button" onClick={() => setPorCorreo(!porCorreo)} className="mt-4 text-sm text-tinta-suave underline">
        {porCorreo ? "Entrar con mi clave" : "No tengo clave o la olvidé"}
      </button>
    </>
  );
}
