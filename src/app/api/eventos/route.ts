import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { almacenPublico } from "@/lib/datos";

const cuerpo = z.object({
  tipo: z.enum(["visita", "inicio"]),
  sesion: z.string().max(64).optional(),
  origen: z.string().max(120).nullish(),
});

export async function POST(req: NextRequest) {
  const parsed = cuerpo.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  await almacenPublico().registrarEvento(parsed.data.tipo, parsed.data);
  return new NextResponse(null, { status: 204 });
}
