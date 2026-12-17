# Web del profesional

Vite + React 18 + TypeScript + React Router. Estilos solo con `@tartean/design-tokens` (`tokens.css`, fuentes y logo del paquete).

## Arrancar en local

```bash
npm install
npm run prepare:domain            # compila domain y tokens (una vez)
cp apps/web/.env.example apps/web/.env.local   # rellena con las salidas del stack
npm run dev -w apps/web
```

Variables (`VITE_*`, ver `.env.example`): `VITE_USER_POOL_ID`, `VITE_USER_POOL_CLIENT_ID`, `VITE_API_URL`.

## Comandos

```bash
npm run typecheck -w apps/web
npm test -w apps/web
npm run build -w apps/web
```

## Estructura

- `src/ui`: Button, Chip, ExerciseCard y FeedbackScale del sistema de diseño.
- `src/auth`: proveedor de autenticación (Cognito SRP), contexto y pantallas de acceso.
- `src/api`: cliente tipado que añade el token y cierra sesión con un 401.
- `src/layout`, `src/pages`: estructura autenticada y páginas.
- `src/theme`: tema claro/oscuro.

`@tartean/domain` solo se importa como tipos: su índice usa `node:crypto` y no puede ir al navegador.
