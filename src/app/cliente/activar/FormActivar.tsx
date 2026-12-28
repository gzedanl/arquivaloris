"use client";

import { useActionState, useState, useTransition } from "react";
import { reenviarActivacion } from "@/app/herramientas/acciones";
import { CamposClave } from "@/components/CamposClave";
import { activarCuenta } from "./acciones";

export function FormActivar({ registro, codigo, tipo, pideClave }: { registro: string; codigo: string; tipo: string; pideClave: boolean }) {
  const [estado, accion, pendiente] = useActionState(activarCuenta, null);
  const [reenvio, setReenvio] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  return (
    <form action={accion} className="mt-6 space-y-3">
      <input type="hidden" name="registro" value={registro} />
      <input type="hidden" name="codigo" value={codigo} />
      <input type="hidden" name="tipo" value={tipo} />
      {pideClave && <CamposClave />}
      <button disabled={pendiente} className="w-full rounded-md bg-tinta px-4 py-2.5 font-medium text-white disabled:opacity-50">
        {pendiente ? "Entrando…" : "Ver mi resultado completo"}
      </button>
      {estado?.mensaje && (
        <p role="alert" className="text-sm text-alerta">
          {estado.mensaje}
        </p>
      )}
      {estado?.vencido && (
        <button
          type="button"
          disabled={enviando}
          onClick={() =>
            iniciar(async () => {
              const r = await reenviarActivacion(registro).catch(() => null);
              setReenvio(!r ? "No se pudo enviar. Inténtalo de nuevo." : r.ok ? "Listo. Revisa tu correo y abre el enlace nuevo." : r.mensaje);
            })
          }
          className="text-sm underline disabled:opacity-50"
        >
          {enviando ? "Enviando…" : "Enviarme un enlace nuevo"}
        </button>
      )}
      {reenvio && (
        <p role="status" className="text-sm">
          {reenvio}
        </p>
      )}
    </form>
  );
}
