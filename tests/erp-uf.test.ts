import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ufDelDia } from "@/lib/erp/uf";

const responder = vi.fn<(url: string) => Promise<Response>>();
beforeEach(() => {
  vi.stubGlobal("fetch", responder);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  responder.mockReset();
});

describe("valor de la UF", () => {
  it("lo toma de indicadores.cl", async () => {
    responder.mockResolvedValueOnce(Response.json({ indicador: "uf", fecha: "2026-12-28", valor: 41654.38 }));
    expect(await ufDelDia("2026-12-28")).toBe(41654.38);
    expect(responder.mock.calls.map((c) => c[0])).toEqual(["https://indicadores.cl/api/v1/uf/2026-12-28.json"]);
  });

  it("si indicadores.cl falla usa mindicador.cl", async () => {
    responder.mockRejectedValueOnce(new Error("sin conexión")).mockResolvedValueOnce(Response.json({ serie: [{ valor: 41654.38 }] }));
    expect(await ufDelDia("2026-12-28")).toBe(41654.38);
    expect(responder.mock.calls[1][0]).toBe("https://mindicador.cl/api/uf/28-12-2026");
  });

  it("si ninguna tiene el valor devuelve null", async () => {
    responder.mockResolvedValueOnce(new Response("", { status: 404 })).mockResolvedValueOnce(Response.json({ serie: [] }));
    expect(await ufDelDia("2030-01-01")).toBeNull();
  });
});
