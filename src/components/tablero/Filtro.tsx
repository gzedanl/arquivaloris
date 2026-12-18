import Link from "next/link";

/** Fila de opciones como píldoras (enlaces que cambian los parámetros de la URL). */
export function Filtro({ titulo, opciones, actual }: { titulo: string; opciones: { id: string; nombre: string; href: string }[]; actual: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-tinta-suave">{titulo}</span>
      {opciones.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          className={`rounded-full border px-3 py-1 ${o.id === actual ? "border-tinta bg-tinta text-white" : "border-borde bg-white hover:border-tinta"}`}
        >
          {o.nombre}
        </Link>
      ))}
    </div>
  );
}
