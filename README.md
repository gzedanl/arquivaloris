# Plataforma Arquivaloris

Una sola plataforma con una ficha por empresa y tres módulos, según la propuesta *Tres apps para los métodos de Arquivaloris*:

| Módulo | Estado |
| --- | --- |
| **Diagnóstico en línea** (App 1) | Construido: cuestionario, puntaje, resultado, informe PDF, panel de prospectos |
| **Tablero de Margen y Caja** (App 2) | Construido: cargas con mapeo, margen y costo de servir, cartera, caja 13 semanas, línea base, informe PDF, alertas |
| **Sala de inversionistas** (App 3) | Construido: checklist de evidencia, documentos con versiones, semáforo, modelo financiero, inversionistas con acuerdo de confidencialidad, visor con marca de agua y registro de vistas, ronda y fee de éxito, preguntas y respuestas. Ver [Sala de inversionistas](#sala-de-inversionistas) |
| **ERP de la consultora** | Construido: pipeline comercial, tareas, agenda, propuestas con aceptación en línea, encargos con horas y cobranza con fee de éxito. Ver [ERP](#erp-de-la-consultora) |

Stack: Next.js 16 (App Router) en Vercel + Supabase (Postgres y Auth). Informe PDF con `@react-pdf/renderer`; correo con Resend.

## Probarlo en tu computador

```bash
npm install
npm run dev        # http://localhost:3000
```

Sin variables de Supabase corre en **modo demostración**: guarda todo en memoria y el panel (`/panel`) no pide ingreso.
El modo demostración nunca se activa en producción.

- `/` landing corporativa (HTML estático en `public/landing/`; en `diagnostico-arquivaloris.vercel.app` la raíz muestra la portada del Diagnóstico) · `/diagnostico/inicio` portada del Diagnóstico · `/diagnostico` cuestionario y resultado · `/privacidad` política (borrador)
- Para publicar una versión nueva de la landing: reemplazar `public/landing/index.html` y sus imágenes en `public/landing/img/`. El ruteo de `/` por dominio está en `next.config.ts`.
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

## Tablero de Margen y Caja (App 2)

Rutas: `/tablero` (lista), `/tablero/:empresa` con Resumen, Margen, Cartera, Caja 13 semanas, Línea base y metas, Datos y
Supuestos; `/tablero/admin` (equipo: activar tableros, dar acceso a clientes, crear un tablero de ejemplo).
En modo demostración aparece ya cargada la "Distribuidora Ejemplo SpA" (datos ficticios, `src/lib/tablero/ejemplo.ts`).

| Qué | Archivo |
| --- | --- |
| Margen y costo de servir | `src/lib/tablero/calculos/margen.ts` |
| Cartera, días de calle y orden de cobranza | `src/lib/tablero/calculos/cartera.ts` |
| Caja a 13 semanas y escenarios | `src/lib/tablero/calculos/caja.ts` |
| Conciliación con el SII | `src/lib/tablero/calculos/conciliacion.ts` |
| Indicadores del programa y línea base | `src/lib/tablero/calculos/analisis.ts` |
| Alertas | `src/lib/tablero/calculos/alertas.ts` y `src/app/api/tablero/alertas/route.ts` |
| Columnas reconocidas en las planillas | `src/lib/tablero/importar/mapeo.ts` |
| Supuestos por defecto | `src/lib/tablero/supuestos.ts` |
| Informe mensual PDF | `src/lib/tablero/informe.tsx` |
| Tablas y políticas de acceso | `supabase/migrations/20261214000000_tablero_margen_caja.sql` (todo con prefijo `tmc_`) |

- **Datos:** ventas del ERP (detalle), cuentas por cobrar y por pagar, cartola y Registro de Compras y Ventas del SII, en
  CSV o Excel. El navegador lee el archivo, el usuario confirma el mapeo de columnas (se recuerda para la próxima vez) y
  el servidor valida y guarda por partes; `tmc_confirmar_carga` reemplaza el mismo tipo y período en una transacción.
- **SII sin claves:** el cliente descarga el registro desde sii.cl y lo sube. No se guarda ninguna credencial
  (decidido el 14-12-2026; la conexión automática queda para cuando se defina la custodia).
- **Accesos:** el equipo ve todo; un cliente ve solo su empresa, si tiene acceso al servicio Tablero (ver [Servicios](#servicios-de-los-clientes)). Dueño y editor cargan datos, cambian supuestos y
  registran compromisos; lector solo mira. La línea base y las metas las fija solo el equipo.
- **Alertas:** Vercel Cron llama `/api/tablero/alertas` los lunes 8:00 (Chile) con `CRON_SECRET`; avisa una sola vez
  cada cliente que pasa el umbral de atraso y cada semana con caja negativa.
- Pruebas: `tests/tablero-calculos.test.ts` y `tests/tablero-rls.test.ts`.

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
- El equipo entra al panel y al ERP con correo y clave, o con un enlace o código al correo. Ninguno **crea cuentas**: solo entran
  personas invitadas y registradas en `equipo`. Cada uno crea o cambia su clave en `/erp/equipo`. Quien no puede entrar pide a un
  administrador un enlace de un solo uso (mismo lugar), que abre `/panel/clave` y no depende del correo.
  Un administrador invita, cambia el rol y quita el acceso desde `/erp/equipo` (quitar el acceso no borra la fila, así se
  conservan sus horas y su historial). Nadie puede cambiarse su propio rol y siempre queda al menos un administrador activo.
- Las pruebas de `tests/rls.test.ts` verifican estas reglas contra la migración real.

## Puesta en marcha

1. **Supabase**: crear un proyecto (o usar el de AXIS) y ejecutar `supabase/migrations/*.sql` en el SQL Editor
   (o `supabase db push` con la CLI).
2. **Auth**: en Authentication → URL Configuration, poner `NEXT_PUBLIC_URL_SITIO` como Site URL y agregar
   `<sitio>/**` a Redirect URLs (cubre `/auth/confirmar?next=…` y `/tablero/auth/confirmar`). En producción el sitio es
   `https://www.arquivaloris.com`; si cambia, actualizar también `HOST_SITIO` en `src/lib/sitio.ts`. El primer administrador se crea a mano: invitarlo en Authentication → Users y
   ejecutar `supabase/equipo.sql` con su correo. Al resto del equipo lo invita ese administrador desde `/erp/equipo`.
3. **Resend**: crear cuenta, verificar el dominio de envío y copiar la API key.
4. **Vercel**: importar este repositorio y cargar las variables de `.env.example` (la clave secreta solo como variable de servidor).
5. Antes de abrirlo al público: revisar la política de privacidad, correr las pruebas y revisar los avisos de seguridad de
   Supabase (Advisors).

## Sala de inversionistas

Rutas: `/sala` (salas e invitaciones), `/sala/ingresar`, `/sala/:id` (resumen y semáforo), `/checklist`, `/documentos`,
`/modelo`, `/preguntas`, `/ronda`, `/registro`, `/ver/:versionId` (visor) y `/inversionista` (portal del inversionista).
No tiene modo demostración: necesita Supabase (Auth, base de datos y almacenamiento).

**Tipos de sala**

Al crear la sala se elige el tipo, que define la plantilla y no se cambia después:

- **Empresa en marcha**: el checklist pide historia financiera y tributaria (estados financieros, F22, F29, cartera) y
  el informe de la consultora es el Informe de Valorización Defendible.
- **Startup (pre-semilla o semilla)**: para empresas recién creadas o con MVP y sin ventas. El checklist pide runway,
  uso de fondos por hitos, cap table, pacto con vesting, propiedad intelectual, validación del problema y métricas del
  MVP; el informe es una "Tesis de inversión y valorización" (métodos de etapa temprana).

En ambos tipos la ronda puede registrar el instrumento (acciones, nota convertible o SAFE), la valorización pre-money o
el tope de valorización, el descuento y el ticket mínimo. El inversionista los ve después de aceptar el acuerdo, por la
función `sala_terminos` (sin meta ni fee). El fee de éxito parte en 8%, se cambia en cada sala y admite un mínimo opcional, que se cobra solo si la ronda
cierra algo. Las plantillas están en `src/lib/sala/plantilla.ts` y son borradores para que Fernando las valide.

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
- Solo la consultora elimina una sala (botón "Eliminar sala" al final del resumen de la sala), escribiendo su nombre
  exacto. La función `sala_eliminar` (`supabase/migrations/20261220000000_sala_eliminar.sql`) vuelve a comprobarlo,
  borra la sala con carpetas, documentos, checklist, inversionistas, preguntas, vistas y registro, y devuelve las rutas
  de los archivos, que el servidor borra del bucket. La empresa y sus encargos del ERP se mantienen.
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

## Servicios de los clientes

Qué tiene activado cada cliente y quién entra a cada cosa. Rutas: `/erp/servicios` (tabla de clientes y servicios), el cuadro
**Servicios** de cada ficha (`/erp/empresas/:id`), `/erp/servicios/mapa` (cuestionario del Mapa de dependencias),
`/erp/servicios/solvencia` (modelo del Índice de solvencia), `/erp/servicios/capital` (cuestionario del Índice de negociabilidad) y, para el cliente, `/cliente` (portada con sus servicios),
`/cliente/ingresar`, `/cliente/mapa/:empresa`, `/cliente/solvencia/:empresa`, `/cliente/capital/:empresa` y
`/cliente/capital/:empresa/indice`.

| Qué | Archivo |
| --- | --- |
| Catálogo de servicios | `src/lib/servicios/catalogo.ts` y la tabla `srv_catalogo` (una prueba exige que coincidan) |
| Clasificación del mapa | `src/lib/mapa/motor.ts` (solo la mecánica) |
| Preguntas, reglas y textos del mapa | En la base, se publican en `/erp/servicios/mapa`. No van en el repositorio, que es público |
| Cálculo del Índice de solvencia | `src/lib/solvencia/motor.ts` (solo la mecánica) |
| Pesos, tramos, alertas y textos del índice | En la base, se publican en `/erp/servicios/solvencia`. Tampoco van en el repositorio |
| Simulador de crédito y de participación | `src/lib/capital/simulador.ts` (fórmulas estándar; calcula en el navegador y no guarda nada) |
| Cálculo del Índice de negociabilidad | `src/lib/negociabilidad/motor.ts` (solo la mecánica) |
| Preguntas, puntajes, pesos y textos de ese índice | En la base, se publican en `/erp/servicios/capital`. Tampoco van en el repositorio |
| Tablas y políticas de acceso | `supabase/migrations/20261223000000_servicios_clientes.sql`, `20261225000000_solvencia_capital.sql` y `20261226000000_negociabilidad.sql` |

- **Acceso por servicio.** Quien entra al Tablero ya no ve la Sala por eso: cada persona tiene un rol por servicio
  (`srv_accesos`). Pausar o terminar un servicio corta el acceso de los clientes y conserva los datos; el equipo sigue viendo todo.
  La migración copia los accesos que ya existían, así nadie pierde el suyo.
- **Solicitudes.** Si el cliente pide un servicio desde su portada, queda en su ficha y crea una tarea para hoy a nombre del
  responsable. Activar el servicio la da por atendida.
- **Aplicaciones gratuitas.** El Mapa de dependencias, el Índice de solvencia y Negociación de capital no llevan cuota (`gratis` en el
  catálogo). Cada resultado
  recomienda un servicio pagado y dice por qué; las reglas están en `src/lib/servicios/recomendaciones.ts`. Si la empresa ya lo tiene, se
  recomienda el siguiente. Pedirlo crea la misma solicitud que la portada.
- **Prospectos sin cuenta.** En `/herramientas` cualquiera prueba las tres aplicaciones y ve un resultado resumido
  (`src/lib/gratis/resumen.ts`): nivel y punto más débil. Con nombre, empresa, correo y teléfono recibe un enlace (`/cliente/activar`) para
  confirmar su correo y crear su clave. Recién al confirmar, `srv_activar_registro` crea la empresa en el ERP (origen `herramientas`), activa
  solo las tres gratuitas, guarda lo respondido y deja una tarea para llamar. Si el correo ya es de un contacto cuya empresa tiene
  personas o datos, no se le abren: queda como empresa aparte y la tarea lo advierte. Los registros sin confirmar se borran a los 30 días.
- **Abrir `/herramientas` al público.** Está cerrado (404, y la sección de la landing oculta) hasta tener `RESEND_API_KEY`,
  `CORREO_REMITENTE` con un dominio verificado en Resend y `HERRAMIENTAS_ABIERTAS=si` en Vercel, y volver a desplegar. Hay un tope de 4 correos por
  hora a una dirección y 100 en total (`srv_puede_enviar`). Sus páginas muestran las preguntas a cualquiera; las reglas y los pesos no salen del servidor.
- **Cuotas.** La cuota mensual es informativa y solo la ve el equipo: no crea cobros en Cobranza.
- **Versiones del cuestionario.** Cada archivo publicado es una versión nueva y cada mapa conserva la suya. El formato es el de
  `src/lib/mapa/ejemplo.ts`, que es ficticio.
- **Al publicar:** ejecutar la migración antes de desplegar el código (el Tablero y la Sala usan sus funciones), y después subir el
  cuestionario en `/erp/servicios/mapa`. En el ingreso de Supabase, `<sitio>/auth/confirmar**` debe estar en Redirect URLs.
- **Índice de solvencia.** Se guardan solo las cifras de cada balance (uno por fecha) y la versión del modelo; el puntaje se
  calcula al mostrarlo. Una alerta activa limita el nivel aunque el puntaje sea alto. El modelo de `src/lib/solvencia/ejemplo.ts`
  es ficticio: al publicar hay que subir el real en `/erp/servicios/solvencia`.
- **Índice de negociabilidad.** Es parte del servicio Negociación de capital. "No sé" no baja el puntaje, baja la confianza. La
  solidez financiera se escribe a mano. Con `solvencia.desdeBalance` en el modelo, además se ofrece el puntaje del último balance
  del Índice de solvencia a quien tenga acceso a ese servicio. El modelo de `src/lib/negociabilidad/ejemplo.ts` es ficticio: el real se sube en `/erp/servicios/capital`.
  Mientras no haya uno publicado, el cliente ve solo el simulador.
- Pruebas: `tests/servicios-rls.test.ts`, `tests/mapa-motor.test.ts`, `tests/solvencia-motor.test.ts`,
  `tests/cuentas-gratis.test.ts`, `tests/capital-simulador.test.ts` y `tests/negociabilidad-motor.test.ts`.

## ERP de la consultora

Operación interna de Arquivaloris, adaptada del ERP de AXIS (Vantra) con solo lo que usa una consultora. Vive en `/erp`,
con el mismo ingreso del equipo que el panel, y trabaja sobre la misma ficha de empresa que el Diagnóstico, el Tablero y la Sala.

| Fase | Contenido | Estado |
| --- | --- | --- |
| 1. CRM | Pipeline por etapa con valor estimado y ponderado, empresas creadas a mano, responsable, contactos, historial de interacciones, tareas y agenda | Construida |
| 2. Propuestas | Plantillas por servicio, cotizador (costo, piso y techo por valor), pago único, mensualidad y fee de éxito, enlace con aceptación en línea y PDF | Construida |
| 3. Encargos y cobranza | Encargo desde la propuesta aceptada con sus cobros agendados, hitos, horas por consultor, cobranza con folio del SII y fee de éxito desde la ronda de la Sala | Construida |
| 4. Mesa de trabajo | Por encargo: resumen, requerimientos de información con enlace al documento (6 estados, código por categoría, carga desde planilla), hoja de ruta de 7 etapas con condiciones de avance e historial de cambios. Ver [Mesa de trabajo](#mesa-de-trabajo) | Fase 1 construida |

Rutas: `/erp` (pipeline; `?ver=mias` solo las propias), `/erp/empresas/nueva`, `/erp/empresas/:id` (ficha), `/erp/tareas`, `/erp/agenda`,
`/erp/propuestas`, `/erp/propuestas/:id`, `/erp/encargos`, `/erp/encargos/:id`, `/erp/cobranza`, `/erp/liquidaciones`, `/erp/supuestos`, `/erp/reparto`, `/erp/calculadora`, `/erp/herramientas`, `/erp/ajustes` (parámetros del cotizador) y,
para el cliente, `/propuesta/:id?t=…`.

| Qué | Archivo |
| --- | --- |
| Probabilidad por etapa, plazos de tareas y hora de Chile | `src/lib/erp/pipeline.ts` |
| Servicios que se pueden marcar como interés | `src/lib/erp/tipos.ts` (`SERVICIOS`) |
| Cotizador, totales y plantillas por servicio | `src/lib/erp/propuestas.ts` |
| PDF de la propuesta | `src/lib/erp/pdf.tsx` |
| Plan de cobros, vencidos, resumen y fee de éxito | `src/lib/erp/cobranza.ts` |
| Tablas y políticas de acceso | `supabase/migrations/20261215000000_erp_crm.sql` y `20261216000000_erp_propuestas.sql` (prefijo `erp_`) |

- **Accesos:** todo el ERP es solo para el equipo. Los clientes con acceso a su Tablero o Sala no ven tareas, citas, contactos
  ni datos comerciales, y no pueden cambiarlos.
- Las etapas son las mismas de `empresas.estado_comercial`: mover una empresa en el ERP la mueve también en el panel de prospectos.
- Al registrar el resultado de una reunión, queda también en el historial de la empresa.
- **Propuestas:** se arman desde la plantilla del servicio; el cotizador es solo referencia interna. Al enviarla se genera un
  enlace con token (se guarda solo su hash, igual que el informe del diagnóstico) válido por los días de `/erp/ajustes`; se
  muestra una sola vez y, si se pierde, se genera otro que invalida el anterior. Una propuesta enviada no se edita: se vuelve a
  borrador (el enlace deja de servir) o se duplica. Al aceptarla en línea, el cliente deja nombre, RUT y cargo, la empresa pasa a
  "Cliente" y el equipo recibe un correo.
- **Encargos y cobranza:** al abrir el encargo de una propuesta aceptada se agendan sus cobros (pagos únicos al inicio y una
  cuota por mes de cada mensualidad), los pagos únicos quedan como hitos y las horas del cotizador como presupuesto. Cada
  integrante registra sus horas (solo puede borrar las suyas). La factura se emite en el SII y aquí se anota el folio; un cobro
  facturado no cambia de monto (se anula y se crea otro). El fee de éxito se calcula sobre lo cerrado (etapa "cierre") en la
  ronda de la sala vinculada, en la moneda de la sala, descontando lo ya agendado.
- Pruebas: `tests/erp-pipeline.test.ts`, `tests/erp-propuestas.test.ts`, `tests/erp-cobranza.test.ts` y `tests/erp-rls.test.ts`.

### App instalable

El ERP se instala en el celular o el computador desde el navegador (PWA), con el isotipo y a pantalla completa.

- **Solo desde `www.arquivaloris.com`**: la app queda ligada al dominio donde se instala, así que el manifiesto
  (`/erp.webmanifest`) responde 404 en los demás. El dominio está en `src/lib/sitio.ts`.
- **Sin internet** muestra un aviso (`public/sin-conexion.html`). El service worker (`public/erp-sw.js`) guarda solo esa página:
  nunca guardar ahí respuestas del ERP, porque son datos financieros y de clientes.
- **Ingreso en iPhone:** el enlace del correo se abre en Safari, que no comparte la sesión con la app. Por eso el ingreso
  acepta también el código del correo. Para que llegue, la plantilla **Magic Link** de Supabase (Authentication → Emails)
  debe incluir `{{ .Token }}` además del enlace.
- Nombre, color y textos: `src/lib/app.ts` y `src/app/erp.webmanifest/route.ts`. Íconos: `public/app/`. Pruebas: `tests/app-instalable.test.ts`.

### Celular y tablet

Las pantallas se revisan en 360, 768 y 1024 px de ancho. Reglas para las que se agreguen (estilos en `src/app/globals.css`):

- Lista en tabla: clase `tarjetas` en la tabla y `data-t="Título"` en cada celda. En el celular cada fila pasa a ser una tarjeta; la celda sin `data-t` es su encabezado.
- Tabla de cifras con muchas columnas: clase `columna-fija` dentro de un cuadro con `overflow-x-auto`. Se desliza de lado con la primera columna fija.
- Cabecera de un área privada: `src/components/Navegacion.tsx`, que en el celular guarda los enlaces en el botón Menú.

### Calculadora de precios

`/erp/calculadora` dice cuánto cobra AXIS por desarrollar cada producto (UF por hora + IVA, horas estimadas, otros cobros
únicos y cobro mensual) y a cuánto venderlo para tener el margen buscado: precio = costo / (1 − margen).

- Se puede sumar trabajo propio (horas por el costo por hora de `/erp/ajustes`), probar un precio y ver qué margen deja, y
  comparar escenarios de 30 a 70%.
- **Como SaaS:** reparte el desarrollo entre los clientes esperados; una parte se cobra en la activación y el resto se
  recupera en la mensualidad durante el plazo, sumada al cobro mensual de AXIS, todo con el margen buscado. Muestra también
  la mensualidad una vez recuperado el desarrollo y lo que queda con todos los clientes.
- Por defecto el IVA de AXIS es crédito fiscal (el costo es el neto); en Ajustes se puede marcar que no se recupera.
- **Las tarifas viven en la base, no en el repo** (este repositorio es público): se guardan en `erp_config.config.calculadora`,
  junto a los parámetros del cotizador, así que no hace falta migración. Las ven todos los del equipo y solo un administrador
  las cambia. En modo demostración aparecen dos productos ficticios.
- Cálculos: `src/lib/erp/calculadora.ts`. Pruebas: `tests/erp-calculadora.test.ts`.

### Liquidaciones

En cada encargo, un administrador define el **equipo** (uno o dos consultores y quién trajo al cliente), los **ítems de
cobro** y registra los **pagos**. `/erp/liquidaciones` suma lo cobrado, lo que falta pagarle a cada persona, lo pagado y el
fondo de la empresa.

- Reparto por defecto de cada ítem: 70% consultores, 10% quien trajo al cliente, 20% empresa. Comisión de éxito: 8%,
  repartida 70% consultores y 30% empresa. La división entre dos consultores se elige en cada ítem.
- Se reparte el neto sin IVA efectivamente pagado, en pesos enteros; la empresa absorbe el redondeo. Sin nadie que haya
  traído al cliente, ese 10% queda en la empresa. Los gastos del proyecto salen de la parte de la empresa.
- Lo pagado por los ítems marcados "se descuenta" se rebaja de la comisión de éxito, una sola vez.
- Al abrir un encargo desde una propuesta, cada línea crea su ítem y sus cobros quedan ligados a él. Esos cobros se pagan
  registrando el pago en el encargo, no con "Marcar pagado". Un pago no agendado crea su cobro, ya pagado, en Cobranza.
- Cada pago guarda una foto del reparto: cambiar el equipo o el ítem después no altera lo ya liquidado.
- Tablas `erp_acuerdos`, `erp_items`, `erp_pagos` y `erp_liquidaciones` (`supabase/migrations/20261222000000_erp_liquidaciones.sql`).
  Pagos y liquidaciones solo se escriben con las funciones `erp_registrar_pago`, `erp_eliminar_pago`, `erp_pagar_liquidacion`
  y `erp_deshacer_liquidacion`, que exigen un administrador.
- Las personas son los participantes de `/erp/reparto`. Los valores de los ítems frecuentes se cargan en
  `/erp/liquidaciones` y viven en la base, porque el repositorio es público.
- `/erp/reparto` es una proyección con el modelo de la mesa comercial y puede dar otro resultado.
- Cálculos: `src/lib/erp/liquidaciones.ts`. Pruebas: `tests/erp-liquidaciones.test.ts` y `tests/erp-rls.test.ts`.

### Supuestos

`/erp/supuestos` guarda escenarios por proyecto con ingresos, gastos y repartos proyectados, mes a mes. Solo para
administradores. No crea ni cambia cobros, pagos ni liquidaciones.

- El proyecto es un encargo (el escenario parte con su equipo y sus ítems abiertos) o solo un nombre, y se puede ligar al
  encargo después. "Duplicar" sirve para probar variantes; la lista las compara.
- Usa las reglas de [Liquidaciones](#liquidaciones), incluido el descuento de la comisión de éxito. Las cuotas se proyectan
  una por mes.
- Los gastos salen de la parte de la empresa, como en los pagos reales. Un gasto pagado "entre todos" se descuenta antes de
  repartir, para comparar; si aún no hay cobros que lo cubran, se recupera con los siguientes.
- Montos sin IVA, en pesos con la UF del día, salvo que el escenario fije otro valor.
- La UF del día sale de indicadores.cl y, si no responde, de mindicador.cl (`src/lib/erp/uf.ts`). La usan también los pagos
  de cada encargo (con la fecha del pago), Reparto y Calculadora.
- Tabla `erp_supuestos` (`supabase/migrations/20261224000000_erp_supuestos.sql`). Cálculos: `src/lib/erp/supuestos.ts`.
  Pruebas: `tests/erp-supuestos.test.ts` y `tests/erp-rls.test.ts`.

### Reparto de ingresos

`/erp/reparto` dice cuánto le toca a cada socio, a la empresa y a terceros de lo que entra por cada encargo, con las reglas
de la mesa comercial fundacional.

- **Ingresos:** toma los cobros de Cobranza. *Cobrado* suma solo los pagados; *proyectado*, todos los agendados que no
  están anulados. Montos netos de IVA, separados por moneda.
- **Por encargo** se define quién trajo la venta y quién ejecuta (en %), terceros que se llevan un % de la base antes del
  modelo (inversionistas, referidos), el costo externo (proveedores) y si todo queda como basal de la empresa.
- **Reglas:** el costo externo se descuenta de los primeros cobros y, si los supera, no se reparte hasta recuperar el
  déficit. La base se reparte en venta / basal / reinversión / ejecución según el modelo (A, B, C o personalizado). La
  comisión de venta se paga en cada cuota de un pago único y solo en la primera mensualidad; en las siguientes se libera
  según la política elegida. El fee de éxito puede pagar comisión o no. Basal y reinversión quedan en la empresa; la
  propiedad de cada participante solo se usa como referencia de a quién corresponde lo retenido.
- **Los nombres y porcentajes viven en la base, no en el repo** (este repositorio es público): se guardan en
  `erp_config.config.reparto`, así que no hace falta migración. Los ven todos los del equipo y solo un administrador los
  cambia. En modo demostración aparecen participantes ficticios.
- **¿Alcanza para un sueldo?** Para los próximos 12 meses compara el basal de cada mes (por vencimiento del cobro, en
  pesos con el valor de la UF) con los gastos fijos sin socios. Lo que sobra es el sueldo bruto máximo por socio; el
  líquido descuenta la retención de la boleta de honorarios (editable, 16% por defecto, la tasa de 2027). Con un sueldo
  buscado, dice cuántos meses alcanza y cuánto hay que repartir al mes para pagarlo. Muestra también lo variable de cada
  socio (venta + ejecución) en bruto y líquido.
- Cálculos: `src/lib/erp/reparto.ts`. Pruebas: `tests/erp-reparto.test.ts`.

### Herramientas HTML

`/erp/herramientas` guarda páginas HTML autónomas del equipo (por ejemplo, un modelo de negocio con simuladores) y
las muestra dentro del ERP. Antes cada una guardaba sus datos en el `localStorage` de un solo navegador; aquí esos datos
quedan en la base y los ven y editan todos los del equipo.

- **Sin tocar el archivo:** el ERP muestra el HTML en un marco aislado (`sandbox` sin `allow-same-origin`, así no puede leer
  la sesión ni las cookies) y le pone al principio un reemplazo de `localStorage` que lee el estado guardado y envía cada
  cambio al ERP por `postMessage` (`src/lib/erp/herramientas.ts`, `src/app/erp/herramientas/[id]/Visor.tsx`).
- **El HTML vive en la base, no en el repo**, porque este repositorio es público. Se sube desde `/erp/herramientas`
  (hasta 950 KB) y se reemplaza por una versión nueva sin perder los datos si la herramienta usa la misma clave.
- **Dos personas a la vez:** cada guardado lleva la versión que tenía el navegador; si otra persona guardó antes, no se pisa
  y la pantalla ofrece ver su versión o guardar la propia encima. Cada 20 segundos avisa si hay una versión más nueva.
- **Historial:** cada guardado queda en `erp_herramientas_versiones` (últimas 300) y se puede restaurar como versión nueva.
- Tablas y políticas: `supabase/migrations/20261220000000_erp_herramientas.sql`. Pruebas: `tests/erp-herramientas.test.ts`.

### Mesa de trabajo

Centro de operaciones de un mandato, en `/erp/encargos/:id/mesa`. Se inicia con la plantilla genérica de levantamiento de
capital (`PLANTILLA_LEVANTAMIENTO` en `src/lib/erp/mesa.ts`): 7 etapas, de Formalización a Cierre, cada una con sus condiciones.

| Qué | Archivo |
| --- | --- |
| Plantilla, categorías y prefijos, estados, avance por resultados, lectura de planilla | `src/lib/erp/mesa.ts` |
| Lectura y escritura | `src/lib/erp/datos/mesa.ts` |
| Pantallas y acciones | `src/app/erp/encargos/[id]/mesa/` |
| Tablas, reglas e historial | `supabase/migrations/20261227000000_erp_mesa.sql` (prefijo `mesa_`) |

- **Etapas:** no avanzan por plazo. Solo un administrador cierra (o reabre) una etapa, y la base lo rechaza si queda una
  condición pendiente. Quién marcó cada condición y quién cerró la etapa lo pone la base.
- **Requerimientos:** código por categoría (FIN-001, TRI-002…), que no se repite en el encargo. Para pasar a validado necesita
  enlace y analista. Solo se guarda el enlace (https, en Drive, OneDrive, SharePoint o Dropbox), nunca el archivo. No se
  borran: se archivan (solo un administrador puede borrar).
- **Historial:** `mesa_cambios` lo escribe un disparador con cada alta, cambio de campo y baja; nadie puede editarlo.
- **Datos de clientes:** este repositorio es público. La plantilla es genérica; nada de un cliente va en el código.
- Pruebas: `tests/erp-mesa.test.ts` y `tests/erp-mesa-rls.test.ts`.

### Espacio del cliente

Un lugar por empresa donde el cliente ve cómo va su encargo, en `/cliente/espacio/:empresa` (botón **Mi espacio de trabajo** en su
portada). El equipo decide qué se muestra en `/erp/empresas/:id/espacio` (enlace **Espacio del cliente** en la ficha), con un botón
**Ver como cliente** para la vista previa. Nada se le muestra al cliente hasta que el equipo lo marca.

| Qué | Archivo |
| --- | --- |
| Los seis ejes, sus pares y promedios | `src/lib/espacio/ejes.ts` |
| Lectura y escritura | `src/lib/espacio/` (`supabase.ts` y `memoria.ts` para el modo demostración) |
| Pantalla del cliente | `src/app/cliente/espacio/[empresaId]/` |
| Pantalla del equipo | `src/app/erp/empresas/[id]/espacio/` |
| Tablas, permisos y funciones | `supabase/migrations/20261231000000_espacio_cliente.sql` (prefijo `ws_`) |

- **Qué ve el cliente:** los encargos vigentes con su hoja de ruta (nombre y estado de cada etapa de la Mesa), los requerimientos
  marcados como visibles, los ejes publicados con su hallazgo y los acuerdos visibles. No ve cobros, horas, condiciones de avance,
  observaciones ni enlaces. No lee las tablas: `ws_mi_espacio` le arma su espacio y rechaza otra empresa.
- **Entregar documentos:** dueño o editor pega el enlace (Drive, OneDrive, SharePoint o Dropbox) de un requerimiento que espera
  algo del cliente. `ws_entregar` lo pasa a Recibido, deja el cambio en el historial de la Mesa y una tarea para hoy a quien lo
  analiza (o al responsable del encargo). Un lector solo mira.
- **Quién entra:** cualquier persona de la empresa (`miembros_empresa`), es decir, a quien el equipo ya le dio acceso a algún servicio.
- **Al publicar:** ejecutar la migración antes de desplegar el código.
- Pruebas: `tests/espacio-ejes.test.ts` y `tests/espacio-rls.test.ts`.

## Páginas privadas (modelo financiero de Kuponika)

`/financiero-kuponika` muestra el modelo financiero v0.2 de Kuponika (Excel de Fernando) como página interactiva: cuatro
escenarios, supuestos editables y proyección, caja, propiedad, valor y comparación, recalculados en el navegador con las
mismas fórmulas del Excel (cada celda da igual que el archivo en los cuatro escenarios).

- **Quién entra:** el equipo activo y los correos invitados (`paginas_invitados`). Cualquiera del equipo invita desde el botón
  *Invitados* de la página: la persona queda con cuenta y acceso, y el equipo recibe un enlace personal de un solo uso para
  pasárselo (no se envía correo). Después, la persona entra en la misma dirección con un enlace o código a su correo.
  Quitar el acceso corta la entrada al tiempo. Cada apertura queda en `paginas_vistas`.
- **Privacidad:** el repositorio es público, así que la página se guarda cifrada en
  `src/lib/privadas/financiero-kuponika.cifrado.ts` (AES-256-GCM). La clave está solo en Vercel (`PAGINAS_PRIVADAS_CLAVE`,
  sensible). `/financiero-kuponika/modelo` descifra y entrega el HTML solo con sesión y acceso, sin caché y con `noindex`.
- **Versión nueva del modelo:** el generador (lee el Excel, traduce las fórmulas y cifra) no está en este repositorio porque
  trabaja con el archivo de Fernando; está en la carpeta del proyecto. Con un Excel nuevo se genera otro
  `financiero-kuponika.cifrado.ts`; si se cambia la clave, actualizar `PAGINAS_PRIVADAS_CLAVE` en Vercel en el mismo despliegue.
- La dirección con la errata `/finaciero-kuponika` redirige aquí.

## Buscadores y asistentes de IA (SEO y GEO)

| Qué | Archivo |
| --- | --- |
| Título, descripción, datos estructurados (JSON-LD) y preguntas frecuentes de la landing | `public/landing/index.html` |
| `robots.txt` y `sitemap.xml` | `src/app/robots.ts` y `src/app/sitemap.ts` |
| Áreas privadas que no se indexan (`X-Robots-Tag: noindex`) | `AREAS_SIN_INDEXAR` en `src/lib/sitio.ts` |
| Resumen para asistentes de IA (Google no lo usa) | `public/llms.txt` |

- Al reemplazar la landing por una versión nueva, conservar el `<head>` (sobre todo `robots` y el JSON-LD). `tests/seo.test.ts` lo revisa.
- `/privacidad` y el cuestionario no se indexan. Cuando el abogado apruebe la política: quitar `robots` de `src/app/privacidad/page.tsx`
  y `data-nosnippet` de la landing.
- `/herramientas` se indexa y entra al sitemap sola al abrirse al público (hay que volver a desplegar).

## Landing bajo axistech.cl (temporal) y cómo pasarla al dominio propio

Mientras no exista el dominio propio, la landing se ve en **https://www.axistech.cl/arquivaloris**. No es una copia: el sitio de Axis
reenvía (rewrite) solo tres rutas a este proyecto, así que la landing sigue teniendo una única versión, la de aquí.

| Ruta bajo axistech.cl | Qué es |
| --- | --- |
| `/arquivaloris` | la landing (`public/landing/index.html`) |
| `/arquivaloris/landing/*` | sus imágenes (`public/landing/img/*`) |
| `/arquivaloris/api/contacto` | el formulario, que sigue creando la oportunidad en el pipeline del ERP |

Este proyecto responde esas rutas con prefijo en `next.config.ts` (bloque "Landing publicada bajo www.axistech.cl/arquivaloris").
Las páginas de la plataforma (`/privacidad`, el Diagnóstico) no pasan por el proxy: desde `/arquivaloris` la landing enlaza a
`https://arquivaloris.vercel.app/...` (ver `BAJO_PREFIJO` y `ORIGEN_PLATAFORMA` en el script de `index.html`).

**Al tener el dominio propio:**

1. Agregar el dominio al proyecto de Vercel de ARQUIVALORIS (Settings → Domains) y apuntar el DNS.
2. En `public/landing/index.html`, reemplazar `https://www.axistech.cl/arquivaloris` por la URL nueva en las 4 líneas marcadas con
   `(URL)`: `canonical`, `og:url`, `og:image` y `twitter:image`.
3. Nada más es obligatorio: en el dominio propio la landing detecta que no está bajo `/arquivaloris` y el formulario, la
   privacidad y el Diagnóstico usan rutas normales. Las imágenes del HTML llevan el prefijo (`/arquivaloris/landing/img/...`), así
   que las rutas con prefijo de `next.config.ts` deben quedarse. Si algún día se quieren quitar, primero reemplazar
   `/arquivaloris/landing/` por `/landing/` en `index.html`.
4. En el repo de Axis, quitar el bloque `rewrites()` de `/arquivaloris` de `next.config.ts` y, si se quiere conservar el enlace
   viejo, dejar una redirección permanente de `/arquivaloris` al dominio nuevo.
