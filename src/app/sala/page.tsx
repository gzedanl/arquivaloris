import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { esEquipo, exigirUsuario } from "@/lib/sala/acceso";
import { listarEmpresas, listarSalas, misInvitaciones } from "@/lib/sala/datos";
import { TIPOS_SALA } from "@/lib/sala/plantilla";
import { crearSala, eliminarSala } from "./acciones";
import { EliminarEnFila } from "./_componentes/EliminarEnFila";
import {
  FormAccion,
  claseCampo,
  claseEtiqueta,
} from "./_componentes/Formularios";
import { EstadoSala } from "./_componentes/Insignias";

export default function Salas() {
  return (
    <div className="space-y-8">
      <h1 className="font-serif text-3xl">Salas de inversionistas</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const yo = await exigirUsuario();
  const [equipo, salas, invitaciones] = await Promise.all([
    esEquipo(yo.id),
    listarSalas(),
    misInvitaciones(),
  ]);
  const empresas = equipo ? await listarEmpresas() : [];

  return (
    <>
      {salas.length > 0 && (
        <section className="overflow-x-auto rounded-lg border border-borde bg-white">
          <table className="tarjetas w-full text-sm">
            <thead className="border-b border-borde text-left text-xs uppercase tracking-wider text-tinta-suave">
              <tr>
                <th className="px-4 py-3">Sala</th>
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Creada</th>
                {equipo && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {salas.map((s) => (
                <tr key={s.id} className="border-b border-borde last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/sala/${s.id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {s.nombre}
                    </Link>
                  </td>
                  <td data-t="Empresa" className="px-4 py-3">{s.empresa}</td>
                  <td data-t="Estado" className="px-4 py-3">
                    <EstadoSala estado={s.estado} />
                  </td>
                  <td data-t="Creada" className="px-4 py-3 text-tinta-suave">
                    {new Date(s.createdAt).toLocaleDateString("es-CL")}
                  </td>
                  {equipo && (
                    <td data-t="" className="px-4 py-3 text-right">
                      <EliminarEnFila
                        nombre={s.nombre}
                        accion={eliminarSala.bind(null, s.id)}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {invitaciones.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium uppercase tracking-wider text-tinta-suave">
            Salas a las que te invitaron
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {invitaciones.map((i) => (
              <li
                key={i.salaId}
                className="rounded-lg border border-borde bg-white p-4"
              >
                <Link
                  href={`/sala/${i.salaId}/inversionista`}
                  className="font-serif text-xl hover:underline"
                >
                  {i.empresa}
                </Link>
                <p className="text-sm text-tinta-suave">{i.sala}</p>
                {!i.ndaAceptado && (
                  <p className="mt-2 text-xs text-acento">
                    Falta aceptar el acuerdo de confidencialidad
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {salas.length === 0 && invitaciones.length === 0 && !equipo && (
        <p className="rounded-lg border border-borde bg-white p-6 text-sm text-tinta-suave">
          No tienes salas disponibles. Si te invitaron, puede que la sala aún no
          esté abierta o que tu acceso esté pausado.
        </p>
      )}

      {equipo && (
        <section className="rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Nueva sala</h2>
          <p className="mt-1 text-sm text-tinta-suave">
            Una sala por ronda. Se crea con las carpetas por tema, el checklist
            de evidencia y los lugares fijos del informe de la consultora, la
            Hoja de Ruta y el modelo financiero. Elige &quot;Startup&quot; para
            empresas recién creadas o con MVP y sin ventas: el checklist pide
            runway, validación y métricas del producto en vez de historia
            financiera, y el informe es una tesis de inversión.
          </p>
          <FormAccion
            accion={crearSala}
            boton="Crear sala"
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <label className={claseEtiqueta}>
              Empresa
              <select name="empresaId" className={claseCampo}>
                <option value="">Empresa nueva (escríbela abajo)</option>
                {empresas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className={claseEtiqueta}>
              Empresa nueva: nombre
              <input
                name="empresaNueva"
                maxLength={200}
                placeholder="Solo si no está en la lista"
                className={claseCampo}
              />
            </label>
            <label className={claseEtiqueta}>
              Empresa nueva: RUT (opcional)
              <input name="rut" maxLength={20} className={claseCampo} />
            </label>
            <label className={claseEtiqueta}>
              Tipo de sala
              <select name="tipo" defaultValue="en_marcha" className={claseCampo}>
                {Object.entries(TIPOS_SALA).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className={claseEtiqueta}>
              Nombre de la sala
              <input
                name="nombre"
                required
                maxLength={200}
                placeholder="Ronda semilla 2027"
                className={claseCampo}
              />
            </label>
            <label className={claseEtiqueta}>
              Moneda
              <select name="moneda" className={claseCampo}>
                <option value="CLP">CLP</option>
                <option value="UF">UF</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <label className={claseEtiqueta}>
              Meta de la ronda
              <input
                name="meta"
                inputMode="decimal"
                placeholder="60000000"
                className={claseCampo}
              />
            </label>
          </FormAccion>
        </section>
      )}
    </>
  );
}
