export function Kpi({
  titulo,
  valor,
  detalle,
  tono = "normal",
}: {
  titulo: string;
  valor: string;
  detalle?: React.ReactNode;
  tono?: "normal" | "alerta" | "bien";
}) {
  const color = tono === "alerta" ? "text-alerta" : tono === "bien" ? "text-operable" : "text-tinta";
  return (
    <div className="rounded-lg border border-borde bg-white p-3 sm:p-4">
      <p className="text-xs text-tinta-suave">{titulo}</p>
      <p className={`mt-1 font-serif text-lg sm:text-2xl tabular-nums ${color}`}>{valor}</p>
      {detalle && <div className="mt-1 text-xs text-tinta-suave">{detalle}</div>}
    </div>
  );
}

export function Seccion({ titulo, children, accion }: { titulo: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <h2 className="text-sm font-medium uppercase tracking-wider text-tinta-suave">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

export function SinDatos({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-borde bg-white/60 p-6 text-sm text-tinta-suave">{children}</div>;
}

/** Tabla con estilo común; los números a la derecha con cifras tabulares. */
export function Tabla({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-borde bg-white">
      <table className="columna-fija w-full text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-tinta-suave [&_thead]:border-b [&_thead]:border-borde [&_tbody_tr]:border-t [&_tbody_tr]:border-borde/60 [&_.num]:text-right [&_.num]:tabular-nums">
        {children}
      </table>
    </div>
  );
}
