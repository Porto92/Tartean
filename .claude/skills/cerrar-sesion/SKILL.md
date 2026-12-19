---
name: cerrar-sesion
description: Actualizar docs/estado.md al final de una sesión de trabajo en Tartean para que la siguiente sesión (o la otra cuenta) pueda seguir sin perder contexto.
---

# Cerrar la sesión

1. Revisa qué se ha fusionado desde la última actualización (`git log` desde la fecha de `docs/estado.md`) y qué issues se han abierto o cerrado.
2. Actualiza `docs/estado.md`:
   - «Última actualización» con la fecha;
   - «Hecho», en una línea por bloque;
   - «En curso», con issues y PRs abiertos y quién los tiene;
   - «Decisiones», con las nuevas y su porqué;
   - «Siguiente», con lo próximo que toca;
   - «Trampas conocidas», si has descubierto alguna.
3. Sé breve: es un traspaso, no un diario. Lo que ya está en una issue, enlázalo en vez de copiarlo.
4. Haz commit en una rama y PR, o directamente en `main` si la persona lo ha aprobado para cambios de documentación.
