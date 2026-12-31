import { INFO_EJE, NOMBRE_ARQUITECTURA, PARES, type PuntajeEje } from "@/lib/espacio/ejes";

/** Los seis ejes en pares: a la izquierda el financiable, a la derecha el operable en que se apoya. */
export function ParesEjes({ ejes }: { ejes: PuntajeEje[] }) {
  const de = (e: string) => ejes.find((x) => x.eje === e) ?? null;
  const Barra = ({ eje, lado }: { eje: (typeof PARES)[number][number]; lado: "izq" | "der" }) => {
    const p = de(eje);
    return (
      <div>
        <p className={`flex justify-between text-sm font-medium ${lado === "der" ? "flex-row-reverse" : ""}`}>
          <span>{INFO_EJE[eje].nombre}</span>
          <span className="text-tinta-suave">{p ? `${p.puntaje}/5` : "Sin puntaje"}</span>
        </p>
        <div className={`mt-1 flex h-2.5 rounded-full bg-borde ${lado === "der" ? "justify-end" : ""}`}>
          {p && <span className={`h-full rounded-full ${lado === "izq" ? "bg-financiable" : "bg-operable"}`} style={{ width: `${p.puntaje * 20}%` }} />}
        </div>
      </div>
    );
  };
  return (
    <div>
      <p className="flex justify-between text-xs font-medium text-tinta-suave">
        <span>{NOMBRE_ARQUITECTURA.financiable}</span>
        <span>{NOMBRE_ARQUITECTURA.operable}</span>
      </p>
      {PARES.map(([f, o]) => (
        <div key={f} className="my-3 grid grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1fr)] items-end gap-2">
          <Barra eje={f} lado="izq" />
          <span aria-hidden className="pb-0.5 text-center text-tinta-suave">
            ↔
          </span>
          <Barra eje={o} lado="der" />
        </div>
      ))}
      <p className="text-xs text-tinta-suave">Evidencia necesita Dato, Caja necesita Flujo y Riesgo necesita Control.</p>
    </div>
  );
}
