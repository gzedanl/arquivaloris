"use client";

import { useActionState, useTransition } from "react";
import { marcarCompromiso, registrarCompromiso } from "@/app/tablero/acciones";

export function FormCompromiso({
  empresaId,
  clientes,
  hoy,
}: {
  empresaId: string;
  clientes: { codigo: string; nombre: string; vencido: number }[];
  hoy: string;
}) {
  const [estado, accion, pendiente] = useActionState(registrarCompromiso.bind(null, empresaId), null);
  return (
    <form
      action={(fd) => {
        const c = clientes.find((x) => x.codigo === fd.get("clienteCodigo"));
        fd.set("clienteNombre", c?.nombre ?? "");
        return accion(fd);
      }}
      className="grid gap-3 rounded-lg border border-borde bg-white p-4 text-sm sm:grid-cols-[2fr_1fr_1fr_2fr_auto] sm:items-end"
    >
      <label className="block">
        <span className="text-xs text-tinta-suave">Cliente</span>
        <select name="clienteCodigo" required className="mt-1 w-full rounded-md border border-borde px-2 py-1.5">
          {clientes.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-xs text-tinta-suave">Monto ($)</span>
        <input name="monto" inputMode="numeric" required className="mt-1 w-full rounded-md border border-borde px-2 py-1.5" />
      </label>
      <label className="block">
        <span className="text-xs text-tinta-suave">Fecha</span>
        <input name="fecha" type="date" min={hoy} required className="mt-1 w-full rounded-md border border-borde px-2 py-1.5" />
      </label>
      <label className="block">
        <span className="text-xs text-tinta-suave">Nota</span>
        <input name="nota" maxLength={500} placeholder="Ej.: transfiere el viernes" className="mt-1 w-full rounded-md border border-borde px-2 py-1.5" />
      </label>
      <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-2 font-medium text-white disabled:opacity-50">
        {pendiente ? "Guardando…" : "Registrar"}
      </button>
      {estado && <p className={`text-xs sm:col-span-5 ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</p>}
    </form>
  );
}

export function MarcarCompromiso({ empresaId, id }: { empresaId: string; id: string }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <span className="flex gap-2 text-xs">
      <button disabled={pendiente} onClick={() => iniciar(() => marcarCompromiso(empresaId, id, true))} className="underline disabled:opacity-50">
        Cumplido
      </button>
      <button disabled={pendiente} onClick={() => iniciar(() => marcarCompromiso(empresaId, id, false))} className="text-alerta underline disabled:opacity-50">
        Incumplido
      </button>
    </span>
  );
}
