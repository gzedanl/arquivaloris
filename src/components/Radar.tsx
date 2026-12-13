import { geometriaRadar } from "@/lib/diagnostico/radar";
import type { Resultado } from "@/lib/diagnostico/puntaje";

const color = (t: string) => (t === "financiable" ? "var(--color-financiable)" : "var(--color-operable)");

export function Radar({ indices, tamano = 340 }: { indices: Resultado["indices"]; tamano?: number }) {
  const g = geometriaRadar(indices, tamano, 70);
  return (
    <svg viewBox={`0 0 ${tamano} ${tamano}`} className="h-auto w-full max-w-[380px]" role="img" aria-label="Gráfico de los seis pilares">
      {g.anillos.map((a, i) => (
        <polygon key={i} points={a} fill="none" stroke="var(--color-borde)" strokeWidth={i === 2 ? 1.4 : 0.8} />
      ))}
      {g.ejes.map((e, i) => (
        <line key={i} {...e} stroke="var(--color-borde)" strokeWidth={0.8} />
      ))}
      <polygon points={g.forma} fill="var(--color-acento)" fillOpacity={0.18} stroke="var(--color-acento)" strokeWidth={2} />
      {g.vertices.map((v) => (
        <circle key={v.pilar.id} cx={v.x} cy={v.y} r={4.5} fill={color(v.pilar.triada)} />
      ))}
      {g.etiquetas.map((e) => (
        <g key={e.pilar.id}>
          <text x={e.x} y={e.y} textAnchor={e.ancla} fontSize={13} fontWeight={600} fill={color(e.pilar.triada)}>
            {e.pilar.nombre}
          </text>
          <text x={e.x} y={e.y + 15} textAnchor={e.ancla} fontSize={11} fill="var(--color-tinta-suave)">
            {indices[e.pilar.id].toFixed(1).replace(".", ",")} / 5
          </text>
        </g>
      ))}
    </svg>
  );
}
