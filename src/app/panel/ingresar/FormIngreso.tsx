"use client";

import { useActionState, useState } from "react";
import { entrarConClave, entrarConCodigo, pedirEnlace } from "../acciones";

const CAMPO = "mt-1 w-full rounded-md border border-borde bg-white px-3 py-2";

/** Correo y clave primero; el enlace o código por correo queda como alternativa. */
export function FormIngreso() {
  const [estado, accion, pendiente] = useActionState(entrarConClave, null);
  const [correo, setCorreo] = useState("");
  const [porCorreo, setPorCorreo] = useState(false);
  if (porCorreo) return <IngresoPorCorreo correo={correo} setCorreo={setCorreo} volver={() => setPorCorreo(false)} />;
  return (
    <>
      <form action={accion} className="mt-6 space-y-3">
        <label className="block text-sm">
          <span className="font-medium">Correo</span>
          <input name="correo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} className={CAMPO} />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Clave</span>
          <input name="clave" type="password" autoComplete="current-password" required className={CAMPO} />
        </label>
        <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
          {pendiente ? "Entrando…" : "Entrar"}
        </button>
        {estado?.mensaje && <p role="alert" className="text-sm text-alerta">{estado.mensaje}</p>}
      </form>
      <button type="button" onClick={() => setPorCorreo(true)} className="mt-4 text-sm text-tinta-suave underline">
        Entrar con un enlace al correo
      </button>
      <p className="mt-4 text-xs text-tinta-suave">
        ¿No tienes clave o la olvidaste? Entra con un enlace al correo y créala en ERP → Equipo, o pide a un administrador un enlace para crearla.
      </p>
    </>
  );
}

function IngresoPorCorreo({ correo, setCorreo, volver }: { correo: string; setCorreo: (c: string) => void; volver: () => void }) {
  const [estado, accion, pendiente] = useActionState(pedirEnlace, null);
  const [estadoCodigo, accionCodigo, entrando] = useActionState(entrarConCodigo, null);
  const [conCodigo, setConCodigo] = useState(false);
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
        {estado?.mensaje && <p role="status" className="text-sm text-tinta-suave">{estado.mensaje}</p>}
      </form>
      {conCodigo ? (
        <form action={accionCodigo} className="mt-6 space-y-3 border-t border-borde pt-6">
          <input type="hidden" name="correo" value={correo} />
          <label className="block text-sm">
            <span className="font-medium">Código del correo</span>
            <input name="codigo" inputMode="numeric" autoComplete="one-time-code" required maxLength={12} className={`${CAMPO} tracking-widest`} />
          </label>
          <button disabled={entrando} className="w-full rounded-md border border-tinta bg-white px-4 py-2.5 font-medium disabled:opacity-50">
            {entrando ? "Entrando…" : "Entrar con el código"}
          </button>
          {estadoCodigo?.mensaje && <p role="alert" className="text-sm text-alerta">{estadoCodigo.mensaje}</p>}
        </form>
      ) : (
        <button type="button" onClick={() => setConCodigo(true)} className="mt-4 text-sm text-tinta-suave underline">
          Entrar con el código del correo
        </button>
      )}
      <button type="button" onClick={volver} className="mt-4 block text-sm text-tinta-suave underline">
        Volver a correo y clave
      </button>
    </>
  );
}
