import { describe, expect, it } from "vitest";
import { DESAFIOS_LANDING, nombreDesafio, solicitudSchema } from "@/lib/erp/solicitud";

const base = { nombre: "Carla Rojas", empresa: "Web SpA", cargo: "CFO", correo: "Carla@Web.CL", desafio: "integral", mensaje: "  hola " };

describe("formulario de contacto de la landing", () => {
  it("acepta lo que envía la landing y normaliza correo y mensaje", () => {
    const r = solicitudSchema.parse(base);
    expect(r.correo).toBe("carla@web.cl");
    expect(r.mensaje).toBe("hola");
    expect(DESAFIOS_LANDING[r.desafio].servicio).toBe("valorizacion");
  });

  it("el mensaje es opcional", () => {
    const { mensaje: _m, ...sin } = base;
    void _m;
    expect(solicitudSchema.parse(sin).mensaje).toBe("");
  });

  it("rechaza campos obligatorios vacíos, correos inválidos y desafíos desconocidos", () => {
    expect(solicitudSchema.safeParse({ ...base, cargo: " " }).success).toBe(false);
    expect(solicitudSchema.safeParse({ ...base, correo: "no-es-correo" }).success).toBe(false);
    expect(solicitudSchema.safeParse({ ...base, desafio: "otro" }).success).toBe(false);
  });

  it("los valores del <select> de la landing coinciden con los desafíos conocidos", async () => {
    const { readFileSync } = await import("node:fs");
    const html = readFileSync("public/landing/index.html", "utf8");
    const select = html.slice(html.indexOf('id="campo-desafio"'), html.indexOf("</select>", html.indexOf('id="campo-desafio"')));
    const valores = [...select.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
    expect(valores.sort()).toEqual(Object.keys(DESAFIOS_LANDING).sort());
    // El formulario envía a /api/contacto; bajo axistech.cl/arquivaloris se antepone el prefijo.
    expect(html).toContain('formEndpointUrl: PREFIJO + "/api/contacto"');
    expect(html).toContain('const PREFIJO = BAJO_PREFIJO ? "/arquivaloris" : "";');
    expect(nombreDesafio("margen-caja")).toMatch(/Margen y Caja/);
  });
});
