# Tartean — sistema de diseño

> Copia en el repositorio del [sistema de diseño vivo](https://claude.ai/artifact/BARgY5zZCaep9Qz38eydeV). En el código, los valores salen de `packages/design-tokens` (`src/tokens.json` → `tokens.css` para la web y `tokens` en TypeScript para la app); logos en `packages/design-tokens/assets/` y fuentes en `packages/design-tokens/fonts/`. Los componentes del sistema de diseño se portan a cada app en las issues #10 y #14.

Tartean acompaña a los pacientes de fisioterapia (y, más adelante, de psicología) entre una sesión y la siguiente. "Tartean" significa "entre medias" en euskera. Este sistema es la referencia única para la web pública, la web del profesional y la app móvil del paciente: colores, tipografías, espacios, componentes y logotipos salen de aquí.

## Personalidad

Cálida, serena, cercana y profesional. Tartean no corre ni presiona: invita. La calma se construye con espacio generoso, formas redondeadas, colores suaves y frases cortas.

- **Con el paciente:** cercano y motivador, de tú. "Hoy te tocan 3 ejercicios. Unos 15 minutos."
- **Con el profesional:** claro, preciso y respetuoso con su criterio. "María ha completado el 80 % de la pauta esta semana."
- **Sí:** frases cortas, verbos al principio, reconocer el esfuerzo ("Buen trabajo, ya llevas 4 días seguidos").
- **No:** culpabilizar ("No has hecho tus ejercicios"), urgencia, signos de exclamación en serie, emojis en la interfaz, jerga clínica con el paciente.
- Tratamiento en castellano neutro; mayúscula solo al inicio de frase en botones y títulos ("Empezar ejercicio", no "Empezar Ejercicio").

## Logotipo

Dos formas orgánicas, entre hojas (crecimiento, recuperación) y manos (cuidado), se inclinan una hacia la otra y dejan un espacio entre ellas: el "entre medias". El círculo central es la persona. El texto "tartean" va en minúsculas en Playfair Display, convertido a trazos.

- **Logo horizontal** (degradado `orchid` → `peach` + texto en `ink`): uso general sobre `surface-100` y `surface-200`.
- **Isotipo**: espacios pequeños, avatar, favicon.
- **Icono de app**: isotipo sobre `surface-200`, cuadrado; el sistema operativo redondea las esquinas.
- **Monocromo ciruela**: impresión a una tinta, documentos, facturas.
- **Blanco**: sobre fondos oscuros (`ink`, `mauve`, fotos).
- Área de respeto: la altura del círculo central alrededor de todo el logo. Tamaño mínimo del isotipo: 24 px.
- No: cambiar los colores del degradado, girar o separar las formas, poner el logo en color sobre fotos, añadir sombras o contornos.

## Color

Rosa orquídea y melocotón, sobre fondos lavanda casi blancos, con ciruela como color de texto. Los colores son tokens semánticos con tema claro y oscuro; el claro es el principal.

- `surface-100` fondo de página, `surface-200` secciones y cabeceras suaves, `surface-raised` tarjetas.
- `ink` texto principal, `ink-muted` texto secundario. Ambos cumplen 4,5:1 sobre las tres superficies en los dos temas.
- `orchid-strong` es el color de acción: fondo del botón principal (texto en `on-orchid`) y enlaces. `orchid` es el color de marca para gráficos e iconos.
- `peach` y `peach-soft` aportan calidez: tarjetas destacadas, mensajes de ánimo. Texto encima en `on-peach`.
- `mauve` para tarjetas de ejercicio con vídeo o ilustración; texto encima en `on-mauve`.
- `success`, `warning`, `danger` solo para estados, siempre acompañados de texto o icono.
- Degradados: solo `orchid` → `peach` (logo, tarjetas destacadas, cabeceras) y `peach-soft` → `surface-100` (fondos de portada). Nada de degradados azules o violetas.

## Tipografía

- **Playfair Display** (serif, 500) para títulos: aporta elegancia y calma. Estilos `display`, `title-lg`, `title-md`, `title-sm`.
- **DM Sans** para todo lo demás: legible, redondeada, cercana. Estilos `body-lg`, `body`, `label`, `caption`.
- Las instrucciones de ejercicios en la app usan `body-lg` (17 px): muchos pacientes son personas mayores.
- Nunca Playfair por debajo de 20 px ni en botones.

## Forma y espacio

- Todo lo pulsable es píldora (`radius-pill`): botones, chips, escala de feedback. Chips y puntos de la escala miden al menos 44 px de alto.
- Tarjetas con `radius-lg` (28 px) y `shadow-soft`; nunca bordes laterales de color.
- Margen de pantalla en móvil `space-4`; padding de tarjeta `space-6`; entre secciones `space-8`. Ante la duda, más aire.
- Objetivos táctiles de 44 px como mínimo.

## Ilustración y movimiento

- Ilustraciones cartoon amables: formas redondeadas, sin contornos duros, paleta del sistema, personas diversas y de edades variadas. El personaje de los ejercicios se diseñará con este estilo (ver la línea de I+D de animación en la especificación).
- Animaciones lentas y suaves (200–400 ms, curva ease-out). Con "reducir movimiento" activado, sin animaciones.

## Iconos

Librería: **Heroicons** (licencia MIT), de trazo redondeado que encaja con DM Sans.

- **Outline 24** para navegación y acciones; **solid 20** en espacios pequeños (chips, etiquetas, estados).
- Color `ink` por defecto; `orchid-strong` en el elemento activo o la acción principal; los estados (`success`, `warning`, `danger`) siempre con texto al lado.
- Web: paquete `@heroicons/react`. App: los mismos SVG de Heroicons con `react-native-svg`, para que web y app usen exactamente los mismos iconos.
- Iconos decorativos ocultos al lector de pantalla; un botón solo con icono lleva etiqueta accesible en castellano ("Cerrar", "Editar ejercicio").

## Accesibilidad

- Contraste mínimo 4,5:1 en texto y 3:1 en bordes de control, iconos y foco, en los dos temas.
- Foco de teclado: 2 px de hueco en el color de fondo y anillo sólido de 2 px en `focus`.
- Los estados nunca se comunican solo con color.

## Componentes

Definidos en el sistema de diseño vivo (con vista previa interactiva). Se implementan en `apps/web/src/ui` y `apps/mobile/src/ui` usando los tokens.

- **Button**: principal (`orchid-strong`), secundario y fantasma.
- **Chip**: filtros y selección (zona corporal, material).
- **ExerciseCard**: tarjeta de ejercicio con duración, series y material.
- **FeedbackScale**: escala 0–10 para dolor o esfuerzo.

## Pendiente

- Personaje cartoon para los ejercicios.
- Componentes de la web del profesional (tablas de pacientes, gráficas de evolución).

## Referencia de tokens

Generado desde `packages/design-tokens/src/tokens.json`.

### Colores

| Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| `surface-100` | `#fbf6f9` | `#1e1620` | Fondo de página en web y app. |
| `surface-200` | `#f1e7ee` | `#2a1f2c` | Lavanda niebla: secciones, cabeceras suaves, fondo del icono de app. ink y ink-muted son legibles encima. |
| `surface-raised` | `#ffffff` | `#33263a` | Tarjetas, hojas inferiores y modales sobre surface-100. |
| `ink` | `#3d2a3f` | `#f5eaf1` | Ciruela. Texto principal y títulos sobre cualquier superficie (12:1 en claro, 15:1 en oscuro). |
| `ink-muted` | `#6b566d` | `#c9b6c8` | Texto secundario, metadatos (duración, autor). Legible sobre surface-100 y surface-200 en ambos temas. |
| `line` | `#e3d3df` | `#4a3a4d` | Separadores y bordes decorativos. No usar como borde único de un control. |
| `line-strong` | `#8a7a8c` | `#7a6a7c` | Borde de inputs y controles: 3:1 o más sobre surface-100. |
| `orchid` | `#b8508f` | `#e89ac6` | Color de marca. Inicio del degradado del logo, iconos activos, elementos gráficos. En claro no usar para texto pequeño sobre fondos tintados; usar orchid-strong. |
| `orchid-strong` | `#a2437c` | `#e89ac6` | Fondo del botón principal y texto de enlace. Con on-orchid encima cumple 5,8:1 en claro y 8:1 en oscuro. |
| `on-orchid` | `#ffffff` | `#2a1424` | Texto e iconos sobre orchid-strong. Nunca blanco fijo en oscuro. |
| `orchid-soft` | `#f6ddeb` | `#4a2a40` | Chips seleccionados, fondos de estado activo. Texto encima en orchid-strong. |
| `peach` | `#f4b39b` | `#f4b39b` | Melocotón cálido. Final del degradado del logo, acentos, ilustraciones. Texto encima en on-peach. |
| `on-peach` | `#3d2a3f` | `#3d2a3f` | Texto sobre peach en ambos temas (7,3:1). Ciruela fija: peach no cambia con el tema. |
| `peach-soft` | `#fce6dc` | `#4a3029` | Fondos cálidos de tarjetas destacadas y mensajes de ánimo. |
| `mauve` | `#7a5e7e` | `#9c82a0` | Malva: superficies de tarjetas de ejercicio y reproductor de vídeo. Texto encima en on-mauve. |
| `on-mauve` | `#ffffff` | `#1e1620` | Texto e iconos sobre mauve. |
| `success` | `#3e6b50` | `#8fc3a1` | Ejercicio completado, adherencia buena. Siempre con icono o texto, nunca solo color. |
| `warning` | `#8a5a0e` | `#e8b15a` | Avisos: adherencia baja, pauta próxima a caducar. |
| `danger` | `#b23a48` | `#f08a95` | Errores y alertas clínicas (dolor alto). Siempre con texto que explique la alerta. |
| `focus` | `{orchid-strong}` | `{orchid-strong}` | Anillo de foco de teclado: 2px de hueco en el color de fondo y 2px sólidos en este color. |

### Tipografía

| Estilo | Familia | Tamaño / interlineado | Peso | Uso |
| --- | --- | --- | --- | --- |
| `display` | Playfair Display | 44px / 50px | 500 | Una vez por pantalla: portada de la app, cabecera de la web. |
| `title-lg` | Playfair Display | 32px / 38px | 500 | Título de pantalla y de tarjeta destacada. |
| `title-md` | Playfair Display | 24px / 30px | 500 | Títulos de sección y de tarjetas. |
| `title-sm` | Playfair Display | 20px / 26px | 500 | Nombre de ejercicio en listas. |
| `body-lg` | DM Sans | 17px / 26px | 400 | Instrucciones de ejercicios en la app: pacientes de cualquier edad. |
| `body` | DM Sans | 15px / 22px | 400 | Texto general en web y app. |
| `label` | DM Sans | 14px / 20px | 500 | Botones, chips, etiquetas de formulario. |
| `caption` | DM Sans | 12px / 16px | 500 | Fechas, metadatos, notas al pie. Mínimo absoluto de tamaño. |

### Espaciado

| Token | Valor | Uso |
| --- | --- | --- |
| `space-1` | 4px | Separación entre icono y texto. |
| `space-2` | 8px | Separación entre chips; padding de etiquetas. |
| `space-3` | 12px | Separación entre elementos de una tarjeta. |
| `space-4` | 16px | Margen lateral de pantalla en móvil; padding de botones. |
| `space-6` | 24px | Padding de tarjetas; separación entre tarjetas. |
| `space-8` | 32px | Separación entre secciones. |
| `space-12` | 48px | Aire generoso en cabeceras y portadas: la calma se construye con espacio. |

### Radios

| Token | Valor | Uso |
| --- | --- | --- |
| `radius-sm` | 10px | Inputs, miniaturas pequeñas. |
| `radius-md` | 18px | Tarjetas de lista, avisos. |
| `radius-lg` | 28px | Tarjetas de ejercicio, hojas inferiores, pantallas en web. |
| `radius-pill` | 999px | Botones, chips, escala de feedback. Todo lo pulsable es píldora. |

## Logos

![Guía del logotipo](tartean-guia-logo.png)

| Archivo | Uso |
| --- | --- |
| [`tartean-logo-horizontal.svg`](../../packages/design-tokens/assets/tartean-logo-horizontal.svg) | Logo principal sobre fondos claros |
| [`tartean-isotipo.svg`](../../packages/design-tokens/assets/tartean-isotipo.svg) | Símbolo solo: favicon, avatar, espacios pequeños |
| [`tartean-app-icon.svg`](../../packages/design-tokens/assets/tartean-app-icon.svg) | Icono de app 1024 × 1024 |
| [`tartean-logo-monocromatico.svg`](../../packages/design-tokens/assets/tartean-logo-monocromatico.svg) | Una tinta ciruela: impresión, facturas |
| [`tartean-logo-horizontal-oscuro.svg`](../../packages/design-tokens/assets/tartean-logo-horizontal-oscuro.svg) | Logo principal sobre fondos oscuros (tema oscuro): símbolo en degradado y texto claro |
| [`tartean-logo-blanco.svg`](../../packages/design-tokens/assets/tartean-logo-blanco.svg) | Sobre fondos oscuros |
