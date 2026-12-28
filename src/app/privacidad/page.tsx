import type { Metadata } from "next";
import { Cabecera, Pie } from "@/components/Marca";
import { CONSENTIMIENTO } from "@/lib/diagnostico/consentimiento";
import { CONSENTIMIENTO_CUENTA } from "@/lib/gratis/cuenta";
import { CORREO_PRIVACIDAD } from "@/lib/sitio";

export const metadata: Metadata = {
  title: "Política de privacidad · Arquivaloris",
  // Quitar cuando el abogado apruebe el texto y deje de ser un borrador.
  robots: { index: false, follow: true },
};

export default function Privacidad() {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-3xl space-y-4 px-5 py-12 text-tinta">
        <h1 className="font-serif text-3xl">Política de privacidad del Diagnóstico y las herramientas gratuitas</h1>
        <p className="rounded border border-acento/40 bg-acento/10 p-3 text-sm">
          Borrador para revisión legal antes de publicar (Ley 21.719).
        </p>
        <p>
          <b>Qué guardamos.</b> Tus respuestas al cuestionario, sin datos personales, para calcular tu puntaje y medir el uso del
          diagnóstico. Si pides el informe, además tu nombre, correo, teléfono, cargo y el nombre de tu empresa.
        </p>
        <p>
          <b>Herramientas gratuitas.</b> Mientras las usas sin cuenta, tus respuestas y cifras quedan solo en tu navegador: las
          enviamos para calcular el resultado y no las guardamos. Si creas una cuenta, guardamos tu nombre, empresa, correo,
          teléfono y lo que respondiste. Si no confirmas tu correo, lo borramos después de 30 días.
        </p>
        <p>
          <b>Para qué.</b> Enviarte el informe y contactarte sobre los servicios de Arquivaloris relacionados con tu resultado. No
          vendemos ni cedemos tus datos.
        </p>
        <p>
          <b>Quién accede.</b> Solo el equipo de la consultora, con cuentas personales y registro de acceso. Los datos se guardan en
          servidores de Supabase con acceso restringido por políticas de seguridad.
        </p>
        <p>
          <b>Tus derechos.</b> Puedes pedir acceso, corrección o eliminación de tus datos escribiendo a {CORREO_PRIVACIDAD}.
        </p>
        <p className="text-sm text-tinta-suave">Texto que aceptas al pedir el informe (versión {CONSENTIMIENTO.version}): {CONSENTIMIENTO.texto}</p>
        <p className="text-sm text-tinta-suave">Texto que aceptas al crear una cuenta (versión {CONSENTIMIENTO_CUENTA.version}): {CONSENTIMIENTO_CUENTA.texto}</p>
      </main>
      <Pie />
    </>
  );
}
