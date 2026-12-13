import { Cabecera, Pie } from "@/components/Marca";
import { CONSENTIMIENTO } from "@/lib/diagnostico/consentimiento";

export default function Privacidad() {
  return (
    <>
      <Cabecera />
      <main className="mx-auto w-full max-w-3xl space-y-4 px-5 py-12 text-tinta">
        <h1 className="font-serif text-3xl">Política de privacidad del Diagnóstico</h1>
        <p className="rounded border border-acento/40 bg-acento/10 p-3 text-sm">
          Borrador para revisión legal antes de publicar (Ley 21.719).
        </p>
        <p>
          <b>Qué guardamos.</b> Tus respuestas al cuestionario, sin datos personales, para calcular tu puntaje y medir el uso del
          diagnóstico. Si pides el informe, además tu nombre, correo, teléfono, cargo y el nombre de tu empresa.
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
          <b>Tus derechos.</b> Puedes pedir acceso, corrección o eliminación de tus datos escribiendo a contacto@arquivaloris.cl.
        </p>
        <p className="text-sm text-tinta-suave">Texto que aceptas al pedir el informe (versión {CONSENTIMIENTO.version}): {CONSENTIMIENTO.texto}</p>
      </main>
      <Pie />
    </>
  );
}
