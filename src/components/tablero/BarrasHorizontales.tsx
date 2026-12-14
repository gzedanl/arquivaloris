/**
 * Barras horizontales de una sola serie (sin leyenda): cada fila con su etiqueta, la barra y el
 * valor al final. El detalle completo queda en el atributo title y en la tabla de la página.
 */
export function BarrasHorizontales({
  filas,
  formato,
  color = "var(--color-financiable)",
}: {
  filas: { etiqueta: string; valor: number; color?: string; detalle?: string }[];
  formato: (n: number) => string;
  color?: string;
}) {
  const max = Math.max(1, ...filas.map((f) => Math.abs(f.valor)));
  return (
    <ul className="space-y-2">
      {filas.map((f) => (
        <li key={f.etiqueta} className="grid grid-cols-[9rem_1fr] items-center gap-3 text-sm" title={f.detalle ?? `${f.etiqueta}: ${formato(f.valor)}`}>
          <span className="truncate text-tinta-suave">{f.etiqueta}</span>
          <span className="flex items-center gap-2">
            <span
              className="h-4 rounded-r"
              style={{ width: `${(Math.abs(f.valor) / max) * 80}%`, minWidth: f.valor ? 2 : 0, maxWidth: "80%", background: f.color ?? color }}
            />
            <span className="whitespace-nowrap tabular-nums text-tinta">{formato(f.valor)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
