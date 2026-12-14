"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { ESTADOS_COMERCIALES, NOMBRE_ESTADO, type EstadoComercial } from "@/lib/datos/tipos";
import { cambiarEstadoErp, marcarTarea, type EstadoForm } from "../acciones";

/** Formulario que llama una acción del servidor y muestra su resultado. Con `limpiar`, se vacía al guardar. */
export function FormAccion({
  accion,
  children,
  boton,
  limpiar = false,
  className = "",
}: {
  accion: (prev: EstadoForm | null, form: FormData) => Promise<EstadoForm>;
  children: React.ReactNode;
  boton: string;
  limpiar?: boolean;
  className?: string;
}) {
  const [estado, despachar, pendiente] = useActionState(accion, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (limpiar && estado?.ok) ref.current?.reset();
  }, [estado, limpiar]);
  return (
    <form ref={ref} action={despachar} className={className}>
      {children}
      <div className="mt-3 flex items-center gap-3">
        <button disabled={pendiente} className="rounded-md bg-tinta px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
          {pendiente ? "Guardando…" : boton}
        </button>
        {estado && <span className={`text-sm ${estado.ok ? "text-operable" : "text-alerta"}`}>{estado.mensaje}</span>}
      </div>
    </form>
  );
}

export function SelectorEstadoErp({ empresaId, estado }: { empresaId: string; estado: EstadoComercial }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <select
      aria-label="Etapa del pipeline"
      defaultValue={estado}
      disabled={pendiente}
      onChange={(e) => iniciar(() => cambiarEstadoErp(empresaId, e.target.value))}
      className="rounded border border-borde bg-white px-2 py-1 text-xs disabled:opacity-50"
    >
      {ESTADOS_COMERCIALES.map((s) => (
        <option key={s} value={s}>
          {NOMBRE_ESTADO[s]}
        </option>
      ))}
    </select>
  );
}

export function CasillaTarea({ tareaId, hecha, titulo }: { tareaId: string; hecha: boolean; titulo: string }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <input
      type="checkbox"
      aria-label={`Marcar "${titulo}" como ${hecha ? "pendiente" : "hecha"}`}
      defaultChecked={hecha}
      disabled={pendiente}
      onChange={(e) => {
        const valor = e.target.checked;
        iniciar(() => marcarTarea(tareaId, valor));
      }}
      className="mt-0.5 h-4 w-4 accent-[var(--color-acento)]"
    />
  );
}
