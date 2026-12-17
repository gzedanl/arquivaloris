import "server-only";
import { invitarPorCorreo } from "@/lib/sala/invitar";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";
import type { CambiosIntegrante, IntegranteEquipo, RolEquipo } from "../equipo";

export interface AlmacenEquipo {
  listar(): Promise<IntegranteEquipo[]>;
  /** Crea la cuenta si no existe, la suma al equipo (o la reactiva) y le envía el enlace de ingreso. */
  invitar(d: { nombre: string; correo: string; rol: RolEquipo }): Promise<{ mensaje: string }>;
  actualizar(userId: string, c: CambiosIntegrante): Promise<void>;
}

/** Mensaje legible para los errores de los resguardos de la base (trigger equipo_resguardos). */
const traducir = (m: string) =>
  /propio rol|quitarte el acceso/.test(m) ? "No puedes cambiar tu propio rol ni quitarte el acceso." : /al menos un administrador/.test(m) ? "Debe quedar al menos un administrador activo." : m;

const aIntegrante = (x: { user_id: string; nombre: string; correo: string; rol: RolEquipo; recibe_avisos: boolean; activo: boolean }): IntegranteEquipo => ({
  userId: x.user_id,
  nombre: x.nombre,
  correo: x.correo,
  rol: x.rol,
  recibeAvisos: x.recibe_avisos,
  activo: x.activo,
});

export const almacenEquipoSupabase: AlmacenEquipo = {
  async listar() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("equipo").select("user_id, nombre, correo, rol, recibe_avisos, activo").order("activo", { ascending: false }).order("nombre");
    if (error) throw new Error(`leer equipo: ${error.message}`);
    return (data ?? []).map(aIntegrante);
  },

  async invitar({ nombre, correo, rol }) {
    // Solo el servidor, después de que la acción verificó que quien llama es administrador.
    const svc = clienteServicio();
    const { data: uid } = await svc.rpc("sala_usuario_por_correo", { p_correo: correo });
    if (uid) {
      const { data: fila } = await svc.from("equipo").select("activo").eq("user_id", uid).maybeSingle();
      if (fila?.activo) return { mensaje: "Esa persona ya es parte del equipo." };
    }
    const inv = await invitarPorCorreo({
      correo,
      nombre,
      siguiente: "/erp",
      asunto: "Tu acceso al equipo de Arquivaloris",
      parrafos: ["Te dimos acceso al panel y al ERP de Arquivaloris.", "Usa este botón para entrar por primera vez."],
      boton: "Entrar al ERP",
      ingreso: "/panel/ingresar",
    });
    const { error } = await svc
      .from("equipo")
      .upsert({ user_id: inv.userId, nombre, correo, rol, activo: true }, { onConflict: "user_id" });
    if (error) throw new Error(`sumar al equipo: ${error.message}`);
    return { mensaje: inv.mensaje };
  },

  async actualizar(userId, c) {
    const sb = await clienteUsuario();
    const cambios: Record<string, unknown> = {};
    if (c.rol !== undefined) cambios.rol = c.rol;
    if (c.recibeAvisos !== undefined) cambios.recibe_avisos = c.recibeAvisos;
    if (c.activo !== undefined) cambios.activo = c.activo;
    const { data, error } = await sb.from("equipo").update(cambios).eq("user_id", userId).select("user_id");
    if (error) throw new Error(traducir(error.message));
    if (!data?.length) throw new Error("Solo un administrador puede cambiar el equipo.");
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: mismas reglas que la base, en memoria.
// ---------------------------------------------------------------------------
const g = globalThis as unknown as { __arqEquipo?: IntegranteEquipo[] };
const demo = () =>
  (g.__arqEquipo ??= [{ userId: "demo", nombre: "Modo demostración", correo: "demo@local", rol: "admin", recibeAvisos: true, activo: true }]);

export const almacenEquipoMemoria: AlmacenEquipo = {
  async listar() {
    return [...demo()].sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre));
  },
  async invitar({ nombre, correo, rol }) {
    const lista = demo();
    const x = lista.find((i) => i.correo === correo);
    if (x?.activo) return { mensaje: "Esa persona ya es parte del equipo." };
    if (x) Object.assign(x, { nombre, rol, activo: true });
    else lista.push({ userId: crypto.randomUUID(), nombre, correo, rol, recibeAvisos: true, activo: true });
    return { mensaje: "Modo demostración: quedó en el equipo (no se envían correos)." };
  },
  async actualizar(userId, c) {
    const lista = demo();
    const x = lista.find((i) => i.userId === userId);
    if (!x) throw new Error("No encontrado.");
    if (userId === "demo" && (c.rol !== undefined || c.activo !== undefined)) throw new Error(traducir("propio rol"));
    const despues = { ...x, ...c };
    const quedanAdmins = lista.some((i) => i.userId !== userId && i.rol === "admin" && i.activo) || (despues.rol === "admin" && despues.activo);
    if (!quedanAdmins) throw new Error(traducir("al menos un administrador"));
    Object.assign(x, c);
  },
};
