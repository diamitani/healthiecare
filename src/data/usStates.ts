export interface UsStateMeta {
  code: string;
  name: string;
  majorCity: string;
  lat: number;
  lng: number;
  medicaidExpanded: boolean;
}

export const US_STATES_AZ: UsStateMeta[] = [
  { code: 'AL', name: 'Alabama', majorCity: 'Birmingham', lat: 33.5186, lng: -86.8104, medicaidExpanded: false },
  { code: 'AK', name: 'Alaska', majorCity: 'Anchorage', lat: 61.2181, lng: -149.9003, medicaidExpanded: true },
  { code: 'AZ', name: 'Arizona', majorCity: 'Phoenix', lat: 33.4484, lng: -112.074, medicaidExpanded: true },
  { code: 'AR', name: 'Arkansas', majorCity: 'Little Rock', lat: 34.7465, lng: -92.2896, medicaidExpanded: true },
  { code: 'CA', name: 'California', majorCity: 'Los Angeles', lat: 34.0522, lng: -118.2437, medicaidExpanded: true },
  { code: 'CO', name: 'Colorado', majorCity: 'Denver', lat: 39.7392, lng: -104.9903, medicaidExpanded: true },
  { code: 'CT', name: 'Connecticut', majorCity: 'Hartford', lat: 41.7658, lng: -72.6734, medicaidExpanded: true },
  { code: 'DE', name: 'Delaware', majorCity: 'Wilmington', lat: 39.7391, lng: -75.5398, medicaidExpanded: true },
  { code: 'DC', name: 'District of Columbia', majorCity: 'Washington', lat: 38.9072, lng: -77.0369, medicaidExpanded: true },
  { code: 'FL', name: 'Florida', majorCity: 'Miami', lat: 25.7617, lng: -80.1918, medicaidExpanded: false },
  { code: 'GA', name: 'Georgia', majorCity: 'Atlanta', lat: 33.749, lng: -84.388, medicaidExpanded: false },
  { code: 'HI', name: 'Hawaii', majorCity: 'Honolulu', lat: 21.3069, lng: -157.8583, medicaidExpanded: true },
  { code: 'ID', name: 'Idaho', majorCity: 'Boise', lat: 43.615, lng: -116.2023, medicaidExpanded: true },
  { code: 'IL', name: 'Illinois', majorCity: 'Chicago', lat: 41.8781, lng: -87.6298, medicaidExpanded: true },
  { code: 'IN', name: 'Indiana', majorCity: 'Indianapolis', lat: 39.7684, lng: -86.1581, medicaidExpanded: true },
  { code: 'IA', name: 'Iowa', majorCity: 'Des Moines', lat: 41.5868, lng: -93.625, medicaidExpanded: true },
  { code: 'KS', name: 'Kansas', majorCity: 'Wichita', lat: 37.6872, lng: -97.3301, medicaidExpanded: false },
  { code: 'KY', name: 'Kentucky', majorCity: 'Louisville', lat: 38.2527, lng: -85.7585, medicaidExpanded: true },
  { code: 'LA', name: 'Louisiana', majorCity: 'New Orleans', lat: 29.9511, lng: -90.0715, medicaidExpanded: true },
  { code: 'ME', name: 'Maine', majorCity: 'Portland', lat: 43.6591, lng: -70.2568, medicaidExpanded: true },
  { code: 'MD', name: 'Maryland', majorCity: 'Baltimore', lat: 39.2904, lng: -76.6122, medicaidExpanded: true },
  { code: 'MA', name: 'Massachusetts', majorCity: 'Boston', lat: 42.3601, lng: -71.0589, medicaidExpanded: true },
  { code: 'MI', name: 'Michigan', majorCity: 'Detroit', lat: 42.3314, lng: -83.0458, medicaidExpanded: true },
  { code: 'MN', name: 'Minnesota', majorCity: 'Minneapolis', lat: 44.9778, lng: -93.265, medicaidExpanded: true },
  { code: 'MS', name: 'Mississippi', majorCity: 'Jackson', lat: 32.2988, lng: -90.1848, medicaidExpanded: false },
  { code: 'MO', name: 'Missouri', majorCity: 'St. Louis', lat: 38.627, lng: -90.1994, medicaidExpanded: true },
  { code: 'MT', name: 'Montana', majorCity: 'Billings', lat: 45.7833, lng: -108.5007, medicaidExpanded: true },
  { code: 'NE', name: 'Nebraska', majorCity: 'Omaha', lat: 41.2565, lng: -95.9345, medicaidExpanded: true },
  { code: 'NV', name: 'Nevada', majorCity: 'Las Vegas', lat: 36.1699, lng: -115.1398, medicaidExpanded: true },
  { code: 'NH', name: 'New Hampshire', majorCity: 'Manchester', lat: 42.9956, lng: -71.4548, medicaidExpanded: true },
  { code: 'NJ', name: 'New Jersey', majorCity: 'Newark', lat: 40.7357, lng: -74.1724, medicaidExpanded: true },
  { code: 'NM', name: 'New Mexico', majorCity: 'Albuquerque', lat: 35.0844, lng: -106.6504, medicaidExpanded: true },
  { code: 'NY', name: 'New York', majorCity: 'New York City', lat: 40.7128, lng: -74.006, medicaidExpanded: true },
  { code: 'NC', name: 'North Carolina', majorCity: 'Charlotte', lat: 35.2271, lng: -80.8431, medicaidExpanded: true },
  { code: 'ND', name: 'North Dakota', majorCity: 'Fargo', lat: 46.8772, lng: -96.7898, medicaidExpanded: true },
  { code: 'OH', name: 'Ohio', majorCity: 'Columbus', lat: 39.9612, lng: -82.9988, medicaidExpanded: true },
  { code: 'OK', name: 'Oklahoma', majorCity: 'Oklahoma City', lat: 35.4676, lng: -97.5164, medicaidExpanded: true },
  { code: 'OR', name: 'Oregon', majorCity: 'Portland', lat: 45.5152, lng: -122.6784, medicaidExpanded: true },
  { code: 'PA', name: 'Pennsylvania', majorCity: 'Philadelphia', lat: 39.9526, lng: -75.1652, medicaidExpanded: true },
  { code: 'RI', name: 'Rhode Island', majorCity: 'Providence', lat: 41.824, lng: -71.4128, medicaidExpanded: true },
  { code: 'SC', name: 'South Carolina', majorCity: 'Columbia', lat: 34.0007, lng: -81.0348, medicaidExpanded: false },
  { code: 'SD', name: 'South Dakota', majorCity: 'Sioux Falls', lat: 43.546, lng: -96.7313, medicaidExpanded: true },
  { code: 'TN', name: 'Tennessee', majorCity: 'Nashville', lat: 36.1627, lng: -86.7816, medicaidExpanded: false },
  { code: 'TX', name: 'Texas', majorCity: 'Austin', lat: 30.2672, lng: -97.7431, medicaidExpanded: false },
  { code: 'UT', name: 'Utah', majorCity: 'Salt Lake City', lat: 40.7608, lng: -111.891, medicaidExpanded: true },
  { code: 'VT', name: 'Vermont', majorCity: 'Burlington', lat: 44.4759, lng: -73.2121, medicaidExpanded: true },
  { code: 'VA', name: 'Virginia', majorCity: 'Richmond', lat: 37.5407, lng: -77.436, medicaidExpanded: true },
  { code: 'WA', name: 'Washington', majorCity: 'Seattle', lat: 47.6062, lng: -122.3321, medicaidExpanded: true },
  { code: 'WV', name: 'West Virginia', majorCity: 'Charleston', lat: 38.3498, lng: -81.6326, medicaidExpanded: true },
  { code: 'WI', name: 'Wisconsin', majorCity: 'Milwaukee', lat: 43.0389, lng: -87.9065, medicaidExpanded: false },
  { code: 'WY', name: 'Wyoming', majorCity: 'Cheyenne', lat: 41.14, lng: -104.8202, medicaidExpanded: false },
];

export const STATE_BY_CODE = new Map(US_STATES_AZ.map((s) => [s.code, s]));

// Ordered launch seeding queue: Illinois (Chicago-first), then A–Z across all remaining states
export const SEED_ORDER_CODES: string[] = [
  'IL',
  ...US_STATES_AZ.filter((s) => s.code !== 'IL').map((s) => s.code),
];
