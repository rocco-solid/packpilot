import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMutation } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import {
  importMigration,
  parseMigrationFile,
  previewMigration,
  type MigrationFile,
  type MigrationPreview,
} from "@/lib/firebaseClientStore";
import { useToast } from "@/hooks/use-toast";

interface Props {
  trigger?: React.ReactNode;
}

export function ImportMigrationDialog({ trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<MigrationFile | null>(null);
  const [preview, setPreview] = useState<MigrationPreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  function reset() {
    setFile(null);
    setPreview(null);
    setParseError(null);
    setFileName("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleFile(f: File) {
    setFileName(f.name);
    const reader = new FileReader();
    reader.onerror = () => {
      setParseError("Couldn't read the file.");
      setFile(null);
      setPreview(null);
    };
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result));
        const parsed = parseMigrationFile(json);
        setFile(parsed);
        setPreview(previewMigration(parsed));
        setParseError(null);
      } catch (e: any) {
        setFile(null);
        setPreview(null);
        setParseError(e?.message ?? "Couldn't parse file.");
      }
    };
    reader.readAsText(f);
  }

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("No file selected.");
      return importMigration(file);
    },
    onSuccess: (result) => {
      // Invalidate the top-level trips list and every per-trip
      // subcollection we just populated, so the trip detail page
      // refetches bags/items/outfits next time it opens.
      queryClient.invalidateQueries({ queryKey: ["/api/trips"] });
      for (const newId of Object.values(result.tripIdMap)) {
        queryClient.invalidateQueries({ queryKey: ["/api/trips", Number(newId)] });
        queryClient.invalidateQueries({ queryKey: ["/api/trips", Number(newId), "bags"] });
        queryClient.invalidateQueries({ queryKey: ["/api/trips", Number(newId), "items"] });
        queryClient.invalidateQueries({ queryKey: ["/api/trips", Number(newId), "outfits"] });
      }

      const v = result.verified;
      const e = result.expected;
      const fmt = (label: string, got: number, want: number) =>
        `${got} ${label}${got === 1 ? "" : "s"}${got === want ? "" : ` (expected ${want})`}`;
      const mismatch =
        v.trips !== e.trips || v.bags !== e.bags || v.items !== e.items || v.outfits !== e.outfits;

      toast({
        title: mismatch ? "Import finished with warnings" : "Import complete",
        description:
          `Verified ${fmt("trip", v.trips, e.trips)}, ${fmt("bag", v.bags, e.bags)}, ${fmt("item", v.items, e.items)}, ${fmt("outfit", v.outfits, e.outfits)}.` +
          (mismatch ? " Check the browser console for details." : ""),
        variant: mismatch ? "destructive" : undefined,
      });
      if (mismatch) {
        console.warn("[import] verification mismatch", { expected: e, written: result.written, verified: v });
      }
      reset();
      setOpen(false);
    },
    onError: (e: any) => {
      toast({
        title: "Import failed",
        description: String(e?.message ?? e),
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" data-testid="button-open-import">
            <Upload className="size-4 mr-1.5" /> Import JSON
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import migration file</DialogTitle>
          <DialogDescription>
            Add trips, bags, items, and outfits from a PackPilot migration JSON
            export. Existing data is kept — new IDs are assigned to imported rows.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="migration-file">Migration JSON file</Label>
            <Input
              id="migration-file"
              ref={inputRef}
              type="file"
              accept="application/json,.json"
              data-testid="input-migration-file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
            {fileName && (
              <p className="mt-1 text-xs text-muted-foreground" data-testid="text-migration-filename">{fileName}</p>
            )}
          </div>

          {parseError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-sm px-3 py-2" data-testid="text-migration-error">
              {parseError}
            </div>
          )}

          {preview && (
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm" data-testid="text-migration-preview">
              <div className="font-medium mb-1">Ready to import</div>
              <ul className="text-muted-foreground numerals space-y-0.5">
                <li>{preview.trips} trip{preview.trips === 1 ? "" : "s"}</li>
                <li>{preview.bags} bag{preview.bags === 1 ? "" : "s"}</li>
                <li>{preview.items} item{preview.items === 1 ? "" : "s"}</li>
                <li>{preview.outfits} outfit{preview.outfits === 1 ? "" : "s"}</li>
              </ul>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => { reset(); setOpen(false); }} data-testid="button-cancel-import">
            Cancel
          </Button>
          <Button
            onClick={() => importMutation.mutate()}
            disabled={!file || importMutation.isPending}
            data-testid="button-confirm-import"
          >
            {importMutation.isPending ? "Importing…" : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
