import { connection, NextResponse } from "next/server";
import { herramientasAbiertas } from "@/lib/gratis/datos";

/** La landing es una página estática: pregunta aquí si debe mostrar la sección de herramientas gratuitas. */
export async function GET() {
  await connection();
  return NextResponse.json({ abiertas: herramientasAbiertas() });
}
