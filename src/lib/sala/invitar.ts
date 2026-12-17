import "server-only";
import { entorno } from "@/lib/entorno";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { clienteServicio } from "@/lib/supabase/clientes";

export interface ResultadoInvitacion {
  userId: string;
  /** Se envió un correo con enlace de ingreso. */
  enviado: boolean;
  mensaje: string;
}

/**
 * Crea (si no existe) la cuenta de una persona invitada y le envía un enlace de ingreso de un solo uso
 * que la lleva a `siguiente`. Las cuentas se crean solo por invitación: el ingreso público nunca las crea.
 *
 * Con Resend configurado, el correo sale con la marca Arquivaloris y un enlace propio
 * (/auth/confirmar?token_hash=…). Sin Resend: a una persona nueva le llega la invitación estándar de
 * Supabase (requiere la plantilla descrita en el README); a una persona que ya tiene cuenta no se le
 * envía nada y debe entrar en /sala/ingresar.
 */
export async function invitarPorCorreo(p: {
  correo: string;
  nombre: string;
  siguiente: string;
  asunto: string;
  parrafos: string[];
  /** Texto del botón del correo. */
  boton?: string;
  /** Página donde la persona vuelve a entrar después con su correo. */
  ingreso?: string;
}): Promise<ResultadoInvitacion> {
  const boton = p.boton ?? "Entrar a la sala";
  const ingreso = p.ingreso ?? "/sala/ingresar";
  const svc = clienteServicio();
  const correo = p.correo.trim().toLowerCase();
  const { data: existente } = await svc.rpc("sala_usuario_por_correo", { p_correo: correo });
  const redirectTo = `${entorno.urlSitio}/auth/confirmar?next=${encodeURIComponent(p.siguiente)}`;

  if (entorno.resendApiKey) {
    const tipo = existente ? "magiclink" : "invite";
    const { data, error } = await svc.auth.admin.generateLink({ type: tipo, email: correo, options: { redirectTo } });
    if (error || !data.user) throw new Error(`No se pudo crear el enlace: ${error?.message ?? "sin usuario"}`);
    const enlace = `${entorno.urlSitio}/auth/confirmar?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=${tipo}&next=${encodeURIComponent(p.siguiente)}`;
    const enviado = await enviarCorreo({
      para: [correo],
      asunto: p.asunto,
      html: `<div style="font-family:Arial,sans-serif;color:#14213D;max-width:560px">
        <p>Hola ${escapar(p.nombre)},</p>
        ${p.parrafos.map((t) => `<p>${escapar(t)}</p>`).join("")}
        <p><a href="${escapar(enlace)}" style="display:inline-block;background:#14213D;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapar(boton)}</a></p>
        <p style="font-size:12px;color:#4A5568">El enlace es personal y de un solo uso. Si no esperabas este correo, ignóralo.
        Después podrás entrar con tu correo en ${escapar(entorno.urlSitio + ingreso)}.</p>
        <p style="font-size:12px;color:#4A5568">Arquivaloris</p></div>`,
    });
    return { userId: data.user.id, enviado, mensaje: enviado ? "Invitación enviada." : "No se pudo enviar el correo." };
  }

  if (existente) {
    return {
      userId: existente as string,
      enviado: false,
      mensaje: `Ya tiene cuenta: quedó con acceso. Sin correo configurado no se envió aviso; que entre en ${ingreso}.`,
    };
  }
  const { data, error } = await svc.auth.admin.inviteUserByEmail(correo, { redirectTo });
  if (error || !data.user) throw new Error(`No se pudo invitar: ${error?.message ?? "sin usuario"}`);
  return { userId: data.user.id, enviado: true, mensaje: "Invitación enviada por Supabase." };
}
