/**
 * Herramientas HTML del ERP: el reemplazo de localStorage y las reglas de la base (versión, historial, solo el equipo).
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { aplicarCambios, documentoHerramienta, normalizarEstado, revisarHtml, scriptAlmacen } from "@/lib/erp/herramientas";

describe("reemplazo de localStorage", () => {
  const guardado = { clave: JSON.stringify({ modulo: 3, nota: "</script><b>x</b> &  " }) };

  function ejecutar() {
    const enviados: { cambios: Record<string, string | null> }[] = [];
    const oyentes: Record<string, (ev: unknown) => void> = {};
    const parent = { postMessage: (d: { cambios: Record<string, string | null> }) => enviados.push(d) };
    const win: Record<string, unknown> = { addEventListener: (t: string, f: (ev: unknown) => void) => (oyentes[t] = f), parent };
    win.window = win;
    const codigo = scriptAlmacen(guardado).replace(/^<script>/, "").replace(/<\/script>$/, "");
    vm.runInContext(codigo, vm.createContext({ window: win, parent, setTimeout, clearTimeout, Object, JSON, String }));
    return { ls: win.localStorage as Storage, enviados, enviarYa: () => oyentes.message({ source: parent, data: { arqHerramienta: 1, tipo: "enviar-ya" } }) };
  }

  it("lee el estado guardado en el ERP, aunque tenga </script>", () => {
    const { ls } = ejecutar();
    expect(JSON.parse(ls.getItem("clave")!)).toEqual({ modulo: 3, nota: "</script><b>x</b> &  " });
    expect(ls.getItem("otra")).toBeNull();
    expect(ls.length).toBe(1);
  });

  it("junta los cambios y los envía al ERP", () => {
    const { ls, enviados, enviarYa } = ejecutar();
    ls.setItem("clave", "nuevo");
    ls.setItem("tmp", "1");
    ls.removeItem("tmp");
    enviarYa();
    expect(enviados).toHaveLength(1);
    expect(enviados[0].cambios).toEqual({ clave: "nuevo", tmp: null });
    expect(aplicarCambios(guardado, enviados[0].cambios)).toEqual({ clave: "nuevo" });
  });

  it("pone el script antes que el resto de la página", () => {
    const doc = documentoHerramienta('<!DOCTYPE html><html><head><script src="x.js"></script></head><body></body></html>', {});
    expect(doc.indexOf("arqHerramienta")).toBeLessThan(doc.indexOf("x.js"));
    expect(documentoHerramienta("<html><body>x</body></html>", {}).startsWith("<html><head><script>")).toBe(true);
  });

  it("valida el archivo y el estado", () => {
    expect(revisarHtml("<!doctype html><html></html>")).toBeNull();
    expect(revisarHtml("hola")).not.toBeNull();
    expect(normalizarEstado({ a: "1" })).toEqual({ a: "1" });
    expect(normalizarEstado({ a: 1 })).toBeNull();
    expect(normalizarEstado(["a"])).toBeNull();
  });
});

const U = { g: "00000000-0000-0000-0000-0000000000e1", f: "00000000-0000-0000-0000-0000000000e2", cliente: "00000000-0000-0000-0000-0000000000c1" };
let db: PGlite;

async function como<T = Record<string, unknown>>(uid: string | null, sql: string, rol: "anon" | "authenticated" = "authenticated") {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${rol};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

describe("herramientas en la base", () => {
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
      insert into auth.users values ('${U.g}', 'g@x.cl'), ('${U.f}', 'f@x.cl'), ('${U.cliente}', 'c@a.cl');
      insert into equipo (user_id, nombre, correo, rol) values ('${U.g}', 'G', 'g@x.cl', 'admin'), ('${U.f}', 'F', 'f@x.cl', 'consultor');
    `);
  });

  it("guarda con control de versión e historial", async () => {
    const [h] = await como<{ version: number }>(U.g, `insert into erp_herramientas (nombre, html) values ('Modelo', '<html></html>') returning version`);
    expect(h.version).toBe(0);
    const [a] = await como<{ version: number; estado_actualizado_por: string }>(
      U.g,
      `update erp_herramientas set estado = '{"k":"1"}' where version = 0 returning version, estado_actualizado_por`,
    );
    expect(a).toEqual({ version: 1, estado_actualizado_por: U.g });
    const [b] = await como<{ version: number }>(U.f, `update erp_herramientas set estado = '{"k":"2"}' where version = 1 returning version`);
    expect(b.version).toBe(2);
    // Con una versión vieja no se pisa lo que guardó la otra persona.
    expect(await como(U.g, `update erp_herramientas set estado = '{"k":"viejo"}' where version = 1 returning version`)).toHaveLength(0);
    // Cambiar el archivo no cambia la versión de los datos.
    const [c] = await como<{ version: number }>(U.g, `update erp_herramientas set html = '<html>v2</html>' returning version`);
    expect(c.version).toBe(2);
    const hist = await como<{ version: number; guardado_por: string }>(U.g, `select version, guardado_por from erp_herramientas_versiones order by version`);
    expect(hist).toEqual([
      { version: 1, guardado_por: U.g },
      { version: 2, guardado_por: U.f },
    ]);
  });

  it("la versión y el historial no se escriben a mano", async () => {
    await expect(como(U.g, `update erp_herramientas set version = 99`)).rejects.toThrow(/permission denied/);
    await expect(
      como(U.g, `insert into erp_herramientas_versiones (herramienta_id, version, estado) select id, 50, '{}' from erp_herramientas`),
    ).rejects.toThrow(/permission denied/);
  });

  it("solo el equipo ve y edita las herramientas", async () => {
    expect(await como(U.cliente, `select * from erp_herramientas`)).toHaveLength(0);
    expect(await como(U.cliente, `select * from erp_herramientas_versiones`)).toHaveLength(0);
    expect(await como(U.cliente, `update erp_herramientas set estado = '{}' returning id`)).toHaveLength(0);
    await expect(como(null, `select * from erp_herramientas`, "anon")).rejects.toThrow(/permission denied/);
  });
});
