# Tartean

Plataforma para que fisioterapeutas (y más adelante psicólogos) acompañen a sus pacientes entre sesiones: pautas de ejercicios personalizadas, feedback del paciente e historia clínica trazable. "Tartean" significa "entre medias" en euskera.

- **Especificación del producto:** [documento de especificación](https://claude.ai/artifact/6Xw6XhzckeEJi7PSfZ23Bs)
- **Sistema de diseño:** [Tartean design system](https://claude.ai/artifact/BARgY5zZCaep9Qz38eydeV)
- **Copias en el repo:** [especificación](docs/especificacion.md) · [sistema de diseño](docs/marca/sistema-de-diseno.md) · [arquitectura](docs/arquitectura.md)

## Estructura

```
packages/
  design-tokens/   Tokens de marca (colores, tipografías, espacios), fuentes y logos → CSS para web y TS para la app
  domain/          Modelo de dominio compartido y validación (zod)
services/
  api/             API serverless: handlers Lambda, acceso a datos (DynamoDB tabla única)
infra/             Infraestructura como código con AWS CDK (región eu-south-2, España)
apps/
  web/             Web del profesional (Vite + React)
  mobile/          App del paciente (Expo)
docs/              Desarrollo local, arquitectura y decisiones
```

## Empezar

Requisitos: Node.js 20 o superior.

```bash
npm run setup       # npm install + compila dominio y tokens
npm run typecheck   # comprueba tipos en todo el repo
npm test            # tests unitarios (no tocan AWS)
```

Para probar contra AWS en local, sin coste, sigue [docs/desarrollo-local.md](docs/desarrollo-local.md).

## Trabajo con agentes

El desarrollo se hace con varios agentes en paralelo (Orca, Claude Code y OpenCode). Antes de empezar, lee [estado del proyecto](docs/estado.md) y [trabajo con agentes](docs/trabajo-con-agentes.md).

## Principios

- **Datos ficticios** hasta la fase de pacientes voluntarios. Nunca datos reales de salud en desarrollo.
- **Aislamiento por tenant**: toda clave de datos empieza por el tenant, y el tenant sale siempre del token, nunca de la petición.
- **Coste mínimo**: todo serverless, de pago por uso.
- **La marca vive en el sistema de diseño**: no se escriben colores ni tamaños a mano, se usan los tokens.
