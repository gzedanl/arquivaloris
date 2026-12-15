import {
  describirTerminos,
  type TerminosParaMostrar,
} from "@/lib/sala/calculos";

/** Términos del instrumento de la ronda. No se muestra si no hay ninguno definido. */
export function Terminos({
  terminos,
  moneda,
  titulo = "Términos de la ronda",
}: {
  terminos: TerminosParaMostrar;
  moneda: string;
  titulo?: string;
}) {
  const filas = describirTerminos(terminos, moneda);
  if (filas.length === 0) return null;
  return (
    <section className="rounded-lg border border-borde bg-white p-5">
      <h2 className="font-serif text-xl">{titulo}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {filas.map((f) => (
          <div key={f.etiqueta}>
            <dt className="text-xs text-tinta-suave">{f.etiqueta}</dt>
            <dd className="font-serif text-lg">{f.valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
