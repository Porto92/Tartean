# Especificación de la plataforma de seguimiento terapéutico

> Copia en el repositorio de la [especificación viva](https://claude.ai/artifact/6Xw6XhzckeEJi7PSfZ23Bs). Si cambian, manda la especificación viva. Exportada el 17/12/2026.

## Visión y contexto del producto

La plataforma permite a profesionales de la fisioterapia y la psicología prescribir ejercicios personalizados, recoger el feedback del paciente entre sesiones y llevar una historia clínica trazable. Nace con una profesional como usuaria piloto y se diseña desde el inicio como SaaS multitenant para cualquier profesional del ámbito.

**Piloto:** fisioterapia, con la profesional fundadora, solo pacientes adultos y en castellano. Psicología se incorpora en una fase posterior.

**Problema.** Entre consulta y consulta el profesional pierde visibilidad: no sabe si el paciente hace los ejercicios, cómo le sientan ni cómo evoluciona. Esa información llega tarde, incompleta y de memoria.

**Propuesta de valor.**

- Para el profesional: pautas personalizadas en minutos, seguimiento continuo y una historia clínica que se alimenta sola.
- Para el paciente: saber qué tiene que hacer cada día, cómo hacerlo bien y tener un canal para contar cómo va.

**Piezas del producto.**

- Web de administración para el profesional (y, más adelante, para clínicas).
- App móvil para el paciente.
- Asistentes de IA que ayudan a ambos lados.

**Fecha objetivo del MVP:** Jan 17, 2027 (un mes desde el arranque), con datos ficticios. Pendiente: objetivos medibles de la prueba con voluntarios (por ejemplo, % de adherencia a la pauta).

### Plan del MVP (4 semanas)

1. **Semanas 1 y 2:** base de la plataforma (tenants, usuarios, autenticación), pacientes, biblioteca de ejercicios, pautas, y app con “mi plan de hoy” y feedback.
2. **Semana 3:** panel de seguimiento del profesional e historia clínica básica.
3. **Semana 4:** mensajería, pruebas de extremo a extremo y demo con datos ficticios.

Justo después del MVP: agenda propia y cuestionarios y escalas.

## Usuarios y roles

Propuesta inicial de cuatro roles; el piloto solo necesita los dos primeros.

| Rol | Quién es | Qué hace | Canal |
| --- | --- | --- | --- |
| Profesional | Fisioterapeuta o psicólogo/a sanitario/a | Gestiona pacientes, crea pautas de ejercicios, revisa feedback, escribe en la historia clínica | Web |
| Paciente | Persona en tratamiento | Consulta y realiza ejercicios, registra feedback, conversa con el asistente | App móvil |
| Administrador de clínica | Responsable de un centro con varios profesionales | Da de alta profesionales, gestiona suscripción y permisos del centro | Web |
| Superadministrador | Equipo que opera la plataforma | Alta de tenants, soporte, catálogo global de ejercicios | Web interna |

Solo se atienden pacientes adultos, así que no hay rol de tutor legal.

**Por confirmar:** si un paciente puede tener a la vez fisioterapeuta y psicóloga en la plataforma, y si existe un rol de cuidador o familiar.

## Alcance funcional: web de administración profesional

La web es donde el profesional trabaja: pacientes, pautas, seguimiento e historia clínica. Primera propuesta de módulos, a priorizar juntos (MVP o fase posterior).

| Módulo | Funcionalidades principales | Fase propuesta |
| --- | --- | --- |
| Pacientes | Alta, invitación a la app, ficha, consentimientos firmados, baja | MVP |
| Biblioteca de ejercicios | Ejercicios propios y del catálogo común; vídeo, imágenes, instrucciones, etiquetas (zona, objetivo, dificultad) | MVP |
| Pautas o planes | Asignar ejercicios con frecuencia, series, repeticiones, duración y fechas; plantillas reutilizables | MVP |
| Seguimiento | Panel por paciente: adherencia, dolor o esfuerzo reportado, comentarios, alertas | MVP |
| Historia clínica | Anamnesis, evolución por sesión, diagnóstico, documentos adjuntos, registro de accesos | MVP |
| Mensajería | Mensajes con el paciente (asíncronos) | MVP |
| Agenda y citas | Calendario propio de sesiones y recordatorios. Integraciones con Google Calendar u Outlook fuera del MVP | Tras el MVP |
| Cuestionarios y escalas | Escalas validadas (p. ej. EVA de dolor, PHQ-9, GAD-7) y formularios propios | Tras el MVP |
| Facturación y suscripción | Plan del profesional o clínica, cobro | Fase 2 |
| Informes | Exportar evolución en PDF para el paciente u otros profesionales | Fase 2 |

## Alcance funcional: app móvil del paciente

La app tiene que ser muy simple: abrirla, ver qué toca hoy, hacerlo y contar cómo ha ido.

| Funcionalidad | Descripción | Fase propuesta |
| --- | --- | --- |
| Acceso por invitación | El profesional invita; el paciente activa la cuenta y acepta consentimientos | MVP |
| Mi plan de hoy | Lista de ejercicios del día con vídeo e instrucciones | MVP |
| Registro de ejecución | Marcar como hecho, series completadas, tiempo | MVP |
| Feedback | Dolor o esfuerzo (escala 0–10), estado de ánimo, comentario libre o por voz | MVP |
| Recordatorios | Notificaciones push configurables | MVP |
| Mi evolución | Gráficas sencillas de adherencia y feedback | Por decidir |
| Mensajes con el profesional | Canal asíncrono | MVP |
| Asistente conversacional | Dudas sobre la pauta y acompañamiento (ver sección de IA) | Fase 2 |
| Modo sin conexión | Ver ejercicios descargados sin red | Por decidir |

**Por confirmar:** plataformas (iOS y Android desde el inicio) y necesidades de accesibilidad (personas mayores, movilidad reducida).

### Representación visual de los ejercicios

El paciente tiene que ver cómo se hace cada ejercicio y con qué material. Hay cuatro formas de conseguirlo, de menor a mayor coste:

| Opción | Cómo funciona | Coste y plazo | Encaje |
| --- | --- | --- | --- |
| Vídeo propio | La profesional graba cada ejercicio con el móvil y lo sube a la biblioteca | Casi nulo; empieza el primer día | MVP |
| Ilustraciones 2D animadas | Secuencias de posturas en estilo de marca (Lottie o Rive) | Medio; requiere ilustrador o generación asistida | Fase 2 |
| Biblioteca licenciada | Licenciar vídeos o animaciones de un proveedor especializado | Coste por licencia; poco desarrollo | Valorar si la biblioteca propia se queda corta |
| Motor 3D propio | Avatar 3D con el que el paciente gira la cámara y ve el ejercicio desde cualquier ángulo | Alto: modelado, rigging y captura de movimiento | Diferenciador a largo plazo |

En todas las opciones, cada ejercicio lleva:

- Material necesario, de un catálogo común (esterilla, banda elástica, fitball, silla, mancuernas, toalla…), visible antes de empezar.
- Instrucciones paso a paso, errores típicos y lado (izquierdo o derecho) cuando aplique.
- Etiquetas de zona corporal, objetivo y dificultad para buscar y filtrar.

El modelo de datos del ejercicio separa el contenido (vídeo, animación o 3D) de sus metadatos, para poder cambiar de formato sin rehacer las pautas.

**Decisión:** vídeo propio en el MVP y, en paralelo, una línea de I+D para un motor de animación propio construido sobre piezas open source.

### Línea de I+D: del vídeo al personaje animado

La idea es reutilizar los vídeos que ya graba la profesional: el sistema detecta su postura fotograma a fotograma y traslada el movimiento a un personaje cartoon de la marca. Así cada ejercicio grabado puede convertirse en animación sin animarlo a mano.

Para que el mismo personaje sirva también en realidad aumentada, se propone un personaje **3D con acabado cartoon** (sombreado plano, aspecto de ilustración 2D): en la app se ve como un dibujo animado y en RA se puede colocar en el salón del paciente. Un personaje puramente 2D no puede situarse en el espacio en RA.

1. **Captura:** vídeo del ejercicio grabado con el móvil (el mismo del MVP).
2. **Detección de postura:** [MediaPipe](https://github.com/google-ai-edge/mediapipe) extrae el esqueleto; herramientas open source como [Mocapy](https://github.com/justinjohn0306/Mocapy) ya convierten vídeo en animación exportable a BVH.
3. **Retargeting:** el movimiento se aplica al personaje de la marca en Blender (automatizable por script).
4. **Revisión clínica:** la profesional valida cada animación antes de publicarla; la detección desde una sola cámara falla en ejercicios tumbados o con oclusiones.
5. **Publicación:** exportación a glTF (Android y web) y USDZ (iOS).
6. **Visualización y RA:** [model-viewer](https://modelviewer.dev/), componente open source de Google, muestra el modelo y lo abre en RA con Scene Viewer en Android y AR Quick Look en iOS.

Para animaciones 2D de interfaz (celebraciones, estados de ánimo, transiciones) se usa [Rive](https://rive.app/docs/runtimes), cuyos runtimes son open source con licencia MIT.

**Riesgos:** precisión de la detección en ejercicios de suelo, coste de diseñar y riggear el personaje, y licencias de cada componente (revisar antes de usarlos en producción).

## Asistentes de IA y chatbot

Principio de diseño: la IA asiste al profesional y acompaña al paciente, pero no diagnostica ni cambia pautas por su cuenta. Toda decisión clínica la valida el profesional. Esto reduce riesgo clínico y además ayuda a que el software no se considere producto sanitario (ver sección legal).

| Asistente | Para quién | Casos de uso | Riesgo |
| --- | --- | --- | --- |
| Copiloto clínico | Profesional | Resumir la evolución desde la última sesión; proponer borradores de pauta a partir de la biblioteca; redactar notas de sesión a partir de dictado | Medio |
| Detector de alertas | Profesional | Avisar de dolor creciente, abandono de la pauta o mensajes con señales de riesgo | Alto |
| Acompañante del paciente | Paciente | Resolver dudas sobre cómo hacer un ejercicio; recordar y motivar; recoger feedback conversando | Alto en psicología |

Reglas mínimas propuestas:

- El paciente sabe siempre que habla con una IA.
- El acompañante solo responde con el contenido que el profesional ha aprobado; ante síntomas o crisis, deriva y avisa.
- Protocolo de riesgo suicida o autolesión definido con la profesional antes de activar el chat en psicología.
- Proveedor de modelos con tratamiento de datos en la UE, sin uso de datos para entrenamiento y con contrato de encargado.
- Cada respuesta de IA queda registrada y es revisable por el profesional.

## Historia clínica y trazabilidad

La historia clínica es el núcleo del producto: todo lo que pasa (sesiones, pautas, feedback, mensajes relevantes, intervenciones de la IA) queda asociado al paciente, con fecha, autor y versión.

Contenido mínimo propuesto:

- Datos de identificación y contacto, y consentimientos firmados con fecha y versión.
- Anamnesis y motivo de consulta.
- Evolución por sesión (notas del profesional).
- Pautas asignadas, con su histórico de cambios.
- Feedback y registros del paciente.
- Documentos adjuntos (informes, pruebas de imagen).

Requisitos de trazabilidad:

- Nada se borra: las correcciones crean una versión nueva y se conserva la anterior.
- Registro de accesos: quién vio o modificó qué y cuándo, consultable por el profesional y exportable.
- El paciente puede pedir una copia de su historia (derecho de acceso) en formato legible.
- Conservación mínima de 5 años desde el alta de cada proceso asistencial ([Ley 41/2002, art. 17](https://www.boe.es/buscar/act.php?id=BOE-A-2002-22188)); confirmar plazos del Decreto vasco 38/2012.

**Por decidir:** si fisioterapia y psicología comparten historia de un mismo paciente o van separadas. En psicología, las anotaciones subjetivas del profesional suelen requerir una protección extra.

## Multitenancy y modelo de negocio

Cada tenant es una consulta o clínica; sus datos están aislados del resto y el tenant es el responsable del tratamiento de sus pacientes.

Decisiones de diseño a tomar:

| Decisión | Opciones | Propuesta inicial |
| --- | --- | --- |
| Aislamiento de datos | Base de datos por tenant / esquema por tenant / tabla compartida con tenant\_id y seguridad a nivel de fila | DynamoDB con el identificador del tenant al inicio de cada clave y permisos IAM que solo dejan acceder a las claves de ese tenant |
| Tenant mínimo | Profesional autónomo / clínica con varios profesionales | Ambos: un autónomo es una clínica de uno |
| Pacientes en varios tenants | Cuenta única de paciente / una cuenta por tenant | Cuenta única en la app, datos clínicos separados por tenant |
| Catálogo de ejercicios | Global / por tenant / ambos | Ambos: catálogo común + ejercicios propios |

### Modelo de negocio

El cliente es el profesional o la clínica, que paga una suscripción por niveles; la app del paciente es gratuita.

| Nivel (borrador) | Para quién | Límites a definir |
| --- | --- | --- |
| Básico | Profesional autónomo que empieza | Nº de pacientes activos, almacenamiento de vídeo |
| Profesional | Autónomo con cartera estable | Más pacientes, cuestionarios avanzados, asistentes de IA |
| Clínica | Centro con varios profesionales | Varios usuarios, administrador de clínica, informes |

**Cobro y facturación.** La empresa factura las suscripciones a través de [VeriBai](https://veribai.com/), una API REST/JSON que cubre TicketBAI en Álava, Bizkaia y Gipuzkoa (incluido el envío LROE de Batuz) y Verifactu para territorio común. Tiene sandbox gratuito y un plan Plataforma para software que factura en nombre de varios NIF, útil si en el futuro los profesionales facturan a sus pacientes desde la app. Si la empresa tiene domicilio fiscal en el País Vasco, la obligación aplicable es TicketBAI. El cobro recurrente va con Stripe (suscripciones por nivel, cambios de plan y portal de cliente). Cada pago confirmado en Stripe dispara la emisión de la factura en VeriBai; las facturas legales salen de VeriBai, no de Stripe.

**Fuera del MVP:** el cobro no entra en el MVP con datos ficticios; se activa antes de cobrar al primer profesional.

**Futuro: colaboraciones dentro de la app.** Con volumen de clientes, acuerdos con dietéticas y farmacias: descuento para el paciente y comisión para la plataforma. Antes de lanzarlo hay que revisar con un abogado tres puntos:

- Las normas de independencia de la ley del medicamento (art. 4 del RDL 1/2015) para que no parezca que el profesional recibe incentivos por recomendar productos.
- Un consentimiento separado del paciente para comunicaciones comerciales; los datos clínicos no pueden usarse para segmentar ofertas sin una base legal específica.
- La separación visual entre recomendación clínica y promoción comercial dentro de la app.

## Marco legal y protección de datos (España / País Vasco)

La plataforma trata datos de salud, categoría especial del RGPD, así que el cumplimiento condiciona la arquitectura desde el día uno. Este resumen es orientativo y debe revisarlo un asesor legal especializado en protección de datos sanitarios.

| Norma | Qué implica para el producto |
| --- | --- |
| RGPD (art. 9) y LOPDGDD (LO 3/2018) | Base legal para tratar datos de salud; derechos de los pacientes; consentimiento propio desde los 14 años |
| Ley 41/2002 de autonomía del paciente | Contenido, acceso y custodia de la historia clínica; conservación mínima de 5 años desde el alta de cada proceso |
| Decreto vasco 38/2012 sobre historia clínica | Aplica a la asistencia pública y privada en centros sanitarios de la CAPV; revisar plazos y obligaciones adicionales |
| Reglamento de productos sanitarios (MDR 2017/745) | Si el software ayuda a diagnosticar o decide tratamientos, podría ser producto sanitario con marcado CE |
| Reglamento de IA (UE 2024/1689, modificado por el 2026/1744) | Transparencia del chatbot desde 2 de agosto de 2026; obligaciones de alto riesgo desde 2 de diciembre de 2027 (Anexo III) o 2 de agosto de 2028 (IA en productos sanitarios) |

Reparto de papeles:

- Cada profesional o clínica es **responsable del tratamiento** de sus pacientes.
- La plataforma es **encargada del tratamiento**: firma un contrato de encargo (art. 28 RGPD) con cada tenant.
- Autoridad de control: la AEPD para el sector privado; la Autoridad Vasca de Protección de Datos solo si en el futuro hay clientes del sector público vasco (p. ej. Osakidetza).

Obligaciones que entran en el plan de trabajo:

- [ ] Evaluación de impacto (EIPD) antes del lanzamiento.
- [ ] Delegado de Protección de Datos para la plataforma.
- [ ] Registro de actividades de tratamiento.
- [ ] Alojamiento en la UE y control de transferencias internacionales (incluido el proveedor de IA).
- [ ] Cifrado en tránsito y en reposo, doble factor para profesionales, registro de accesos.
- [ ] Textos legales y consentimientos (paciente y profesional), en castellano (euskera cuando se añada el idioma).
- [ ] Análisis regulatorio MDR de las funciones de IA antes de activarlas.
- [ ] Confirmar que cada profesional ejerce en un centro sanitario autorizado (requisito para psicología sanitaria y fisioterapia).

Fuentes: [Ley 41/2002](https://www.boe.es/buscar/act.php?id=BOE-A-2002-22188), [Decreto 38/2012](https://www.euskadi.eus/y22-bopv/es/bopv2/datos/2012/03/1201512a.shtml), [Ministerio de Sanidad: Ómnibus IA y MDR](https://www.sanidad.gob.es/areas/saludDigital/estrategiaIASNS/doc/IASNS_OmnibusAI_SimplificacionMDR-IVDR_Nov2026.pdf), [Reglamento (UE) 2026/1744](https://www.boe.es/doue/2026/1744/L00001-00041.pdf).

## Requisitos no funcionales y arquitectura

La arquitectura se cerrará cuando decidamos stack y equipo; estos son los requisitos que debe cumplir.

| Ámbito | Requisito propuesto |
| --- | --- |
| Seguridad | Cifrado TLS y en reposo; doble factor para profesionales; roles y permisos por tenant; registro de auditoría inmutable |
| Disponibilidad | 99,5 % mensual en el piloto; copias de seguridad diarias cifradas, restauración probada |
| Alojamiento | Nube con región en la UE (idealmente España) |
| Rendimiento | App usable con conexión móvil lenta; vídeos en streaming adaptativo |
| Idiomas | Castellano en el lanzamiento; textos externalizados para añadir euskera sin rehacer pantallas |
| Accesibilidad | WCAG 2.2 nivel AA en web y app |
| Escalabilidad | Diseño multitenant que soporte cientos de profesionales sin cambios de arquitectura |

Componentes previstos: API backend única, web de administración, app móvil multiplataforma, almacenamiento de vídeos, servicio de notificaciones y capa de IA desacoplada (para poder cambiar de proveedor de modelos).

### Arquitectura serverless en AWS (propuesta)

Objetivo: coste casi nulo sin uso y nada de servidores que mantener. Todo en la región de AWS en España (eu-south-2) o, si un servicio no está allí, en otra región de la UE.

**Presupuesto del MVP:** suscripción a Claude, dominio y el mínimo de AWS para operar una prueba pequeña, apoyándose en las capas gratuitas. Con ese tope encaja mejor la opción de base de datos que no tenga coste fijo mensual.

| Pieza | Servicio AWS | Motivo |
| --- | --- | --- |
| API | API Gateway + Lambda | Pago por petición, sin servidores |
| Base de datos | DynamoDB (modo bajo demanda) | Capa gratuita permanente y sin coste fijo; encaja con el presupuesto del MVP. Ver criterios de paso a Aurora más abajo |
| Autenticación | Cognito | Usuarios, doble factor y grupos por tenant sin desarrollo propio |
| Vídeos y adjuntos | S3 + CloudFront | Almacenamiento cifrado y entrega con URLs firmadas de corta duración |
| Notificaciones | SNS + FCM/APNs | Push a iOS y Android |
| Tareas programadas | EventBridge Scheduler | Recordatorios y alertas de adherencia |
| IA | Amazon Bedrock | Los datos no salen de AWS ni se usan para entrenar; simplifica el contrato de encargo |
| Web de administración | S3 + CloudFront | Sitio estático |
| App móvil | React Native (Expo) o Flutter | Un solo código para iOS y Android |
| Infraestructura | AWS CDK o SST | Todo definido como código, reproducible por agentes |

### Datos: DynamoDB ahora, Aurora y data lake solo si hacen falta

El MVP usa DynamoDB. Se pasa a Aurora PostgreSQL cuando se cumpla alguno de estos criterios, no antes:

| Señal | Ejemplo | Alternativa antes de migrar |
| --- | --- | --- |
| Consultas que DynamoDB no resuelve bien | Informes con filtros combinados libres, listados que cruzan muchas entidades | Añadir un índice secundario, o exportar a S3 y consultar con Athena |
| Demasiados índices | La tabla necesita más de 6–8 índices secundarios para cubrir pantallas | Revisar el diseño de claves |
| Integridad relacional compleja | Operaciones que tocan muchas entidades a la vez y deben ser atómicas | Transacciones de DynamoDB (hasta 100 elementos) |
| Cliente grande que exige otro aislamiento | Clínica u hospital que pide base de datos o esquema propio | Tabla de DynamoDB dedicada para ese tenant |
| El coste deja de compensar | Tráfico alto y constante en el que Aurora sale más barato que pagar por petición | Pasar DynamoDB a capacidad aprovisionada |

Para que la migración sea barata si llega:

- Todo el acceso a datos pasa por una capa de repositorios; ninguna Lambda habla con DynamoDB directamente.
- El diseño de claves y los patrones de acceso quedan documentados en este documento.
- DynamoDB Streams activado, para poder replicar a Aurora o a S3 sin parar el servicio.

Sin data lake en el MVP. Se revisa cuando haya varios profesionales y se necesite analítica entre tenants o datos anonimizados para la IA; entonces se exporta de DynamoDB a S3 en formato Iceberg sin tocar la app.

### Seguridad del MVP

Los servicios gestionados dan casi toda la seguridad básica por configuración, no por desarrollo. Lo que la ley exige no se puede aplazar desde el primer paciente real; lo demás, sí.

| Medida | Cuándo | Coste aproximado |
| --- | --- | --- |
| Cifrado en reposo (KMS) y en tránsito (TLS) | Desde el primer paciente real | Configuración |
| Doble factor para profesionales (Cognito) | Desde el primer paciente real | Configuración |
| Aislamiento por tenant en la base de datos | Desde el primer paciente real | Diseño del modelo de datos |
| Registro de accesos a la historia clínica | Desde el primer paciente real | Una tabla de auditoría |
| Copias de seguridad con restauración probada | Desde el primer paciente real | Configuración |
| Permisos mínimos en IAM y CloudTrail activo | Desde el primer paciente real | Configuración |
| EIPD, contrato de encargo y textos legales | Antes del primer paciente real | Trabajo documental |
| WAF, pentest externo | Antes de abrir a otros profesionales | Bajo a medio |
| Certificaciones (ISO 27001, ENS) | Solo si lo piden clientes grandes o públicos | Alto |

**Fases de datos decididas:**

1. **MVP con datos ficticios.** Sin datos personales reales; la seguridad puede ser mínima y la infraestructura casi gratuita.
2. **Prueba con pacientes voluntarios.** Un grupo pequeño firma un contrato y un consentimiento específicos para la prueba. Siguen siendo datos de salud reales, así que antes de este paso se activa todo el bloque “desde el primer paciente real” y se hacen la EIPD y los textos legales.
3. **Piloto abierto** con los pacientes de la profesional.

### Equipo y forma de trabajo

El equipo es la persona promotora y Claude, con agentes de IA que ejecutan las tareas. Por eso las tareas deben ser pequeñas, con criterios de aceptación claros y tests automatizados, y la infraestructura debe estar definida como código. Las tareas rutinarias pueden ir con el modelo más económico; el diseño del modelo de datos, la seguridad y la revisión de código sensible conviene hacerlos con un modelo más capaz.

### Entorno de desarrollo

- **Local:** [AWS Emulator](https://aws.amazon.com/blogs/aws/test-your-applications-against-aws-locally-with-aws-emulator/) para desarrollar y pasar tests contra DynamoDB, S3, Lambda y API Gateway sin coste. Los agentes lo usan para comprobar su propio trabajo.
- **Cuenta AWS de desarrollo:** despliegue real con datos ficticios para validar lo que el emulador no reproduce fielmente (permisos IAM, aislamiento entre tenants, Cognito). Con alarma de presupuesto.
- **Cuenta AWS de producción:** separada, se crea antes de la prueba con voluntarios.
- **Repositorio:** [Porto92/Tartean](https://github.com/Porto92/Tartean) en GitHub. Las reglas para agentes están en su CLAUDE.md.
- **Flujo:** cada tarea se desarrolla y prueba en local, se despliega a desarrollo con integración continua y solo pasa a producción tras revisión.

### Marca y sistema de diseño

Antes de empezar el frontend se fija la marca y se recoge en un sistema de diseño compartido. Lo usan la web pública, la web del profesional y la app, y los agentes lo toman como referencia.

Contenido del sistema de diseño:

- Nombre, claim y tono de voz (cercano con el paciente, profesional con el fisioterapeuta).
- Logotipo e icono de app.
- Paleta de colores con contraste accesible, en modo claro y oscuro.
- Tipografías y escala de tamaños.
- Componentes base: botones, tarjetas de ejercicio, escalas de feedback, gráficas de evolución.
- Estilo de las ilustraciones de ejercicios, si se adopta la opción 2D.

El frontend toma los valores (colores, tipografías, espaciados) de un único paquete de tokens compartido entre web y app.

### Marca: Tartean

La plataforma se llama **Tartean**, que en euskera significa “entre medias”. La marca transmite calma, cercanía y calidez, sin perder el tono profesional.

**Por qué Tartean.**

- **Describe el producto.** La app vive en el tiempo que pasa entre una sesión y la siguiente, justo donde el profesional pierde hoy la visibilidad del paciente.
- **Habla de la relación.** Tartean está entre el profesional y el paciente: es el puente que los mantiene conectados.
- **Tiene raíces.** Un nombre en euskera refleja el origen vasco del proyecto y lo distingue de las marcas genéricas en inglés del sector.
- **Es fácil.** Siete letras, se pronuncia igual en castellano y en euskera y no se confunde con términos médicos.

**El logotipo.**

![Guía del logotipo de Tartean](marca/tartean-guia-logo.png)

- **Símbolo:** dos formas orgánicas que evocan a la vez hojas (crecimiento, recuperación) y manos (cuidado, acompañamiento). Se inclinan una hacia la otra y dejan un espacio entre ellas: el “entre medias” del nombre. El círculo central es la persona, sostenida por ese cuidado.
- **Degradado:** de rosa orquídea a melocotón cálido, de lo sereno a lo cálido.
- **Logotipo de texto:** “tartean” en minúsculas, con una serif elegante inspirada en Playfair Display. Las minúsculas lo hacen cercano; la serif le da un aire profesional.
- **Versiones:** logo horizontal, isotipo (símbolo solo, para el icono de la app) y versión monocroma en ciruela.
- **Personalidad:** cálida, serena, cercana y profesional.

**Archivos vectoriales (SVG).** Fuente oficial del logo. El texto “tartean” está convertido a trazos con Playfair Display, así que se ve igual en cualquier equipo, y el degradado recorre el símbolo completo de rosa a melocotón.

![Logo horizontal de Tartean](../packages/design-tokens/assets/tartean-logo-horizontal.svg)

![Isotipo de Tartean](../packages/design-tokens/assets/tartean-isotipo.svg)

![Logo monocromo de Tartean](../packages/design-tokens/assets/tartean-logo-monocromatico.svg)

**Sistema de diseño.** La referencia viva de la marca es el [sistema de diseño de Tartean](https://claude.ai/artifact/BARgY5zZCaep9Qz38eydeV): colores con tema claro y oscuro, tipografías, espaciados, logos (incluidos el icono de app y la versión en blanco) y los primeros componentes (botón, chip, tarjeta de ejercicio y escala de feedback). Web y app toman de ahí sus valores; si cambia algo de marca, se cambia allí primero.

| Elemento | Propuesta inicial |
| --- | --- |
| Nombre | Tartean (“entre medias” en euskera): la app acompaña al paciente entre sesiones. Pendiente comprobar marca en OEPM/EUIPO y dominio |
| Logotipo | Definido: símbolo de hojas y manos con círculo central + “tartean” en serif minúscula |
| Tipografía de títulos | Playfair Display (serif de alto contraste, licencia abierta) |
| Tipografía de texto | DM Sans (sans serif redondeada, licencia abierta) |
| Color principal | Orquídea, para botones y acciones |
| Colores de apoyo | Ciruela oscuro para texto, malva para superficies, melocotón como acento cálido, lavanda claro de fondo |
| Botones | Píldora totalmente redondeada; principal relleno, secundario claro |
| Tarjetas | Esquinas muy redondeadas, sombras suaves, degradados sutiles |
| Ilustración | Cartoon amable, formas redondeadas; personaje propio para los ejercicios |
| Tono de voz | Cercano y motivador con el paciente; claro y profesional con el fisioterapeuta |

Todos los colores se ajustan para cumplir contraste AA en texto y botones.

## Preguntas abiertas y decisiones pendientes

Se marcan conforme se responden y la respuesta se incorpora a su sección.

- [x] Especialidad del piloto: fisioterapia.
- [x] MVP: pacientes, ejercicios, pautas, seguimiento, historia clínica y mensajería. Agenda y cuestionarios justo después; chatbot del paciente en fase 2.
- [x] Pacientes menores: no, solo adultos.
- [x] Idioma de lanzamiento: castellano.
- [x] Historia clínica previa: no se migra; se empieza de cero.
- [x] Equipo: persona promotora + Claude y agentes de IA.
- [x] Infraestructura: serverless en AWS, priorizando coste operativo mínimo; desarrollo local con AWS Emulator.
- [x] Datos del MVP: ficticios; después, prueba con pacientes voluntarios bajo contrato específico.
- [x] Presupuesto: suscripción a Claude, dominio y mínimo de AWS.
- [x] Agenda: propia; integraciones con calendarios externos solo si el producto funciona en el mercado.
- [x] Base de datos: DynamoDB; Aurora solo si se cumple algún criterio de migración. Sin data lake en el MVP.
- [x] Fecha objetivo del MVP: un mes, con el plan de 4 semanas.
- [x] Modelo de negocio: suscripción por niveles para profesionales; cobro con Stripe y facturación con VeriBai.
- [ ] ¿Cómo es hoy un tratamiento típico? (sesiones, duración, frecuencia de ejercicios en casa) — pendiente de la profesional
- [ ] ¿Qué feedback concreto quiere recoger la profesional tras cada ejercicio? — pendiente de la profesional
- [ ] Personaje cartoon de la marca para la línea de I+D de animación.
- [ ] Comprobar marca Tartean (OEPM/EUIPO) y dominio.
- [ ] Límites y precio de cada nivel de suscripción.
- [ ] Domicilio fiscal de la empresa (confirma TicketBAI y en qué territorio).
