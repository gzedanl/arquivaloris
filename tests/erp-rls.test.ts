/**
 * Políticas de acceso del ERP (fase CRM), contra las migraciones reales en un Postgres embebido (PGlite)
 * que imita los roles y auth.uid() de Supabase.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const U = {
  equipo: "00000000-0000-0000-0000-0000000000e1",
  cliente: "00000000-0000-0000-0000-0000000000c1",
  ajeno: "00000000-0000-0000-0000-0000000000f1",
};
const A = "30000000-0000-0000-0000-00000000000a";

let db: PGlite;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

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
    insert into auth.users values ('${U.equipo}', 'e@x.cl'), ('${U.cliente}', 'c@a.cl'), ('${U.ajeno}', 'z@z.cl');
    insert into equipo (user_id, nombre, correo, rol) values ('${U.equipo}', 'Equipo', 'e@x.cl', 'consultor');
    insert into empresas (id, nombre) values ('${A}', 'Empresa A');
    insert into miembros_empresa values ('${A}', '${U.cliente}', 'dueno', now());
    insert into erp_tareas (empresa_id, titulo, vence) values ('${A}', 'Llamar', '2026-12-20');
    insert into erp_citas (empresa_id, titulo, inicio) values ('${A}', 'Reunión', '2026-12-20 13:00+00');
  `);
});

describe("ERP: CRM", () => {
  it("el equipo crea empresas con datos comerciales", async () => {
    const [e] = await como<{ id: string }>(
      U.equipo,
      `insert into empresas (nombre, origen, responsable_id, valor_estimado_uf, servicio_interes)
       values ('Referida SpA', 'referido', '${U.equipo}', 350, 'margen_caja') returning id`,
    );
    expect(e.id).toBeTruthy();
  });

  it("un cliente o un ajeno no puede crear empresas", async () => {
    await expect(como(U.cliente, `insert into empresas (nombre) values ('X')`)).rejects.toThrow(/row-level security/);
    await expect(como(U.ajeno, `insert into empresas (nombre) values ('X')`)).rejects.toThrow(/row-level security/);
    await expect(como(null, `insert into empresas (nombre) values ('X')`, "anon")).rejects.toThrow(/permission denied/);
  });

  it("el cliente no puede cambiar los datos comerciales de su propia empresa", async () => {
    const r = await como(U.cliente, `update empresas set valor_estimado_uf = 1 where id = '${A}' returning id`);
    expect(r).toHaveLength(0);
  });

  it("el equipo gestiona contactos; el cliente no los ve ni los agrega", async () => {
    await como(U.equipo, `insert into contactos (empresa_id, nombre, correo) values ('${A}', 'Ana', 'ana@a.cl')`);
    const [c] = await como<{ id: string }>(U.equipo, `update contactos set cargo = 'Gerente' where empresa_id = '${A}' returning id`);
    expect(c.id).toBeTruthy();
    expect(await como(U.cliente, `select * from contactos`)).toHaveLength(0);
    await expect(como(U.cliente, `insert into contactos (empresa_id, nombre, correo) values ('${A}', 'Yo', 'y@a.cl')`)).rejects.toThrow(
      /row-level security/,
    );
    expect(await como(U.cliente, `delete from contactos returning id`)).toHaveLength(0);
    expect(await como(U.equipo, `delete from contactos where id = '${c.id}' returning id`)).toHaveLength(1);
  });

  it("tareas y citas: solo el equipo las ve y las escribe", async () => {
    expect(await como(U.equipo, `select * from erp_tareas`)).toHaveLength(1);
    expect(await como(U.equipo, `select * from erp_citas`)).toHaveLength(1);
    for (const uid of [U.cliente, U.ajeno]) {
      expect(await como(uid, `select * from erp_tareas`)).toHaveLength(0);
      expect(await como(uid, `select * from erp_citas`)).toHaveLength(0);
      await expect(como(uid, `insert into erp_tareas (empresa_id, titulo, vence) values ('${A}', 'x', '2026-12-20')`)).rejects.toThrow(/row-level security/);
    }
    for (const t of ["erp_tareas", "erp_citas"]) {
      await expect(como(null, `select * from ${t}`, "anon")).rejects.toThrow(/permission denied/);
    }
  });

  it("la tarea registra quién la creó y se puede marcar hecha", async () => {
    const [t] = await como<{ created_by: string }>(
      U.equipo,
      `insert into erp_tareas (titulo, vence, asignado_id) values ('Preparar propuesta', '2026-12-18', '${U.equipo}') returning created_by`,
    );
    expect(t.created_by).toBe(U.equipo);
    const r = await como(U.equipo, `update erp_tareas set hecha_at = now() where titulo = 'Preparar propuesta' returning id`);
    expect(r).toHaveLength(1);
  });

  it("created_by no se puede falsear", async () => {
    await expect(como(U.equipo, `insert into erp_tareas (titulo, vence, created_by) values ('x', '2026-12-18', '${U.ajeno}')`)).rejects.toThrow(
      /permission denied/,
    );
  });
});
