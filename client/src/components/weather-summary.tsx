import { useQuery } from "@tanstack/react-query";
import { Cloud, Sun, CloudRain, CloudSnow, CloudFog, Wind, Info } from "lucide-react";

interface WeatherDaily {
  date: string;
  weatherCode: number;
  tMax: number;
  tMin: number;
  precipProb: number;
  windMax: number;
  summary: string;
}

interface WeatherPayload {
  source: string;
  coverage: { start: string; end: string; requestedStart: string; requestedEnd: string };
  daily: WeatherDaily[];
  note?: string | null;
  seasonal?: { tMax: number; tMin: number; tropical: boolean; isWarmMonth: boolean };
}

function iconFor(code: number) {
  if (code === 0 || code === 1) return Sun;
  if ([2, 3].includes(code)) return Cloud;
  if ([45, 48].includes(code)) return CloudFog;
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return CloudRain;
  if ([71, 73, 75, 77, 85, 86].includes(code)) return CloudSnow;
  return Cloud;
}

export function useTripWeather(tripId: number | null) {
  return useQuery<WeatherPayload>({
    queryKey: ["/api/trips", tripId, "weather"],
    enabled: tripId != null,
  });
}

export function WeatherSummary({ tripId }: { tripId: number }) {
  const { data, isLoading } = useTripWeather(tripId);

  if (isLoading) return <div className="text-xs text-muted-foreground animate-pulse">Loading forecast…</div>;
  if (!data) return null;

  if (data.daily.length === 0) {
    return (
      <div className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="size-3.5 mt-0.5 shrink-0" />
        <span data-testid="text-weather-fallback">{data.note}</span>
      </div>
    );
  }

  const avgMax = Math.round(data.daily.reduce((s, d) => s + d.tMax, 0) / data.daily.length);
  const avgMin = Math.round(data.daily.reduce((s, d) => s + d.tMin, 0) / data.daily.length);
  const maxPrecip = Math.max(...data.daily.map(d => d.precipProb ?? 0));
  const dominantCode = data.daily.map(d => d.weatherCode).sort((a, b) =>
    data.daily.filter(x => x.weatherCode === b).length -
    data.daily.filter(x => x.weatherCode === a).length
  )[0];
  const Icon = iconFor(dominantCode);

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground" data-testid="weather-summary">
      <Icon className="size-3.5 text-accent" />
      <span className="numerals">
        {avgMin}° – {avgMax}°F · {maxPrecip}% rain
      </span>
    </div>
  );
}

export function WeatherDayStrip({ tripId }: { tripId: number }) {
  const { data, isLoading } = useTripWeather(tripId);

  if (isLoading) {
    return (
      <div className="flex gap-2 overflow-x-auto scroll-soft pb-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-20 w-20 shrink-0 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data) return null;

  if (data.daily.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card/50 p-4 text-sm text-muted-foreground">
        <div className="flex items-start gap-2">
          <Info className="size-4 mt-0.5 shrink-0 text-accent" />
          <div data-testid="text-weather-fallback-strip">
            {data.note}
            {data.seasonal && (
              <div className="mt-1 text-xs">
                Seasonal estimate: <span className="numerals">{data.seasonal.tMin}°–{data.seasonal.tMax}°F</span>.
                {data.seasonal.tropical ? " Pack tropical." : data.seasonal.isWarmMonth ? " Pack for warm days." : " Pack layers."}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {data.note && (
        <div className="mb-2 text-xs text-muted-foreground flex items-center gap-1.5">
          <Info className="size-3.5" /> {data.note}
        </div>
      )}
      <div className="flex gap-2 overflow-x-auto scroll-soft pb-2" data-testid="weather-strip">
        {data.daily.map(d => {
          const Icon = iconFor(d.weatherCode);
          const date = new Date(d.date + "T00:00:00");
          return (
            <div
              key={d.date}
              className="shrink-0 w-24 rounded-lg border border-card-border bg-card p-3 text-center"
              data-testid={`weather-day-${d.date}`}
            >
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {date.toLocaleDateString("en-US", { weekday: "short" })}
              </div>
              <div className="text-sm font-medium">
                {date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </div>
              <Icon className="size-5 mx-auto my-1.5 text-accent" />
              <div className="text-xs numerals">
                <span className="font-medium">{Math.round(d.tMax)}°</span>
                <span className="text-muted-foreground"> / {Math.round(d.tMin)}°</span>
              </div>
              {d.precipProb > 20 && (
                <div className="text-[10px] text-muted-foreground numerals mt-0.5">
                  {Math.round(d.precipProb)}% rain
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
