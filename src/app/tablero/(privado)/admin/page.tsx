import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/Cargando";
import { Seccion, SinDatos } from "@/components/tablero/Kpi";
import { activarTablero, cambiarPerfil, crearEjemplo } from "@/app/tablero/acciones";
import { NOMBRE_ESTADO, type EstadoComercial } from "@/lib/datos/tipos";
import { exigirEquipoTablero } from "@/lib/tablero/acceso";
import { almacenTablero } from "@/lib/tablero/datos";
import { CONFIG_PERFIL, PERFILES } from "@/lib/tablero/perfiles";
import { FormAcceso, QuitarAcceso } from "./Accesos";

const ROL = { dueno: "Dueño o gerente", editor: "Editor", lector: "Lector" };

export default function Administrar() {
  return (
    <div className="space-y-8">
      <h1 className="font-serif text-3xl">Administrar tableros</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  await exigirEquipoTablero();
  const almacen = almacenTablero();
  const [tableros, sinTablero] = await Promise.all([almacen.listarTableros(), almacen.empresasSinTablero()]);
  const miembros = await Promise.all(tableros.map((t) => almacen.miembros(t.empresaId)));
  // Primero los clientes y las propuestas: son los candidatos naturales al programa.
  const orden: Record<string, number> = { cliente: 0, propuesta: 1, reunion: 2, contactado: 3, nuevo: 4, descartado: 5 };
  const candidatas = [...sinTablero].sort((a, b) => (orden[a.estado] ?? 9) - (orden[b.estado] ?? 9));

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion titulo="Activar el tablero para un cliente">
          {candidatas.length === 0 ? (
            <SinDatos>Todas las empresas de la ficha ya tienen tablero. Las empresas nuevas llegan desde el Diagnóstico en línea.</SinDatos>
          ) : (
            <form action={activarTablero} className="flex flex-wrap gap-2 rounded-lg border border-borde bg-white p-4 text-sm">
              <select name="empresa" className="w-full min-w-0 rounded-md sm:w-auto sm:flex-1 border border-borde px-2 py-1.5">
                {candidatas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre} · {NOMBRE_ESTADO[e.estado as EstadoComercial] ?? e.estado}
                  </option>
                ))}
              </select>
              <select name="perfil" defaultValue="distribuidora" aria-label="Perfil del tablero" className="rounded-md border border-borde px-2 py-1.5">
                {PERFILES.map((p) => (
                  <option key={p} value={p}>
                    {CONFIG_PERFIL[p].nombre}
                  </option>
                ))}
              </select>
              <button className="rounded-md bg-tinta px-3 py-1.5 text-white">Activar</button>
            </form>
          )}
        </Seccion>
        <Seccion titulo="Mostrar el tablero sin un piloto">
          <form action={crearEjemplo} className="space-y-2 rounded-lg border border-borde bg-white p-4 text-sm">
            <p className="text-tinta-suave">
              Crea un tablero con siete meses de datos de una distribuidora ficticia (60 clientes, 5 rutas, cartola y registro del SII), para
              presentaciones y pruebas. Toma unos segundos.
            </p>
            <button className="rounded-md border border-tinta px-3 py-1.5 font-medium hover:bg-tinta hover:text-white">Crear tablero de ejemplo</button>
          </form>
          <form action={crearEjemplo} className="space-y-2 rounded-lg border border-borde bg-white p-4 text-sm">
            <input type="hidden" name="perfil" value="medio" />
            <p className="text-tinta-suave">
              O un tablero de margen y audiencia con trece meses de un medio ficticio (portal, radio y TV por cable; 8 municipios y 30 anunciantes),
              con costos por línea y audiencia.
            </p>
            <button className="rounded-md border border-tinta px-3 py-1.5 font-medium hover:bg-tinta hover:text-white">Crear medio de ejemplo</button>
          </form>
        </Seccion>
      </div>

      <Seccion titulo={`Accesos de clientes (${tableros.length} tableros)`}>
        <p className="text-sm text-tinta-suave">
          Cada persona ve solo el tablero de su empresa. Si el correo no tiene cuenta, le llega una invitación; después entra con un enlace a su
          correo, sin contraseña.
        </p>
        <ul className="space-y-3">
          {tableros.map((t, i) => (
            <li key={t.empresaId} className="space-y-3 rounded-lg border border-borde bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/tablero/${t.empresaId}`} className="font-medium hover:underline">
                  {t.nombre}
                </Link>
                <span className="flex flex-wrap items-center gap-3 text-xs text-tinta-suave">
                  {t.esEjemplo && <span>ejemplo</span>}
                  <form action={cambiarPerfil.bind(null, t.empresaId)} className="flex items-center gap-1">
                    <select name="perfil" defaultValue={t.perfil} aria-label={`Perfil de ${t.nombre}`} className="rounded-md border border-borde px-1.5 py-1">
                      {PERFILES.map((p) => (
                        <option key={p} value={p}>
                          {CONFIG_PERFIL[p].nombre}
                        </option>
                      ))}
                    </select>
                    <button className="rounded-md border border-borde px-2 py-1 hover:border-tinta">Cambiar perfil</button>
                  </form>
                </span>
              </div>
              {miembros[i].length > 0 && (
                <ul className="divide-y divide-borde text-sm">
                  {miembros[i].map((m) => (
                    <li key={m.userId} className="flex items-center justify-between py-1.5">
                      <span>
                        {m.correo} <span className="text-tinta-suave">· {ROL[m.rol]}</span>
                      </span>
                      <QuitarAcceso empresaId={t.empresaId} userId={m.userId} />
                    </li>
                  ))}
                </ul>
              )}
              <FormAcceso empresaId={t.empresaId} />
            </li>
          ))}
        </ul>
      </Seccion>
    </>
  );
}
