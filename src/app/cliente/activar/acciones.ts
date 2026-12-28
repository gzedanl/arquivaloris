"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { revisarClave } from "@/lib/clave";
import { almacenPublico } from "@/lib/datos";
import { entorno, modoDemo } from "@/lib/entorno";
import { almacenGratis, type Activacion, type Registro } from "@/lib/gratis/datos";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { clienteUsuario } from "@/lib/supabase/clientes";

type Estado = { mensaje: string; vencido?: boolean } | null;

const esquema = z.object({ registro: z.uuid(), codigo: z.string().min(1).max(200), tipo: z.enum(["invite", "magiclink"]) });

/** Confirma el correo, crea la clave y abre el resultado completo. El código se gasta aquí, no al abrir la página. */
export async function activarCuenta(_prev: Estado, form: FormData): Promise<Estado> {
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { mensaje: "El enlace está incompleto.", vencido: true };
  const r = await almacenGratis().obtener(d.data.registro);
  if (!r) return { mensaje: "Este registro ya venció. Empieza de nuevo en las herramientas gratuitas." };
  const clave = String(form.get("clave") ?? "");
  if (r.pideClave) {
    const problema = revisarClave(clave, String(form.get("repetida") ?? ""));
    if (problema) return { mensaje: problema };
  }

  let userId = "demo";
  let claveGuardada = true;
  if (!modoDemo) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.auth.verifyOtp({ token_hash: d.data.codigo, type: d.data.tipo });
    if (error || !data.user) return { mensaje: "El enlace ya se usó o venció. Si ya creaste tu clave, entra con tu correo.", vencido: true };
    userId = data.user.id;
    if (r.pideClave) {
      const { error: errorClave } = await sb.auth.updateUser({ password: clave });
      if (errorClave) console.error("[cuenta] crear clave:", errorClave.code ?? errorClave.message);
      claveGuardada = !errorClave;
    }
  }

  let a: Activacion;
  try {
    a = await almacenGratis().activar(d.data.registro, userId);
  } catch (e) {
    console.error("[cuenta] activar:", e);
    // El correo ya quedó confirmado, pero el código se gastó: con uno nuevo se puede reintentar
    return { mensaje: "Confirmamos tu correo, pero no pudimos guardar tu resultado. Pide un enlace nuevo para intentarlo otra vez.", vencido: true };
  }
  await avisar(r, a).catch((e) => console.error("[cuenta] aviso:", e));
  // La clave no se pudo guardar (por ejemplo, por ser muy común): ya está dentro y la crea en su página
  if (!claveGuardada) redirect("/cliente/clave?pendiente=1");
  redirect(destino(r, a));
}

function destino(r: Registro, { empresaId, itemId }: Activacion): string {
  if (r.herramienta === "capital") return "/cliente";
  if (!itemId) return "/cliente";
  return r.herramienta === "mapa" ? `/cliente/mapa/${empresaId}/${itemId}/resultado` : `/cliente/solvencia/${empresaId}/${itemId}`;
}

async function avisar(r: Registro, { empresaId, nueva }: Activacion) {
  await enviarCorreo({
    para: await almacenPublico().correosAviso(),
    asunto: `${nueva ? "Nueva cuenta gratuita" : "Nueva cuenta gratuita (empresa existente)"}: ${r.empresa}`,
    html: `<p><b>${escapar(r.empresa)}</b> creó una cuenta gratuita.</p>
<p>${escapar(r.nombre)} · ${escapar(r.correo)}</p>
<p>${escapar(r.resumen)}</p>
<p><a href="${entorno.urlSitio}/erp/empresas/${empresaId}">Abrir la ficha en el ERP</a></p>`,
  });
}
