import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { entorno } from "@/lib/entorno";
import { contextoInterno, puedeEditar } from "@/lib/sala/acceso";
import { listarCarpetasYDocumentos } from "@/lib/sala/datos";
import { formatoIndicador, type Indicador } from "@/lib/sala/modelo";
import { cifrasTablero } from "@/lib/sala/tablero";
import { Subida } from "../../_componentes/Subida";
import { fechaHora, tamano } from "../../_componentes/formato";

export default function Modelo({ params }: PageProps<"/sala/[salaId]/modelo">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const clave = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

async function Contenido({ params }: { params: PageProps<"/sala/[salaId]/modelo">["params"] }) {
  const { salaId } = await params;
  const { sala, rol } = await contextoInterno(salaId);
  const { documentos } = await listarCarpetasYDocumentos(sala.id);
  const doc = documentos.find((d) => d.tipoFijo === "modelo");
  const actual = doc?.versiones[0];
  const anterior = doc?.versiones.find((v) => v.numero < (actual?.numero ?? 0) && v.resumen);
  const reales = await cifrasTablero(sala.empresaId);
  const previo = new Map((anterior?.resumen?.indicadores ?? []).map((i) => [clave(i.indicador), i]));
  const real = new Map((reales ?? []).map((i) => [clave(i.indicador), i]));

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-borde bg-white p-5">
        <h2 className="font-serif text-xl">Modelo financiero</h2>
        <p className="mt-1 text-sm text-tinta-suave">
          Sube el Excel del modelo. Para que la app muestre el resumen, el archivo debe tener una hoja llamada <b>Resumen</b> con tres
          columnas: indicador, valor y unidad (por ejemplo: “Ventas 2027 · 1.250 · MM CLP”, “Margen EBITDA · 0,18 · %”). Se leen los
          valores que Excel guardó al grabar; las fórmulas no se recalculan.
        </p>
        {doc && puedeEditar(rol) && (
          <div className="mt-4">
            <Subida salaId={sala.id} documentoId={doc.id} clavePublica={entorno.supabaseClavePublica} acepta=".xlsx,.xlsm,.xls" />
          </div>
        )}
        {actual && (
          <p className="mt-3 text-xs text-tinta-suave">
            Versión vigente: v{actual.numero} · {actual.nombreArchivo} · {tamano(actual.bytes)} · {fechaHora(actual.createdAt)} ·{" "}
            <a href={`/api/sala/archivo/${actual.id}?modo=descargar`} className="underline">
              Descargar
            </a>
          </p>
        )}
      </section>

      {!actual ? (
        <p className="text-sm text-tinta-suave">Aún no se sube el modelo.</p>
      ) : !actual.resumen ? (
        <p className="rounded-lg border border-borde bg-white p-5 text-sm text-alerta">
          No se encontró la hoja “Resumen” en la versión vigente. Agrégala y sube una versión nueva.
        </p>
      ) : (
        <section className="overflow-x-auto rounded-lg border border-borde bg-white">
          <table className="columna-fija w-full text-sm">
            <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-3">Indicador</th>
                <th className="px-4 py-3 text-right">Modelo v{actual.numero}</th>
                {anterior && <th className="px-4 py-3 text-right">v{anterior.numero}</th>}
                <th className="px-4 py-3 text-right">Real (Tablero de Margen y Caja)</th>
              </tr>
            </thead>
            <tbody>
              {actual.resumen.indicadores.map((i: Indicador) => {
                const p = previo.get(clave(i.indicador));
                const r = real.get(clave(i.indicador));
                const cambio = p && p.valor !== i.valor;
                return (
                  <tr key={i.indicador} className="border-b border-borde last:border-0">
                    <td className="px-4 py-2">{i.indicador}</td>
                    <td className={`px-4 py-2 text-right font-medium ${cambio ? "text-acento" : ""}`}>{formatoIndicador(i)}</td>
                    {anterior && <td className="px-4 py-2 text-right text-tinta-suave">{p ? formatoIndicador(p) : "—"}</td>}
                    <td className="px-4 py-2 text-right text-tinta-suave">{r ? formatoIndicador(r) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!reales && (
            <p className="border-t border-borde px-4 py-3 text-xs text-tinta-suave">
              Cuando la empresa use el Tablero de Margen y Caja, sus cifras reales aparecerán en la última columna.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
