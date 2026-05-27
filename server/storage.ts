import { trips, bags, items, outfits } from "@shared/schema";
import type {
  Trip, InsertTrip,
  Bag, InsertBag,
  Item, InsertItem,
  Outfit, InsertOutfit,
} from "@shared/schema";
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, and } from "drizzle-orm";
import { Firestore, type CollectionReference } from "@google-cloud/firestore";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");

// Create tables if not present (avoid needing drizzle-kit push at runtime).
sqlite.exec(`
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  destination TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  timezone TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planning',
  notes TEXT,
  travelers TEXT NOT NULL DEFAULT '[]',
  cover_color TEXT NOT NULL DEFAULT 'amber',
  emoji TEXT
);
CREATE TABLE IF NOT EXISTS bags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'carryon',
  capacity INTEGER NOT NULL DEFAULT 20,
  color TEXT NOT NULL DEFAULT 'teal',
  owner TEXT,
  image_url TEXT,
  visual_hint TEXT,
  emoji TEXT
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  owner TEXT,
  packed INTEGER NOT NULL DEFAULT 0,
  bag_id INTEGER,
  notes TEXT,
  image_url TEXT,
  visual_hint TEXT,
  emoji TEXT,
  wear_day TEXT,
  occasion TEXT
);
CREATE TABLE IF NOT EXISTS outfits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  day TEXT NOT NULL,
  occasion TEXT NOT NULL,
  item_ids TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  image_url TEXT
);
`);

for (const statement of [
  "ALTER TABLE bags ADD COLUMN image_url TEXT",
  "ALTER TABLE bags ADD COLUMN visual_hint TEXT",
  "ALTER TABLE bags ADD COLUMN emoji TEXT",
  "ALTER TABLE items ADD COLUMN image_url TEXT",
  "ALTER TABLE items ADD COLUMN visual_hint TEXT",
  "ALTER TABLE items ADD COLUMN emoji TEXT",
  "ALTER TABLE trips ADD COLUMN emoji TEXT",
  "ALTER TABLE outfits ADD COLUMN image_url TEXT",
]) {
  try { sqlite.exec(statement); } catch {}
}

export const db = drizzle(sqlite);

// Helpers to encode/decode JSON columns.
function encodeTrip(t: InsertTrip): any {
  return { ...t, travelers: JSON.stringify(t.travelers ?? []) };
}
function encodeOutfit(o: InsertOutfit): any {
  return { ...o, itemIds: JSON.stringify(o.itemIds ?? []) };
}

function encodeTripPatch(t: Partial<InsertTrip>): any {
  const payload: any = { ...t };
  if (t.travelers !== undefined) payload.travelers = JSON.stringify(t.travelers);
  return payload;
}

function encodeOutfitPatch(o: Partial<InsertOutfit>): any {
  const payload: any = { ...o };
  if (o.itemIds !== undefined) payload.itemIds = JSON.stringify(o.itemIds);
  return payload;
}

function cleanUndefined<T extends Record<string, any>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined)
  ) as T;
}

function normalizeTrip(value: any): Trip {
  return {
    ...value,
    travelers: typeof value.travelers === "string"
      ? value.travelers
      : JSON.stringify(value.travelers ?? []),
  } as Trip;
}

function normalizeOutfit(value: any): Outfit {
  return {
    ...value,
    itemIds: typeof value.itemIds === "string"
      ? value.itemIds
      : JSON.stringify(value.itemIds ?? []),
  } as Outfit;
}

export interface IStorage {
  // Trips
  listTrips(): Promise<Trip[]>;
  getTrip(id: number): Promise<Trip | undefined>;
  createTrip(t: InsertTrip): Promise<Trip>;
  updateTrip(id: number, t: Partial<InsertTrip>): Promise<Trip | undefined>;
  deleteTrip(id: number): Promise<void>;
  // Bags
  listBags(tripId: number): Promise<Bag[]>;
  createBag(b: InsertBag): Promise<Bag>;
  updateBag(id: number, b: Partial<InsertBag>): Promise<Bag | undefined>;
  deleteBag(id: number): Promise<void>;
  // Items
  listItems(tripId: number): Promise<Item[]>;
  createItem(i: InsertItem): Promise<Item>;
  updateItem(id: number, i: Partial<InsertItem>): Promise<Item | undefined>;
  deleteItem(id: number): Promise<void>;
  // Outfits
  listOutfits(tripId: number): Promise<Outfit[]>;
  createOutfit(o: InsertOutfit): Promise<Outfit>;
  updateOutfit(id: number, o: Partial<InsertOutfit>): Promise<Outfit | undefined>;
  deleteOutfit(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async listTrips(): Promise<Trip[]> {
    return db.select().from(trips).all();
  }
  async getTrip(id: number): Promise<Trip | undefined> {
    return db.select().from(trips).where(eq(trips.id, id)).get();
  }
  async createTrip(t: InsertTrip): Promise<Trip> {
    return db.insert(trips).values(encodeTrip(t)).returning().get();
  }
  async updateTrip(id: number, t: Partial<InsertTrip>): Promise<Trip | undefined> {
    return db.update(trips).set(encodeTripPatch(t)).where(eq(trips.id, id)).returning().get();
  }
  async deleteTrip(id: number): Promise<void> {
    db.delete(trips).where(eq(trips.id, id)).run();
    db.delete(bags).where(eq(bags.tripId, id)).run();
    db.delete(items).where(eq(items.tripId, id)).run();
    db.delete(outfits).where(eq(outfits.tripId, id)).run();
  }

  async listBags(tripId: number): Promise<Bag[]> {
    return db.select().from(bags).where(eq(bags.tripId, tripId)).all();
  }
  async createBag(b: InsertBag): Promise<Bag> {
    return db.insert(bags).values(b).returning().get();
  }
  async updateBag(id: number, b: Partial<InsertBag>): Promise<Bag | undefined> {
    return db.update(bags).set(b).where(eq(bags.id, id)).returning().get();
  }
  async deleteBag(id: number): Promise<void> {
    // unassign items in this bag
    db.update(items).set({ bagId: null }).where(eq(items.bagId, id)).run();
    db.delete(bags).where(eq(bags.id, id)).run();
  }

  async listItems(tripId: number): Promise<Item[]> {
    return db.select().from(items).where(eq(items.tripId, tripId)).all();
  }
  async createItem(i: InsertItem): Promise<Item> {
    return db.insert(items).values(i).returning().get();
  }
  async updateItem(id: number, i: Partial<InsertItem>): Promise<Item | undefined> {
    return db.update(items).set(i).where(eq(items.id, id)).returning().get();
  }
  async deleteItem(id: number): Promise<void> {
    db.delete(items).where(eq(items.id, id)).run();
  }

  async listOutfits(tripId: number): Promise<Outfit[]> {
    return db.select().from(outfits).where(eq(outfits.tripId, tripId)).all();
  }
  async createOutfit(o: InsertOutfit): Promise<Outfit> {
    return db.insert(outfits).values(encodeOutfit(o)).returning().get();
  }
  async updateOutfit(id: number, o: Partial<InsertOutfit>): Promise<Outfit | undefined> {
    return db.update(outfits).set(encodeOutfitPatch(o)).where(eq(outfits.id, id)).returning().get();
  }
  async deleteOutfit(id: number): Promise<void> {
    db.delete(outfits).where(eq(outfits.id, id)).run();
  }
}

export class FirestoreStorage implements IStorage {
  private firestore = new Firestore({ ignoreUndefinedProperties: true });
  private trips = this.firestore.collection("packpilot_trips");
  private bags = this.firestore.collection("packpilot_bags");
  private items = this.firestore.collection("packpilot_items");
  private outfits = this.firestore.collection("packpilot_outfits");
  private counters = this.firestore.collection("packpilot_meta").doc("counters");

  private async nextId(counter: "trips" | "bags" | "items" | "outfits"): Promise<number> {
    return this.firestore.runTransaction(async tx => {
      const snap = await tx.get(this.counters);
      const current = (snap.exists ? snap.data()?.[counter] : 0) ?? 0;
      const next = Number(current) + 1;
      tx.set(this.counters, { [counter]: next }, { merge: true });
      return next;
    });
  }

  private async deleteWhere(collection: CollectionReference, field: string, value: number): Promise<void> {
    const snap = await collection.where(field, "==", value).get();
    if (snap.empty) return;
    const batch = this.firestore.batch();
    snap.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
  }

  async listTrips(): Promise<Trip[]> {
    const snap = await this.trips.orderBy("id").get();
    return snap.docs.map(doc => normalizeTrip(doc.data()));
  }

  async getTrip(id: number): Promise<Trip | undefined> {
    const snap = await this.trips.doc(String(id)).get();
    return snap.exists ? normalizeTrip(snap.data()) : undefined;
  }

  async createTrip(t: InsertTrip): Promise<Trip> {
    const id = await this.nextId("trips");
    const trip = normalizeTrip({ id, ...encodeTrip(t) });
    await this.trips.doc(String(id)).set(cleanUndefined(trip as any));
    return trip;
  }

  async updateTrip(id: number, t: Partial<InsertTrip>): Promise<Trip | undefined> {
    const ref = this.trips.doc(String(id));
    const current = await ref.get();
    if (!current.exists) return undefined;
    await ref.set(cleanUndefined(encodeTripPatch(t)), { merge: true });
    const updated = await ref.get();
    return normalizeTrip(updated.data());
  }

  async deleteTrip(id: number): Promise<void> {
    await Promise.all([
      this.deleteWhere(this.bags, "tripId", id),
      this.deleteWhere(this.items, "tripId", id),
      this.deleteWhere(this.outfits, "tripId", id),
    ]);
    await this.trips.doc(String(id)).delete();
  }

  async listBags(tripId: number): Promise<Bag[]> {
    const snap = await this.bags.where("tripId", "==", tripId).orderBy("id").get();
    return snap.docs.map(doc => doc.data() as Bag);
  }

  async createBag(b: InsertBag): Promise<Bag> {
    const id = await this.nextId("bags");
    const bag = { id, ...b } as Bag;
    await this.bags.doc(String(id)).set(cleanUndefined(bag as any));
    return bag;
  }

  async updateBag(id: number, b: Partial<InsertBag>): Promise<Bag | undefined> {
    const ref = this.bags.doc(String(id));
    const current = await ref.get();
    if (!current.exists) return undefined;
    await ref.set(cleanUndefined(b as any), { merge: true });
    const updated = await ref.get();
    return updated.data() as Bag;
  }

  async deleteBag(id: number): Promise<void> {
    const assignedItems = await this.items.where("bagId", "==", id).get();
    const batch = this.firestore.batch();
    assignedItems.docs.forEach(doc => batch.update(doc.ref, { bagId: null }));
    batch.delete(this.bags.doc(String(id)));
    await batch.commit();
  }

  async listItems(tripId: number): Promise<Item[]> {
    const snap = await this.items.where("tripId", "==", tripId).orderBy("id").get();
    return snap.docs.map(doc => doc.data() as Item);
  }

  async createItem(i: InsertItem): Promise<Item> {
    const id = await this.nextId("items");
    const item = { id, ...i } as Item;
    await this.items.doc(String(id)).set(cleanUndefined(item as any));
    return item;
  }

  async updateItem(id: number, i: Partial<InsertItem>): Promise<Item | undefined> {
    const ref = this.items.doc(String(id));
    const current = await ref.get();
    if (!current.exists) return undefined;
    await ref.set(cleanUndefined(i as any), { merge: true });
    const updated = await ref.get();
    return updated.data() as Item;
  }

  async deleteItem(id: number): Promise<void> {
    await this.items.doc(String(id)).delete();
  }

  async listOutfits(tripId: number): Promise<Outfit[]> {
    const snap = await this.outfits.where("tripId", "==", tripId).orderBy("id").get();
    return snap.docs.map(doc => normalizeOutfit(doc.data()));
  }

  async createOutfit(o: InsertOutfit): Promise<Outfit> {
    const id = await this.nextId("outfits");
    const outfit = normalizeOutfit({ id, ...encodeOutfit(o) });
    await this.outfits.doc(String(id)).set(cleanUndefined(outfit as any));
    return outfit;
  }

  async updateOutfit(id: number, o: Partial<InsertOutfit>): Promise<Outfit | undefined> {
    const ref = this.outfits.doc(String(id));
    const current = await ref.get();
    if (!current.exists) return undefined;
    await ref.set(cleanUndefined(encodeOutfitPatch(o)), { merge: true });
    const updated = await ref.get();
    return normalizeOutfit(updated.data());
  }

  async deleteOutfit(id: number): Promise<void> {
    await this.outfits.doc(String(id)).delete();
  }
}

const useFirestore = process.env.DATA_BACKEND === "firestore" || process.env.STORAGE_BACKEND === "firestore";
export const storage = useFirestore ? new FirestoreStorage() : new DatabaseStorage();

// ---- Seed Data ----
export async function seedIfEmpty() {
  if (process.env.DISABLE_SEED_DATA === "true") return;
  const existing = await storage.listTrips();
  if (existing.length > 0) return;

  // Trip 1: Pebble Beach golf weekend (father/son)
  const trip1 = await storage.createTrip({
    name: "Pebble Beach Father-Son Golf",
    destination: "Pebble Beach, California",
    latitude: 36.5685,
    longitude: -121.9479,
    timezone: "America/Los_Angeles",
    startDate: addDays(7),
    endDate: addDays(10),
    status: "packing",
    notes: "Three rounds. Bring layers — coastal mornings are cold.",
    travelers: ["Dad", "Leo"],
    coverColor: "teal",
  });

  // Trip 2: Maui beach week
  const trip2 = await storage.createTrip({
    name: "Maui Family Week",
    destination: "Kaanapali, Maui",
    latitude: 20.9213,
    longitude: -156.6947,
    timezone: "Pacific/Honolulu",
    startDate: addDays(28),
    endDate: addDays(35),
    status: "planning",
    notes: "Snorkel gear, reef-safe sunscreen, light layers for Haleakala sunrise.",
    travelers: ["Dad", "Leo"],
    coverColor: "amber",
  });

  // Trip 3: Past — already complete
  const trip3 = await storage.createTrip({
    name: "Tahoe Ski Trip",
    destination: "South Lake Tahoe, California",
    latitude: 38.9399,
    longitude: -119.9772,
    timezone: "America/Los_Angeles",
    startDate: addDays(-30),
    endDate: addDays(-25),
    status: "complete",
    notes: "Great week of skiing.",
    travelers: ["Dad", "Leo"],
    coverColor: "indigo",
  });

  // --- Bags for Pebble Beach ---
  const bagsP = [
    await storage.createBag({ tripId: trip1.id, name: "Dad's Roller", type: "checked", capacity: 25, color: "teal", owner: "Dad" }),
    await storage.createBag({ tripId: trip1.id, name: "Leo's Duffel", type: "duffel", capacity: 18, color: "amber", owner: "Leo" }),
    await storage.createBag({ tripId: trip1.id, name: "Golf Travel Bag", type: "golf", capacity: 15, color: "sage", owner: "Shared" }),
    await storage.createBag({ tripId: trip1.id, name: "Backpack (Personal)", type: "backpack", capacity: 10, color: "terracotta", owner: "Dad" }),
  ];

  // Pebble Beach items
  const itemsP: InsertItem[] = [
    // Clothing - Dad
    { tripId: trip1.id, name: "Golf polos (3)", category: "clothing", quantity: 3, owner: "Dad", packed: true, bagId: bagsP[0].id, wearDay: addDays(8), occasion: "golf" },
    { tripId: trip1.id, name: "Golf pants", category: "clothing", quantity: 2, owner: "Dad", packed: true, bagId: bagsP[0].id, occasion: "golf" },
    { tripId: trip1.id, name: "Quarter-zip pullover", category: "clothing", quantity: 1, owner: "Dad", packed: false, bagId: bagsP[0].id, occasion: "golf" },
    { tripId: trip1.id, name: "Dinner shirt", category: "clothing", quantity: 2, owner: "Dad", packed: false, bagId: bagsP[0].id, occasion: "dinner" },
    { tripId: trip1.id, name: "Chinos", category: "clothing", quantity: 1, owner: "Dad", packed: false, bagId: bagsP[0].id, occasion: "dinner" },
    { tripId: trip1.id, name: "Travel hoodie", category: "clothing", quantity: 1, owner: "Dad", packed: true, bagId: bagsP[3].id, occasion: "travel" },
    // Clothing - Leo
    { tripId: trip1.id, name: "Leo polos (3)", category: "clothing", quantity: 3, owner: "Leo", packed: true, bagId: bagsP[1].id, occasion: "golf" },
    { tripId: trip1.id, name: "Leo golf pants", category: "clothing", quantity: 2, owner: "Leo", packed: false, bagId: bagsP[1].id, occasion: "golf" },
    { tripId: trip1.id, name: "Leo sweatshirts (2)", category: "clothing", quantity: 2, owner: "Leo", packed: true, bagId: bagsP[1].id },
    { tripId: trip1.id, name: "Leo dinner outfit", category: "clothing", quantity: 1, owner: "Leo", packed: false, bagId: bagsP[1].id, occasion: "dinner" },
    { tripId: trip1.id, name: "Leo pajamas", category: "clothing", quantity: 2, owner: "Leo", packed: true, bagId: bagsP[1].id, occasion: "sleep" },
    // Golf
    { tripId: trip1.id, name: "Driver + irons", category: "golf", quantity: 1, owner: "Dad", packed: true, bagId: bagsP[2].id },
    { tripId: trip1.id, name: "Leo's junior set", category: "golf", quantity: 1, owner: "Leo", packed: true, bagId: bagsP[2].id },
    { tripId: trip1.id, name: "Golf balls (sleeves x6)", category: "golf", quantity: 6, owner: "Shared", packed: true, bagId: bagsP[2].id },
    { tripId: trip1.id, name: "Tees + ball markers", category: "golf", quantity: 1, owner: "Shared", packed: true, bagId: bagsP[2].id },
    { tripId: trip1.id, name: "Golf gloves", category: "golf", quantity: 3, owner: "Shared", packed: false, bagId: bagsP[2].id },
    { tripId: trip1.id, name: "Rangefinder", category: "golf", quantity: 1, owner: "Dad", packed: false, bagId: bagsP[3].id },
    // Toiletries
    { tripId: trip1.id, name: "Toiletry kit (Dad)", category: "toiletries", quantity: 1, owner: "Dad", packed: false, bagId: bagsP[0].id },
    { tripId: trip1.id, name: "Toiletry kit (Leo)", category: "toiletries", quantity: 1, owner: "Leo", packed: false, bagId: bagsP[1].id },
    { tripId: trip1.id, name: "Sunscreen SPF 50", category: "toiletries", quantity: 1, packed: false, bagId: bagsP[0].id },
    { tripId: trip1.id, name: "Lip balm w/ SPF", category: "toiletries", quantity: 2, packed: false, bagId: bagsP[3].id },
    // Tech
    { tripId: trip1.id, name: "iPhone charger", category: "tech", quantity: 2, owner: "Dad", packed: true, bagId: bagsP[3].id },
    { tripId: trip1.id, name: "Leo's tablet + charger", category: "tech", quantity: 1, owner: "Leo", packed: false, bagId: bagsP[3].id },
    { tripId: trip1.id, name: "AirPods", category: "tech", quantity: 2, packed: true, bagId: bagsP[3].id },
    { tripId: trip1.id, name: "GoPro for golf cart", category: "tech", quantity: 1, packed: false },
    // Kids
    { tripId: trip1.id, name: "Leo's stuffed bear", category: "kids", quantity: 1, owner: "Leo", packed: true, bagId: bagsP[1].id, occasion: "sleep" },
    { tripId: trip1.id, name: "Travel card games", category: "kids", quantity: 1, owner: "Leo", packed: false, bagId: bagsP[3].id },
    // Docs
    { tripId: trip1.id, name: "IDs + boarding passes", category: "docs", quantity: 1, packed: false },
    { tripId: trip1.id, name: "Hotel + tee time confirmations", category: "docs", quantity: 1, packed: false, bagId: bagsP[3].id },
    // Misc
    { tripId: trip1.id, name: "Reusable water bottles", category: "misc", quantity: 2, packed: false, bagId: bagsP[3].id },
    { tripId: trip1.id, name: "Snacks for the round", category: "snacks", quantity: 1, packed: false, bagId: bagsP[3].id },
  ];
  const insertedItems: Item[] = [];
  for (const it of itemsP) insertedItems.push(await storage.createItem(it));

  // Build a couple of outfits referencing inserted item ids
  const byName = (n: string) => insertedItems.find(i => i.name === n)?.id;
  await storage.createOutfit({
    tripId: trip1.id,
    name: "Day 1 — Round at Spyglass",
    owner: "Dad",
    day: addDays(8),
    occasion: "golf",
    itemIds: [byName("Golf polos (3)"), byName("Golf pants"), byName("Quarter-zip pullover")].filter(Boolean) as number[],
    notes: "Cool morning — start with the pullover, ditch by turn.",
  });
  await storage.createOutfit({
    tripId: trip1.id,
    name: "Day 1 — Leo's golf kit",
    owner: "Leo",
    day: addDays(8),
    occasion: "golf",
    itemIds: [byName("Leo polos (3)"), byName("Leo golf pants"), byName("Leo sweatshirts (2)")].filter(Boolean) as number[],
  });
  await storage.createOutfit({
    tripId: trip1.id,
    name: "Day 2 — Steakhouse dinner",
    owner: "Dad",
    day: addDays(9),
    occasion: "dinner",
    itemIds: [byName("Dinner shirt"), byName("Chinos")].filter(Boolean) as number[],
  });
  await storage.createOutfit({
    tripId: trip1.id,
    name: "Day 2 — Leo dinner",
    owner: "Leo",
    day: addDays(9),
    occasion: "dinner",
    itemIds: [byName("Leo dinner outfit")].filter(Boolean) as number[],
  });

  // --- Bags + a few items for Maui (lighter seed) ---
  const bagsM = [
    await storage.createBag({ tripId: trip2.id, name: "Dad's Roller", type: "checked", capacity: 25, color: "amber", owner: "Dad" }),
    await storage.createBag({ tripId: trip2.id, name: "Leo's Duffel", type: "duffel", capacity: 18, color: "terracotta", owner: "Leo" }),
    await storage.createBag({ tripId: trip2.id, name: "Beach Tote", type: "personal", capacity: 10, color: "sage", owner: "Shared" }),
  ];
  for (const it of [
    { tripId: trip2.id, name: "Swim trunks", category: "clothing", quantity: 3, owner: "Dad", packed: false, bagId: bagsM[0].id, occasion: "beach" },
    { tripId: trip2.id, name: "Leo swim trunks", category: "clothing", quantity: 3, owner: "Leo", packed: false, bagId: bagsM[1].id, occasion: "beach" },
    { tripId: trip2.id, name: "Reef-safe sunscreen", category: "beach", quantity: 2, packed: false, bagId: bagsM[2].id },
    { tripId: trip2.id, name: "Snorkel masks", category: "beach", quantity: 2, packed: false, bagId: bagsM[2].id },
    { tripId: trip2.id, name: "Rash guards", category: "clothing", quantity: 2, packed: false, bagId: bagsM[0].id, occasion: "beach" },
    { tripId: trip2.id, name: "Beach towels (microfiber)", category: "beach", quantity: 2, packed: false, bagId: bagsM[2].id },
  ] as InsertItem[]) await storage.createItem(it);
}

function addDays(n: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
