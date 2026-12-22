import "server-only";

/** Valor de la UF de un día (AAAA-MM-DD) según mindicador.cl. Null si no responde o el día no tiene valor. */
export async function ufDelDia(fecha: string): Promise<number | null> {
  try {
    const r = await fetch(`https://mindicador.cl/api/uf/${fecha.split("-").reverse().join("-")}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const valor = (await r.json())?.serie?.[0]?.valor;
    return typeof valor === "number" && valor > 0 ? valor : null;
  } catch {
    return null;
  }
}
