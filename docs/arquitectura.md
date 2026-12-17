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
