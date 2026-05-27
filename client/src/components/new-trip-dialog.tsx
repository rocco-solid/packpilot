import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { COVER_COLORS } from "@/lib/utils-app";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

interface Props {
  trigger?: React.ReactNode;
}

export function NewTripDialog({ trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [travelers, setTravelers] = useState("Dad, Leo");
  const [coverColor, setColor] = useState<string>("teal");
  const [notes, setNotes] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const body = {
        name, destination, startDate, endDate,
        status: "planning",
        travelers: travelers.split(",").map(s => s.trim()).filter(Boolean),
        coverColor, notes: notes || undefined,
      };
      const res = await apiRequest("POST", "/api/trips", body);
      return res.json();
    },
    onSuccess: (trip) => {
      queryClient.invalidateQueries({ queryKey: ["/api/trips"] });
      setOpen(false);
      // reset
      setName(""); setDestination(""); setStart(""); setEnd(""); setNotes("");
      toast({ title: "Trip created", description: `${trip.name} is on the docket.` });
      setLocation(`/trips/${trip.id}`);
    },
    onError: (e: any) => toast({ title: "Couldn't create trip", description: String(e.message), variant: "destructive" }),
  });

  const valid = name && destination && startDate && endDate && endDate >= startDate;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button data-testid="button-new-trip">
            <Plus className="size-4 mr-1.5" /> New Trip
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New trip</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="t-name">Trip name</Label>
            <Input id="t-name" data-testid="input-trip-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Maui Family Week" />
          </div>
          <div>
            <Label htmlFor="t-dest">Destination</Label>
            <Input id="t-dest" data-testid="input-trip-destination" value={destination} onChange={e => setDestination(e.target.value)} placeholder="City, region or country" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="t-start">Start</Label>
              <Input id="t-start" data-testid="input-trip-start" type="date" value={startDate} onChange={e => setStart(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-end">End</Label>
              <Input id="t-end" data-testid="input-trip-end" type="date" value={endDate} onChange={e => setEnd(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="t-trav">Travelers (comma-separated)</Label>
            <Input id="t-trav" data-testid="input-trip-travelers" value={travelers} onChange={e => setTravelers(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Color</Label>
              <Select value={coverColor} onValueChange={setColor}>
                <SelectTrigger data-testid="select-trip-color"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COVER_COLORS.map(c => (
                    <SelectItem key={c} value={c} data-testid={`option-color-${c}`}>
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
            <Label htmlFor="t-notes">Notes</Label>
            <Textarea id="t-notes" data-testid="input-trip-notes" rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Anything to remember" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} data-testid="button-cancel-trip">Cancel</Button>
          <Button onClick={() => create.mutate()} disabled={!valid || create.isPending} data-testid="button-save-trip">
            {create.isPending ? "Creating…" : "Create trip"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
