/*
 * The same-site CSV is generated from the U.S. Census Bureau's 2024 Gazetteer
 * ZCTA internal points: https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip
 * ZCTAs approximate USPS ZIP areas; some postal ZIPs have no matching ZCTA.
 */
export interface ZipCentroid {
  lat: number;
  lng: number;
}

export function parseZipCentroidCsv(csv: string): Map<string, ZipCentroid> {
  const centers = new Map<string, ZipCentroid>();
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const [zip, latValue, lngValue] = line.trim().split(',');
    if (!/^\d{5}$/.test(zip || '')) continue;
    const lat = Number(latValue);
    const lng = Number(lngValue);
    if (Number.isFinite(lat) && Number.isFinite(lng)) centers.set(zip, { lat, lng });
  }
  return centers;
}

let centersPromise: Promise<Map<string, ZipCentroid>> | null = null;

export async function getZipCentroid(zip: string): Promise<ZipCentroid | null> {
  const normalized = zip.trim();
  if (!/^\d{5}$/.test(normalized)) return null;
  if (!centersPromise) {
    centersPromise = fetch('/zip-centroids.csv', { cache: 'force-cache' })
      .then((response) => {
        if (!response.ok) throw new Error('ZIP center data unavailable');
        return response.text();
      })
      .then(parseZipCentroidCsv)
      .catch(() => new Map<string, ZipCentroid>());
  }
  const centers = await centersPromise;
  return centers.get(normalized) ?? null;
}
