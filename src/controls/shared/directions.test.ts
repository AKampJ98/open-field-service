import { test } from "node:test";
import assert from "node:assert/strict";
import { addressLine, destinationText, isAppleMobile, mapsLinks } from "./directions.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36";

test("BL21.20 an Android phone gets Google Maps, an iPhone or iPad gets both, a computer Google Maps", () => {
  const to = { address: "Vestergade 4, 7100 Vejle", latitude: null, longitude: null };
  const apps = (ua: string, touch: number) => mapsLinks(to, isAppleMobile(ua, touch)).map((l) => l.app);
  assert.deepEqual(apps(ANDROID, 5), ["google"]);
  assert.deepEqual(apps(IPHONE, 5), ["apple", "google"]);
  assert.deepEqual(apps(IPAD, 5), ["apple", "google"]);
  assert.deepEqual(apps(IPAD, 0), ["google"]); // the same user agent on a Mac
});

test("BL21.20 coordinates when there are any, otherwise the address, otherwise no directions", () => {
  assert.equal(destinationText({ address: "Vestergade 4, 7100 Vejle", latitude: 55.7118, longitude: 9.5365 }), "55.7118,9.5365");
  assert.equal(destinationText({ address: "Vestergade 4, 7100 Vejle", latitude: 55.7118, longitude: null }), "Vestergade 4, 7100 Vejle");
  assert.equal(destinationText({ address: "Vestergade 4, 7100 Vejle", latitude: 0, longitude: 0 }), "Vestergade 4, 7100 Vejle");
  assert.equal(destinationText({ address: "South", latitude: -33.8688, longitude: 151.2093 }), "-33.8688,151.2093");
  assert.deepEqual(mapsLinks({ address: "  ", latitude: null, longitude: null }, true), []);
});

test("BL21.20 the links are https and carry special characters safely", () => {
  const [apple, google] = mapsLinks({ address: "Søvej 5 & 7, 8600 Silkeborg #2", latitude: null, longitude: null }, true);
  for (const l of [apple, google]) assert.equal(new URL(l.url).protocol, "https:");
  assert.equal(new URL(apple.url).searchParams.get("daddr"), "Søvej 5 & 7, 8600 Silkeborg #2");
  assert.equal(new URL(google.url).searchParams.get("destination"), "Søvej 5 & 7, 8600 Silkeborg #2");
  assert.equal(new URL(google.url).searchParams.get("api"), "1");
});

test("BL21.20 an address on one line leaves out what is empty", () => {
  assert.equal(addressLine({ address1: "Vestergade 4", postalCode: "7100", city: "Vejle", country: "Denmark" }), "Vestergade 4, 7100 Vejle, Denmark");
  assert.equal(addressLine({ city: "Vejle" }), "Vejle");
  assert.equal(addressLine({}), "");
});
