"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { usePestanaVisible } from "@/components/usePestanaVisible";
import type { Pestana } from "@/lib/tablero/perfiles";

/** Pestañas del tablero; cada perfil trae las suyas (perfiles.ts). */
export function Pestanas({ pestanas }: { pestanas: Pestana[] }) {
  const { empresa } = useParams<{ empresa: string }>();
  const actual = usePathname();
  const fila = usePestanaVisible(actual);
  const base = `/tablero/${empresa}`;
  return (
    <nav ref={fila} className="-mb-px flex gap-1 overflow-x-auto" aria-label="Secciones del tablero">
      {pestanas.map((p) => {
        const href = base + p.ruta;
        const activa = p.ruta === "" ? actual === base : actual.startsWith(href);
        return (
          <Link
            key={p.ruta}
            href={href}
            aria-current={activa ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${activa ? "border-acento font-medium text-tinta" : "border-transparent text-tinta-suave hover:text-tinta"}`}
          >
            {p.nombre}
            <span className="ml-1.5 hidden text-[10px] uppercase tracking-wider text-tinta-suave/70 2xl:inline">{p.para}</span>
          </Link>
        );
      })}
    </nav>
  );
}
