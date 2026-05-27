import type { Express } from "express";
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { randomUUID } from "node:crypto";
import { storage, seedIfEmpty } from "./storage";
import {
  insertTripSchema, insertBagSchema, insertItemSchema, insertOutfitSchema,
} from "@shared/schema";
import { z } from "zod";
import { Storage } from "@google-cloud/storage";

const gcs = new Storage();

function storageBucketName() {
  return process.env.FIREBASE_STORAGE_BUCKET || process.env.GCLOUD_STORAGE_BUCKET || process.env.STORAGE_BUCKET;
}

function decodeDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid image data");
  return { contentType: match[1], buffer: Buffer.from(match[2], "base64") };
}

function extensionForContentType(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  return "jpg";
}

// ---- Weather helpers (Open-Meteo, no key required) ----
async function geocode(query: string): Promise<{ latitude: number; longitude: number; timezone: string; name: string } | null> {
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json: any = await res.json();
    const r = json.results?.[0];
    if (!r) return null;
    return { latitude: r.latitude, longitude: r.longitude, timezone: r.timezone, name: `${r.name}${r.country ? ", " + r.country : ""}` };
  } catch {
    return null;
  }
}

async function getForecast(lat: number, lon: number, start: string, end: string, tz?: string): Promise<any> {
  // Open-Meteo supports forecast for up to ~16 days from today.
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const startD = new Date(start + "T00:00:00Z");
  const endD = new Date(end + "T00:00:00Z");
  const maxAhead = new Date(today); maxAhead.setUTCDate(maxAhead.getUTCDate() + 15);

  // Clip range to within forecastable window
  const clipStart = startD < today ? today : startD;
  const clipEnd = endD > maxAhead ? maxAhead : endD;

  if (clipEnd < today || clipStart > maxAhead) {
    // Entirely outside forecastable window — return seasonal fallback
    return seasonalFallback(lat, lon, start, end);
  }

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

function seasonalFallback(lat: number, lon: number, start: string, end: string) {
  // Very rough seasonal guess from latitude + month
  const m = new Date(start + "T00:00:00Z").getUTCMonth(); // 0-11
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
  return {
    source: "seasonal-estimate",
    coverage: { start, end, requestedStart: start, requestedEnd: end },
    daily: [],
    note,
    seasonal: { tMax, tMin, tropical, isWarmMonth },
  };
}

function weatherCodeLabel(code: number): string {
  // WMO weather codes → friendly label
  const map: Record<number, string> = {
    0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Freezing fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow",
    77: "Snow grains", 80: "Rain showers", 81: "Rain showers", 82: "Violent showers",
    85: "Snow showers", 86: "Heavy snow showers",
    95: "Thunderstorm", 96: "Thunder w/ hail", 99: "Severe thunder",
  };
  return map[code] ?? "Mixed";
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await seedIfEmpty();

  // ===== Uploads =====
  app.post("/api/uploads", async (req, res) => {
    const parsed = z.object({
      dataUrl: z.string().startsWith("data:image/"),
      folder: z.enum(["items", "bags", "outfits"]).default("items"),
      name: z.string().optional(),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });

    const bucketName = storageBucketName();
    if (!bucketName) {
      return res.status(201).json({
        url: parsed.data.dataUrl,
        storage: "inline",
        note: "No Firebase Storage bucket configured; stored image inline.",
      });
    }

    const { contentType, buffer } = decodeDataUrl(parsed.data.dataUrl);
    if (buffer.byteLength > 8 * 1024 * 1024) {
      return res.status(413).json({ message: "Image is too large. Please choose a smaller photo." });
    }

    const ext = extensionForContentType(contentType);
    const safeName = (parsed.data.name || "photo").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "photo";
    const objectName = `packpilot/${parsed.data.folder}/${Date.now()}-${randomUUID()}-${safeName}.${ext}`;
    const file = gcs.bucket(bucketName).file(objectName);

    await file.save(buffer, {
      contentType,
      resumable: false,
      metadata: {
        cacheControl: "public, max-age=31536000, immutable",
        metadata: { app: "packpilot" },
      },
    });

    res.status(201).json({
      url: `/api/uploads/${encodeURIComponent(objectName)}`,
      storage: "firebase-storage",
      path: objectName,
    });
  });

  app.get("/api/uploads/:path", async (req, res) => {
    const bucketName = storageBucketName();
    if (!bucketName) return res.status(404).json({ message: "Storage bucket is not configured" });
    const objectName = decodeURIComponent(req.params.path);
    if (!objectName.startsWith("packpilot/")) return res.status(400).json({ message: "Invalid upload path" });

    const file = gcs.bucket(bucketName).file(objectName);
    const [exists] = await file.exists();
    if (!exists) return res.status(404).json({ message: "Image not found" });

    const [metadata] = await file.getMetadata();
    res.setHeader("Content-Type", metadata.contentType || "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=86400");
    file.createReadStream().on("error", () => res.status(500).end()).pipe(res);
  });

  // ===== Trips =====
  app.get("/api/trips", async (_req, res) => {
    res.json(await storage.listTrips());
  });
  app.get("/api/trips/:id", async (req, res) => {
    const t = await storage.getTrip(Number(req.params.id));
    if (!t) return res.status(404).json({ message: "Not found" });
    res.json(t);
  });
  app.post("/api/trips", async (req, res) => {
    const parsed = insertTripSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    let payload = parsed.data;
    // Auto-geocode if lat/lon missing
    if ((payload.latitude == null || payload.longitude == null) && payload.destination) {
      const g = await geocode(payload.destination);
      if (g) payload = { ...payload, latitude: g.latitude, longitude: g.longitude, timezone: g.timezone };
    }
    const created = await storage.createTrip(payload);
    res.status(201).json(created);
  });
  app.patch("/api/trips/:id", async (req, res) => {
    const parsed = insertTripSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    let payload: any = parsed.data;
    if (payload.destination) {
      const g = await geocode(payload.destination);
      if (g) payload = { ...payload, latitude: g.latitude, longitude: g.longitude, timezone: g.timezone };
    }
    const updated = await storage.updateTrip(Number(req.params.id), payload);
    res.json(updated);
  });
  app.delete("/api/trips/:id", async (req, res) => {
    await storage.deleteTrip(Number(req.params.id));
    res.status(204).end();
  });

  // ===== Bags =====
  app.get("/api/trips/:id/bags", async (req, res) => {
    res.json(await storage.listBags(Number(req.params.id)));
  });
  app.post("/api/bags", async (req, res) => {
    const parsed = insertBagSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(await storage.createBag(parsed.data));
  });
  app.patch("/api/bags/:id", async (req, res) => {
    const parsed = insertBagSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.json(await storage.updateBag(Number(req.params.id), parsed.data));
  });
  app.delete("/api/bags/:id", async (req, res) => {
    await storage.deleteBag(Number(req.params.id));
    res.status(204).end();
  });

  // ===== Items =====
  app.get("/api/trips/:id/items", async (req, res) => {
    res.json(await storage.listItems(Number(req.params.id)));
  });
  app.post("/api/items", async (req, res) => {
    const parsed = insertItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(await storage.createItem(parsed.data));
  });
  app.patch("/api/items/:id", async (req, res) => {
    const partial = insertItemSchema.partial().extend({
      bagId: z.number().nullable().optional(),
    }).safeParse(req.body);
    if (!partial.success) return res.status(400).json({ message: partial.error.message });
    res.json(await storage.updateItem(Number(req.params.id), partial.data as any));
  });
  app.delete("/api/items/:id", async (req, res) => {
    await storage.deleteItem(Number(req.params.id));
    res.status(204).end();
  });

  // ===== Outfits =====
  app.get("/api/trips/:id/outfits", async (req, res) => {
    res.json(await storage.listOutfits(Number(req.params.id)));
  });
  app.post("/api/outfits", async (req, res) => {
    const parsed = insertOutfitSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(await storage.createOutfit(parsed.data));
  });
  app.patch("/api/outfits/:id", async (req, res) => {
    const parsed = insertOutfitSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.json(await storage.updateOutfit(Number(req.params.id), parsed.data));
  });
  app.delete("/api/outfits/:id", async (req, res) => {
    await storage.deleteOutfit(Number(req.params.id));
    res.status(204).end();
  });

  // ===== Weather =====
  app.get("/api/trips/:id/weather", async (req, res) => {
    const t = await storage.getTrip(Number(req.params.id));
    if (!t) return res.status(404).json({ message: "Trip not found" });
    let { latitude, longitude, timezone } = t;
    if (latitude == null || longitude == null) {
      const g = await geocode(t.destination);
      if (g) {
        latitude = g.latitude; longitude = g.longitude; timezone = g.timezone;
        await storage.updateTrip(t.id, { latitude, longitude, timezone } as any);
      } else {
        return res.json({ source: "unknown", note: "Could not geocode destination.", daily: [] });
      }
    }
    const f = await getForecast(latitude!, longitude!, t.startDate, t.endDate, timezone ?? undefined);
    res.json(f);
  });

  // Geocode helper (used by Add Trip dialog autocomplete-ish lookup, optional)
  app.get("/api/geocode", async (req, res) => {
    const q = String(req.query.q || "");
    if (!q) return res.json([]);
    const g = await geocode(q);
    res.json(g ? [g] : []);
  });

  return httpServer;
}
