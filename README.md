# Plataforma Arquivaloris

Una sola plataforma con una ficha por empresa y tres módulos, según la propuesta *Tres apps para los métodos de Arquivaloris*:

| Módulo | Estado |
| --- | --- |
| **Diagnóstico en línea** (App 1) | Construido: cuestionario, puntaje, resultado, informe PDF, panel de prospectos |
| Tablero de Margen y Caja (App 2) | Pendiente. Usará `empresas` y `miembros_empresa` |
| **Sala de inversionistas** (App 3) | Construido: checklist de evidencia, documentos con versiones, semáforo, modelo financiero, inversionistas con acuerdo de confidencialidad, visor con marca de agua y registro de vistas, ronda y fee de éxito, preguntas y respuestas. Ver [Sala de inversionistas](#sala-de-inversionistas) |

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
| Colores de marca | `src/lib/marca.ts` y `src/app/globals.css` |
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

## Sala de inversionistas

Rutas: `/sala` (salas e invitaciones), `/sala/ingresar`, `/sala/:id` (resumen y semáforo), `/checklist`, `/documentos`,
`/modelo`, `/preguntas`, `/ronda`, `/registro`, `/ver/:versionId` (visor) y `/inversionista` (portal del inversionista).
No tiene modo demostración: necesita Supabase (Auth, base de datos y almacenamiento).

**Quién ve qué**

| | Equipo | Dueño (cliente) | Editor | Lector | Inversionista |
| --- | --- | --- | --- | --- | --- |
| Crear salas, abrir y cerrar, publicar documentos, aprobar ítems | Sí | No | No | No | No |
| Subir documentos y versiones, avanzar el checklist | Sí | Sí | Sí | No | No |
| Documentos, checklist, modelo, preguntas | Todo | Todo | Todo | Todo | Solo lo publicado, versión vigente, de sus carpetas, con marca de agua |
| Ronda, montos, fee y registro de accesos | Sí | Solo lectura | No | No | No |

Un inversionista ve algo solo si su acceso está activo, la sala está **abierta** y aceptó la **versión vigente** del
acuerdo de confidencialidad. Cerrar la sala, pausar su acceso o cambiar la versión del acuerdo le corta el acceso al tiempo.

**Seguridad**

- Todo pasa por políticas de acceso (`supabase/migrations/20261214120000_sala_inversionistas.sql`); las pantallas solo
  deciden qué mostrar. Los inversionistas no leen las tablas de la sala ni de la ronda: reciben lo suyo por funciones.
- Los archivos están en el bucket privado `sala`, **sin políticas**: ni la clave pública ni la sesión de un usuario
  pueden leerlos, listarlos ni subirlos. Las subidas usan una URL firmada de un solo uso que entrega el servidor tras
  verificar el permiso; las descargas pasan por `/api/sala/archivo/:id`, que pide la versión con la sesión del usuario
  (si las políticas no la devuelven, no existe), registra la vista y estampa la marca de agua.
- Cada vista y descarga queda en `sala_vistas` (con duración medida por latidos del visor); los cambios de la ronda,
  documentos, checklist y acuerdo quedan en `sala_registro`, que nadie puede editar ni borrar desde la app.
- Solo la consultora aprueba ítems, publica documentos, escribe en su carpeta y registra inversionistas (reglas en
  disparadores además de las políticas).
- `tests/sala-rls.test.ts` prueba estas reglas contra la migración real.

**Pendiente antes de abrirla a inversionistas reales**

1. Un abogado debe revisar el acuerdo de confidencialidad (`src/lib/sala/nda.ts`, subir `VERSION_NDA` si cambia).
2. Fernando debe validar el checklist (`src/lib/sala/plantilla.ts`).
3. Revisión de seguridad independiente, como pide la propuesta.
4. Configurar Resend: las invitaciones con enlace propio lo necesitan. Sin Resend, a una persona nueva le llega la
   invitación estándar de Supabase; para que funcione, cambia la plantilla *Invite user* en Authentication → Emails a
   `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite`.
5. En Authentication → URL Configuration, agregar `<sitio>/auth/confirmar**` a Redirect URLs (el ingreso lleva `?next=`).

**Modelo financiero.** El Excel debe tener una hoja `Resumen` con columnas indicador, valor y unidad. La columna de cifras
reales se llenará cuando exista el Tablero de Margen y Caja (`src/lib/sala/tablero.ts`).

**Probar en local**

```bash
npx supabase start            # requiere Docker
npx supabase db reset         # aplica las migraciones
# copiar API URL, Publishable key y Secret key en .env.local
npm run dev
```
