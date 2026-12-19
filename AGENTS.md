# Instrucciones para agentes que trabajan en Tartean

Tartean es una plataforma de salud: maneja datos de salud de pacientes (categoría especial del RGPD). Lee esto antes de cualquier tarea.

## Contexto

- Especificación: https://claude.ai/artifact/6Xw6XhzckeEJi7PSfZ23Bs
- Sistema de diseño: https://claude.ai/artifact/BARgY5zZCaep9Qz38eydeV (lee su README antes de tocar interfaz)
- Copias en el repo (para leer sin conexión): `docs/especificacion.md` y `docs/marca/sistema-de-diseno.md`. Si difieren de las vivas, mandan las vivas.
- MVP: fisioterapia, solo adultos, castellano, datos ficticios.
- **Estado del proyecto y decisiones tomadas:** `docs/estado.md`. Léelo al empezar.
- **Cómo se reparte el trabajo entre agentes y modelos:** `docs/trabajo-con-agentes.md`.
- Especificaciones de cada feature: `docs/features/`.

## Reglas que no se rompen

1. **Nada de datos reales.** Ni en tests, ni en seeds, ni en capturas. Usa nombres y datos inventados; marca a los pacientes con `fictitious: true`.
2. **Aislamiento entre tenants.** Toda clave de DynamoDB empieza por `TENANT#<tenantId>` (usa `services/api/src/data/keys.ts`, no construyas claves a mano). El `tenantId` sale del token (`authFromEvent`), nunca del body, query ni path.
3. **Acceso a datos solo por repositorios** (`services/api/src/data/*-repository.ts`). Los handlers no importan el SDK de DynamoDB.
4. **Validación con zod** en `packages/domain` para todo lo que entra por la API.
5. **La historia clínica no se borra ni se sobrescribe**: los cambios crean versiones nuevas.
6. **Región AWS eu-south-2** (o UE). Nada de servicios fuera de la UE con datos de pacientes.
7. **Interfaz con tokens** de `@tartean/design-tokens`; nunca colores, tipografías ni radios escritos a mano.
8. **Sin secretos en el repo.** Variables en `.env` (ignorado); ejemplo en `.env.example`.
9. **No leas ni copies `.env`, `~/.aws` ni credenciales** a ningún prompt, log, issue o PR. Los agentes no despliegan: el despliegue a dev lo hace GitHub Actions.
10. **Nunca hagas push a `main` ni `--force`.** Trabaja en tu rama y abre un PR. Para actualizar tu rama: `git merge origin/main`, no rebase sobre ramas publicadas.

## Cómo trabajar

- Si te han asignado una issue: lee la issue entera y, si enlaza una especificación en `docs/features/`, léela también. Haz solo lo que pide; si algo no cuadra o falta información, déjalo escrito en el PR en vez de inventarlo.
- Tareas pequeñas, una rama por tarea (`issue-<número>-<resumen>`), commits con mensaje en castellano que explique el porqué.
- El PR enlaza la issue (`Closes #N`), explica qué cambia y cómo se ha probado, e indica el modelo que lo hizo.
- Antes de dar algo por terminado: `npm run typecheck` y `npm test` en verde.
- Lógica de datos nueva → test de integración en `services/api/test/integration` contra AWS Emulator (ver `docs/desarrollo-local.md`). Incluye siempre un caso que compruebe que otro tenant no ve los datos.
- Infraestructura nueva → test de aserciones en `infra/test`.
- Textos de interfaz en castellano, tono del sistema de diseño: de tú con el paciente, sin culpabilizar, sin emojis.

## Comandos

```bash
npm run setup              # npm install + compila dominio y tokens (hazlo en cada worktree nuevo)
npm run typecheck
npm test
npm run test:integration   # requiere AWS Emulator arrancado y variables de .env
npm run synth -w @tartean/infra
```
