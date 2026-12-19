# Estado del proyecto

**Última actualización:** 2026-12-19

Documento de traspaso entre sesiones. Si empiezas una sesión nueva (Claude Code, Orca u otra cuenta), lee esto primero. Mantenlo corto y al día con la skill `cerrar-sesion`.

## Arrancar una sesión

Primer mensaje al orquestador en Orca (Claude Code con Opus, en el worktree de `main`):

```
Eres el orquestador de Tartean. Lee CLAUDE.md, docs/estado.md y docs/trabajo-con-agentes.md.
Comprueba el entorno: npm run setup, npm run typecheck, npm test, gh auth status.
Lista las issues abiertas (gh issue list) y dime en 5 líneas dónde estamos y qué propones hacer ahora.
```

## Qué es Tartean

Plataforma multitenant para fisioterapeutas (más adelante, psicólogos):

- **El profesional**, desde la web, asigna ejercicios en casa a sus pacientes y ve su feedback.
- **El paciente** lo hace desde la app móvil.
- **La historia clínica** es trazable y versionada.

Más adelante tendrá asistentes de IA. El nombre significa «entre medias» en euskera.

Sus responsables son dos personas: un desarrollador y una psicóloga y fisioterapeuta, que decide lo clínico (issue #1).

Objetivo: un MVP en un mes, con pacientes ficticios y una prueba con voluntarios bajo un contrato específico. El coste operativo debe ser mínimo.

## Hecho (en `main`)

- **Base:**
  - monorepo con npm workspaces;
  - `@tartean/domain` (zod) y `@tartean/design-tokens`, con fuentes Playfair Display y DM Sans y los logos;
  - CDK en eu-south-2 y CI con typecheck y tests.
- **Auth:**
  - Cognito con atributos `custom:tenantId`, `custom:profileId` y `custom:role`;
  - tenants y profesionales;
  - invitación de pacientes con token de un solo uso y 7 días de validez, del que solo se guarda el hash;
  - `GET /me` con autorreparación de la activación.
- **API**, en Lambdas detrás de HTTP API con autorizador JWT y DynamoDB de tabla única:
  - pacientes: alta, listado, ficha, estado y alta clínica;
  - biblioteca de ejercicios con catálogo común;
  - vídeos con URLs firmadas: suben a `uploads-pending/` y se promueven al confirmar;
  - pautas versionadas con plantillas y concurrencia optimista;
  - `GET /me/today`;
  - registro de ejecuciones idempotente (`clientRequestId`) con feedback de dolor y dificultad de 0 a 10;
  - `GET /patients/{id}/feedback`.
- **Web del profesional** (Vite, React 19, Heroicons):
  - inicio de sesión con tema claro y oscuro;
  - pacientes: lista, ficha y nuevo paciente con invitación;
  - biblioteca de ejercicios con vídeo, material y campos de feedback.
- **App del paciente** (Expo SDK 58): bienvenida, invitación, contraseña, consentimientos (texto en BORRADOR), cuenta lista, inicio de sesión y una pantalla «Hoy» vacía.
- **Documentación:** `docs/especificacion.md`, `docs/arquitectura.md`, `docs/desarrollo-local.md` y `docs/marca/sistema-de-diseno.md`.
- **Tests:** 343 unitarios en verde. Los de integración contra AWS Emulator están escritos pero aún no se han ejecutado nunca.

## En curso y pendiente

- **Siguiente, por orden:**
  1. **#15 App: mi plan de hoy, detalle del ejercicio y feedback.** Es la pantalla más importante del paciente y la API ya existe.
  2. **#13 Web: editor de pautas.** La API de pautas ya existe.
  3. **#8 Datos ficticios de demostración (seed).**
  4. **#16 Panel de seguimiento con alertas.**
- **Etiquetas de modelo:** las issues #16–#27 son grandes, casi épicas, y su etiqueta `modelo:*` es provisional. Antes de trabajarlas, pásalas por `/feature` para partirlas.
- **Primera tarea en casa:** ejecutar por primera vez los tests de integración con AWS Emulator (`npm run test:integration`) y arreglar lo que salga.
- **#9 Cuenta AWS dev y despliegue desde GitHub Actions con OIDC.** Necesita a la persona: crear la cuenta y el rol.
- **#35 Robustez, quedan dos puntos:** validar `durationSeconds` y añadir un índice por estado.
- **#39 Consentimientos:** endpoint para registrarlos (RGPD) y revocar el refresh token al cerrar sesión.
- **#1 Decisiones de la fisioterapeuta:** tratamiento típico y campos de feedback. Hasta que lleguen, el feedback por defecto es dolor y dificultad.
- **Fase 2 y más adelante:**
  - #17 historia clínica, #18 auditoría, #19 push, #20 mensajería, #21 e2e;
  - #22 agenda, #23 cuestionarios;
  - #24 Stripe y VeriBai, #25 prueba con voluntarios;
  - #26 I+D de personaje animado, #27 asistente con Bedrock.

## Decisiones tomadas (y por qué)

- **Serverless en AWS eu-south-2 (Zaragoza):** pago por uso y datos de salud dentro de España y la UE.
- **DynamoDB de tabla única**, con `TENANT#` en cada clave. Aurora solo si aparecen consultas relacionales complejas. Data lake con Iceberg descartado: es demasiado para un MVP.
- **El tenant sale siempre del token**, nunca de la petición. Los atributos de Cognito son inmutables o los escribe solo el servidor.
- **La historia clínica es inmutable:** pautas versionadas con un puntero `PLAN_CURRENT` y ejecuciones idempotentes.
- **Facturación:** Stripe para cobrar y VeriBai para las facturas legales (TicketBAI y Verifactu). Planes por niveles.
- **Fuera del MVP:** agenda propia, cuestionarios y colaboraciones con terceros (dietética, farmacias).
- **Marca:** Tartean; colores orquídea `#B8508F` a melocotón `#F4B39B`, tinta ciruela `#3D2A3F` y fondo lavanda; tono cálido y tranquilo; Heroicons (outline 24 y solid 20); áreas táctiles de al menos 44 px.
- **React 19.3.0 exacto** en web y app, fijado con `overrides` en la raíz. No lo subas por separado en un solo paquete.
- **Trabajo con agentes:** Opus orquesta y revisa, Sonnet y Haiku ejecutan, y los modelos gratuitos de OpenCode hacen tareas mecánicas. Ver `docs/trabajo-con-agentes.md`.

## Trampas conocidas

- **Tras `npm install` o al cambiar de rama**, si falla typecheck con tipos de `@tartean/domain` o `design-tokens`, ejecuta `npm run prepare:domain`: el `dist` estaba viejo o no existía.
- **El test `activation-flow` de la app** a veces tarda más de 10 s con la máquina cargada y falla. Repítelo antes de investigar.
- **Las clases CSS de la web son globales.** Prefija las nuevas por página (ya hubo un choque con `.facts`).
- **La app no tiene versión web.** Para capturas se exportó temporalmente con `react-native-web`, sin commitearlo.
- **El acceso de las Lambdas a DynamoDB se declara por función en `infra/lib/tartean-stack.ts`.** Si un handler nuevo escribe, dale lectura y escritura y añade un test en `infra/test`.
- **GitHub desde Claude Code en la nube** solo acepta la API REST (`gh api`), no GraphQL. En local, `gh` funciona normal.
