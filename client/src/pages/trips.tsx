import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import type { Trip } from "@shared/schema";
import { AppShell } from "@/components/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { NewTripDialog } from "@/components/new-trip-dialog";
import { ImportMigrationDialog } from "@/components/import-migration-dialog";
import { firebaseClientEnabled } from "@/lib/firebaseClientStore";
import { WeatherSummary } from "@/components/weather-summary";
import { formatDateRange, dayCount, tripStatusBadge, parseTravelers } from "@/lib/utils-app";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { MapPin, Users, Calendar, Trash2 } from "lucide-react";
import { Logo } from "@/components/logo";
import { useToast } from "@/hooks/use-toast";

function StatusBadge({ trip }: { trip: Trip }) {
  const b = tripStatusBadge(trip);
  const tone =
    b.tone === "ok" ? "bg-primary/10 text-primary border-primary/20" :
    b.tone === "warn" ? "bg-accent/15 text-accent border-accent/30" :
    b.tone === "muted" ? "bg-muted text-muted-foreground border-border" :
    "bg-secondary text-secondary-foreground border-border";
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap text-[11px] px-2 py-0.5 rounded-full border numerals ${tone}`} data-testid={`status-trip-${trip.id}`}>
      {b.label}
    </span>
  );
}

export default function TripsPage() {
  const { data, isLoading } = useQuery<Trip[]>({ queryKey: ["/api/trips"] });

  return (
    <AppShell
      title="Trips"
      subtitle="Plan, pack, go."
      actions={
        <div className="flex items-center gap-2">
          {firebaseClientEnabled && <ImportMigrationDialog />}
          <NewTripDialog />
        </div>
      }
    >
      <div className="px-4 md:px-8 py-6 md:py-8 max-w-6xl">
        <div className="mb-6 md:mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Logo size={36} />
            <div>
              <h1 className="text-xl font-semibold tracking-tight">All trips</h1>
              <p className="text-sm text-muted-foreground">Tap a trip to start packing.</p>
            </div>
          </div>
        </div>

        {isLoading && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-48 rounded-xl" />
            ))}
          </div>
        )}

        {data && data.length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <p className="text-sm text-muted-foreground mb-4">No trips yet.</p>
            <NewTripDialog />
          </div>
        )}

        {data && data.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data
              .slice()
              .sort((a, b) => a.startDate.localeCompare(b.startDate))
              .map(trip => (
                <TripCard key={trip.id} trip={trip} />
              ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function TripCard({ trip }: { trip: Trip }) {
  const days = dayCount(trip.startDate, trip.endDate);
  const travelers = parseTravelers(trip.travelers);
  const { toast } = useToast();
  const del = useMutation({
    mutationFn: async () => { await apiRequest("DELETE", `/api/trips/${trip.id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips"] });
      toast({ title: "Trip deleted", description: `${trip.name} was removed.` });
    },
  });

  return (
    <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden" data-testid={`card-trip-${trip.id}`}>
      <Link href={`/trips/${trip.id}`} className="block">
        <div className="hover-elevate active-elevate-2">
        <div className={`h-20 cover-${trip.coverColor} px-5 py-3 flex items-end justify-between`}>
          {trip.emoji && <span className="text-2xl shrink-0 mr-2" aria-hidden="true">{trip.emoji}</span>}
          <div className="min-w-0 pr-3 flex-1">
            <div className="text-[11px] uppercase tracking-wider opacity-70">
              {new Date(trip.startDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" })}
            </div>
            <div className="text-base font-semibold leading-tight">{trip.name}</div>
          </div>
          <StatusBadge trip={trip} />
        </div>
        <div className="p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="size-3.5" />
            <span data-testid={`text-trip-destination-${trip.id}`}>{trip.destination}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Calendar className="size-3.5" />
            <span className="numerals">
              {formatDateRange(trip.startDate, trip.endDate)} · {days} day{days === 1 ? "" : "s"}
            </span>
          </div>
          {travelers.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="size-3.5" />
              <span>{travelers.join(" · ")}</span>
            </div>
          )}
          <div className="pt-1.5 border-t border-border">
            <WeatherSummary tripId={trip.id} />
          </div>
        </div>
        </div>
      </Link>
      <div className="px-5 py-3 border-t border-border bg-card/70">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-center text-destructive hover:text-destructive"
              data-testid={`button-delete-trip-${trip.id}`}
              disabled={del.isPending}
              aria-label={`Delete ${trip.name}`}
            >
              <Trash2 className="size-3.5 mr-1.5" />
              {del.isPending ? "Deleting…" : "Delete trip"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this trip?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete “{trip.name}” plus all bags, items, and outfits for this trip.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => del.mutate()}
                data-testid={`button-confirm-delete-trip-${trip.id}`}
              >
                Delete trip
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
