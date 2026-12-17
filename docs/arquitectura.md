# Arquitectura

Resumen técnico. El detalle de producto y las decisiones están en la especificación.

## Piezas

| Pieza | Servicio | Dónde |
| --- | --- | --- |
| API | API Gateway (HTTP) + Lambda (Node 20, ARM) | `services/api`, `infra` |
| Datos | DynamoDB, tabla única, bajo demanda, cifrada, PITR, Streams | `services/api/src/data` |
| Autenticación | Cognito; `custom:tenantId` y `custom:role` en el token | `infra` |
| Vídeos y adjuntos | S3 privado, cifrado, solo HTTPS, URLs firmadas | `infra` |
| Cobro | Stripe (suscripciones) → facturas en VeriBai (TicketBAI) | pendiente |
| IA | Amazon Bedrock (fase 2) | pendiente |

## Modelo de datos

Tabla única con `PK`, `SK` y un índice `GSI1`. El esquema completo de claves está documentado en `services/api/src/data/keys.ts`. Toda partición empieza por `TENANT#<tenantId>`, lo que permite, más adelante, restringir el acceso por IAM con `dynamodb:LeadingKeys`.

Se migra a Aurora PostgreSQL solo si se cumple alguno de los criterios de la especificación (consultas que DynamoDB no resuelve, exceso de índices, integridad relacional compleja, cliente que exige otro aislamiento o coste). La capa de repositorios y los Streams hacen esa migración barata.

## Entornos

- **local**: AWS Emulator, datos ficticios.
- **dev**: cuenta AWS de desarrollo, datos ficticios, presupuesto con alarma.
- **prod**: cuenta separada, doble factor obligatorio, tabla protegida contra borrado. Se crea antes de la prueba con voluntarios.

## Vídeos de ejercicios

El bucket de medios es privado: los vídeos solo se suben y se ven con URLs firmadas de vida corta. El navegador habla directamente con S3; la API solo firma y comprueba.

1. `POST /exercises/{id}/media/upload-url` (profesional o admin de clínica, ejercicio propio; el catálogo da 403). Body: `contentType` (`video/mp4` o `video/quicktime`) y `sizeBytes` (hasta 200 MB). Devuelve una URL PUT válida 10 minutos y la `key`: `tenants/<tenantId>/exercises/<exerciseId>/<uuid>.<ext>`. La firma incluye `Content-Type` y `Content-Length`, así que S3 rechaza una subida que no cuadre.
2. El cliente hace `PUT` a esa URL con exactamente esas cabeceras.
3. `POST /exercises/{id}/media/confirm` con `key` y `durationSeconds` (1 a 3600). La API comprueba que la clave es de ese tenant y ejercicio, hace `HeadObject` (existe, tipo y tamaño) y añade `{kind: "video", key, durationSeconds}` a `media[]` con escritura condicional (máximo 10 medios). Es idempotente.
4. `GET /exercises/{id}/media/{index}/url` devuelve una URL GET válida 1 hora. La piden los profesionales del tenant (ejercicios propios y del catálogo). Un paciente solo si el ejercicio está en su pauta (`PatientExerciseAccess`; provisionalmente nadie hasta la issue #6).

Un ejercicio de otro tenant o inexistente da 404. La Lambda (`ExerciseMediaFn`) solo tiene `s3:PutObject` y `s3:GetObject` bajo `tenants/*` y `s3:ListBucket` (sin él, `HeadObject` devuelve 403 en lugar de 404). El bucket aborta las subidas multiparte incompletas al día y tiene CORS solo para el origen de la app. La variable es `TARTEAN_MEDIA_BUCKET`. Sin transcodificación ni streaming adaptativo en el MVP.
