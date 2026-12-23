import { Suspense } from "react";
import { CamposClave } from "@/components/CamposClave";
import { Cargando } from "@/components/Cargando";
import { exigirEquipo } from "@/lib/auth";
import { almacenEquipo } from "@/lib/erp/datos";
import { NOMBRE_ROL, ROLES_EQUIPO } from "@/lib/erp/equipo";
import { Campo, claseInput } from "../_componentes/Campos";
import { FormResultado } from "../_componentes/FormResultado";
import { guardarMiClave, invitarIntegrante } from "./acciones";
import { ControlesIntegrante } from "./Controles";

export default function Equipo() {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-serif text-3xl">Equipo</h1>
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const yo = await exigirEquipo();
  const equipo = await almacenEquipo().listar();
  const admin = yo.rol === "admin";
  return (
    <>
      <p className="text-sm text-tinta-suave">
        Personas de la consultora con acceso al panel, al ERP, a los tableros y a las salas. Los administradores además cambian los
        parámetros y el equipo. Los clientes e inversionistas no se agregan aquí: se invitan desde cada tablero o sala.
      </p>

      <section className="rounded-lg border border-borde bg-white">
        <ul className="divide-y divide-borde">
          {equipo.map((i) => (
            <li key={i.userId} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${i.activo ? "" : "bg-papel text-tinta-suave"}`}>
              <div>
                <p className="font-medium">
                  {i.nombre}
                  {i.userId === yo.id && <span className="ml-2 text-xs font-normal text-tinta-suave">(tú)</span>}
                </p>
                <p className="text-xs text-tinta-suave">
                  {i.correo} · {i.activo ? NOMBRE_ROL[i.rol] : "Sin acceso"}
                  {i.activo && !admin && (i.recibeAvisos ? " · recibe avisos" : "")}
                </p>
              </div>
              {admin && <ControlesIntegrante i={i} esYo={i.userId === yo.id} />}
            </li>
          ))}
        </ul>
      </section>

      <FormResultado accion={guardarMiClave} boton="Guardar clave" className="space-y-3 rounded-lg border border-borde bg-white p-5">
        <h2 className="font-serif text-xl">Mi clave</h2>
        <p className="text-sm text-tinta-suave">Créala o cámbiala aquí. Con ella entras con tu correo, sin esperar un enlace.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <CamposClave />
        </div>
      </FormResultado>

      {admin ? (
        <FormResultado accion={invitarIntegrante} boton="Invitar" className="space-y-3 rounded-lg border border-borde bg-white p-5">
          <h2 className="font-serif text-xl">Invitar a alguien</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo etiqueta="Nombre">
              <input name="nombre" required maxLength={120} className={claseInput} />
            </Campo>
            <Campo etiqueta="Correo">
              <input name="correo" type="email" required maxLength={200} className={claseInput} />
            </Campo>
            <Campo etiqueta="Rol">
              <select name="rol" defaultValue="consultor" className={claseInput}>
                {ROLES_EQUIPO.map((r) => (
                  <option key={r} value={r}>
                    {NOMBRE_ROL[r]}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <p className="text-xs text-tinta-suave">
            Le llega un correo con un enlace para entrar. Después entra con su correo en /panel/ingresar. Quitar el acceso no borra sus horas,
            tareas ni historial.
          </p>
        </FormResultado>
      ) : (
        <p className="text-sm text-tinta-suave">Solo un administrador puede invitar personas o cambiar roles.</p>
      )}
    </>
  );
}
