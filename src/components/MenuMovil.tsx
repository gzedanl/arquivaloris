"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

export type Enlace = { href: string; texto: string };

/** Menú de las áreas privadas en pantallas angostas: un botón en la cabecera que abre todos los enlaces. */
export function MenuMovil({ enlaces, otros = [], salir }: { enlaces: readonly Enlace[]; otros?: readonly Enlace[]; salir: string }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const cerrar = () => setAbierto(false);

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto(!abierto)}
        className="rounded-md border border-borde bg-white px-4 py-2 text-sm font-medium"
      >
        {abierto ? "Cerrar" : "Menú"}
      </button>
      <div
        id={id}
        hidden={!abierto}
        className="absolute inset-x-0 top-full max-h-[75dvh] overflow-y-auto border-b border-borde bg-white px-5 py-3 shadow-lg"
      >
        <nav aria-label="Secciones" className="grid grid-cols-2 gap-x-4">
          {enlaces.map((s) => (
            <Link key={s.href} href={s.href} onClick={cerrar} className="py-2.5 font-medium">
              {s.texto}
            </Link>
          ))}
        </nav>
        <div className="mt-2 grid grid-cols-2 gap-x-4 border-t border-borde pt-2 text-tinta-suave">
          {otros.map((s) => (
            <Link key={s.href} href={s.href} onClick={cerrar} className="py-2.5">
              {s.texto}
            </Link>
          ))}
          <form action={salir} method="post">
            <button className="py-2.5 underline">Salir</button>
          </form>
        </div>
      </div>
    </div>
  );
}
