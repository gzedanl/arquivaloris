/**
 * Espacio del cliente: qué ve cada persona y quién entrega documentos, contra las migraciones reales en PGlite.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADM = "00000000-0000-0000-0000-0000000000a1";
const DUE = "00000000-0000-0000-0000-0000000000c1";
const LEC = "00000000-0000-0000-0000-0000000000c2";
const OTRO = "00000000-0000-0000-0000-0000000000c3";
const A = "30000000-0000-0000-0000-00000000000a";
const B = "30000000-0000-0000-0000-00000000000b";
let db: PGlite;
let E: string;
let visible: string;
let oculto: string;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role;");
  }
}
const espacio = async (uid: string, empresa = A) =>
  (await como<{ e: Record<string, unknown[]> & { rol: string | null } }>(uid, `select ws_mi_espacio('${empresa}') as e`))[0].e;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    grant all on schema public to anon, authenticated;
  `);
  const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
  for (const f of readdirSync(dir).sort()) {
    await db.exec(readFileSync(path.join(dir, f), "utf8").replace("create extension if not exists pgcrypto;", ""));
  }
  await db.exec(`
    insert into auth.users values ('${ADM}', 'a@x.cl'), ('${DUE}', 'd@a.cl'), ('${LEC}', 'l@a.cl'), ('${OTRO}', 'o@b.cl');
    insert into equipo (user_id, nombre, correo, rol) values ('${ADM}', 'Admin', 'a@x.cl', 'admin');
    insert into empresas (id, nombre) values ('${A}', 'Empresa A'), ('${B}', 'Empresa B');
    insert into miembros_empresa values ('${A}', '${DUE}', 'dueno', now()), ('${A}', '${LEC}', 'lector', now()), ('${B}', '${OTRO}', 'dueno', now());
  `);
  E = (await como<{ id: string }>(ADM, `insert into erp_encargos (empresa_id, nombre, responsable_id) values ('${A}', 'Arquitectura Estratégica', '${ADM}') returning id`))[0].id;
  await como(ADM, `insert into mesa_etapas (encargo_id, numero, nombre, estado) values ('${E}', 0, 'Entender', 'en_curso'), ('${E}', 1, 'Diseñar', 'pendiente')`);
  visible = (
    await como<{ id: string }>(ADM, `insert into mesa_requerimientos (encargo_id, codigo, categoria, descripcion, estado, observaciones) values ('${E}', 'FIN-001', 'contable_financiera', 'Balance 2025', 'solicitado', 'nota interna') returning id`)
  )[0].id;
  oculto = (await como<{ id: string }>(ADM, `insert into mesa_requerimientos (encargo_id, codigo, categoria, descripcion) values ('${E}', 'FIN-002', 'contable_financiera', 'Borrador interno') returning id`))[0].id;
  await como(ADM, `update mesa_requerimientos set visible_cliente = true where id = '${visible}'`);
  await como(ADM, `insert into ws_ejes (empresa_id, eje, puntaje, hallazgo, publicado) values ('${A}', 'caja', 2, 'Cobro a 58 días', true), ('${A}', 'riesgo', 3, 'Solo para el equipo', false)`);
  await como(ADM, `insert into ws_acuerdos (empresa_id, texto, visible_cliente) values ('${A}', 'Enviar la cartola', true), ('${A}', 'Acuerdo interno', false)`);
});

describe("Espacio del cliente", () => {
  it("el equipo escribe los ejes y queda registrado quién", async () => {
    const [x] = await como<{ updated_by: string }>(ADM, `select updated_by from ws_ejes where empresa_id = '${A}' and eje = 'caja'`);
    expect(x.updated_by).toBe(ADM);
  });

  it("el cliente no lee ni escribe las tablas del espacio, y un anónimo tampoco", async () => {
    for (const t of ["ws_ejes", "ws_acuerdos"]) {
      expect(await como(DUE, `select * from ${t}`)).toHaveLength(0);
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
    await expect(como(DUE, `insert into ws_acuerdos (empresa_id, texto) values ('${A}', 'Mío')`)).rejects.toThrow(/row-level security/);
    await expect(como(DUE, `update mesa_requerimientos set visible_cliente = true where id = '${oculto}'`)).resolves.toHaveLength(0);
    await expect(como(null, `select ws_mi_espacio('${A}')`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("el cliente ve solo lo marcado como visible, sin notas internas", async () => {
    const e = await espacio(DUE);
    expect(e.rol).toBe("dueno");
    expect(e.encargos).toHaveLength(1);
    expect((e.encargos[0] as { etapas: unknown[]; responsable: string }).etapas).toHaveLength(2);
    expect((e.encargos[0] as { responsable: string }).responsable).toBe("Admin");
    expect(e.requerimientos.map((r) => (r as { codigo: string }).codigo)).toEqual(["FIN-001"]);
    expect(JSON.stringify(e)).not.toMatch(/nota interna|Solo para el equipo|Acuerdo interno|Borrador interno/);
    expect(e.ejes).toEqual([{ eje: "caja", puntaje: 2, hallazgo: "Cobro a 58 días" }]);
    expect(e.acuerdos.map((a) => (a as { texto: string }).texto)).toEqual(["Enviar la cartola"]);
  });

  it("nadie ve el espacio de otra empresa", async () => {
    await expect(espacio(OTRO, A)).rejects.toThrow(/sin acceso/);
    await expect(espacio(DUE, B)).rejects.toThrow(/sin acceso/);
    expect((await espacio(ADM, A)).rol).toBeNull();
  });

  it("solo dueño o editor entrega, solo lo visible y una vez; queda una tarea para el responsable", async () => {
    await expect(como(LEC, `select ws_entregar('${visible}', 'https://drive.google.com/x')`)).rejects.toThrow(/no puede entregar/);
    await expect(como(OTRO, `select ws_entregar('${visible}', 'https://drive.google.com/x')`)).rejects.toThrow(/no puede entregar/);
    await expect(como(DUE, `select ws_entregar('${oculto}', 'https://drive.google.com/x')`)).rejects.toThrow(/no encontrado/);
    await expect(como(DUE, `select ws_entregar('${visible}', 'http://inseguro.cl/x')`)).rejects.toThrow(/no es válido/);
    await como(DUE, `select ws_entregar('${visible}', 'https://drive.google.com/x')`);
    const [r] = await como<{ estado: string; enlace: string }>(ADM, `select estado, enlace from mesa_requerimientos where id = '${visible}'`);
    expect(r).toEqual({ estado: "recibido", enlace: "https://drive.google.com/x" });
    const tareas = await como<{ titulo: string; asignado_id: string }>(ADM, `select titulo, asignado_id from erp_tareas where empresa_id = '${A}'`);
    expect(tareas).toEqual([{ titulo: "El cliente entregó FIN-001: revisar el documento", asignado_id: ADM }]);
    const cambios = await como<{ user_id: string }>(ADM, `select user_id from mesa_cambios where fila_id = '${visible}' and campo = 'estado' order by at desc limit 1`);
    expect(cambios[0].user_id).toBe(DUE);
    await expect(como(DUE, `select ws_entregar('${visible}', 'https://drive.google.com/y')`)).rejects.toThrow(/ya fue entregado/);
    expect((await espacio(DUE)).requerimientos[0]).toMatchObject({ estado: "recibido", entregado: true });
  });
});
