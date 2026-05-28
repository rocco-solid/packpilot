import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import type { Bag, InsertBag, InsertItem, InsertOutfit, InsertTrip, Item, Outfit, Trip } from "@shared/schema";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
};

export const firebaseClientEnabled = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let authPromise: Promise<User> | null = null;

function getFirebase() {
  if (!firebaseClientEnabled) throw new Error("Firebase client config is missing.");
  if (!app) {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
  }
  return { db: db!, auth: auth! };
}

// ── Auth exports ──────────────────────────────────────────────
export async function signInWithEmail(email: string, password: string) {
  const { auth } = getFirebase();
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signUpWithEmail(email: string, password: string) {
  const { auth } = getFirebase();
  return createUserWithEmailAndPassword(auth, email, password);
}

export async function signOut() {
  const { auth } = getFirebase();
  authPromise = null;
  return firebaseSignOut(auth);
}

export function onAuthChange(cb: (user: User | null) => void) {
  const { auth } = getFirebase();
  return onAuthStateChanged(auth, cb);
}

// ── Internal helpers ──────────────────────────────────────────

async function currentUser(): Promise<User> {
  if (authPromise) return authPromise;
  const { auth } = getFirebase();
  authPromise = new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, user => {
      unsub();
      if (user) {
        resolve(user);
      } else {
        reject(new Error("Not authenticated"));
      }
    }, reject);
  });
  return authPromise;
}

async function userRoot() {
  const { db } = getFirebase();
  const user = await currentUser();
  return doc(db, "packpilot_users", user.uid);
}

async function userCollection(name: "trips" | "bags" | "items" | "outfits") {
  return collection(await userRoot(), name);
}

function cleanUndefined<T extends Record<string, any>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

function normalizeTrip(value: any): Trip {
  return {
    ...value,
    travelers: typeof value.travelers === "string" ? value.travelers : JSON.stringify(value.travelers ?? []),
  } as Trip;
}

function normalizeOutfit(value: any): Outfit {
  return {
    ...value,
    itemIds: typeof value.itemIds === "string" ? value.itemIds : JSON.stringify(value.itemIds ?? []),
  } as Outfit;
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(data == null ? null : JSON.stringify(data), {
    status,
    headers: data == null ? undefined : { "Content-Type": "application/json" },
  });
}

async function nextId(kind: "trips" | "bags" | "items" | "outfits") {
  const root = await userRoot();
  const countersRef = doc(root, "_meta", "counters");
  const { db } = getFirebase();
  return runTransaction(db, async tx => {
    const snap = await tx.get(countersRef);
    const current = Number(snap.exists() ? snap.data()?.[kind] ?? 0 : 0);
    const next = current + 1;
    tx.set(countersRef, { [kind]: increment(1) }, { merge: true });
    return next;
  });
}

async function getTrip(id: number) {
  const trips = await userCollection("trips");
  const snap = await getDoc(doc(trips, String(id)));
  return snap.exists() ? normalizeTrip(snap.data()) : undefined;
}

async function geocode(destination: string) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(destination)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const first = data.results?.[0];
  if (!first) return null;
  return {
    latitude: first.latitude,
    longitude: first.longitude,
    timezone: first.timezone,
    name: [first.name, first.admin1, first.country].filter(Boolean).join(", "),
  };
}

function seasonalFallback(lat: number, _lon: number, start: string, end: string) {
  const m = new Date(start + "T00:00:00Z").getUTCMonth();
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const endD = new Date(end + "T00:00:00Z");
  const northernHemi = lat >= 0;
  const isWarmMonth = northernHemi ? (m >= 4 && m <= 9) : (m <= 2 || m >= 10);
  const tropical = Math.abs(lat) < 25;
  const tMax = tropical ? 84 : (isWarmMonth ? 76 : 52);
  const tMin = tropical ? 72 : (isWarmMonth ? 60 : 38);
  const note = endD < today
    ? `Trip is outside the live forecast window — showing seasonal averages for reference. Typical highs are around ${tMax}°F with lows around ${tMin}°F for this region and month.`
    : `Trip is outside the 16-day forecast window — showing seasonal averages. Expect highs around ${tMax}°F and lows around ${tMin}°F for this region and month. Re-check closer to the date for exact forecast.`;
  return { source: "seasonal-estimate", coverage: { start, end, requestedStart: start, requestedEnd: end }, daily: [], note, seasonal: { tMax, tMin, tropical, isWarmMonth } };
}

function weatherCodeLabel(code: number): string {
  const map: Record<number, string> = {
    0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Freezing fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow",
    77: "Snow grains", 80: "Rain showers", 81: "Rain showers", 82: "Violent showers",
    85: "Snow showers", 86: "Heavy snow showers", 95: "Thunderstorm", 96: "Thunder w/ hail", 99: "Severe thunder",
  };
  return map[code] ?? "Mixed";
}

async function getForecast(lat: number, lon: number, start: string, end: string, tz?: string) {
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const startD = new Date(start + "T00:00:00Z");
  const endD = new Date(end + "T00:00:00Z");
  const maxAhead = new Date(today); maxAhead.setUTCDate(maxAhead.getUTCDate() + 15);
  const clipStart = startD < today ? today : startD;
  const clipEnd = endD > maxAhead ? maxAhead : endD;
  if (clipEnd < today || clipStart > maxAhead) return seasonalFallback(lat, lon, start, end);
  const sd = clipStart.toISOString().slice(0, 10);
  const ed = clipEnd.toISOString().slice(0, 10);
  const tzParam = tz ? `&timezone=${encodeURIComponent(tz)}` : "&timezone=auto";
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&forecast_days=16${tzParam}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return seasonalFallback(lat, lon, start, end);
    const data: any = await res.json();
    const allDaily = (data.daily?.time || []).map((d: string, i: number) => ({
      date: d,
      weatherCode: data.daily.weather_code[i],
      tMax: data.daily.temperature_2m_max[i],
      tMin: data.daily.temperature_2m_min[i],
      precipProb: data.daily.precipitation_probability_max[i],
      windMax: data.daily.wind_speed_10m_max[i],
      summary: weatherCodeLabel(data.daily.weather_code[i]),
    }));
    const daily = allDaily.filter((d: any) => d.date >= sd && d.date <= ed);
    if (daily.length === 0) return seasonalFallback(lat, lon, start, end);
    return {
      source: "open-meteo",
      coverage: { start: sd, end: ed, requestedStart: start, requestedEnd: end },
      daily,
      note: clipStart > startD || clipEnd < endD
        ? "Partial forecast — showing the trip days currently inside Open-Meteo's 16-day forecast window."
        : null,
    };
  } catch {
    return seasonalFallback(lat, lon, start, end);
  }
}

export async function firebaseQuery(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (path === "/api/trips") {
    const trips = await userCollection("trips");
    const snap = await getDocs(query(trips, orderBy("id")));
    return snap.docs.map(d => normalizeTrip(d.data()));
  }
  if (parts[0] === "api" && parts[1] === "trips" && parts.length === 3) {
    const trip = await getTrip(Number(parts[2]));
    if (!trip) throw new Error("Trip not found");
    return trip;
  }
  if (parts[0] === "api" && parts[1] === "trips" && parts.length === 4) {
    const tripId = Number(parts[2]);
    const sub = parts[3];
    if (sub === "weather") {
      const trip = await getTrip(tripId);
      if (!trip) throw new Error("Trip not found");
      let { latitude, longitude, timezone } = trip;
      if (latitude == null || longitude == null) {
        const g = await geocode(trip.destination);
        if (!g) return { source: "unknown", note: "Could not geocode destination.", daily: [] };
        latitude = g.latitude; longitude = g.longitude; timezone = g.timezone;
        await firebaseRequest("PATCH", `/api/trips/${trip.id}`, { latitude, longitude, timezone });
      }
      return getForecast(latitude!, longitude!, trip.startDate, trip.endDate, timezone ?? undefined);
    }
    const coll = await userCollection(sub as any);
    // Equality filter + orderBy on a different field would require a
    // composite Firestore index. We sort client-side instead so the app
    // works on the default (free) Firestore setup without manual index
    // configuration.
    const snap = await getDocs(query(coll, where("tripId", "==", tripId)));
    const rows = snap.docs.map(d => d.data()).sort((a: any, b: any) => Number(a.id) - Number(b.id));
    return sub === "outfits" ? rows.map(normalizeOutfit) : rows;
  }
  throw new Error(`Unsupported Firebase query: ${path}`);
}

export async function firebaseRequest(method: string, path: string, data?: any): Promise<Response> {
  const parts = path.split("/").filter(Boolean);
  if (method === "POST" && path === "/api/uploads") {
    return jsonResponse({ url: data.dataUrl, storage: "firestore-inline" }, 201);
  }
  if (method === "POST" && path === "/api/trips") {
    const trips = await userCollection("trips");
    const id = await nextId("trips");
    let payload: InsertTrip = { ...data };
    if ((payload.latitude == null || payload.longitude == null) && payload.destination) {
      const g = await geocode(payload.destination);
      if (g) payload = { ...payload, latitude: g.latitude, longitude: g.longitude, timezone: g.timezone } as InsertTrip;
    }
    const trip = normalizeTrip(cleanUndefined({ id, ...payload }));
    await setDoc(doc(trips, String(id)), trip as any);
    return jsonResponse(trip, 201);
  }
  if (method === "POST" && ["/api/bags", "/api/items", "/api/outfits"].includes(path)) {
    const kind = path.slice("/api/".length) as "bags" | "items" | "outfits";
    const coll = await userCollection(kind);
    const id = await nextId(kind);
    const row = kind === "outfits" ? normalizeOutfit(cleanUndefined({ id, ...data })) : cleanUndefined({ id, ...data });
    await setDoc(doc(coll, String(id)), row as any);
    return jsonResponse(row, 201);
  }
  if (parts[0] === "api" && parts[1] === "trips" && parts[2]) {
    const id = Number(parts[2]);
    const trips = await userCollection("trips");
    if (method === "PATCH") {
      let patch = cleanUndefined({ ...data });
      if ((patch.destination || patch.startDate || patch.endDate) && (patch.latitude == null || patch.longitude == null)) {
        const existing = await getTrip(id);
        const g = await geocode(patch.destination ?? existing?.destination ?? "");
        if (g) patch = { ...patch, latitude: g.latitude, longitude: g.longitude, timezone: g.timezone };
      }
      await updateDoc(doc(trips, String(id)), patch);
      const updated = await getTrip(id);
      return jsonResponse(updated);
    }
    if (method === "DELETE") {
      await Promise.all([
        deleteWhere("bags", "tripId", id),
        deleteWhere("items", "tripId", id),
        deleteWhere("outfits", "tripId", id),
      ]);
      await deleteDoc(doc(trips, String(id)));
      return jsonResponse(null, 204);
    }
  }
  for (const kind of ["bags", "items", "outfits"] as const) {
    if (parts[0] === "api" && parts[1] === kind && parts[2]) {
      const id = Number(parts[2]);
      const coll = await userCollection(kind);
      const ref = doc(coll, String(id));
      if (method === "PATCH") {
        await updateDoc(ref, cleanUndefined({ ...data }));
        const snap = await getDoc(ref);
        const row = kind === "outfits" ? normalizeOutfit(snap.data()) : snap.data();
        return jsonResponse(row);
      }
      if (method === "DELETE") {
        if (kind === "bags") await unassignBag(id);
        await deleteDoc(ref);
        return jsonResponse(null, 204);
      }
    }
  }
  throw new Error(`Unsupported Firebase request: ${method} ${path}`);
}

async function deleteWhere(kind: "bags" | "items" | "outfits", field: string, value: number) {
  const coll = await userCollection(kind);
  const snap = await getDocs(query(coll, where(field, "==", value)));
  await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
}

async function unassignBag(bagId: number) {
  const items = await userCollection("items");
  const snap = await getDocs(query(items, where("bagId", "==", bagId)));
  await Promise.all(snap.docs.map(d => updateDoc(d.ref, { bagId: null })));
}

// ── Migration import ─────────────────────────────────────────
// Accepts a "packpilot-migration-v1" JSON payload and writes it into the
// signed-in user's Firestore namespace. IDs in the payload are treated as
// arbitrary handles and remapped to fresh IDs allocated from the user's
// counter, so importing into a namespace that already has data does not
// clobber existing rows. Relationships (trip→bag, trip→item, bag→item,
// outfit→items) are rewritten using the remapped IDs.

export interface MigrationPreview {
  trips: number;
  bags: number;
  items: number;
  outfits: number;
}

export interface MigrationFile {
  format: string;
  data: {
    trips?: any[];
    bags?: any[];
    items?: any[];
    outfits?: any[];
  };
}

export const MIGRATION_FORMAT = "packpilot-migration-v1";

export function parseMigrationFile(raw: unknown): MigrationFile {
  if (!raw || typeof raw !== "object") {
    throw new Error("Import file is not a JSON object.");
  }
  const obj = raw as Record<string, any>;
  if (obj.format !== MIGRATION_FORMAT) {
    throw new Error(`Unsupported format: expected "${MIGRATION_FORMAT}", got "${obj.format ?? "unknown"}".`);
  }
  if (!obj.data || typeof obj.data !== "object") {
    throw new Error("Missing data section.");
  }
  for (const key of ["trips", "bags", "items", "outfits"] as const) {
    const arr = obj.data[key];
    if (arr !== undefined && !Array.isArray(arr)) {
      throw new Error(`data.${key} must be an array.`);
    }
  }
  return { format: obj.format, data: obj.data };
}

export function previewMigration(file: MigrationFile): MigrationPreview {
  return {
    trips: file.data.trips?.length ?? 0,
    bags: file.data.bags?.length ?? 0,
    items: file.data.items?.length ?? 0,
    outfits: file.data.outfits?.length ?? 0,
  };
}

async function allocateIds(kind: "trips" | "bags" | "items" | "outfits", count: number): Promise<number[]> {
  if (count <= 0) return [];
  const root = await userRoot();
  const countersRef = doc(root, "_meta", "counters");
  const { db } = getFirebase();
  return runTransaction(db, async tx => {
    const snap = await tx.get(countersRef);
    const current = Number(snap.exists() ? snap.data()?.[kind] ?? 0 : 0);
    const ids: number[] = [];
    for (let i = 1; i <= count; i++) ids.push(current + i);
    tx.set(countersRef, { [kind]: increment(count) }, { merge: true });
    return ids;
  });
}

export interface MigrationImportResult extends MigrationPreview {
  expected: MigrationPreview;
  written: MigrationPreview;
  verified: MigrationPreview;
  tripIdMap: Record<number, number>;
  bagIdMap: Record<number, number>;
  itemIdMap: Record<number, number>;
}

export async function importMigration(file: MigrationFile): Promise<MigrationImportResult> {
  const { db } = getFirebase();
  const root = await userRoot();

  const tripsIn = file.data.trips ?? [];
  const bagsIn = file.data.bags ?? [];
  const itemsIn = file.data.items ?? [];
  const outfitsIn = file.data.outfits ?? [];

  // Allocate fresh IDs first so we can rewrite relationships before writes.
  const tripIds = await allocateIds("trips", tripsIn.length);
  const bagIds = await allocateIds("bags", bagsIn.length);
  const itemIds = await allocateIds("items", itemsIn.length);
  const outfitIds = await allocateIds("outfits", outfitsIn.length);

  const tripIdMap = new Map<number, number>();
  tripsIn.forEach((t, i) => tripIdMap.set(Number(t.id), tripIds[i]));
  const bagIdMap = new Map<number, number>();
  bagsIn.forEach((b, i) => bagIdMap.set(Number(b.id), bagIds[i]));
  const itemIdMap = new Map<number, number>();
  itemsIn.forEach((it, i) => itemIdMap.set(Number(it.id), itemIds[i]));

  // Firestore batches max out at 500 ops; chunk writes accordingly.
  const writes: Array<{ kind: "trips" | "bags" | "items" | "outfits"; id: number; data: any }> = [];

  tripsIn.forEach((t, i) => {
    const { id: _ignore, ...rest } = t;
    writes.push({
      kind: "trips",
      id: tripIds[i],
      data: normalizeTrip(cleanUndefined({ ...rest, id: tripIds[i] })),
    });
  });

  bagsIn.forEach((b, i) => {
    const { id: _ignore, tripId, ...rest } = b;
    const mappedTrip = tripIdMap.get(Number(tripId));
    if (mappedTrip == null) {
      throw new Error(`Bag "${b.name ?? b.id}" references unknown tripId ${tripId}.`);
    }
    writes.push({
      kind: "bags",
      id: bagIds[i],
      data: cleanUndefined({ ...rest, id: bagIds[i], tripId: mappedTrip }),
    });
  });

  itemsIn.forEach((it, i) => {
    const { id: _ignore, tripId, bagId, ...rest } = it;
    const mappedTrip = tripIdMap.get(Number(tripId));
    if (mappedTrip == null) {
      throw new Error(`Item "${it.name ?? it.id}" references unknown tripId ${tripId}.`);
    }
    const mappedBag = bagId == null ? null : bagIdMap.get(Number(bagId));
    if (bagId != null && mappedBag == null) {
      // Unknown bag reference — drop the assignment rather than fail import.
      writes.push({
        kind: "items",
        id: itemIds[i],
        data: cleanUndefined({ ...rest, id: itemIds[i], tripId: mappedTrip, bagId: null }),
      });
      return;
    }
    writes.push({
      kind: "items",
      id: itemIds[i],
      data: cleanUndefined({ ...rest, id: itemIds[i], tripId: mappedTrip, bagId: mappedBag ?? null }),
    });
  });

  outfitsIn.forEach((o, i) => {
    const { id: _ignore, tripId, itemIds: outfitItemIds, ...rest } = o;
    const mappedTrip = tripIdMap.get(Number(tripId));
    if (mappedTrip == null) {
      throw new Error(`Outfit "${o.name ?? o.id}" references unknown tripId ${tripId}.`);
    }
    const rawIds: number[] = Array.isArray(outfitItemIds)
      ? outfitItemIds
      : (typeof outfitItemIds === "string" ? JSON.parse(outfitItemIds || "[]") : []);
    const remapped = rawIds
      .map((n: number) => itemIdMap.get(Number(n)))
      .filter((n): n is number => typeof n === "number");
    writes.push({
      kind: "outfits",
      id: outfitIds[i],
      data: normalizeOutfit(cleanUndefined({ ...rest, id: outfitIds[i], tripId: mappedTrip, itemIds: remapped })),
    });
  });

  const collMap = {
    trips: collection(root, "trips"),
    bags: collection(root, "bags"),
    items: collection(root, "items"),
    outfits: collection(root, "outfits"),
  };

  const written: MigrationPreview = { trips: 0, bags: 0, items: 0, outfits: 0 };

  const CHUNK = 400;
  for (let i = 0; i < writes.length; i += CHUNK) {
    const slice = writes.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const w of slice) {
      batch.set(doc(collMap[w.kind], String(w.id)), w.data);
    }
    try {
      await batch.commit();
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      throw new Error(
        `Firestore batch ${i / CHUNK + 1} failed after writing ${written.trips} trips, ${written.bags} bags, ${written.items} items, ${written.outfits} outfits. ` +
        `Underlying error: ${msg}`
      );
    }
    for (const w of slice) written[w.kind] += 1;
  }

  // Verify by reading back the trip(s) we just wrote. This catches the
  // case where the writes succeeded but the read path (or a missing
  // index, or a rules misconfiguration) can't see the data, surfacing
  // the problem immediately instead of leaving the user with a trip
  // that mysteriously has no bags or items.
  const verified: MigrationPreview = { trips: 0, bags: 0, items: 0, outfits: 0 };
  try {
    for (const newTripId of tripIds) {
      const tripSnap = await getDoc(doc(collMap.trips, String(newTripId)));
      if (tripSnap.exists()) verified.trips += 1;
      const [bagsSnap, itemsSnap, outfitsSnap] = await Promise.all([
        getDocs(query(collMap.bags, where("tripId", "==", newTripId))),
        getDocs(query(collMap.items, where("tripId", "==", newTripId))),
        getDocs(query(collMap.outfits, where("tripId", "==", newTripId))),
      ]);
      verified.bags += bagsSnap.size;
      verified.items += itemsSnap.size;
      verified.outfits += outfitsSnap.size;
    }
  } catch (e: any) {
    throw new Error(
      `Import wrote ${written.trips} trips, ${written.bags} bags, ${written.items} items, ${written.outfits} outfits, ` +
      `but verification read-back failed: ${e?.message ?? String(e)}. ` +
      `The data may still be present — try reloading the trip.`
    );
  }

  const expected: MigrationPreview = {
    trips: tripsIn.length,
    bags: bagsIn.length,
    items: itemsIn.length,
    outfits: outfitsIn.length,
  };

  return {
    ...verified,
    expected,
    written,
    verified,
    tripIdMap: Object.fromEntries(tripIdMap),
    bagIdMap: Object.fromEntries(bagIdMap),
    itemIdMap: Object.fromEntries(itemIdMap),
  };
}
