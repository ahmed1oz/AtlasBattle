import { geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldData from 'world-atlas/countries-50m.json';

export interface CountryFeatureProps {
  name?: string;
}

const topology = worldData as unknown as Topology<{
  countries: GeometryCollection<CountryFeatureProps>;
  land: GeometryCollection;
}>;

export const COUNTRIES_FC: FeatureCollection<Geometry, CountryFeatureProps> = feature(
  topology,
  topology.objects.countries
) as unknown as FeatureCollection<Geometry, CountryFeatureProps>;

export const LAND_FC: FeatureCollection<Geometry> = feature(
  topology,
  topology.objects.land
) as unknown as FeatureCollection<Geometry>;

export interface CountryLookup {
  id: string;
  name: string;
  feature: Feature<Geometry, CountryFeatureProps>;
  bbox: [number, number, number, number];
}

// Compute fast bounding boxes once for snappy country point-in-polygon lookups
function computeBbox(geom: Geometry): [number, number, number, number] {
  let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
  const visit = (coords: unknown) => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [lon, lat] = coords as [number, number];
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    } else {
      for (const item of coords) visit(item);
    }
  };
  if ('coordinates' in geom) visit(geom.coordinates);
  return [minLon, minLat, maxLon, maxLat];
}

export const COUNTRY_LOOKUPS: CountryLookup[] = COUNTRIES_FC.features.map((f) => ({
  id: String(f.id ?? '').padStart(3, '0'),
  name: f.properties?.name ?? 'Unknown',
  feature: f,
  bbox: computeBbox(f.geometry),
}));

export function findCountryAt(lon: number, lat: number): { id: string; name: string } | null {
  for (let i = 0; i < COUNTRY_LOOKUPS.length; i++) {
    const c = COUNTRY_LOOKUPS[i];
    const [minLon, minLat, maxLon, maxLat] = c.bbox;
    if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) continue;
    try {
      if (geoContains(c.feature, [lon, lat])) {
        return { id: c.id, name: c.name };
      }
    } catch {
      // ignore degenerate geometry rings
    }
  }
  return null;
}

export function isLandAt(lon: number, lat: number): boolean {
  return findCountryAt(lon, lat) !== null;
}
