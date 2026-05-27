import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Trips
export const trips = sqliteTable("trips", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  destination: text("destination").notNull(),
  latitude: real("latitude"),
  longitude: real("longitude"),
  timezone: text("timezone"),
  startDate: text("start_date").notNull(), // ISO YYYY-MM-DD
  endDate: text("end_date").notNull(),
  status: text("status").notNull().default("planning"), // planning | packing | active | complete
  notes: text("notes"),
  travelers: text("travelers").notNull().default("[]"), // JSON array of strings
  coverColor: text("cover_color").notNull().default("amber"), // amber|teal|terracotta|sage|indigo
  emoji: text("emoji"),
});

export const insertTripSchema = createInsertSchema(trips)
  .omit({ id: true })
  .extend({
    travelers: z.array(z.string()).default([]),
  });
export type InsertTrip = z.infer<typeof insertTripSchema>;
export type Trip = typeof trips.$inferSelect;

// Bags
export const bags = sqliteTable("bags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tripId: integer("trip_id").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull().default("carryon"), // carryon | checked | backpack | duffel | personal | golf
  capacity: integer("capacity").notNull().default(20), // suggested item count
  color: text("color").notNull().default("teal"),
  owner: text("owner"), // who carries the bag
  imageUrl: text("image_url"),
  visualHint: text("visual_hint"),
  emoji: text("emoji"),
});

export const insertBagSchema = createInsertSchema(bags).omit({ id: true });
export type InsertBag = z.infer<typeof insertBagSchema>;
export type Bag = typeof bags.$inferSelect;

// Packing Items
export const items = sqliteTable("items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tripId: integer("trip_id").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(), // clothing | toiletries | tech | beach | golf | kids | docs | misc | medical | snacks
  quantity: integer("quantity").notNull().default(1),
  owner: text("owner"), // e.g. "Dad", "Leo"
  packed: integer("packed", { mode: "boolean" }).notNull().default(false),
  bagId: integer("bag_id"), // nullable - unassigned
  notes: text("notes"),
  imageUrl: text("image_url"),
  visualHint: text("visual_hint"),
  emoji: text("emoji"),
  // Outfit metadata - if this is a clothing item, optionally tag day/occasion
  wearDay: text("wear_day"), // ISO date YYYY-MM-DD
  occasion: text("occasion"), // breakfast | beach | dinner | travel | golf | sleep | active
});

export const insertItemSchema = createInsertSchema(items).omit({ id: true });
export type InsertItem = z.infer<typeof insertItemSchema>;
export type Item = typeof items.$inferSelect;

// Outfits - grouping of clothing items planned together
export const outfits = sqliteTable("outfits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tripId: integer("trip_id").notNull(),
  name: text("name").notNull(),
  owner: text("owner").notNull(), // "Dad" | "Leo" etc
  day: text("day").notNull(), // ISO date
  occasion: text("occasion").notNull(),
  itemIds: text("item_ids").notNull().default("[]"), // JSON int array
  notes: text("notes"),
  imageUrl: text("image_url"),
});

export const insertOutfitSchema = createInsertSchema(outfits)
  .omit({ id: true })
  .extend({ itemIds: z.array(z.number()).default([]) });
export type InsertOutfit = z.infer<typeof insertOutfitSchema>;
export type Outfit = typeof outfits.$inferSelect;
