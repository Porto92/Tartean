# App del paciente

Expo (SDK 58) + Expo Router + TypeScript, iOS y Android. Colores, tipografías, espacios y radios salen de `@tartean/design-tokens` a través de `src/theme`.

## Arrancar

```bash
npm install                      # en la raíz
cp apps/mobile/.env.example apps/mobile/.env   # y rellena los valores del stack desplegado
npm run prepare:domain           # genera dist de @tartean/domain y de los tokens
npm run start -w @tartean/mobile # Expo Go (escanea el QR) o pulsa i / a para el simulador
```

Deep link de activación: `tartean://invitacion?token=<código>` (en Expo Go: `exp://<ip>:8081/--/invitacion?token=<código>`).
Sin configuración de Cognito la activación funciona contra la API, pero el inicio de sesión fallará.

## Estructura

- `app/`: rutas (bienvenida, invitación, contraseña, consentimientos, listo, inicio de sesión, `(app)/hoy`).
- `src/ui/`: Button, Chip, ExerciseCard, FeedbackScale y piezas de formulario, portados del sistema de diseño.
- `src/theme/`: ThemeProvider (esquema y escala de texto del sistema) y fuentes.
- `src/activation/`, `src/auth/`, `src/api/`: flujo de invitación, Cognito (SRP) con tokens en `expo-secure-store`, cliente de la API.
- `scripts/generate-icons.mjs`: regenera iconos y logos desde los SVG de los tokens (`npm run icons -w @tartean/mobile`).

## Comprobaciones

```bash
npm run typecheck -w @tartean/mobile
npm test -w @tartean/mobile
npx expo export --platform android   # desde apps/mobile
```
