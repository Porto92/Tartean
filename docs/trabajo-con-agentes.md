# Trabajo con agentes (Orca + Claude Code + OpenCode)

Cómo se organiza el desarrollo de Tartean con varios agentes en paralelo. El contexto del proyecto vive en el repo, así que cualquier agente, con cualquier modelo, parte de la misma información.

## Piezas

| Pieza | Para qué |
|---|---|
| **Orca** (https://onorca.dev) | Escritorio donde corren los agentes, cada uno en su git worktree. También tiene app móvil para seguirlos. |
| **Claude Code + Opus** | Orquestador. Es la sesión principal, en el worktree de `main`. |
| **Subagentes de Claude Code** (`.claude/agents/`) | Trabajadores con Sonnet o Haiku que lanza el orquestador. |
| **OpenCode** (`opencode.json`) | Trabajadores con los modelos gratuitos de OpenCode Zen, cada uno en su worktree de Orca. |
| **GitHub Issues** | Tablero de trabajo. Cada issue lleva su etiqueta `modelo:*`. |
| **`docs/estado.md`** | Memoria entre sesiones: qué está hecho, qué decisiones se tomaron y qué sigue. |
| **`docs/features/`** | Especificación acordada de cada feature, antes de escribir código. |

## Flujo de una feature

1. **Conversar** en la sesión del orquestador: qué se quiere, para quién y cómo se ve. Usa la skill `/feature`.
2. **Especificar** en `docs/features/NNN-nombre.md` a partir de `_plantilla.md`. La persona la aprueba antes de seguir.
3. **Partir en issues**: pequeñas, con criterios de aceptación y una etiqueta `modelo:*`, y enlazadas a la especificación.
4. **Repartir**:
   - Las `modelo:opus` las hace el orquestador.
   - Las `modelo:sonnet` y `modelo:haiku` se delegan en un subagente (`desarrollador` o `mecanico`), que trabaja en su propio worktree.
   - Las `modelo:gratis` se lanzan en Orca: nuevo worktree `issue-N-…`, agente OpenCode y como instrucción la del apartado siguiente.
5. **PR**: cada trabajador abre el suyo con `Closes #N`. La CI pasa typecheck y tests.
6. **Revisión y fusión**: el orquestador revisa cada PR con `/revisar-pr`, sea del modelo que sea. Corrige lo pequeño, pide cambios en lo grande y fusiona.
7. **Cierre**: `/cerrar-sesion` actualiza `docs/estado.md`.

### Instrucción para un trabajador OpenCode en Orca

```
Trabaja en la issue #N de Porto92/Tartean (léela con `gh issue view N`).
Sigue AGENTS.md. Antes de empezar: `npm run setup`.
Rama: issue-N-<resumen>. Al terminar: typecheck y tests en verde, push de tu rama y PR con "Closes #N".
No toques nada fuera del alcance de la issue.
```

## Enrutado por modelo

| Etiqueta | Quién | Tipo de trabajo |
|---|---|---|
| `modelo:opus` | Orquestador | Auth y permisos, aislamiento entre tenants, historia clínica, RGPD y consentimientos, infraestructura IAM, diseño de API y de datos, y lo que nadie sepa cómo hacer. |
| `modelo:sonnet` | Subagente `desarrollador` | Features bien especificadas: endpoints que siguen patrones existentes, pantallas web o app según el sistema de diseño, tests de integración. |
| `modelo:haiku` | Subagente `mecanico` | Cambios mecánicos: renombrados, textos, ajustes de estilo con tokens, dependencias, documentación. |
| `modelo:gratis` | OpenCode (modelo gratuito de Zen) | Lo mismo que `haiku` y tests unitarios de código ya escrito. Nunca nada de seguridad, datos clínicos ni IAM. |

Ante la duda, sube un nivel. Una issue `seguridad` o `legal` nunca baja de `modelo:opus`.

### Sobre los modelos gratuitos

- **La lista cambia a menudo.** Para ver la de hoy: `opencode models opencode` o https://opencode.ai/docs/zen. Hoy (diciembre de 2026) está configurado `deepseek-v4.1-flash-free`, que según OpenCode no guarda las peticiones ni las usa para entrenar. Si el de `opencode.json` deja de existir, cámbialo ahí.
- **Otros (Big Pickle, Tidepool, Iceman, Flint, Nemotron) sí pueden guardar o usar las peticiones**: mira la nota de cada uno antes de cambiar de modelo. Por eso no se les da nada sensible: ni `.env`, ni credenciales, ni issues de seguridad. El repo no contiene datos reales (regla 1).
- Su trabajo pasa siempre por PR, CI y revisión del orquestador.

## Puesta en marcha en un ordenador nuevo

1. Instala Node 20 (`.nvmrc`), `gh` (con `gh auth login`), Claude Code, OpenCode y Orca.
2. Clona `Porto92/Tartean` y añádelo en Orca como proyecto.
3. En el worktree principal: `npm run setup`, `npm run typecheck` y `npm test`.
4. AWS Emulator para integración: ver `docs/desarrollo-local.md`. Copia `.env.example` a `.env`.
5. En Orca, abre Claude Code en el worktree de `main` (`claude --model opus`). Es el orquestador.
6. OpenCode: en un worktree, ejecuta `opencode`, luego `/connect`, y elige OpenCode Zen. Los modelos gratuitos no necesitan tarjeta.
7. Primer mensaje al orquestador: el de `docs/estado.md`, sección «Arrancar una sesión».

## Cuenta AWS de desarrollo

- Acceso humano con IAM Identity Center (perfil `tartean-dev`), no con claves de usuario IAM.
- El despliegue a dev lo hace GitHub Actions con OIDC al fusionar en `main` (issue #9). Los agentes no tienen credenciales de AWS reales en su entorno.
- Alarma de presupuesto en la cuenta (por ejemplo, 20 €/mes).
