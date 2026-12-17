# Desarrollo local con AWS Emulator

AWS Emulator es el emulador oficial de AWS (noviembre de 2026). Se ejecuta en tu máquina, expone un endpoint HTTPS local y responde a las mismas llamadas que la CLI y los SDK, así que el código no cambia entre local y nube. Documentación: https://aws.amazon.com/blogs/aws/test-your-applications-against-aws-locally-with-aws-emulator/

## Pasos

1. Instala y arranca AWS Emulator siguiendo la guía oficial. Al arrancar genera credenciales, configuración y certificado en `~/.aws/emulator/9297/`.
2. Copia `.env.example` a `.env` y cárgalo en tu terminal:

   ```bash
   cp .env.example .env
   set -a; source .env; set +a
   ```

   Las variables clave son:

   ```bash
   export AWS_ENDPOINT_URL=https://127.0.0.1:9297
   export AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/emulator_credentials
   ```

3. Ejecuta los tests de integración. Crean la tabla `tartean-local` en el emulador si no existe:

   ```bash
   npm run test:integration
   ```

## Límites

- Cada instancia del emulador es una sola cuenta y algunas operaciones aún no están implementadas.
- Que algo pase en local no garantiza que funcione en la nube: permisos IAM, Cognito y el aislamiento entre tenants se validan también en la cuenta de desarrollo (`npm run deploy:dev -w @tartean/infra`) con datos ficticios.
- Los tests de integración se saltan solos si `AWS_ENDPOINT_URL` no está definido, para no tocar nunca una cuenta real por accidente.
