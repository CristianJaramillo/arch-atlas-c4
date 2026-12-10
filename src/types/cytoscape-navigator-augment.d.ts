// Método `cy.navigator()` que registra cytoscape-navigator.
import 'cytoscape'

declare module 'cytoscape' {
  interface NavigatorOptions {
    container?: string | false
    viewLiveFramerate?: number | false
    thumbnailEventFramerate?: number
    thumbnailLiveFramerate?: number | false
    dblClickDelay?: number
    removeCustomContainer?: boolean
    rerenderDelay?: number
  }
  interface Core {
    navigator(options?: NavigatorOptions): { destroy(): void }
  }
}
