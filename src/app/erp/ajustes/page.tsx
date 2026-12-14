import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenPropuestas } from "@/lib/erp/datos";
import { guardarAjustesCotizador } from "../propuestas/acciones";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormResultado } from "../_componentes/FormResultado";

export default function Ajustes() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-serif text-3xl">Parámetros del cotizador</h1>
      <Suspense fallback={<Cargando />}>
        <Formulario />
      </Suspense>
    </div>
  );
}

async function Formulario() {
  const yo = await exigirEquipo();
  const c = await almacenPropuestas().config();
  const campo = (nombre: string, etiqueta: string, valor: number) => (
    <Campo etiqueta={etiqueta}>
      <input name={nombre} inputMode="decimal" defaultValue={String(valor).replace(".", ",")} disabled={yo.rol !== "admin"} className={claseInput} />
    </Campo>
  );
  return (
    <FormResultado accion={guardarAjustesCotizador} boton="Guardar" className="space-y-5 rounded-lg border border-borde bg-white p-5">
      {yo.rol !== "admin" && <p className="text-sm text-tinta-suave">Solo un administrador puede cambiarlos.</p>}
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-medium">Costo por hora (UF)</legend>
        {campo("costoSocio", "Socio", c.costoHoraUf.socio)}
        {campo("costoSenior", "Consultor senior", c.costoHoraUf.senior)}
        {campo("costoAnalista", "Analista", c.costoHoraUf.analista)}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        {campo("margenObjetivoPct", "Margen objetivo (%)", c.margenObjetivoPct)}
        {campo("pisoMultiplicador", "Piso (veces el costo)", c.pisoMultiplicador)}
        {campo("techoPctValor", "Techo (% del valor anual)", c.techoPctValor)}
        {campo("diasValidez", "Validez de la propuesta (días)", c.diasValidez)}
        {campo("feeExitoPct", "Fee de éxito por defecto (%)", c.feeExitoPct)}
      </div>
      <p className="text-xs text-tinta-suave">
        El precio sugerido parte del piso (costo × piso) y sube hacia el techo (un % del valor que el trabajo tiene para el cliente en un
        año) según la competencia, la urgencia y la relación. Sin valor declarado, se usa el precio que da el margen objetivo.
      </p>
    </FormResultado>
  );
}
