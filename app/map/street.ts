import type { LayerSpecification } from 'maplibre-gl';

/** Plain street map drawn from OpenStreetMap vector tiles (OpenFreeMap: free, no key), in the site's own warm tones.
 *  Replaces the CARTO raster, which now needs a paid key. All layers start hidden. */
const V = { source: 'omt' } as const;
const road = (id: string, classes: string[], color: string, w: [number, number][], minzoom = 5): LayerSpecification => ({
  id, type: 'line', ...V, 'source-layer': 'transportation', minzoom, filter: ['in', ['get', 'class'], ['literal', classes]],
  layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
  paint: { 'line-color': color, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], ...w.flat()] as never },
});
export const streetLayers = (ar: boolean): LayerSpecification[] => {
  const nm = (ar ? ['coalesce', ['get', 'name:ar'], ['get', 'name']] : ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]) as never;
  const off = { visibility: 'none' } as const;
  const minor = ['minor', 'service', 'track'], mid = ['tertiary', 'secondary'], big = ['primary', 'trunk', 'motorway'];
  return [
    { id: 'st-bg', type: 'background', layout: off, paint: { 'background-color': '#F4F1E8' } },
    { id: 'st-res', type: 'fill', ...V, 'source-layer': 'landuse', layout: off, filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'retail', 'industrial', 'school', 'hospital']]], paint: { 'fill-color': '#EFEBDF' } },
    { id: 'st-park', type: 'fill', ...V, 'source-layer': 'landcover', layout: off, filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]], paint: { 'fill-color': '#D9E4CB' } },
    { id: 'st-water', type: 'fill', ...V, 'source-layer': 'water', layout: off, paint: { 'fill-color': '#CBD8D0' } },
    { id: 'st-aero', type: 'fill', ...V, 'source-layer': 'aeroway', layout: off, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#E3DED0' } },
    road('st-r1c', minor, '#D5CFBF', [[12, 0.4], [15, 3.4], [18, 17]], 12),
    road('st-r2c', mid, '#C9C1AC', [[10, 0.5], [14, 4.2], [18, 25]], 10),
    road('st-r3c', big, '#B9AE93', [[8, 0.8], [13, 5.2], [18, 33]], 6),
    road('st-r1', minor, '#FFFFFF', [[12.9, 0], [15, 2.2], [18, 15]], 13),
    road('st-r2', mid, '#FFFFFF', [[11.4, 0], [14, 3], [18, 23]], 11),
    road('st-r3', big, '#F3E3B8', [[9.4, 0], [13, 3.6], [18, 30]], 9),
    { id: 'st-bld', type: 'fill', ...V, 'source-layer': 'building', minzoom: 14.5, layout: off, paint: { 'fill-color': '#E4DDCB', 'fill-outline-color': '#CFC6AF' } },
    { id: 'st-rn', type: 'symbol', ...V, 'source-layer': 'transportation_name', minzoom: 12, layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': nm, 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 17, 13] }, paint: { 'text-color': '#6A6350', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 } },
    // district names from our own 178 district boundaries
    { id: 'st-pn', type: 'symbol', source: 'dn', minzoom: 10.8, layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11, 15, 15], 'text-max-width': 8, 'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'], 'text-radial-offset': 1.2, 'text-justify': 'auto' }, paint: { 'text-color': '#4B4A38', 'text-halo-color': '#FBF9F2', 'text-halo-width': 1.8 } },
  ];
};
export const STREET_IDS = ['st-bg', 'st-res', 'st-park', 'st-water', 'st-aero', 'st-r1c', 'st-r2c', 'st-r3c', 'st-r1', 'st-r2', 'st-r3', 'st-bld', 'st-rn', 'st-pn'];
