"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

const PESTANAS = [
  { ruta: "", nombre: "Resumen", para: "Gerencia" },
  { ruta: "/margen", nombre: "Margen", para: "Comercial" },
  { ruta: "/cartera", nombre: "Cartera", para: "Cobranza" },
  { ruta: "/caja", nombre: "Caja 13 semanas", para: "Gerencia" },
  { ruta: "/linea-base", nombre: "Línea base y metas", para: "Programa" },
  { ruta: "/datos", nombre: "Datos", para: "Cargas y SII" },
  { ruta: "/supuestos", nombre: "Supuestos", para: "Costos y alertas" },
];

export function Pestanas() {
  const { empresa } = useParams<{ empresa: string }>();
  const actual = usePathname();
  const base = `/tablero/${empresa}`;
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Secciones del tablero">
      {PESTANAS.map((p) => {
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
