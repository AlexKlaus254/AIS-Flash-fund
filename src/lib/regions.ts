/** Region catalogue with display names and approximate coordinates for the mini map. */
export interface RegionInfo {
  code: string;
  name: string;
  flag: string;
  lat: number;
  lng: number;
}

export const COUNTRIES: RegionInfo[] = [
  { code: "KE", name: "Kenya", flag: "🇰🇪", lat: -1.3, lng: 36.8 },
  { code: "NG", name: "Nigeria", flag: "🇳🇬", lat: 9.1, lng: 7.4 },
  { code: "GH", name: "Ghana", flag: "🇬🇭", lat: 5.6, lng: -0.2 },
  { code: "UG", name: "Uganda", flag: "🇺🇬", lat: 0.3, lng: 32.6 },
  { code: "ZA", name: "South Africa", flag: "🇿🇦", lat: -33.9, lng: 18.4 },
  { code: "ET", name: "Ethiopia", flag: "🇪🇹", lat: 9.0, lng: 38.7 },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", lat: 51.5, lng: -0.1 },
  { code: "DE", name: "Germany", flag: "🇩🇪", lat: 52.5, lng: 13.4 },
  { code: "FR", name: "France", flag: "🇫🇷", lat: 48.9, lng: 2.4 },
  { code: "NL", name: "Netherlands", flag: "🇳🇱", lat: 52.4, lng: 4.9 },
  { code: "SE", name: "Sweden", flag: "🇸🇪", lat: 59.3, lng: 18.1 },
  { code: "CH", name: "Switzerland", flag: "🇨🇭", lat: 46.9, lng: 7.4 },
  { code: "IN", name: "India", flag: "🇮🇳", lat: 19.1, lng: 72.9 },
  { code: "SG", name: "Singapore", flag: "🇸🇬", lat: 1.35, lng: 103.8 },
  { code: "JP", name: "Japan", flag: "🇯🇵", lat: 35.7, lng: 139.7 },
  { code: "PH", name: "Philippines", flag: "🇵🇭", lat: 14.6, lng: 121.0 },
  { code: "AU", name: "Australia", flag: "🇦🇺", lat: -33.9, lng: 151.2 },
  { code: "NZ", name: "New Zealand", flag: "🇳🇿", lat: -41.3, lng: 174.8 },
  { code: "CA", name: "Canada", flag: "🇨🇦", lat: 43.7, lng: -79.4 },
  { code: "MX", name: "Mexico", flag: "🇲🇽", lat: 19.4, lng: -99.1 },
  { code: "BR", name: "Brazil", flag: "🇧🇷", lat: -23.5, lng: -46.6 },
  { code: "AR", name: "Argentina", flag: "🇦🇷", lat: -34.6, lng: -58.4 },
  { code: "US", name: "United States", flag: "🇺🇸", lat: 39.8, lng: -98.6 },
];

export const US_STATES: RegionInfo[] = [
  { code: "US-CA", name: "California", flag: "🇺🇸", lat: 37.8, lng: -122.4 },
  { code: "US-NY", name: "New York", flag: "🇺🇸", lat: 40.7, lng: -74.0 },
  { code: "US-MA", name: "Massachusetts", flag: "🇺🇸", lat: 42.4, lng: -71.1 },
  { code: "US-WA", name: "Washington", flag: "🇺🇸", lat: 47.6, lng: -122.3 },
  { code: "US-TX", name: "Texas", flag: "🇺🇸", lat: 30.3, lng: -97.7 },
  { code: "US-IL", name: "Illinois", flag: "🇺🇸", lat: 41.9, lng: -87.6 },
  { code: "US-CO", name: "Colorado", flag: "🇺🇸", lat: 39.7, lng: -105.0 },
  { code: "US-GA", name: "Georgia", flag: "🇺🇸", lat: 33.7, lng: -84.4 },
];

const ALL = [...COUNTRIES, ...US_STATES];
const BY_CODE = new Map(ALL.map((r) => [r.code, r]));

export function regionInfo(code: string): RegionInfo {
  return BY_CODE.get(code) ?? { code, name: code, flag: "🏳️", lat: 0, lng: 0 };
}

export function regionLabel(code: string): string {
  const r = regionInfo(code);
  return code.startsWith("US-") ? `${r.name}, US` : r.name;
}

export const ALL_REGIONS = ALL.filter((r) => r.code !== "US");
