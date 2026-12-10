# ArchAtlas

Visor web interactivo de **arquitectura de APIs** con notación [C4](https://c4model.com/), pensado para
equipos de **Gobierno de APIs**. Dibuja como grafo navegable un catálogo de APIs y operaciones,
organizado según la taxonomía **BIAN** (Banking Industry Architecture Network), y muestra las
dependencias entre las capas de integración.

> El catálogo incluido es **ficticio**: lo genera `scripts/generate-sample-catalog.mjs` a partir de la
> taxonomía pública BIAN. Sustitúyelo por el de tu organización para usar el visor con datos reales.

## Propósito

El objetivo del proyecto es dar a los equipos de arquitectura y gobierno una vista única y navegable de:

- **Qué APIs existen** y qué operaciones exponen.
- **Dónde encaja cada API** dentro del modelo BIAN (*Business Area* → *Service Domain* → API → operación).
- **Cómo se encadenan las llamadas** entre capas, para detectar dependencias, acoplamientos y
  operaciones huérfanas o fuera de patrón.

### Modelo de capas

Cada operación pertenece a una de cuatro capas, que el grafo distingue por color:

| Capa | Color | Rol |
|------|-------|-----|
| `RECEPTION` | Azul `#589cfa` | Recepción: punto de entrada de canales y consumidores. |
| `BUSINESS` | Verde `#4bce97` | Negocio: orquestación de procesos de negocio. |
| `DOMAIN` | Amarillo `#f5cd47` | Dominio: servicios de un *Service Domain* BIAN. |
| `PROXY` | Naranja `#fea362` | Proxy: fachada hacia sistemas de backend o terceros. |

Las aristas (todas `HTTPS`) siguen el flujo `RECEPTION → BUSINESS`, `RECEPTION → DOMAIN`,
`BUSINESS → DOMAIN` y `DOMAIN → PROXY`.

Los contenedores (nodos compuestos, con borde punteado) representan la jerarquía BIAN:
`BusinessArea` / `BusinessDomain` / `ServiceDomain` → `API` → operaciones.

## Fuente de datos

Todo el contenido proviene de un archivo estático: [`src/resources/api-catalog.json`](src/resources/api-catalog.json).
Este repositorio trae datos de ejemplo generados con `npm run generate:catalog`
(`scripts/generate-sample-catalog.mjs`, determinista). Su estructura es:

| Clave | Contenido |
|-------|-----------|
| `apis` | APIs (nombre, capa, especificación `RAML`/`OAS`, versión, `basePath`, clasificación BIAN). |
| `apiOperations` | Operaciones de cada API (método, ruta, descripción y, cuando aplica, `errors` con incumplimientos de las reglas de nomenclatura de gobierno). |
| `stereotypes` | Nodos de la taxonomía BIAN (`BusinessArea`, `ServiceDomain`). |
| `edges` | Dependencias entre operaciones (`source` → `target`). |
| `numberOfApis`, `numberOfOperations` | Totales del catálogo. |

Cada elemento lleva un objeto `data` con el formato de nodo/arista de [Cytoscape.js](https://js.cytoscape.org/)
(`id`, `name`, `type`, `parent`, `width`). Así se carga directamente en el grafo.

Para usar datos reales basta con reemplazar este archivo por un catálogo con la misma estructura
(por ejemplo, generado a partir de las especificaciones RAML/OAS de tus APIs).

## Uso del visor

La vista sigue el [modelo C4](https://c4model.com/): cajas con **nombre**, **[tipo: tecnología]** y
descripción; fronteras punteadas con la etiqueta al pie; relaciones `Usa [HTTPS]`.

| BIAN | C4 | Cómo se ve |
|------|----|-----------|
| Business Area | Frontera empresarial | Caja azul marino / frontera punteada |
| Business Domain | Frontera | Caja azul / frontera punteada |
| Service Domain | Sistema de software | Caja azul C4 / frontera punteada |
| API | Contenedor | Color de la capa (`RECEPTION`, `BUSINESS`, `DOMAIN`, `PROXY`) |
| Operación | Componente | Tono claro de la capa con borde del mismo color |

- **Colapsar / expandir**: doble clic sobre cualquier caja o frontera, o el botón del panel de detalle.
  Las cajas con doble borde se pueden expandir.
- **Niveles C4** (barra superior): Áreas → Dominios → Service Domains → APIs → Operaciones.
- **Las relaciones nunca se pierden**: al colapsar un elemento, las llamadas de su contenido se
  agrupan sobre él (`14 llamadas [HTTPS]`; el grosor indica cuántas). Clic en una relación agrupada
  muestra la lista de llamadas reales y permite abrir cada una ya expandida.
- **Zoom por componente**: clic en un elemento resalta sus relaciones y atenúa el resto; *Enfocar*
  encuadra el elemento junto con todo lo que usa y lo que lo usa, sin quedar tapado por el panel.
  También: rueda del ratón, botones `− + ⤢`, doble clic en el fondo para ver todo, y minimapa.
- **Búsqueda**: por nombre de API, operación o dominio; expande lo necesario y enfoca el resultado.
- **⚠ Incumplimientos**: resalta las operaciones con reglas de gobierno incumplidas (campo `errors`).
- **PNG**: descarga el diagrama completo.
- `Esc` limpia la selección.

## Tecnología

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + TypeScript
- [Cytoscape.js](https://js.cytoscape.org/) para el render del grafo
- [ELK (elkjs)](https://eclipse.dev/elk/) para el layout: rejilla por frontera y capas de izquierda a derecha según las dependencias
- [cytoscape-navigator](https://github.com/cytoscape/cytoscape.js-navigator) para el minimapa

### Estructura

| Archivo | Responsabilidad |
|---------|-----------------|
| `scripts/generate-sample-catalog.mjs` | Genera el catálogo de ejemplo con datos genéricos. |
| `src/model/catalog.ts` | Lee `api-catalog.json` y arma el árbol BIAN (deduplica estereotipos, deriva los Business Domains). |
| `src/model/c4View.ts` | Proyección C4: qué está visible según lo expandido, etiquetas y agrupación de relaciones. |
| `src/model/c4Style.ts` | Hoja de estilos C4 y paleta de capas. |
| `src/model/elkLayout.ts` | Cálculo del layout con ELK. |
| `src/components/ArchitectureView.vue` | Lienzo, barra de herramientas, selección, foco y navegación. |
| `src/components/DetailPanel.vue` | Panel de detalle de un elemento o de una relación. |
| `src/components/C4Legend.vue` | Leyenda de la notación. |

En modo desarrollo (`npm run dev`), la instancia de Cytoscape queda disponible en la consola del
navegador como `window.__cy` para depurar.

## Trabajar con agentes (LLM)

Las instrucciones para asistentes de código están en [`AGENTS.md`](AGENTS.md)
(`CLAUDE.md` apunta al mismo archivo).

## Requisitos

- Node.js `^22.22.2` o `>=24.15.0` (lo exigen Vite 8 y npm-run-all2 9)

## Uso

```sh
npm install        # instalar dependencias
npm run dev        # servidor de desarrollo con hot-reload
npm run build      # type-check + build de producción en dist/
npm run preview    # servir localmente el build de dist/
npm run generate:catalog  # regenerar el catálogo de ejemplo
```

## Notas de mantenimiento

- **TypeScript se mantiene en 6.x.** `vue-tsc` (vía Volar) aún no es compatible con TypeScript 7.
