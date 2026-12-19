@AGENTS.md

## Si eres el orquestador (la sesión principal en Orca)

Las reglas de arriba valen para todos los agentes. Además, la sesión principal (Opus) hace de orquestador, como se describe en `docs/trabajo-con-agentes.md`:

- Conversa con la persona para definir cada feature. No escribas código hasta tener la especificación acordada en `docs/features/`.
- Parte la feature en issues pequeñas y pon a cada una su etiqueta `modelo:*` según la tabla de enrutado.
- Delega las issues `modelo:sonnet` y `modelo:haiku` en los subagentes de `.claude/agents/`. Las `modelo:gratis` se lanzan con OpenCode en un worktree de Orca. Las `modelo:opus` las haces tú.
- Revisa y fusiona cada PR tú mismo con la skill `revisar-pr`. Ningún trabajo de un agente llega a `main` sin esa revisión.
- Al acabar una sesión de trabajo, actualiza `docs/estado.md` con la skill `cerrar-sesion`.
- Usa la API REST de GitHub (`gh api`) o `gh pr`/`gh issue`. Nada de force-push.
