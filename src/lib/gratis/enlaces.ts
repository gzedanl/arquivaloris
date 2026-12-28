import "server-only";
import { entorno, modoDemo } from "@/lib/entorno";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { clienteServicio } from "@/lib/supabase/clientes";
import { almacenGratis } from "./datos";

const correoConBoton = (p: { saludo: string; parrafos: string[]; enlace: string; boton: string }) =>
  `<div style="font-family:Arial,sans-serif;color:#14213D;max-width:560px">
  <p>${escapar(p.saludo)}</p>
  ${p.parrafos.map((t) => `<p>${escapar(t)}</p>`).join("")}
  <p><a href="${escapar(p.enlace)}" style="display:inline-block;background:#14213D;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapar(p.boton)}</a></p>
  <p style="font-size:12px;color:#4A5568">El enlace es personal, vence pronto y sirve una sola vez. Si no lo pediste, ignora este correo.</p>
  <p style="font-size:12px;color:#4A5568">Arquivaloris</p></div>`;

async function usuarioPorCorreo(correo: string): Promise<string | null> {
  const { data, error } = await clienteServicio().rpc("sala_usuario_por_correo", { p_correo: correo });
  if (error) throw new Error(`buscar cuenta: ${error.message}`);
  return (data as string | null) ?? null;
}

/** ¿La cuenta no existe o nunca ha entrado? Entonces todavía le falta crear su clave. */
export async function cuentaSinEstrenar(correo: string): Promise<boolean> {
  if (modoDemo) return true;
  const id = await usuarioPorCorreo(correo);
  if (!id) return true;
  const { data, error } = await clienteServicio().auth.admin.getUserById(id);
  if (error) throw new Error(`leer cuenta: ${error.message}`);
  return !data.user.last_sign_in_at;
}

/** Enlace de un solo uso para un correo. Crea la cuenta, sin clave, si no existe. */
async function codigoDeIngreso(correo: string): Promise<{ codigo: string; tipo: "invite" | "magiclink" }> {
  const tipo = (await usuarioPorCorreo(correo)) ? "magiclink" : "invite";
  const { data, error } = await clienteServicio().auth.admin.generateLink({ type: tipo, email: correo });
  if (error || !data.properties) throw new Error(`crear enlace: ${error?.message ?? "sin respuesta"}`);
  return { codigo: data.properties.hashed_token, tipo };
}

export type Envio = { ok: true; enlaceDemo?: string } | { ok: false; mensaje: string };
const NO_SALIO: Envio = { ok: false, mensaje: "No pudimos enviar el correo. Inténtalo de nuevo en unos minutos." };

/** Correo para confirmar la dirección y activar la cuenta gratuita. `registrar` corre solo si no se pasó el tope de envíos. */
export async function enviarActivacion(r: { correo: string; pideClave: boolean }, registrar: () => Promise<string>): Promise<Envio> {
  if (!(await almacenGratis().puedeEnviar(r.correo))) return { ok: false, mensaje: "Ya enviamos varios correos a esa dirección. Revisa tu bandeja y el spam, o inténtalo en una hora." };
  const registroId = await registrar();
  if (modoDemo) return { ok: true, enlaceDemo: `/cliente/activar?registro=${registroId}&codigo=demo&tipo=invite` };
  const { codigo, tipo } = await codigoDeIngreso(r.correo);
  const enviado = await enviarCorreo({
    para: [r.correo],
    asunto: "Confirma tu correo y ve tu resultado",
    html: correoConBoton({
      // Sin el nombre ni la empresa: los escribe cualquiera, y este correo no debe servir para mandar textos ajenos
      saludo: "Hola,",
      parrafos: [
        "Alguien usó este correo para crear una cuenta gratuita en Arquivaloris.",
        r.pideClave ? "Si fuiste tú, confírmalo y crea tu clave para ver el resultado completo." : "Si fuiste tú, confírmalo para guardar el resultado en tu cuenta.",
      ],
      enlace: `${entorno.urlSitio}/cliente/activar?registro=${registroId}&codigo=${encodeURIComponent(codigo)}&tipo=${tipo}`,
      boton: "Confirmar y ver mi resultado",
    }),
  });
  return enviado ? { ok: true } : NO_SALIO;
}

/** Enlace para entrar a /cliente con la marca Arquivaloris. No dice si la cuenta existe: quien llama tampoco debe decirlo. */
export async function enviarIngresoCliente(correo: string): Promise<void> {
  if (!(await usuarioPorCorreo(correo)) || !(await almacenGratis().puedeEnviar(correo))) return;
  const { codigo, tipo } = await codigoDeIngreso(correo);
  await enviarCorreo({
    para: [correo],
    asunto: "Tu enlace para entrar a Arquivaloris",
    html: correoConBoton({
      saludo: "Hola,",
      parrafos: ["Usa este botón para entrar a tus servicios. Si olvidaste tu clave, una vez dentro puedes crear otra."],
      enlace: `${entorno.urlSitio}/auth/confirmar?token_hash=${encodeURIComponent(codigo)}&type=${tipo}&next=/cliente`,
      boton: "Entrar",
    }),
  });
}
