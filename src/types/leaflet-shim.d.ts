declare module 'leaflet' {
  export type LatLngExpression = LatLng | LatLngTuple;
  export type LatLngTuple = [number, number] | [number, number, number];
  export type LatLngBoundsExpression = LatLngBounds | LatLngBoundsLiteral;
  export type LatLngBoundsLiteral = [LatLngTuple, LatLngTuple];
  export type PointExpression = Point | [number, number];
  export interface LatLng { lat: number; lng: number; }
  export interface Point { x: number; y: number; }
  export interface LatLngBounds { }
  export interface FitBoundsOptions { padding?: PointExpression; maxZoom?: number; }
  export interface MapOptions {
    center?: LatLngExpression;
    zoom?: number;
    minZoom?: number;
    maxZoom?: number;
    maxBounds?: LatLngBoundsExpression;
    maxBoundsViscosity?: number;
    zoomSnap?: number;
  }
  export interface TileLayerOptions { attribution?: string; noWrap?: boolean; }
  export interface LayerOptions { pane?: string; }
  export interface InteractiveLayerOptions { }
  export interface PathOptions { color?: string; weight?: number; fillColor?: string; fillOpacity?: number; opacity?: number; }
  export interface CircleMarkerOptions { radius?: number; }
  export interface MarkerOptions { icon?: Icon; opacity?: number; interactive?: boolean; }
  export interface PopupOptions { autoPan?: boolean; closeButton?: boolean; }
  export interface DivIconOptions { className?: string; html?: string; iconSize?: PointExpression; iconAnchor?: PointExpression; }
  export interface Icon { }
  export interface TooltipOptions { direction?: string; offset?: PointExpression; opacity?: number; permanent?: boolean; }
  export interface LeafletEvent { type: string; }
  export function divIcon(options: DivIconOptions): Icon;
  export interface LeafletEventHandlerFnMap { [eventName: string]: (event: LeafletEvent) => void; }
  export class Map {
    fitBounds(bounds: LatLngBoundsExpression, options?: FitBoundsOptions): this;
    getContainer(): HTMLElement;
    invalidateSize(options?: { pan?: boolean }): this;
    getZoom(): number;
    setView(center: LatLngExpression, zoom?: number, options?: { animate?: boolean }): this;
  }
  export class Layer { }
  export class TileLayer extends Layer { }
  export class Path extends Layer { }
  export class CircleMarker<P = unknown> extends Path { }
  export class Circle<P = unknown> extends Path { }
  export class FeatureGroup extends Layer { }
  export class Evented { }
  export class Tooltip extends Layer { }
  export class Popup extends Layer { }
  export class Polyline extends Path { }
  export class Polygon extends Polyline { }
  export class LayerGroup extends Layer { }
  export class Control { static Layers: new (...args: never[]) => Control; }
}
