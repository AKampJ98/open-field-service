// Directions to a visit in the phone's own maps app (BL21.20), for My work and the Directions control.
// Ordinary https links, no app schemes such as geo: or comgooglemaps:, because those do nothing when the app is
// missing. Google's link opens the Google Maps app when it is installed and the browser otherwise, on Android and
// iPhone; Apple's opens Apple Maps on an iPhone. Like Field Service, the coordinates are used when there are any,
// otherwise the address, and without either there are no directions.

export interface Destination { address: string; latitude: number | null; longitude: number | null }
export interface MapsLink { app: "apple" | "google"; label: string; url: string }

/** The address on one line, as the maps apps read it: street, postal code and city, state, country. */
export function addressLine(parts: { address1?: unknown; address2?: unknown; address3?: unknown; postalCode?: unknown; city?: unknown; state?: unknown; country?: unknown }): string {
  const s = (v: unknown) => (v == null ? "" : String(v).trim());
  return [s(parts.address1), s(parts.address2), s(parts.address3), [s(parts.postalCode), s(parts.city)].filter(Boolean).join(" "), s(parts.state), s(parts.country)].filter(Boolean).join(", ");
}

const valid = (latitude: number | null, longitude: number | null): boolean =>
  typeof latitude === "number" && typeof longitude === "number" && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && !(latitude === 0 && longitude === 0);

/** What the maps app gets: "latitude,longitude", otherwise the address; empty when neither is known. */
export function destinationText(d: Destination): string {
  return valid(d.latitude, d.longitude) ? `${d.latitude},${d.longitude}` : d.address.trim();
}

/** Whether the device is an iPhone or iPad. An iPad says it is a Mac, but only an iPad has a touch screen. */
export function isAppleMobile(userAgent: string, touchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
}

/** The links to offer: Apple Maps and Google Maps on an iPhone or iPad, Google Maps everywhere else. */
export function mapsLinks(d: Destination, appleMobile: boolean): MapsLink[] {
  const to = destinationText(d);
  if (!to) return [];
  const q = encodeURIComponent(to);
  const google: MapsLink = { app: "google", label: "Google Maps", url: `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving` };
  return appleMobile ? [{ app: "apple", label: "Apple Maps", url: `https://maps.apple.com/?daddr=${q}&dirflg=d` }, google] : [google];
}

/** This device's links. */
export function deviceLinks(d: Destination): MapsLink[] {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  return mapsLinks(d, isAppleMobile(nav?.userAgent ?? "", nav?.maxTouchPoints ?? 0));
}
