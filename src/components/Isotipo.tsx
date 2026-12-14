import { ISOTIPO } from "@/lib/marca";

/** Isotipo Arquivaloris. Dar el tamaño con className (por ejemplo "h-8 w-auto"). */
export function Isotipo({ className, titulo }: { className?: string; titulo?: string }) {
  return (
    <svg
      viewBox={ISOTIPO.viewBox}
      className={className}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      xmlns="http://www.w3.org/2000/svg"
    >
      {ISOTIPO.rellenos.map((r) => (
        <path key={r.d} d={r.d} fill={r.color} />
      ))}
      <g fill="none" stroke={ISOTIPO.trazos.color} strokeWidth={ISOTIPO.trazos.grosor} strokeLinecap="butt" strokeLinejoin="miter">
        {ISOTIPO.trazos.d.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** Isotipo + nombre. tamano "grande" para pantallas de ingreso. */
export function Logotipo({ tamano = "normal" }: { tamano?: "normal" | "grande" }) {
  const grande = tamano === "grande";
  return (
    <span className={`inline-flex items-center ${grande ? "flex-col gap-3" : "gap-2.5"}`}>
      <Isotipo className={grande ? "h-16 w-auto" : "h-8 w-auto"} />
      <span className={`font-serif font-semibold tracking-wide text-tinta ${grande ? "text-2xl" : "text-xl"}`}>ARQUIVALORIS</span>
    </span>
  );
}
