import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import type { Trip, Bag, Item, Outfit } from "@shared/schema";
import { AppShell } from "@/components/app-shell";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  ArrowLeft, MapPin, Calendar, Plus, Briefcase, Backpack, Package as PkgIcon,
  Flag as FlagIcon, Shirt, Cable, Droplets, Sun, Baby, FileText, Cookie, Package,
  Check, MoreHorizontal, Trash2, GripVertical, Edit3, ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useState, useMemo, useEffect } from "react";
import {
  formatDateRange, dayCount, tripStatusBadge, parseTravelers, tripDays,
  parseItemIds, CATEGORIES, OCCASIONS, BAG_TYPES,
} from "@/lib/utils-app";
import { WeatherDayStrip, useTripWeather } from "@/components/weather-summary";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type React from "react";

const CATEGORY_ICONS: Record<string, any> = {
  clothing: Shirt, toiletries: Droplets, tech: Cable, golf: FlagIcon,
  beach: Sun, kids: Baby, docs: FileText, medical: Plus, snacks: Cookie, misc: Package,
};

const BAG_ICONS: Record<string, any> = {
  checked: Briefcase, carryon: Briefcase, backpack: Backpack,
  duffel: PkgIcon, personal: PkgIcon, golf: FlagIcon,
};

const BAG_COLORS = ["amber", "teal", "terracotta", "sage", "indigo", "green", "blue", "black", "pink"] as const;
const TRIP_EMOJIS = ["✈️", "🚗", "🏖️", "⛳", "🏔️", "⛷️", "🏕️", "🏙️", "🎢", "🚢", "🧳", "👨‍👦"] as const;
const BAG_EMOJIS = ["🧳", "🎒", "💼", "👜", "⛳", "🛍️", "📦", "🧺", "🪣", "👝"] as const;
const ITEM_EMOJIS = [
  "👕", "👔", "👗", "👖", "🩳", "🧥", "🧦", "🩱", "👟", "🥾", "🩴", "👠",
  "🧢", "👒", "⌚", "🕶️", "💍", "📿", "💄", "🪞", "🪮", "🧴", "🪥", "🧼", "🪒", "💊",
  "🔌", "🔋", "🎧", "📱", "💻", "📷", "🎮", "📄", "🎫", "🧸", "🍼", "📚", "🃏",
  "🍎", "🥨", "🧃", "⛳", "🏌️", "🏖️", "🩲", "☂️", "🧳", "🎒", "👜", "💼", "📦"
] as const;

const VISUAL_COLORS: Record<string, { bg: string; fg: string; label: string }> = {
  green: { bg: "bg-emerald-500/18", fg: "text-emerald-700 dark:text-emerald-300", label: "Green" },
  blue: { bg: "bg-sky-500/18", fg: "text-sky-700 dark:text-sky-300", label: "Blue" },
  black: { bg: "bg-neutral-900/15 dark:bg-neutral-100/10", fg: "text-neutral-900 dark:text-neutral-100", label: "Black" },
  pink: { bg: "bg-pink-500/18", fg: "text-pink-700 dark:text-pink-300", label: "Pink" },
  red: { bg: "bg-red-500/18", fg: "text-red-700 dark:text-red-300", label: "Red" },
  purple: { bg: "bg-violet-500/18", fg: "text-violet-700 dark:text-violet-300", label: "Purple" },
  yellow: { bg: "bg-yellow-500/20", fg: "text-yellow-800 dark:text-yellow-200", label: "Yellow" },
  orange: { bg: "bg-orange-500/18", fg: "text-orange-700 dark:text-orange-300", label: "Orange" },
  white: { bg: "bg-white dark:bg-neutral-800", fg: "text-neutral-700 dark:text-neutral-200", label: "White" },
  teal: { bg: "bg-teal-500/18", fg: "text-teal-700 dark:text-teal-300", label: "Teal" },
  amber: { bg: "bg-amber-500/18", fg: "text-amber-700 dark:text-amber-300", label: "Amber" },
  sage: { bg: "bg-lime-500/18", fg: "text-lime-700 dark:text-lime-300", label: "Sage" },
  terracotta: { bg: "bg-orange-700/18", fg: "text-orange-800 dark:text-orange-300", label: "Terracotta" },
  indigo: { bg: "bg-indigo-500/18", fg: "text-indigo-700 dark:text-indigo-300", label: "Indigo" },
};

function visualColorFromText(text?: string | null, fallback = "teal") {
  const t = (text ?? "").toLowerCase();
  return Object.keys(VISUAL_COLORS).find(c => t.includes(c)) ?? fallback;
}

function ItemVisual({ item, compact = false }: { item: Item; compact?: boolean }) {
  const hint = item.visualHint || item.notes || item.name;
  const color = VISUAL_COLORS[visualColorFromText(hint)] ?? VISUAL_COLORS.teal;
  const emoji = item.emoji || emojiForItem(item);
  if (item.imageUrl) {
    return (
      <img
        src={item.imageUrl}
        alt=""
        className={cn("shrink-0 rounded-md object-cover border border-border", compact ? "size-7" : "size-10")}
        data-testid={`img-item-${item.id}`}
      />
    );
  }
  return (
    <div
      className={cn("shrink-0 rounded-md border border-border flex items-center justify-center", color.bg, color.fg, compact ? "size-7" : "size-9")}
      title={hint ?? item.name}
      data-testid={`visual-item-${item.id}`}
    >
      <span className={compact ? "text-sm" : "text-lg"} aria-hidden="true">{emoji}</span>
    </div>
  );
}

function emojiForItem(item: Pick<Item, "name" | "category">) {
  const name = item.name.toLowerCase();
  if (name.includes("shoe") || name.includes("sneaker")) return "👟";
  if (name.includes("boot")) return "🥾";
  if (name.includes("sandal") || name.includes("flip flop")) return "🩴";
  if (name.includes("heel")) return "👠";
  if (name.includes("pants") || name.includes("chinos")) return "👖";
  if (name.includes("shorts")) return "🩳";
  if (name.includes("dress")) return "👗";
  if (name.includes("tie")) return "👔";
  if (name.includes("sock")) return "🧦";
  if (name.includes("swim") || name.includes("bathing")) return "🩱";
  if (name.includes("shirt") || name.includes("polo")) return "👕";
  if (name.includes("hoodie") || name.includes("pullover") || name.includes("jacket")) return "🧥";
  if (name.includes("hat") || name.includes("cap")) return "🧢";
  if (name.includes("watch")) return "⌚";
  if (name.includes("sunglass") || name.includes("glasses")) return "🕶️";
  if (name.includes("ring") || name.includes("jewelry") || name.includes("jewellery") || name.includes("earring") || name.includes("bracelet")) return "💍";
  if (name.includes("necklace")) return "📿";
  if (name.includes("makeup") || name.includes("lipstick") || name.includes("mascara")) return "💄";
  if (name.includes("mirror")) return "🪞";
  if (name.includes("comb") || name.includes("brush") && !name.includes("tooth")) return "🪮";
  if (name.includes("tooth") || name.includes("brush")) return "🪥";
  if (name.includes("soap") || name.includes("wash")) return "🧼";
  if (name.includes("razor") || name.includes("shave")) return "🪒";
  if (name.includes("sunscreen") || name.includes("balm")) return "🧴";
  if (name.includes("medicine") || name.includes("medication") || name.includes("pill")) return "💊";
  if (name.includes("charger") || name.includes("cable")) return "🔌";
  if (name.includes("battery") || name.includes("power bank")) return "🔋";
  if (name.includes("airpods") || name.includes("headphone")) return "🎧";
  if (name.includes("phone") || name.includes("tablet")) return "📱";
  if (name.includes("laptop")) return "💻";
  if (name.includes("camera") || name.includes("gopro")) return "📷";
  if (name.includes("game")) return "🎮";
  if (name.includes("ticket") || name.includes("pass")) return "🎫";
  if (name.includes("bear") || name.includes("toy")) return "🧸";
  if (name.includes("bottle")) return "🍼";
  if (name.includes("book")) return "📚";
  if (name.includes("card")) return "🃏";
  if (name.includes("snack")) return "🍎";
  if (name.includes("pretzel") || name.includes("cracker")) return "🥨";
  if (name.includes("juice")) return "🧃";
  if (name.includes("golf") || name.includes("tee") || name.includes("rangefinder")) return "⛳";
  if (name.includes("umbrella")) return "☂️";
  if (name.includes("bag") || name.includes("luggage") || name.includes("suitcase")) return "🧳";
  if (name.includes("purse")) return "👜";
  if (item.category === "clothing") return "👕";
  if (item.category === "toiletries") return "🧴";
  if (item.category === "tech") return "🔌";
  if (item.category === "docs") return "📄";
  if (item.category === "kids") return "🧸";
  if (item.category === "snacks") return "🍎";
  if (item.category === "golf") return "⛳";
  if (item.category === "beach") return "🏖️";
  return "📦";
}

function BagVisual({ bag, compact = false }: { bag: Bag; compact?: boolean }) {
  const Icon = BAG_ICONS[bag.type] ?? Briefcase;
  const color = VISUAL_COLORS[visualColorFromText(`${bag.visualHint ?? ""} ${bag.color}`, bag.color)] ?? VISUAL_COLORS.teal;
  const emoji = bag.emoji;
  if (bag.imageUrl) {
    return (
      <img
        src={bag.imageUrl}
        alt=""
        className={cn("shrink-0 rounded-lg object-cover border border-border", compact ? "size-8" : "size-10")}
        data-testid={`img-bag-${bag.id}`}
      />
    );
  }
  return (
    <div
      className={cn("shrink-0 rounded-lg border border-border flex items-center justify-center", color.bg, color.fg, compact ? "size-8" : "size-10")}
      title={bag.visualHint ?? `${bag.color} ${bag.type}`}
      data-testid={`visual-bag-${bag.id}`}
    >
      {emoji ? <span className={compact ? "text-base" : "text-xl"}>{emoji}</span> : <Icon className={compact ? "size-4" : "size-5"} />}
    </div>
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

async function prepareImageDataUrl(file: File): Promise<string> {
  const original = await fileToDataUrl(file);
  const img = await loadImage(original);
  const maxSide = 640;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return original;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

async function uploadImageFile(file: File, folder: "items" | "bags" | "outfits", name?: string): Promise<string> {
  const dataUrl = await prepareImageDataUrl(file);
  const res = await apiRequest("POST", "/api/uploads", { dataUrl, folder, name: name || file.name });
  const json = await res.json();
  return json.url;
}

function EmojiPicker({ value, onChange, testIdPrefix, emojis = ITEM_EMOJIS }: { value: string; onChange: (emoji: string) => void; testIdPrefix: string; emojis?: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-background/60 p-2" data-testid={`picker-emoji-${testIdPrefix}`}>
      {emojis.map(e => (
        <button
          key={e}
          type="button"
          onClick={() => onChange(e)}
          className={cn("size-8 rounded-md text-lg hover:bg-muted transition-colors", value === e && "bg-primary/10 ring-1 ring-primary")}
          data-testid={`button-emoji-${testIdPrefix}-${e}`}
          aria-label={`Use ${e}`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

function ImageUploadField({
  id,
  value,
  onChange,
  label = "Photo",
  folder = "items",
  name,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  folder?: "items" | "bags" | "outfits";
  name?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="file"
        accept="image/*"
        data-testid={id}
        disabled={uploading}
        onChange={async e => {
          const file = e.target.files?.[0];
          if (!file) return;
          setUploading(true);
          setError("");
          try {
            onChange(await uploadImageFile(file, folder, name));
          } catch (err: any) {
            setError(err?.message ?? "Could not upload photo");
          } finally {
            setUploading(false);
          }
        }}
      />
      {uploading && <p className="mt-1 text-[11px] text-muted-foreground">Uploading photo…</p>}
      {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
      {value && (
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <img src={value} alt="" className="size-12 rounded-md object-cover border border-border" />
          Photo preview ready. It will show before the emoji.
        </div>
      )}
    </div>
  );
}

function replaceCachedItem(updated: Item) {
  queryClient.setQueryData<Item[]>(["/api/trips", updated.tripId, "items"], old =>
    old ? old.map(i => i.id === updated.id ? updated : i) : old
  );
}

function appendCachedItem(created: Item) {
  queryClient.setQueryData<Item[]>(["/api/trips", created.tripId, "items"], old =>
    old ? [...old, created] : [created]
  );
}


export default function TripDetailPage() {
  const [, params] = useRoute<{ id: string }>("/trips/:id");
  const [, setLocation] = useLocation();
  const tripId = params ? Number(params.id) : 0;

  const tripQ = useQuery<Trip>({ queryKey: ["/api/trips", tripId], enabled: !!tripId });
  const itemsQ = useQuery<Item[]>({ queryKey: ["/api/trips", tripId, "items"], enabled: !!tripId });
  const bagsQ = useQuery<Bag[]>({ queryKey: ["/api/trips", tripId, "bags"], enabled: !!tripId });
  const outfitsQ = useQuery<Outfit[]>({ queryKey: ["/api/trips", tripId, "outfits"], enabled: !!tripId });

  if (tripQ.isLoading || !tripQ.data) {
    return (
      <AppShell title="Loading…">
        <div className="px-4 md:px-8 py-8 space-y-4 max-w-6xl">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-10 w-64 rounded-md" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </AppShell>
    );
  }

  const trip = tripQ.data;
  const items = itemsQ.data ?? [];
  const bags = bagsQ.data ?? [];
  const outfits = outfitsQ.data ?? [];
  const days = dayCount(trip.startDate, trip.endDate);
  const travelers = parseTravelers(trip.travelers);
  const packed = items.filter(i => i.packed).length;
  const pct = items.length === 0 ? 0 : Math.round((packed / items.length) * 100);
  const badge = tripStatusBadge(trip);

  return (
    <AppShell
      title={trip.name}
      subtitle={`${trip.destination} · ${formatDateRange(trip.startDate, trip.endDate)}`}
      actions={
        <Button variant="ghost" size="sm" data-testid="link-back" onClick={() => setLocation("/")}>
          <ArrowLeft className="size-4 mr-1" /> All trips
        </Button>
      }
    >
      <div className="px-4 md:px-8 py-6 md:py-8 max-w-6xl space-y-6">
        {/* Hero / summary */}
        <section className={cn("rounded-xl overflow-hidden border border-card-border", `cover-${trip.coverColor}`)}>
          <div className="p-5 md:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div className="flex items-start gap-3">
                {trip.emoji && <span className="text-3xl leading-none mt-1" data-testid="text-trip-emoji">{trip.emoji}</span>}
                <div>
                <div className="text-[11px] uppercase tracking-wider opacity-70 mb-1">
                  {badge.label}
                </div>
                <h1 className="text-xl md:text-2xl font-semibold tracking-tight" data-testid="text-trip-title">{trip.name}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm opacity-80">
                  <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" /> {trip.destination}</span>
                  <span className="inline-flex items-center gap-1.5"><Calendar className="size-3.5" /> {days} days</span>
                  {travelers.length > 0 && <span>{travelers.join(" · ")}</span>}
                </div>
                </div>
              </div>
              <div className="text-right">
                <EditTripDialog trip={trip} />
                <div className="text-3xl font-semibold numerals" data-testid="text-packed-pct">{pct}%</div>
                <div className="text-[11px] uppercase tracking-wider opacity-70 numerals">
                  {packed} of {items.length} packed
                </div>
              </div>
            </div>
            <Progress value={pct} className="h-1.5 bg-white/40 dark:bg-white/10" />
          </div>
        </section>

        {/* Weather strip */}
        <section>
          <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Forecast</div>
          <WeatherDayStrip tripId={trip.id} />
        </section>

        <Tabs defaultValue="items" className="space-y-4">
          <TabsList data-testid="tabs-trip">
            <TabsTrigger value="items" data-testid="tab-items">Items</TabsTrigger>
            <TabsTrigger value="bags" data-testid="tab-bags">Bags</TabsTrigger>
            <TabsTrigger value="plan" data-testid="tab-plan">Day Plan</TabsTrigger>
          </TabsList>

          <TabsContent value="items" className="space-y-4">
            <ItemsView trip={trip} items={items} bags={bags} />
          </TabsContent>

          <TabsContent value="bags" className="space-y-4">
            <BagsView trip={trip} items={items} bags={bags} />
          </TabsContent>

          <TabsContent value="plan" className="space-y-4">
            <DayPlanView trip={trip} items={items} outfits={outfits} />
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  );
}

// ============================================================
// ITEMS VIEW
// ============================================================

function EditTripDialog({ trip }: { trip: Trip }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(trip.name);
  const [destination, setDestination] = useState(trip.destination);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [status, setStatus] = useState(trip.status);
  const [travelers, setTravelers] = useState(parseTravelers(trip.travelers).join(", "));
  const [coverColor, setCoverColor] = useState(trip.coverColor);
  const [emoji, setEmoji] = useState(trip.emoji ?? "✈️");
  const [notes, setNotes] = useState(trip.notes ?? "");

  const update = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/trips/${trip.id}`, {
        name,
        destination,
        startDate,
        endDate,
        status,
        travelers: travelers.split(",").map(t => t.trim()).filter(Boolean),
        coverColor,
        emoji,
        notes: notes || undefined,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trips", trip.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/trips", trip.id, "weather"] });
      setOpen(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="mb-2" data-testid="button-edit-trip">
          <Edit3 className="size-4 mr-1" /> Edit trip
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Edit trip</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label htmlFor="edit-trip-name">Trip name</Label><Input id="edit-trip-name" value={name} onChange={e => setName(e.target.value)} data-testid="input-edit-trip-name" /></div>
          <div><Label htmlFor="edit-trip-destination">Destination</Label><Input id="edit-trip-destination" value={destination} onChange={e => setDestination(e.target.value)} data-testid="input-edit-trip-destination" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="edit-trip-start">Start</Label><Input id="edit-trip-start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} data-testid="input-edit-trip-start" /></div>
            <div><Label htmlFor="edit-trip-end">End</Label><Input id="edit-trip-end" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} data-testid="input-edit-trip-end" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger data-testid="select-edit-trip-status"><SelectValue /></SelectTrigger>
                <SelectContent>{["planning", "packing", "active", "complete"].map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Color</Label>
              <Select value={coverColor} onValueChange={setCoverColor}>
                <SelectTrigger data-testid="select-edit-trip-color"><SelectValue /></SelectTrigger>
                <SelectContent>{BAG_COLORS.slice(0, 5).map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label htmlFor="edit-trip-travelers">Travelers</Label><Input id="edit-trip-travelers" value={travelers} onChange={e => setTravelers(e.target.value)} data-testid="input-edit-trip-travelers" placeholder="Dad, Leo" /></div>
          <div><Label>Trip emoji</Label><EmojiPicker value={emoji} onChange={setEmoji} testIdPrefix="edit-trip" emojis={TRIP_EMOJIS} /></div>
          <div><Label htmlFor="edit-trip-notes">Notes</Label><Textarea id="edit-trip-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} data-testid="input-edit-trip-notes" /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => update.mutate()} disabled={!name || !destination || update.isPending} data-testid="button-update-trip">
            {update.isPending ? "Saving…" : "Save trip"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ItemsView({ trip, items, bags }: { trip: Trip; items: Item[]; bags: Bag[] }) {
  const [filterCat, setFilterCat] = useState<string>("all");
  const [filterOwner, setFilterOwner] = useState<string>("all");
  const [filterPacked, setFilterPacked] = useState<string>("all");
  const [filterBag, setFilterBag] = useState<string>("all");

  const ownerOptions = useMemo(() => {
    const owners = Array.from(new Set(items.map(i => (i.owner ?? "").trim()).filter(Boolean)));
    return owners.sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filtered = items.filter(i => {
    if (filterCat !== "all" && i.category !== filterCat) return false;
    if (filterOwner === "none" && (i.owner ?? "").trim()) return false;
    if (filterOwner !== "all" && filterOwner !== "none" && (i.owner ?? "").trim() !== filterOwner) return false;
    if (filterPacked === "packed" && !i.packed) return false;
    if (filterPacked === "unpacked" && i.packed) return false;
    if (filterBag === "unassigned" && i.bagId != null) return false;
    if (filterBag !== "all" && filterBag !== "unassigned" && i.bagId !== Number(filterBag)) return false;
    return true;
  });

  const grouped = useMemo(() => {
    const map: Record<string, Item[]> = {};
    for (const i of filtered) (map[i.category] ??= []).push(i);
    return CATEGORIES
      .map(c => ({ ...c, items: map[c.key] ?? [] }))
      .filter(c => c.items.length > 0);
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={filterCat} onValueChange={setFilterCat}>
          <SelectTrigger className="w-[150px]" data-testid="select-filter-category"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CATEGORIES.map(c => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterOwner} onValueChange={setFilterOwner}>
          <SelectTrigger className="w-[150px]" data-testid="select-filter-owner"><SelectValue placeholder="Person" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All people</SelectItem>
            <SelectItem value="none">No person</SelectItem>
            {ownerOptions.map(owner => <SelectItem key={owner} value={owner}>{owner}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPacked} onValueChange={setFilterPacked}>
          <SelectTrigger className="w-[140px]" data-testid="select-filter-packed"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All items</SelectItem>
            <SelectItem value="packed">Packed</SelectItem>
            <SelectItem value="unpacked">Unpacked</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterBag} onValueChange={setFilterBag}>
          <SelectTrigger className="w-[160px]" data-testid="select-filter-bag"><SelectValue placeholder="Bag" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All bags</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {bags.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="ml-auto" />
        <NewItemDialog tripId={trip.id} bags={bags} />
      </div>

      {grouped.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          {items.length === 0 ? "No items yet. Add your first thing to pack." : "Nothing matches these filters."}
        </div>
      )}

      <div className="space-y-5">
        {grouped.map(cat => {
          const Icon = CATEGORY_ICONS[cat.key];
          const packed = cat.items.filter(i => i.packed).length;
          return (
            <section key={cat.key} className="rounded-xl border border-card-border bg-card overflow-hidden" data-testid={`section-category-${cat.key}`}>
              <header className="flex items-center justify-between px-5 py-3 border-b border-card-border bg-card/60">
                <div className="flex items-center gap-2">
                  {Icon && <Icon className="size-4 text-muted-foreground" />}
                  <h3 className="text-sm font-medium">{cat.label}</h3>
                </div>
                <div className="text-xs text-muted-foreground numerals">{packed} / {cat.items.length} packed</div>
              </header>
              <ul className="divide-y divide-border">
                {cat.items.map(item => (
                  <ItemRow key={item.id} item={item} bags={bags} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ItemRow({ item, bags }: { item: Item; bags: Bag[] }) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const update = useMutation({
    mutationFn: async (patch: Partial<Item>) => {
      const res = await apiRequest("PATCH", `/api/items/${item.id}`, patch);
      return res.json();
    },
    onSuccess: (updated: Item) => {
      replaceCachedItem(updated);
      queryClient.invalidateQueries({ queryKey: ["/api/trips", item.tripId, "items"] });
    },
  });
  const del = useMutation({
    mutationFn: async () => { await apiRequest("DELETE", `/api/items/${item.id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", item.tripId, "items"] });
      toast({ title: "Item removed" });
    },
  });

  const bag = bags.find(b => b.id === item.bagId);
  const categoryLabel = CATEGORIES.find(c => c.key === item.category)?.label ?? item.category;
  return (
    <li
      className={cn("px-3 py-3 sm:px-5 hover-elevate", item.packed && "opacity-65")}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(item.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      data-testid={`row-item-${item.id}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <GripVertical className="hidden sm:block size-3.5 text-muted-foreground cursor-grab shrink-0" />
        <ItemVisual item={item} compact />
        <Checkbox
          checked={item.packed}
          onCheckedChange={(v) => update.mutate({ packed: !!v })}
          data-testid={`checkbox-packed-${item.id}`}
          aria-label={`Mark ${item.name} packed`}
          className="shrink-0"
        />
        <button
          type="button"
          onClick={() => setExpanded(v => !v)}
          className="flex-1 min-w-0 text-left py-1"
          data-testid={`button-toggle-item-${item.id}`}
          aria-expanded={expanded}
          aria-controls={`details-item-${item.id}`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <div
              className={cn("min-w-0 flex-1 truncate whitespace-nowrap text-sm font-medium leading-tight", item.packed && "line-through")}
              data-testid={`text-item-name-${item.id}`}
              title={item.name}
            >
              {item.name}
            </div>
            {item.quantity > 1 && (
              <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[11px] leading-none text-muted-foreground numerals">
                ×{item.quantity}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1.5 overflow-hidden text-[11px] text-muted-foreground md:hidden">
            {item.owner && <span className="max-w-[92px] truncate">{item.owner}</span>}
            {bag && <span className="max-w-[112px] truncate">{bag.name}</span>}
          </div>
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          onClick={() => setExpanded(v => !v)}
          data-testid={`button-expand-item-${item.id}`}
          aria-label={expanded ? `Hide details for ${item.name}` : `Show details for ${item.name}`}
          aria-expanded={expanded}
          aria-controls={`details-item-${item.id}`}
        >
          <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} />
        </Button>
        <div className="hidden md:flex items-center gap-1">
          <Select
            value={item.bagId ? String(item.bagId) : "none"}
            onValueChange={(v) => update.mutate({ bagId: v === "none" ? null : Number(v) } as any)}
          >
            <SelectTrigger className="h-8 w-[160px] text-xs" data-testid={`select-bag-${item.id}`}>
              <SelectValue placeholder="Assign bag" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {bags.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <EditItemDialog item={item} bags={bags} trigger={
          <Button variant="ghost" size="icon" className="size-9 shrink-0" data-testid={`button-edit-item-${item.id}`} aria-label={`Edit ${item.name}`}>
            <Edit3 className="size-4" />
          </Button>
        } />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-9 shrink-0" data-testid={`button-item-menu-${item.id}`}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Assign to bag</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => update.mutate({ bagId: null } as any)}>
              Unassigned
            </DropdownMenuItem>
            {bags.map(b => (
              <DropdownMenuItem key={b.id} onClick={() => update.mutate({ bagId: b.id } as any)}>
                {b.name}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => del.mutate()} className="text-destructive" data-testid={`menu-delete-item-${item.id}`}>
              <Trash2 className="size-3.5 mr-1.5" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {expanded && (
        <div
          id={`details-item-${item.id}`}
          className="mt-3 rounded-lg bg-muted/45 px-3 py-2 text-xs text-muted-foreground sm:ml-[92px]"
          data-testid={`details-item-${item.id}`}
        >
          <div className="grid grid-cols-[auto,1fr] gap-x-2 gap-y-1">
            <span className="font-medium text-foreground/80">Person</span>
            <span className="min-w-0 break-words">{item.owner || "Unassigned"}</span>
            <span className="font-medium text-foreground/80">Bag</span>
            <span className="min-w-0 break-words">{bag?.name || "Unassigned"}</span>
            <span className="font-medium text-foreground/80">Category</span>
            <span className="min-w-0 break-words">{categoryLabel}</span>
            <span className="font-medium text-foreground/80">Quantity</span>
            <span className="min-w-0 numerals">{item.quantity}</span>
            {item.occasion && (
              <>
                <span className="font-medium text-foreground/80">Wear for</span>
                <span className="min-w-0 break-words">{item.occasion}</span>
              </>
            )}
            {item.visualHint && (
              <>
                <span className="font-medium text-foreground/80">Visual</span>
                <span className="min-w-0 break-words">{item.visualHint}</span>
              </>
            )}
            {item.notes && (
              <>
                <span className="font-medium text-foreground/80">Notes</span>
                <span className="min-w-0 break-words">{item.notes}</span>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function NewItemDialog({ tripId, bags }: { tripId: number; bags: Bag[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("clothing");
  const [quantity, setQty] = useState("1");
  const [owner, setOwner] = useState("");
  const [bagId, setBagId] = useState<string>("none");
  const [occasion, setOccasion] = useState<string>("none");
  const [visualHint, setVisualHint] = useState("");
  const [emoji, setEmoji] = useState("📦");
  const [imageUrl, setImageUrl] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/items", {
        tripId, name, category, quantity: Math.max(1, Number(quantity) || 1), owner: owner || undefined,
        packed: false,
        bagId: bagId === "none" ? null : Number(bagId),
        occasion: occasion === "none" ? undefined : occasion,
        visualHint: visualHint || undefined,
        emoji,
        imageUrl: imageUrl || undefined,
      });
      return res.json();
    },
    onSuccess: (created: Item) => {
      appendCachedItem(created);
      queryClient.invalidateQueries({ queryKey: ["/api/trips", tripId, "items"] });
      setOpen(false);
      setName(""); setQty("1"); setOwner(""); setBagId("none"); setOccasion("none"); setVisualHint(""); setEmoji("📦"); setImageUrl("");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="button-add-item">
          <Plus className="size-4 mr-1" /> Add item
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Add item</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="i-name">Item</Label>
            <Input id="i-name" autoFocus value={name} onChange={e => setName(e.target.value)} data-testid="input-item-name" placeholder="e.g. Sunscreen SPF 50" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger data-testid="select-item-category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="i-qty">Qty</Label>
              <Input id="i-qty" inputMode="numeric" value={quantity} onChange={e => setQty(e.target.value.replace(/\D/g, ""))} data-testid="input-item-quantity" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="i-owner">Owner</Label>
              <Input id="i-owner" value={owner} onChange={e => setOwner(e.target.value)} placeholder="Dad / Leo / Shared" data-testid="input-item-owner" />
            </div>
            <div>
              <Label>Bag</Label>
              <Select value={bagId} onValueChange={setBagId}>
                <SelectTrigger data-testid="select-item-bag"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {bags.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {category === "clothing" && (
            <div>
              <Label>Occasion (optional)</Label>
              <Select value={occasion} onValueChange={setOccasion}>
                <SelectTrigger data-testid="select-item-occasion"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No occasion</SelectItem>
                  {OCCASIONS.map(o => <SelectItem key={o} value={o} className="capitalize">{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label>Emoji</Label>
            <EmojiPicker value={emoji} onChange={setEmoji} testIdPrefix="new-item" />
          </div>
          <ImageUploadField id="input-item-photo" value={imageUrl} onChange={setImageUrl} label="Item photo (optional)" folder="items" name={name} />
          <div>
            <Label htmlFor="i-visual">Visual note</Label>
            <Textarea id="i-visual" value={visualHint} onChange={e => setVisualHint(e.target.value)} rows={2} data-testid="input-item-visual" placeholder="e.g. green rain jacket, blue kid backpack, black golf shoes" />
            <p className="mt-1 text-[11px] text-muted-foreground">Optional note used for the colored visual tile.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!name || create.isPending} data-testid="button-save-item">
            {create.isPending ? "Saving…" : "Add item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditItemDialog({ item, bags, trigger }: { item: Item; bags: Bag[]; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(item.category);
  const [quantity, setQty] = useState(String(item.quantity));
  const [owner, setOwner] = useState(item.owner ?? "");
  const [bagId, setBagId] = useState<string>(item.bagId ? String(item.bagId) : "none");
  const [occasion, setOccasion] = useState<string>(item.occasion ?? "none");
  const [visualHint, setVisualHint] = useState(item.visualHint ?? "");
  const [emoji, setEmoji] = useState(item.emoji || emojiForItem(item));
  const [imageUrl, setImageUrl] = useState(item.imageUrl ?? "");

  useEffect(() => {
    if (!open) {
      setName(item.name);
      setCategory(item.category);
      setQty(String(item.quantity));
      setOwner(item.owner ?? "");
      setBagId(item.bagId ? String(item.bagId) : "none");
      setOccasion(item.occasion ?? "none");
      setVisualHint(item.visualHint ?? "");
      setEmoji(item.emoji || emojiForItem(item));
      setImageUrl(item.imageUrl ?? "");
    }
  }, [item, open]);

  const update = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/items/${item.id}`, {
        tripId: item.tripId,
        name,
        category,
        quantity: Math.max(1, Number(quantity) || 1),
        owner: owner || undefined,
        bagId: bagId === "none" ? null : Number(bagId),
        occasion: occasion === "none" ? undefined : occasion,
        visualHint: visualHint || undefined,
        emoji,
        imageUrl: imageUrl || undefined,
      });
      return res.json();
    },
    onSuccess: (updated: Item) => {
      replaceCachedItem(updated);
      queryClient.invalidateQueries({ queryKey: ["/api/trips", item.tripId, "items"] });
      setOpen(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Edit item</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor={`edit-i-name-${item.id}`}>Item</Label>
            <Input id={`edit-i-name-${item.id}`} value={name} onChange={e => setName(e.target.value)} data-testid={`input-edit-item-name-${item.id}`} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger data-testid={`select-edit-item-category-${item.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor={`edit-i-qty-${item.id}`}>Qty</Label>
              <Input id={`edit-i-qty-${item.id}`} inputMode="numeric" value={quantity} onChange={e => setQty(e.target.value.replace(/\D/g, ""))} data-testid={`input-edit-item-quantity-${item.id}`} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor={`edit-i-owner-${item.id}`}>Owner</Label>
              <Input id={`edit-i-owner-${item.id}`} value={owner} onChange={e => setOwner(e.target.value)} placeholder="Dad / Leo / Shared" data-testid={`input-edit-item-owner-${item.id}`} />
            </div>
            <div>
              <Label>Bag</Label>
              <Select value={bagId} onValueChange={setBagId}>
                <SelectTrigger data-testid={`select-edit-item-bag-${item.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {bags.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {category === "clothing" && (
            <div>
              <Label>Occasion</Label>
              <Select value={occasion} onValueChange={setOccasion}>
                <SelectTrigger data-testid={`select-edit-item-occasion-${item.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No occasion</SelectItem>
                  {OCCASIONS.map(o => <SelectItem key={o} value={o} className="capitalize">{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label>Emoji</Label>
            <EmojiPicker value={emoji} onChange={setEmoji} testIdPrefix={`edit-item-${item.id}`} />
          </div>
          <ImageUploadField id={`input-edit-item-photo-${item.id}`} value={imageUrl} onChange={setImageUrl} label="Item photo (optional)" folder="items" name={name || item.name} />
          <div>
            <Label htmlFor={`edit-i-visual-${item.id}`}>Visual note</Label>
            <Textarea id={`edit-i-visual-${item.id}`} value={visualHint} onChange={e => setVisualHint(e.target.value)} rows={2} data-testid={`input-edit-item-visual-${item.id}`} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => update.mutate()} disabled={!name || update.isPending} data-testid={`button-update-item-${item.id}`}>
            {update.isPending ? "Saving…" : "Save item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// BAGS VIEW
// ============================================================

function BagsView({ trip, items, bags }: { trip: Trip; items: Item[]; bags: Bag[] }) {
  const unassigned = items.filter(i => i.bagId == null);
  const move = useMutation({
    mutationFn: async ({ itemId, bagId }: { itemId: number; bagId: number | null }) => {
      const res = await apiRequest("PATCH", `/api/items/${itemId}`, { bagId });
      return res.json();
    },
    onSuccess: (data: Item) => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", data.tripId, "items"] });
    },
  });
  const onDropItem = (itemId: number, bagId: number | null) => move.mutate({ itemId, bagId });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <div className="text-sm text-muted-foreground">
          {bags.length} bag{bags.length === 1 ? "" : "s"} · {unassigned.length} unassigned item{unassigned.length === 1 ? "" : "s"}
        </div>
        <div className="ml-auto" />
        <NewItemDialog tripId={trip.id} bags={bags} />
        <NewBagDialog tripId={trip.id} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {bags.map(bag => (
          <BagCard key={bag.id} bag={bag} items={items.filter(i => i.bagId === bag.id)} onDropItem={onDropItem} />
        ))}
        {/* Unassigned column */}
        <UnassignedCard items={unassigned} bags={bags} onDropItem={onDropItem} />
      </div>
    </div>
  );
}

function BagCard({ bag, items, onDropItem }: { bag: Bag; items: Item[]; onDropItem: (itemId: number, bagId: number | null) => void }) {
  const { toast } = useToast();
  const packed = items.filter(i => i.packed).length;
  const fill = Math.min(100, Math.round((items.length / Math.max(1, bag.capacity)) * 100));
  const fillTone =
    fill > 100 ? "bg-destructive" :
    fill > 80 ? "bg-accent" :
    "bg-primary";

  const del = useMutation({
    mutationFn: async () => { await apiRequest("DELETE", `/api/bags/${bag.id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", bag.tripId, "bags"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trips", bag.tripId, "items"] });
      toast({ title: "Bag removed", description: "Items moved to unassigned." });
    },
  });

  return (
    <div
      className="rounded-xl border border-card-border bg-card overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
      onDrop={(e) => {
        e.preventDefault();
        const itemId = Number(e.dataTransfer.getData("text/plain"));
        if (itemId) onDropItem(itemId, bag.id);
      }}
      data-testid={`card-bag-${bag.id}`}
    >
      <header className={cn("px-5 py-4 flex items-start gap-3", `cover-${bag.color}`)}>
        <BagVisual bag={bag} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold leading-tight" data-testid={`text-bag-name-${bag.id}`}>{bag.name}</div>
          <div className="text-[11px] uppercase tracking-wider opacity-70 mt-0.5">
            {BAG_TYPES.find(b => b.key === bag.type)?.label ?? bag.type}
            {bag.owner && ` · ${bag.owner}`}
          </div>
        </div>
        <EditBagDialog bag={bag} trigger={
          <Button variant="ghost" size="icon" className="size-7" data-testid={`button-edit-bag-${bag.id}`} aria-label={`Edit ${bag.name}`}>
            <Edit3 className="size-4" />
          </Button>
        } />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7" data-testid={`button-bag-menu-${bag.id}`}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => del.mutate()} className="text-destructive">
              <Trash2 className="size-3.5 mr-1.5" /> Delete bag
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div className="px-5 py-3 border-b border-card-border">
        <div className="flex items-center justify-between text-xs text-muted-foreground numerals mb-1.5">
          <span>{items.length} / {bag.capacity} items</span>
          <span>{packed} packed</span>
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div className={cn("h-full transition-all", fillTone)} style={{ width: `${fill}%` }} />
        </div>
      </div>
      <ul className="divide-y divide-border max-h-72 overflow-y-auto scroll-soft">
        {items.length === 0 && (
          <li className="px-5 py-6 text-center text-xs text-muted-foreground">Empty — drag an item card here.</li>
        )}
        {items.map(i => (
            <li
              key={i.id}
              className="px-5 py-2 flex items-center gap-2.5 text-sm"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(i.id));
                e.dataTransfer.effectAllowed = "move";
              }}
              data-testid={`bag-item-${i.id}`}
            >
              <GripVertical className="size-3.5 text-muted-foreground cursor-grab shrink-0" />
              <ItemVisual item={i} compact />
              <span className={cn("flex-1 truncate", i.packed && "line-through text-muted-foreground")}>{i.name}</span>
              {i.packed && <Check className="size-3.5 text-primary" />}
            </li>
        ))}
      </ul>
    </div>
  );
}

function UnassignedCard({ items, bags, onDropItem }: { items: Item[]; bags: Bag[]; onDropItem: (itemId: number, bagId: number | null) => void }) {
  const move = useMutation({
    mutationFn: async ({ itemId, bagId }: { itemId: number; bagId: number }) => {
      const res = await apiRequest("PATCH", `/api/items/${itemId}`, { bagId });
      return res.json();
    },
    onSuccess: (data: Item) => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", data.tripId, "items"] });
    },
  });

  return (
    <div
      className="rounded-xl border border-dashed border-border bg-card/40 overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
      onDrop={(e) => {
        e.preventDefault();
        const itemId = Number(e.dataTransfer.getData("text/plain"));
        if (itemId) onDropItem(itemId, null);
      }}
      data-testid="card-unassigned"
    >
      <header className="px-5 py-4 border-b border-border">
        <div className="text-sm font-semibold leading-tight">Unassigned</div>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mt-0.5 numerals">{items.length} items</div>
      </header>
      <ul className="divide-y divide-border max-h-72 overflow-y-auto scroll-soft">
        {items.length === 0 && (
          <li className="px-5 py-6 text-center text-xs text-muted-foreground">Every item has a home. Nice.</li>
        )}
        {items.map(i => {
          const Icon = CATEGORY_ICONS[i.category];
          return (
            <li
              key={i.id}
              className="px-5 py-2 flex items-center gap-2.5 text-sm"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(i.id));
                e.dataTransfer.effectAllowed = "move";
              }}
              data-testid={`unassigned-item-${i.id}`}
            >
              <GripVertical className="size-3.5 text-muted-foreground cursor-grab shrink-0" />
              <ItemVisual item={i} compact />
              <span className="flex-1 truncate">{i.name}</span>
              <Select onValueChange={(v) => move.mutate({ itemId: i.id, bagId: Number(v) })}>
                <SelectTrigger className="h-7 w-[120px] text-xs" data-testid={`select-unassigned-bag-${i.id}`}>
                  <SelectValue placeholder="Into…" />
                </SelectTrigger>
                <SelectContent>
                  {bags.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function EditBagDialog({ bag, trigger }: { bag: Bag; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(bag.name);
  const [type, setType] = useState(bag.type);
  const [capacity, setCap] = useState(String(bag.capacity));
  const [color, setColor] = useState(bag.color);
  const [owner, setOwner] = useState(bag.owner ?? "");
  const [visualHint, setVisualHint] = useState(bag.visualHint ?? "");
  const [imageUrl, setImageUrl] = useState(bag.imageUrl ?? "");
  const [emoji, setEmoji] = useState(bag.emoji ?? "🧳");

  const update = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/bags/${bag.id}`, {
        tripId: bag.tripId,
        name,
        type,
        capacity: Math.max(1, Number(capacity) || 1),
        color,
        owner: owner || undefined,
        visualHint: visualHint || undefined,
        imageUrl: imageUrl || undefined,
        emoji,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", bag.tripId, "bags"] });
      setOpen(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Edit bag</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor={`edit-b-name-${bag.id}`}>Bag name</Label>
            <Input id={`edit-b-name-${bag.id}`} value={name} onChange={e => setName(e.target.value)} data-testid={`input-edit-bag-name-${bag.id}`} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger data-testid={`select-edit-bag-type-${bag.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BAG_TYPES.map(b => <SelectItem key={b.key} value={b.key}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor={`edit-b-cap-${bag.id}`}>Capacity</Label>
              <Input id={`edit-b-cap-${bag.id}`} inputMode="numeric" value={capacity} onChange={e => setCap(e.target.value.replace(/\D/g, ""))} data-testid={`input-edit-bag-capacity-${bag.id}`} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor={`edit-b-owner-${bag.id}`}>Owner</Label>
              <Input id={`edit-b-owner-${bag.id}`} value={owner} onChange={e => setOwner(e.target.value)} data-testid={`input-edit-bag-owner-${bag.id}`} />
            </div>
            <div>
              <Label>Color</Label>
              <Select value={color} onValueChange={setColor}>
                <SelectTrigger data-testid={`select-edit-bag-color-${bag.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BAG_COLORS.map(c => (
                    <SelectItem key={c} value={c}>
                      <span className="inline-flex items-center gap-2">
                        <span className={`inline-block size-3 rounded-full cover-${c}`} />
                        <span className="capitalize">{c}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Bag emoji</Label>
            <EmojiPicker value={emoji} onChange={setEmoji} testIdPrefix={`edit-bag-${bag.id}`} emojis={BAG_EMOJIS} />
          </div>
          <div>
            <Label htmlFor={`edit-b-visual-${bag.id}`}>Visual description</Label>
            <Textarea
              id={`edit-b-visual-${bag.id}`}
              value={visualHint}
              onChange={e => setVisualHint(e.target.value)}
              rows={2}
              data-testid={`input-edit-bag-visual-${bag.id}`}
              placeholder="e.g. green roller bag"
            />
          </div>
          <ImageUploadField
            id={`input-edit-bag-photo-${bag.id}`}
            value={imageUrl}
            onChange={setImageUrl}
            label="Photo"
            folder="bags"
            name={name || bag.name}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => update.mutate()} disabled={!name || update.isPending} data-testid={`button-update-bag-${bag.id}`}>
            {update.isPending ? "Saving…" : "Save bag"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewBagDialog({ tripId }: { tripId: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("carryon");
  const [capacity, setCap] = useState("20");
  const [color, setColor] = useState("teal");
  const [owner, setOwner] = useState("");
  const [visualHint, setVisualHint] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [emoji, setEmoji] = useState("🧳");

  const create = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bags", {
        tripId, name, type, capacity: Math.max(1, Number(capacity) || 1), color, owner: owner || undefined,
        visualHint: visualHint || undefined,
        imageUrl: imageUrl || undefined,
        emoji,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", tripId, "bags"] });
      setOpen(false);
      setName(""); setOwner(""); setVisualHint(""); setImageUrl(""); setEmoji("🧳"); setCap("20");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="button-add-bag"><Plus className="size-4 mr-1" /> Add bag</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Add bag</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="b-name">Bag name</Label>
            <Input id="b-name" autoFocus value={name} onChange={e => setName(e.target.value)} data-testid="input-bag-name" placeholder="e.g. Dad's Roller" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger data-testid="select-bag-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BAG_TYPES.map(b => <SelectItem key={b.key} value={b.key}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="b-cap">Capacity (items)</Label>
              <Input id="b-cap" inputMode="numeric" value={capacity} onChange={e => setCap(e.target.value.replace(/\D/g, ""))} data-testid="input-bag-capacity" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="b-owner">Owner</Label>
              <Input id="b-owner" value={owner} onChange={e => setOwner(e.target.value)} placeholder="Dad / Leo / Shared" data-testid="input-bag-owner" />
            </div>
            <div>
              <Label>Color</Label>
              <Select value={color} onValueChange={setColor}>
                <SelectTrigger data-testid="select-bag-color"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BAG_COLORS.map(c => (
                    <SelectItem key={c} value={c}>
                      <span className="inline-flex items-center gap-2">
                        <span className={`inline-block size-3 rounded-full cover-${c}`} />
                        <span className="capitalize">{c}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Bag emoji</Label>
            <EmojiPicker value={emoji} onChange={setEmoji} testIdPrefix="new-bag" emojis={BAG_EMOJIS} />
          </div>
          <div>
            <Label htmlFor="b-visual">Visual description</Label>
            <Textarea
              id="b-visual"
              value={visualHint}
              onChange={e => setVisualHint(e.target.value)}
              rows={2}
              data-testid="input-bag-visual"
              placeholder="e.g. green roller bag, black backpack, blue duffel"
            />
          </div>
          <ImageUploadField
            id="input-bag-photo"
            value={imageUrl}
            onChange={setImageUrl}
            label="Photo (optional)"
            folder="bags"
            name={name}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!name || create.isPending} data-testid="button-save-bag">
            {create.isPending ? "Saving…" : "Add bag"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// DAY PLAN VIEW
// ============================================================

function DayPlanView({ trip, items, outfits }: { trip: Trip; items: Item[]; outfits: Outfit[] }) {
  const days = tripDays(trip);
  const { data: weather } = useTripWeather(trip.id);
  const weatherByDate: Record<string, any> = {};
  for (const d of weather?.daily ?? []) weatherByDate[d.date] = d;
  const travelers = parseTravelers(trip.travelers);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2">
        <p className="text-sm text-muted-foreground max-w-prose">
          Plan outfits day-by-day. Tap a day to add an outfit for anyone in the family.
        </p>
        <div className="ml-auto" />
      </div>

      <div className="space-y-3">
        {days.map((day, idx) => {
          const dayOutfits = outfits.filter(o => o.day === day);
          const dt = new Date(day + "T00:00:00");
          const w = weatherByDate[day];
          return (
            <section key={day} className="rounded-xl border border-card-border bg-card overflow-hidden" data-testid={`day-${day}`}>
              <header className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-card-border">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Day {idx + 1}</span>
                  <span className="text-sm font-medium">
                    {dt.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
                  </span>
                </div>
                {w && (
                  <div className="text-xs text-muted-foreground numerals">
                    · {w.summary} · {Math.round(w.tMax)}° / {Math.round(w.tMin)}°
                    {w.precipProb > 20 && ` · ${Math.round(w.precipProb)}% rain`}
                  </div>
                )}
                <div className="ml-auto">
                  <NewOutfitDialog tripId={trip.id} day={day} items={items} travelers={travelers} />
                </div>
              </header>
              <div className="p-5">
                {dayOutfits.length === 0 ? (
                  <div className="text-xs text-muted-foreground">No outfits planned. Add one to keep the morning easy.</div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {dayOutfits.map(o => <OutfitCard key={o.id} outfit={o} items={items} />)}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function OutfitCard({ outfit, items }: { outfit: Outfit; items: Item[] }) {
  const del = useMutation({
    mutationFn: async () => { await apiRequest("DELETE", `/api/outfits/${outfit.id}`); },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/trips", outfit.tripId, "outfits"] }),
  });
  const ids = parseItemIds(outfit.itemIds);
  const outfitItems = ids.map(id => items.find(i => i.id === id)).filter(Boolean) as Item[];

  return (
    <div className="rounded-lg border border-card-border bg-card/60 p-4" data-testid={`outfit-${outfit.id}`}>
      {outfit.imageUrl && (
        <img src={outfit.imageUrl} alt="" className="mb-3 h-36 w-full rounded-lg object-cover border border-border" data-testid={`img-outfit-${outfit.id}`} />
      )}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-0.5">
            {outfit.owner} · {outfit.occasion}
          </div>
          <div className="text-sm font-medium whitespace-normal break-words" data-testid={`text-outfit-name-${outfit.id}`}>{outfit.name}</div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-6">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => del.mutate()} className="text-destructive">
              <Trash2 className="size-3.5 mr-1.5" /> Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {outfitItems.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {outfitItems.map(i => {
            const Icon = CATEGORY_ICONS[i.category];
            return (
              <li key={i.id} className="flex items-center gap-2 text-xs">
                {Icon && <Icon className="size-3 text-muted-foreground" />}
                <span className={cn("truncate", i.packed && "line-through text-muted-foreground")}>{i.name}</span>
              </li>
            );
          })}
        </ul>
      )}
      {outfit.notes && <p className="mt-2 text-xs text-muted-foreground italic">{outfit.notes}</p>}
    </div>
  );
}

function NewOutfitDialog({ tripId, day, items, travelers }: {
  tripId: number; day: string; items: Item[]; travelers: string[];
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [owner, setOwner] = useState(travelers[0] ?? "Me");
  const [occasion, setOccasion] = useState("dinner");
  const [selected, setSelected] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const clothingItems = items.filter(i => i.category === "clothing");

  const create = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/outfits", {
        tripId, name, owner, day, occasion, itemIds: selected, notes: notes || undefined, imageUrl: imageUrl || undefined,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips", tripId, "outfits"] });
      setOpen(false);
      setName(""); setSelected([]); setNotes(""); setImageUrl("");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" data-testid={`button-add-outfit-${day}`}>
          <Plus className="size-3.5 mr-1" /> Outfit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>New outfit</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="o-name">Name</Label>
            <Input id="o-name" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Steakhouse dinner" data-testid="input-outfit-name" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Wearer</Label>
              <Select value={owner} onValueChange={setOwner}>
                <SelectTrigger data-testid="select-outfit-owner"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(travelers.length ? travelers : ["Me"]).map(t => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Occasion</Label>
              <Select value={occasion} onValueChange={setOccasion}>
                <SelectTrigger data-testid="select-outfit-occasion"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OCCASIONS.map(o => <SelectItem key={o} value={o} className="capitalize">{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Clothing items</Label>
            <div className="border border-border rounded-md max-h-44 overflow-y-auto scroll-soft p-2 space-y-1.5">
              {clothingItems.length === 0 && (
                <div className="text-xs text-muted-foreground p-2">No clothing items yet. Add some on the Items tab.</div>
              )}
              {clothingItems.map(i => (
                <label key={i.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={selected.includes(i.id)}
                    onCheckedChange={(v) => setSelected(s => v ? [...s, i.id] : s.filter(x => x !== i.id))}
                    data-testid={`checkbox-outfit-item-${i.id}`}
                  />
                  <span>{i.name}</span>
                  {i.owner && <span className="text-xs text-muted-foreground">· {i.owner}</span>}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="o-notes">Notes</Label>
            <Input id="o-notes" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Layer notes, swap-out plan…" data-testid="input-outfit-notes" />
          </div>
          <ImageUploadField id="input-outfit-photo" value={imageUrl} onChange={setImageUrl} label="Outfit photo (optional)" folder="outfits" name={name} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!name || create.isPending} data-testid="button-save-outfit">
            {create.isPending ? "Saving…" : "Save outfit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
