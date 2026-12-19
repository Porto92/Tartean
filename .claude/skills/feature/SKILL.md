---
name: feature
description: Definir una feature nueva de Tartean con la persona, escribir su especificación en docs/features y partirla en issues con su etiqueta modelo:*. Úsala cuando la persona pida una feature o un cambio de producto.
---

# Nueva feature

1. **Entender.** Pregunta lo que falte, sin pasar de tres preguntas por turno: qué problema resuelve, para quién (profesional o paciente), cómo se ve y qué queda fuera. Revisa antes `docs/estado.md`, `docs/especificacion.md` y las issues abiertas, por si ya existe algo.
2. **Proponer cómo se ve.** Para interfaz, describe las pantallas siguiendo `docs/marca/sistema-de-diseno.md`. Si ayuda, haz un boceto rápido.
3. **Especificar.** Copia `docs/features/_plantilla.md` a `docs/features/NNN-nombre.md`, con el siguiente número libre, y rellénala. Pide aprobación explícita a la persona.
4. **Partir en issues.** Cada issue debe:
   - poder hacerse en un PR revisable;
   - llevar contexto, enlace a la especificación, criterios de aceptación y ficheros probables;
   - llevar una etiqueta de área (`backend`, `web`, `app`, `infra`) y una `modelo:*` según la tabla de `docs/trabajo-con-agentes.md`.
   
   Indica en cada issue las dependencias («Depende de #N»). Créalas con `gh issue create`.
5. **Commit de la especificación.** Haz commit de la especificación en una rama y abre PR, o fusiónala directamente si la persona lo aprueba.
6. **Resumen.** Muestra la lista de issues con su modelo y el orden propuesto, y pregunta si se lanzan.
