# Plataforma Arquivaloris

Una sola plataforma con una ficha por empresa y tres módulos, según la propuesta *Tres apps para los métodos de Arquivaloris*:

| Módulo | Estado |
| --- | --- |
| **Diagnóstico en línea** (App 1) | Construido: cuestionario, puntaje, resultado, informe PDF, panel de prospectos |
| Tablero de Margen y Caja (App 2) | Pendiente. Usará `empresas` y `miembros_empresa` |
| Sala de inversionistas (App 3) | Pendiente |

Stack: Next.js 16 (App Router) en Vercel + Supabase (Postgres y Auth). Informe PDF con `@react-pdf/renderer`; correo con Resend.

## Probarlo en tu computador

```bash
npm install
npm run dev        # http://localhost:3000
```

Sin variables de Supabase corre en **modo demostración**: guarda todo en memoria y el panel (`/panel`) no pide ingreso.
El modo demostración nunca se activa en producción.

- `/` portada · `/diagnostico` cuestionario y resultado · `/privacidad` política (borrador)
- `/panel` prospectos y medición · `/panel/prospectos/:id` ficha · `/panel/ajustes` pesos y reglas

```bash
npm test           # puntaje + políticas de acceso (Postgres embebido)
npm run typecheck
```

## Dónde se cambia cada cosa

| Qué | Archivo |
| --- | --- |
| Preguntas, respuestas y textos de brechas | `src/lib/diagnostico/preguntas.ts` (subir `VERSION_PREGUNTAS` si cambian) |
| Fórmula, recomendaciones y "calificado" | `src/lib/diagnostico/puntaje.ts` |
| Pesos y umbrales | En el panel, `/panel/ajustes` (solo administradores) |
| Texto de consentimiento | `src/lib/diagnostico/consentimiento.ts` |
| Colores, isotipo y fondo | `src/lib/marca.ts` y `src/app/globals.css` (logo web: `src/components/Isotipo.tsx`; logo PDF: `src/lib/informe/MarcaPdf.tsx`; favicon: `src/app/icon.svg`) |
| Informe PDF | `src/lib/informe/pdf.tsx` |

**Borradores por validar:** las 8 preguntas de Caja, Riesgo y Evidencia (Fernando), las 7 de Dato, Flujo y Control (AXIS), la política de privacidad (abogado) y la regla de "calificado".

## Puntaje

1. Índice por pilar (1 a 5): promedio de sus preguntas.
2. Financiable y Operable (0 a 100): `(promedio de sus 3 índices − 1) ÷ 4 × 100`.
3. Brechas: preguntas con 1 o 2 puntos, de menor a mayor. La pantalla muestra 3; el PDF, todas.
4. Recomendación: Dato y Caja bajo 3 → Margen y Caja; Control bajo 3 → Ley 21.719 con DPOnet 360; si no, y el menor puntaje
   está bajo 60 → Valorización Defendible y Hoja de Ruta; si nada aplica → revisión del informe.
5. Calificado (aviso al equipo): ventas desde 2.400 UF y menor puntaje bajo 60.

Con todos los pesos en 1 es exactamente la fórmula de la propuesta. El puntaje se calcula siempre en el servidor y cada
diagnóstico guarda la configuración y la versión de preguntas con que se calculó.

## Seguridad (lecciones del informe de Vantra)

- RLS activo en todas las tablas; **la clave pública no tiene ningún permiso**. El sitio público escribe solo a través del
  servidor con la clave secreta, que nunca llega al navegador.
- Acceso por empresa desde el día uno: el equipo ve todo; un usuario cliente (Tablero, Sala) verá solo su empresa.
  Los contactos (datos personales) solo los ve el equipo.
- El informe solo se entrega a quien tiene el token del diagnóstico (se guarda su hash) y después del consentimiento.
- El ingreso al panel es por enlace al correo y **no crea cuentas**: solo entran personas invitadas y registradas en `equipo`.
- Las pruebas de `tests/rls.test.ts` verifican estas reglas contra la migración real.

## Puesta en marcha

1. **Supabase**: crear un proyecto (o usar el de AXIS) y ejecutar `supabase/migrations/*.sql` en el SQL Editor
   (o `supabase db push` con la CLI).
2. **Auth**: en Authentication → URL Configuration, poner `NEXT_PUBLIC_URL_SITIO` como Site URL y agregar
   `<sitio>/auth/confirmar` a Redirect URLs. Invitar a Guillermo y Fernando en Authentication → Users y ejecutar
   `supabase/equipo.sql` con sus correos.
3. **Resend**: crear cuenta, verificar el dominio de envío y copiar la API key.
4. **Vercel**: importar este repositorio y cargar las variables de `.env.example` (la clave secreta solo como variable de servidor).
5. Antes de abrirlo al público: revisar la política de privacidad, correr las pruebas y revisar los avisos de seguridad de
   Supabase (Advisors).
