import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { supabaseConfigurado } from "@/lib/entorno";
import { estamparMarcaAgua } from "@/lib/sala/marcaAgua";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";

/**
 * Entrega un archivo de la sala. El permiso lo decide la base de datos: la versión se busca con la
 * sesión del usuario y, si las políticas de acceso no la devuelven, no existe para él. Recién entonces
 * el servidor lee el archivo del bucket privado, registra la vista o descarga y, si es PDF, estampa la
 * marca de agua con el correo de quien lo pide.
 *
 *   ?modo=ver        PDF con marca de agua para el visor (cualquier rol con acceso)
 *   ?modo=descargar  equipo y cliente: el original; inversionista: solo si tiene descarga habilitada,
 *                    y los PDF salen con marca de agua
 */
const sinCache = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
  // Si alguien abre el archivo directo en el navegador, no corre ningún script incrustado
  "Content-Security-Policy": "sandbox; default-src 'none'",
};
const error = (status: number, mensaje: string) => NextResponse.json({ error: mensaje }, { status, headers: sinCache });

export async function GET(req: NextRequest, ctx: RouteContext<"/api/sala/archivo/[versionId]">) {
  if (!supabaseConfigurado) return error(503, "sin configurar");
  const { versionId } = await ctx.params;
  const id = z.uuid().safeParse(versionId);
  const modo = req.nextUrl.searchParams.get("modo") === "descargar" ? "descarga" : "vista";
  if (!id.success) return error(404, "no encontrado");

  const sb = await clienteUsuario();
  const { data: claims } = await sb.auth.getClaims();
  const uid = claims?.claims.sub;
  const correo = String(claims?.claims.email ?? "");
  if (!uid) return error(401, "sin sesión");

  const { data: v } = await sb
    .from("sala_versiones")
    .select("id, documento_id, sala_id, ruta, nombre_archivo, tipo_mime")
    .eq("id", id.data)
    .maybeSingle();
  if (!v) return error(404, "no encontrado");

  // ¿Equipo o miembro de la empresa? Si no, es un inversionista (las políticas ya lo dejaron pasar)
  const { data: sala } = await sb.from("salas").select("id").eq("id", v.sala_id).maybeSingle();
  let inversionista: { id: string; puedeDescargar: boolean } | null = null;
  let esEquipo = false;
  if (!sala) {
    const { data: acc } = await sb.rpc("sala_mi_acceso", { p_sala: v.sala_id });
    const a = (acc as { inversionista_id: string; puede_descargar: boolean; nda_aceptado: boolean }[] | null)?.[0];
    if (!a || !a.nda_aceptado) return error(403, "sin acceso");
    inversionista = { id: a.inversionista_id, puedeDescargar: a.puede_descargar };
  } else {
    const { data: eq } = await sb.from("equipo").select("user_id").eq("user_id", uid).maybeSingle();
    esEquipo = Boolean(eq);
  }

  const esPdf = v.tipo_mime === "application/pdf" || /\.pdf$/i.test(v.nombre_archivo);
  if (modo === "descarga" && inversionista && !inversionista.puedeDescargar) return error(403, "descarga no habilitada");
  if (modo === "vista" && !esPdf) return error(415, "solo PDF en el visor");

  const svc = clienteServicio();
  const { data: blob, error: e } = await svc.storage.from("sala").download(v.ruta);
  if (e || !blob) return error(404, "archivo no disponible");
  let cuerpo: Uint8Array = new Uint8Array(await blob.arrayBuffer());

  const { data: vista, error: ev } = await svc
    .from("sala_vistas")
    .insert({
      sala_id: v.sala_id,
      documento_id: v.documento_id,
      version_id: v.id,
      user_id: uid,
      inversionista_id: inversionista?.id ?? null,
      tipo: modo,
      ip: ((req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "").slice(0, 100) || null,
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300) || null,
    })
    .select("id")
    .single();
  // Sin registro no se entrega: el rastro es parte de la promesa de la sala
  if (ev || !vista) return error(500, "no se pudo registrar el acceso");

  const original = modo === "descarga" && !inversionista && esEquipo;
  if (esPdf && !original) {
    try {
      cuerpo = await estamparMarcaAgua(cuerpo, { correo, referencia: vista.id.slice(0, 8), fecha: new Date() });
    } catch {
      return error(422, "El PDF está protegido o dañado y no se le puede poner marca de agua. Súbelo sin clave.");
    }
  }

  const nombre = v.nombre_archivo.replace(/[\r\n"]/g, "");
  const disposicion = modo === "descarga" ? "attachment" : "inline";
  return new NextResponse(Buffer.from(cuerpo), {
    headers: {
      ...sinCache,
      "Content-Type": esPdf ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": `${disposicion}; filename="${nombre.replace(/[^\x20-\x7E]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "X-Vista": vista.id,
    },
  });
}
