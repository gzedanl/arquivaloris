import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Cargando } from "@/components/Cargando";
import { VistaPropuesta } from "@/components/erp/VistaPropuesta";
import { exigirEquipo } from "@/lib/auth";
import { almacenEncargos, almacenErp, almacenPropuestas } from "@/lib/erp/datos";
import { abrirEncargo } from "../../encargos/acciones";
import { fechaHoraChile, hoyChile } from "@/lib/erp/pipeline";
import { estadoVisible, NOMBRE_ESTADO_PROPUESTA, type EntradaCotizador } from "@/lib/erp/propuestas";
import { borrarPropuesta, duplicarPropuesta, enviarPropuesta, registrarRespuesta, volverABorrador } from "../acciones";
import { claseInput } from "../../_componentes/Campos";
import { COLOR_ESTADO } from "../../_componentes/estilos";
import { BotonResultado, FormResultado } from "../../_componentes/FormResultado";
import { EditorPropuesta } from "./Editor";

export default function DetallePropuesta({ params }: PageProps<"/erp/propuestas/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/erp/propuestas" className="text-sm text-tinta-suave hover:underline">
        ← Propuestas
      </Link>
      <Suspense fallback={<Cargando />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: PageProps<"/erp/propuestas/[id]">["params"] }) {
  await exigirEquipo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const almacen = almacenPropuestas();
  const [p, config] = await Promise.all([almacen.obtener(id), almacen.config()]);
  if (!p) notFound();
  const [ficha, encargoId] = await Promise.all([almacenErp().ficha(p.empresaId), almacenEncargos().porPropuesta(p.id)]);
  const e = estadoVisible(p, hoyChile());
  const abierta = p.estado === "borrador" || p.estado === "enviada";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-tinta-suave">Propuesta N° {p.numero}</p>
          <h1 className="font-serif text-3xl">{p.titulo}</h1>
          <p className="text-sm">
            <Link href={`/erp/empresas/${p.empresaId}`} className="underline">
              {p.empresa}
            </Link>
            <span className={`ml-3 rounded px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO[e]}`}>{NOMBRE_ESTADO_PROPUESTA[e]}</span>
          </p>
          <p className="mt-1 text-xs text-tinta-suave">
            {[
              p.enviadaAt && `Enviada ${fechaHoraChile(p.enviadaAt)}`,
              p.vistaAt && `abierta por el cliente ${fechaHoraChile(p.vistaAt)}`,
              p.respondidaAt && `respondida ${fechaHoraChile(p.respondidaAt)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {p.aceptada && (
            <p className="mt-1 text-sm text-operable">
              Aceptada por {p.aceptada.nombre} (RUT {p.aceptada.rut}
              {p.aceptada.cargo ? `, ${p.aceptada.cargo}` : ""})
            </p>
          )}
          {p.motivoRechazo && <p className="mt-1 text-sm text-alerta">Motivo del rechazo: {p.motivoRechazo}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/erp/propuestas/${p.id}/pdf`} className="rounded-md border border-borde bg-white px-3 py-1.5 text-xs font-medium">
            Descargar PDF
          </a>
          {p.estado === "aceptada" &&
            (encargoId ? (
              <Link href={`/erp/encargos/${encargoId}`} className="rounded-md bg-tinta px-3 py-1.5 text-xs font-medium text-white">
                Ver encargo
              </Link>
            ) : (
              <BotonResultado accion={abrirEncargo.bind(null, p.id)}>Abrir encargo y agendar cobros</BotonResultado>
            ))}
          <BotonResultado accion={duplicarPropuesta.bind(null, p.id)}>Duplicar como borrador</BotonResultado>
          {p.estado === "enviada" && (
            <BotonResultado accion={volverABorrador.bind(null, p.id)} confirmar="El enlace enviado dejará de funcionar. ¿Seguro?">
              Volver a borrador
            </BotonResultado>
          )}
          {p.estado === "borrador" && (
            <BotonResultado accion={borrarPropuesta.bind(null, p.id)} confirmar="¿Borrar este borrador?" peligro>
              Borrar
            </BotonResultado>
          )}
        </div>
      </div>

      {abierta && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-lg border border-borde bg-white p-5">
            <h2 className="font-serif text-xl">{p.estado === "borrador" ? "Enviar al cliente" : "Enlace del cliente"}</h2>
            <p className="mt-1 text-sm text-tinta-suave">
              {p.estado === "borrador"
                ? `Guarda los cambios antes. Se genera un enlace válido por ${config.diasValidez} días donde el cliente la revisa, la descarga y la acepta. Al enviarla, ya no se puede editar.`
                : "Por seguridad el enlace no se guarda. Si lo perdiste, genera uno nuevo: el anterior deja de funcionar."}
            </p>
            <FormResultado accion={enviarPropuesta.bind(null, p.id)} boton={p.estado === "borrador" ? "Generar enlace y enviar" : "Generar enlace nuevo"} className="mt-3">
              {p.contacto ? (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="correo" value="si" defaultChecked={p.estado === "borrador"} />
                  Enviar por correo a {p.contacto.nombre} ({p.contacto.correo})
                </label>
              ) : (
                <p className="text-xs text-tinta-suave">Sin contacto asignado: copia el enlace y envíalo tú.</p>
              )}
            </FormResultado>
          </section>
          <section className="rounded-lg border border-borde bg-white p-5">
            <h2 className="font-serif text-xl">Respuesta por otra vía</h2>
            <p className="mt-1 text-sm text-tinta-suave">Si el cliente respondió por correo o firmó en papel, regístralo aquí.</p>
            <FormResultado accion={registrarRespuesta.bind(null, p.id)} boton="Registrar respuesta" className="mt-3 space-y-2">
              <select name="respuesta" defaultValue="aceptada" aria-label="Respuesta" className={claseInput}>
                <option value="aceptada">Aceptada</option>
                <option value="rechazada">Rechazada</option>
              </select>
              <input name="motivo" maxLength={1000} placeholder="Motivo del rechazo o comentario (opcional)" aria-label="Motivo" className={claseInput} />
            </FormResultado>
          </section>
        </div>
      )}

      {p.estado === "borrador" ? (
        <EditorPropuesta
          id={p.id}
          inicial={{
            titulo: p.titulo,
            contactoId: p.contactoId,
            servicio: p.servicio,
            alcance: p.alcance ?? "",
            condiciones: p.condiciones ?? "",
            items: p.items,
            cotizador: (p.cotizador as EntradaCotizador | null) ?? null,
          }}
          contactos={(ficha?.contactos ?? []).map((c) => ({ id: c.id, nombre: c.nombre }))}
          config={config}
        />
      ) : (
        <VistaPropuesta p={p} />
      )}
    </>
  );
}
