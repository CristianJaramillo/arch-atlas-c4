# AGENTS.md — guía para asistentes de código

ArchAtlas (`arch-atlas-c4`) es un visor web de arquitectura de APIs con notación C4 sobre la
taxonomía BIAN. Este archivo explica cómo trabajar en el proyecto sin romperlo. Para el uso del
visor y el formato de datos, lee también el [README](README.md).

## Reglas del proyecto

1. **Proyecto genérico y open source.** No introduzcas nombres de empresas reales, URLs internas,
   repositorios privados, IDs de sistemas reales ni datos de clientes: ni en código, ni en datos,
   ni en comentarios, ni en commits. Para ejemplos usa dominios reservados (`example.com`).
2. **El catálogo de ejemplo se genera, no se edita a mano.**
   `src/resources/api-catalog.json` lo produce `scripts/generate-sample-catalog.mjs`.
   Para cambiar los datos de ejemplo, modifica el script y ejecuta `npm run generate:catalog`.
   El script es determinista (semilla fija): si no cambias el script, el JSON no cambia.
3. **Textos de interfaz y comentarios en español.** Los identificadores de código, en inglés.
   Los términos BIAN y C4 se dejan en inglés (Business Area, Service Domain, Container…).
4. **TypeScript se mantiene en 6.x**: `vue-tsc` aún no soporta TypeScript 7.
5. Node `^22.22.2` o `>=24.15.0`.

6. **Mermaid ≥ 11** (hoy 12.x): Code View usa la sintaxis `participant X@{ "type": "database" } as Nombre`.
   Mermaid aplica estilos propios a los `tspan`; para recolorear texto del SVG, apunta al `tspan`
   (ver los estilos de `.actor-man` en `SequenceView.vue`).

## Comandos

```sh
npm install
npm run dev               # servidor de desarrollo (Vite)
npm run build             # type-check (vue-tsc) + build de producción: úsalo para validar
npm run generate:catalog  # regenera src/resources/api-catalog.json
```

**No hay pruebas automatizadas.** Para validar un cambio:

1. `npm run build` debe terminar sin errores (incluye el chequeo de tipos). Los avisos de chunk
   mayor a 500 kB son esperados (Cytoscape + ELK en el bundle principal; Mermaid en chunks aparte).
2. Abre el visor con `npm run dev` y revisa en el navegador lo que tocaste: las cuatro vistas
   (System, Container, Component y Code View), colapsar/expandir con doble clic, selección,
   búsqueda, ◐ Capas y ⚠ Incumplimientos. En Code View, que el diagrama se dibuje (un error de
   sintaxis de Mermaid aparece en rojo en la propia vista).
   En desarrollo la instancia de Cytoscape está en `window.__cy` para inspeccionar desde la consola.
3. Sin errores en la consola del navegador.

## Arquitectura

Flujo de datos, de un solo sentido:

```
api-catalog.json
   │  src/model/catalog.ts      buildModel(): árbol BIAN normalizado (ArchModel)
   ▼
ArchModel { nodes, roots, relations }
   │  src/model/c4View.ts       C4Projector.elements(expanded): qué se ve y cómo se etiqueta
   ▼
ElementDefinition[] de Cytoscape (nodos, fronteras y relaciones agrupadas)
   │  src/model/elkLayout.ts    computeC4Layout(cy): posiciones con ELK
   ▼
src/components/ArchitectureView.vue   render(): dibuja, anima y gestiona la interacción

Code View (rama aparte, sobre el mismo ArchModel):
ArchModel ──► src/model/sequence.ts  buildSequence(): código Mermaid ──► SequenceView.vue  mermaid.render()
```

### Modelo (`src/model/`)

| Archivo | Qué hace | Puntos clave |
|---------|----------|--------------|
| `catalog.ts` | Convierte el JSON en `ArchModel`. | Jerarquía `area → domain → serviceDomain → api → operation` (`NodeKind`); `person` y `externalSystem` son raíces fuera de las fronteras BIAN (catálogo: `people`, `externalSystems`); `container` (contenedores que no son API, sin operaciones) está al nivel de `api`. Deduplica estereotipos por `slug`; los Business Domains salen de `isPartOf` del Service Domain y se ubican en el área cuyo `composedOf` los contiene (si ninguna, cuelgan de `area:unassigned`). Las APIs de capa `BUSINESS` cuelgan directamente de la Business Area. Las relaciones van entre **operaciones** y **contenedores**. |
| `c4View.ts` | Proyección C4 según el conjunto `expanded`. | Un nodo es visible si todos sus ancestros están expandidos; uno expandido con hijos se dibuja como frontera. Las relaciones se elevan al ancestro visible de cada extremo y se agrupan con conteo (`representative()`). `C4_LEVELS` define la barra: System/Container/Component View son niveles del grafo (`level`) y Code View (`level: null`) abre `SequenceView`. `KIND_LEVEL` decide qué se expande en cada nivel. `LEAF_SIZE` fija el tamaño de cada caja. |
| `sequence.ts` | Code View: `buildSequence(model, opId, originId?)` produce el código Mermaid; `entryOperations(model, id)` da las operaciones de partida de un elemento. | Antepone la cadena de llamadores (BFS hacia atrás: `originId`, si no la persona más cercana) y recorre las relaciones salientes en profundidad con `->>+`/`-->>-`. El broker es asíncrono (`-)`) y sus entregas se dibujan una sola vez. Límites: `MAX_MESSAGES`, `MAX_DEPTH`. Participantes: `actor` para personas, `@{ "type": "database" }`/`"queue"` para BD y broker (Mermaid 11+), externos en un `box`. |
| `c4Shapes.ts` | Formas de contenedor (`ElementShape`): tamaño, área de texto y forma nativa o SVG. | Las formas SVG (`database`, `broker`, `webView`, `mobileApp`) se pintan como `background-image` del tamaño exacto del nodo; por eso cada forma fija `w`/`h`. La leyenda usa `shapeImage()` para las miniaturas. |
| `c4Style.ts` | Hoja de estilos de Cytoscape y paletas. | `KIND_COLORS`: paleta azul de draw.io por tipo de elemento (de más profundo a más tenue; gris para externos), que es la de por defecto. `LAYER_COLORS` solo se aplica con la clase `by-layer` (botón ◐ Capas). En Cytoscape gana la última regla, no la más específica: respeta el orden de la hoja. La leyenda (`C4Legend.vue`) lee estas mismas constantes. |
| `elkLayout.ts` | Layout con ELK `layered`, de izquierda a derecha. | Cada frontera se distribuye por separado; las relaciones se proyectan a hermanos dentro del ancestro común porque ELK solo ordena aristas entre hijos directos. `BOUNDARY_PADDING.bottom` deja espacio a la etiqueta de la frontera. |
| `selection.ts` | Tipos de la selección (nodo o relación) que consume el panel de detalle. | |

### Componentes (`src/components/`)

| Archivo | Qué hace |
|---------|----------|
| `ArchitectureView.vue` | Lienzo y barra superior. Estado: `expanded`, `activeLevel`, `selection`, `showIssues`, `query`. `render()` reconstruye los elementos, anima desde la posición previa del ancestro y aplica el layout; `layoutRun` descarta layouts obsoletos. También: foco, búsqueda, zoom, minimapa (`cytoscape-navigator`), exportar PNG y atajos (`Esc`). |
| `DetailPanel.vue` | Panel lateral de un nodo (ruta BIAN, métricas, relaciones entrantes/salientes, incumplimientos, repositorios) o de una relación agrupada (lista de llamadas reales). |
| `C4Legend.vue` | Leyenda plegable de la notación. |
| `SequenceView.vue` | Code View. Se monta sobre el lienzo cuando `codeOperation` no es `null` (el grafo sigue montado debajo). Carga Mermaid con `import()` dinámico. |

## Recetas frecuentes

- **Agregar un campo del catálogo al panel de detalle**: añádelo a `RawApi`/`RawOperation` y a
  `ArchNode` en `catalog.ts`, cópialo en `buildModel()`, muéstralo en `DetailPanel.vue` y, si debe
  venir en los datos de ejemplo, genéralo en el script.
- **Agregar una capa** (además de RECEPTION/BUSINESS/DOMAIN/PROXY): tipo `Layer` en `catalog.ts`,
  color en `LAYER_COLORS` (`c4Style.ts`), datos en el generador (`LAYER_PREFIX`, APIs y
  dependencias) y la tabla de capas del README.
- **Agregar o cambiar un nivel C4**: `NodeKind`, `KIND_LABEL`, `KIND_LEVEL`, `C4_LEVELS` y
  `LEAF_SIZE` en `c4View.ts`, más su color en `KIND_COLORS`.
- **Agregar una forma de contenedor**: valor nuevo en `ElementShape` (`catalog.ts`) y su entrada en
  `ELEMENT_SHAPES` (`c4Shapes.ts`): forma nativa de Cytoscape o función `svg(w, h, color)`. Estilos
  y leyenda se generan solos. Úsala en el generador y documéntala en la tabla de formas del README.
- **Agregar un contenedor que no es API** (BD, broker, app): entrada en `containers` del catálogo
  (en el generador, `createContainer()`); sus relaciones van en `edges` como las de las operaciones,
  con el protocolo en `label`.
- **Cambiar etiquetas de las cajas**: `boxLabel()` y `boundaryLabel()` en `c4View.ts`.
- **Ajustar el espaciado del diagrama**: `GROUP_OPTIONS` y `BOUNDARY_PADDING` en `elkLayout.ts`.
- **Usar datos reales**: reemplaza `api-catalog.json` por un archivo con la misma estructura
  (ver README, "Fuente de datos"). No lo subas al repositorio si contiene información privada.

## Ideas de mejora (backlog)

Inspiradas en herramientas de modelado C4 colaborativas:

- **Filtros** por capa, Business Area, especificación (RAML/OAS) o solo con incumplimientos.
- **Vistas guardadas**: persistir `expanded`, nivel y foco en la URL para compartir enlaces.
- **Cargar un catálogo** desde archivo o URL en tiempo de ejecución, sin recompilar.
- **Diferencias entre versiones** del catálogo (APIs nuevas, eliminadas o modificadas).
- **Exportar** el grafo a SVG y a formatos C4 de texto (Structurizr DSL, PlantUML).
- **Code View alternativo**: diagrama de clases o entidad-relación (lo que propone el C4 oficial para
  el nivel de código), por ejemplo a partir de los esquemas RAML/OAS de cada operación.
- **Code View**: agrupar participantes por Business Area con `box` y permitir elegir la profundidad.
- **Pruebas**: unitarias para `buildModel()` y `C4Projector` (p. ej. con Vitest) y una de humo
  del render.
- **Rendimiento**: dividir el bundle (import dinámico de ELK) para quitar el aviso de 500 kB.
