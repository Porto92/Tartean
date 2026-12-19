---
name: revisar-pr
description: Revisar y, si está bien, fusionar un PR de un agente en Tartean. Úsala para cada PR antes de que llegue a main.
---

# Revisar y fusionar un PR

1. `gh pr view N` y `gh pr diff N`. Lee la issue que cierra y su especificación.
2. Si el PR toca seguridad, tenants, historia clínica, consentimientos o IAM, o lo hizo un modelo gratuito, lanza además el subagente `revisor` y ten en cuenta su informe.
3. Comprueba la CI (`gh pr checks N`). Si puedes, prueba en local: `gh pr checkout N`, `npm run setup`, typecheck y tests.
4. Decide:
   - **Detalles pequeños:** corrígelos tú en la rama del PR. Después, `git merge origin/main` si hace falta.
   - **Cambios grandes:** comenta en el PR qué hay que cambiar y devuelve la issue a su trabajador.
   - **Bien:** fusiona con squash (`gh pr merge N --squash --delete-branch`) y un mensaje en castellano que explique el porqué.
5. Tras fusionar, confirma que la issue se ha cerrado y anota en `docs/estado.md` lo que sea relevante para el futuro.

Nunca hagas force-push ni fusiones con la CI en rojo.
