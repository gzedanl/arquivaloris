import "server-only";
import { hoyChile } from "./pipeline";

/** Fuentes del valor de la UF, en orden: si la primera no responde se usa la siguiente. */
const FUENTES: { url: (fecha: string) => string; valor: (r: unknown) => unknown }[] = [
  {
    // Un archivo por día, desde 2020, con datos del SII. Documentación: https://indicadores.cl/api/
    url: (f) => `https://indicadores.cl/api/v1/uf/${f}.json`,
    valor: (r) => (r as { valor?: unknown })?.valor,
  },
  {
    url: (f) => `https://mindicador.cl/api/uf/${f.split("-").reverse().join("-")}`,
    valor: (r) => (r as { serie?: { valor?: unknown }[] })?.serie?.[0]?.valor,
  },
];

/** Valor de la UF de un día (AAAA-MM-DD). Null si ninguna fuente responde o el día no tiene valor. */
export async function ufDelDia(fecha: string): Promise<number | null> {
  for (const f of FUENTES) {
    const url = f.url(fecha);
    try {
      // El valor de un día no cambia: se guarda y no se vuelve a pedir en cada visita.
      const r = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      const valor = f.valor(await r.json());
      if (typeof valor === "number" && valor > 0) return valor;
      throw new Error("respuesta sin valor");
    } catch (e) {
      console.warn(`UF: ${url}: ${e instanceof Error ? e.message : e}`);
    }
  }
  return null;
}

export const ufDeHoy = () => ufDelDia(hoyChile());
