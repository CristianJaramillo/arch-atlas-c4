# ArchAtlas

Visor web interactivo de **arquitectura de APIs** con notación [C4](https://c4model.com/), pensado para
equipos de **Gobierno de APIs**. Dibuja como grafo navegable un catálogo de APIs y operaciones,
organizado según la taxonomía **BIAN** (Banking Industry Architecture Network), y muestra las
dependencias entre las capas de integración, las personas que usan las plataformas y los sistemas
externos. Ofrece las cuatro vistas C4 (System, Container, Component y Code View), esta última como
diagrama de secuencia en Mermaid.

> El catálogo incluido es **ficticio**: lo genera `scripts/generate-sample-catalog.mjs` a partir de la
> taxonomía pública BIAN. Sustitúyelo por el de tu organización para usar el visor con datos reales.

## Propósito

El objetivo del proyecto es dar a los equipos de arquitectura y gobierno una vista única y navegable de:

- **Qué APIs existen** y qué operaciones exponen.
- **Dónde encaja cada API** dentro del modelo BIAN (*Business Area* → *Service Domain* → API → operación).
- **Cómo se encadenan las llamadas** entre capas, para detectar dependencias, acoplamientos y
  operaciones huérfanas o fuera de patrón.
- **Cómo fluye una operación de punta a punta**, desde la persona que la origina hasta los sistemas
  externos, en un diagrama de secuencia.

### Modelo de capas

Cada operación pertenece a una de cuatro capas, que el grafo colorea al activar el botón **◐ Capas**:

| Capa | Color | Rol |
|------|-------|-----|
| `RECEPTION` | Azul `#589cfa` | Recepción: punto de entrada de canales y consumidores. |
| `BUSINESS` | Verde `#4bce97` | Negocio: orquestación de procesos de negocio. |
| `DOMAIN` | Amarillo `#f5cd47` | Dominio: servicios de un *Service Domain* BIAN. |
| `PROXY` | Naranja `#fea362` | Proxy: fachada hacia sistemas de backend o terceros. |

Las relaciones entre APIs (`HTTPS`) siguen el flujo `RECEPTION → BUSINESS`, `RECEPTION → DOMAIN`,
`BUSINESS → DOMAIN` y `DOMAIN → PROXY`. Además, los canales (web, app) usan la capa `RECEPTION`, los
dominios usan su base de datos (`JDBC`, …) y publican eventos en el broker (`Kafka`).

Los contenedores (nodos compuestos, con borde punteado) representan la jerarquía BIAN:
`BusinessArea` / `BusinessDomain` / `ServiceDomain` → `API` → operaciones.

## Fuente de datos

Todo el contenido proviene de un archivo estático: [`src/resources/api-catalog.json`](src/resources/api-catalog.json).
Este repositorio trae datos de ejemplo generados con `npm run generate:catalog`
(`scripts/generate-sample-catalog.mjs`, determinista). Su estructura es:

| Clave | Contenido |
|-------|-----------|
| `apis` | APIs (nombre, capa, especificación `RAML`/`OAS`, versión, `basePath`, clasificación BIAN y, opcional, `shape`). |
| `people` | Opcional. Usuarios de las plataformas (C4: *Person*): `name`, `description`, `data.id`. |
| `externalSystems` | Opcional. Sistemas fuera de la organización: `name`, `description`, `technology`, `data.id`. |
| `containers` | Opcional. Contenedores que no son APIs: `name`, `shape`, `technology`, `description`, `layer` opcional y `data.parent` (Service Domain o Business Area). |
| `apiOperations` | Operaciones de cada API (método, ruta, descripción y, cuando aplica, `errors` con incumplimientos de las reglas de nomenclatura de gobierno). |
| `stereotypes` | Nodos de la taxonomía BIAN (`BusinessArea`, `ServiceDomain`). |
| `edges` | Dependencias entre operaciones (`source` → `target`). |
| `numberOfApis`, `numberOfOperations` | Totales del catálogo. |

Cada elemento lleva un objeto `data` con el formato de nodo/arista de [Cytoscape.js](https://js.cytoscape.org/)
(`id`, `name`, `type`, `parent`, `width`). Así se carga directamente en el grafo.

Para usar datos reales basta con reemplazar este archivo por un catálogo con la misma estructura
(por ejemplo, generado a partir de las especificaciones RAML/OAS de tus APIs).

### Formas de contenedor

Como en la librería C4 de draw.io, cada contenedor puede dibujarse con una forma (`shape`):

| `shape` | Forma | Uso típico | En los datos de ejemplo |
|---------|-------|-----------|-------------------------|
| `default` | Caja redondeada (la original) | Cualquier contenedor | APIs `RECEPTION` y `BUSINESS` |
| `container` | Caja C4 clásica, esquinas rectas | Servicio o aplicación | APIs `PROXY` |
| `hexagonal` | Hexágono | Microservicio (puertos y adaptadores) | APIs `DOMAIN` |
| `database` | Cilindro | Base de datos | Una por Service Domain con persistencia |
| `broker` | Tubo horizontal | Bus de mensajes, cola de eventos | *Event Broker* (Kafka) |
| `webView` | Ventana de navegador | Aplicación web | *Banca en línea*, *Portal de backoffice* |
| `mobileApp` | Teléfono | Aplicación móvil | *App móvil* |
| `person` | Figura de persona | Usuario (lo usan los elementos de `people`) | *Cliente*, *Ejecutivo de sucursal*, … |

Los contenedores que cuelgan de una Business Area (orquestaciones, canales, broker) se ven al expandir
el área; los de un Service Domain, en **Container View**.

## Las cuatro vistas C4

La barra superior sigue los [cuatro diagramas del modelo C4](https://c4model.com/diagrams):

| Vista | Qué muestra | Equivalente C4 |
|-------|-------------|----------------|
| **System View** | Personas, sistemas (Business Areas) y sistemas externos | Diagrama de contexto |
| **Container View** | APIs, bases de datos, brokers y aplicaciones, dentro de sus fronteras | Diagrama de contenedores |
| **Component View** | Operaciones de cada API | Diagrama de componentes |
| **Code View** | Diagrama de secuencia [Mermaid](https://mermaid.js.org/) de una operación | Nivel de código (como diagrama dinámico) |

Los niveles intermedios (Business Domain, Service Domain) siguen disponibles con doble clic sobre
cualquier frontera o caja.

**Code View** parte de una operación: antepone quién la invoca (de preferencia una persona, p. ej.
*Cliente → Banca en línea → API de recepción*) y recorre sus dependencias (dominio → proxy → sistema
externo, base de datos, eventos del broker) con activaciones y respuestas. Se abre desde la barra, o con
**⇄ Secuencia** en el panel de detalle de una operación, API, persona o aplicación (entonces el flujo
arranca en ese elemento). Permite cambiar de operación, ver y copiar el **código Mermaid** y descargarlo
como `.mmd` o SVG. En el C4 oficial, el nivel de código suele ser un diagrama de clases; aquí, por
tratarse de APIs, se usa un diagrama de secuencia, que corresponde al *dynamic diagram* de C4.

## Uso del visor

La vista sigue el [modelo C4](https://c4model.com/): cajas con **nombre**, **[tipo: tecnología]** y
descripción; fronteras punteadas con la etiqueta al pie; relaciones `Usa [HTTPS]`.

La paleta por defecto es la del plugin C4 de draw.io: un azul que se aclara con cada nivel, azul de
persona para los usuarios y gris para los sistemas externos.

| BIAN / catálogo | C4 | Cómo se ve |
|-----------------|----|-----------|
| Persona (`people`) | Persona | Figura de persona, azul `#08427b`, fuera de las fronteras |
| Sistema externo (`externalSystems`) | Sistema externo | Caja gris `#7b8189`, fuera de las fronteras |
| Business Area | Frontera empresarial | Azul más profundo `#08305c` / frontera punteada |
| Business Domain | Frontera | Azul `#0b4a8b` / frontera punteada |
| Service Domain | Sistema de software | Azul C4 `#1168bd` / frontera punteada |
| API y otros contenedores | Contenedor | Azul contenedor `#438dd5`, con su forma |
| Operación | Componente | Azul tenue `#85bbf0` con texto oscuro |

Con el botón **◐ Capas**, APIs y operaciones toman el color de su capa de integración.

- **Colapsar / expandir**: doble clic sobre cualquier caja o frontera, o el botón del panel de detalle.
  Las cajas con doble borde se pueden expandir.
- **Vistas C4** (barra superior): System View → Container View → Component View → Code View.
- **Las relaciones nunca se pierden**: al colapsar un elemento, las llamadas de su contenido se
  agrupan sobre él (`14 llamadas [HTTPS]`; el grosor indica cuántas). Clic en una relación agrupada
  muestra la lista de llamadas reales y permite abrir cada una ya expandida.
- **Zoom por componente**: clic en un elemento resalta sus relaciones y atenúa el resto; *Enfocar*
  encuadra el elemento junto con todo lo que usa y lo que lo usa, sin quedar tapado por el panel.
  También: rueda del ratón, botones `− + ⤢`, doble clic en el fondo para ver todo, y minimapa.
- **Búsqueda**: por nombre de API, operación o dominio; expande lo necesario y enfoca el resultado.
- **◐ Capas**: colorea APIs y operaciones por capa de integración (por defecto todo va en la paleta azul C4).
- **⚠ Incumplimientos**: resalta las operaciones con reglas de gobierno incumplidas (campo `errors`).
- **PNG**: descarga el diagrama completo.
- `Esc` limpia la selección.

## Tecnología

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + TypeScript
- [Cytoscape.js](https://js.cytoscape.org/) para el render del grafo
- [Mermaid](https://mermaid.js.org/) para los diagramas de secuencia de Code View (se carga bajo demanda)
- [ELK (elkjs)](https://eclipse.dev/elk/) para el layout: rejilla por frontera y capas de izquierda a derecha según las dependencias
- [cytoscape-navigator](https://github.com/cytoscape/cytoscape.js-navigator) para el minimapa

### Estructura

| Archivo | Responsabilidad |
|---------|-----------------|
| `scripts/generate-sample-catalog.mjs` | Genera el catálogo de ejemplo con datos genéricos. |
| `src/model/catalog.ts` | Lee `api-catalog.json` y arma el árbol BIAN (deduplica estereotipos, deriva los Business Domains). |
| `src/model/c4View.ts` | Proyección C4: qué está visible según lo expandido, etiquetas y agrupación de relaciones. |
| `src/model/c4Style.ts` | Hoja de estilos C4 y paleta de capas. |
| `src/model/c4Shapes.ts` | Formas de contenedor (nativas de Cytoscape o dibujadas en SVG). |
| `src/model/sequence.ts` | Code View: genera el diagrama de secuencia Mermaid de una operación. |
| `src/model/elkLayout.ts` | Cálculo del layout con ELK. |
| `src/components/ArchitectureView.vue` | Lienzo, barra de herramientas, selección, foco y navegación. |
| `src/components/DetailPanel.vue` | Panel de detalle de un elemento o de una relación. |
| `src/components/C4Legend.vue` | Leyenda de la notación. |
| `src/components/SequenceView.vue` | Code View: selector de operación, diagrama Mermaid y su código. |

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
- **Mermaid se carga bajo demanda** (`import()` en `SequenceView.vue`): solo se descarga al abrir
  Code View. Requiere Mermaid 11 o superior por la sintaxis de tipos de participante.
