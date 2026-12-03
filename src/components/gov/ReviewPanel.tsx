import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { approveItem, REVIEW_NOTE_MAX, REVIEW_NOTE_MIN, reviewerOptions, sendBackItem, type StatusResult } from "@/domain/engine/delivery";
import { getRole } from "@/domain/engine/helpers";
import { useGov, useModel } from "@/store/model";

/** Approve or send back one item that is waiting for review. A reviewer is a named person other than the item's owner. */
export function ReviewBox({ id, name }: { id: string; name: string }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const options = reviewerOptions(m, id);
  const [reviewer, setReviewer] = useState<string>("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState<"approve" | "send" | null>(null);
  if (!options.length) {
    return (
      <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5 text-xs leading-relaxed" data-testid={`review-${id}`}>
        Waiting for review. Name a second person in <Link to="/design" className="font-medium underline underline-offset-2">Operating model</Link> so someone other than the owner can approve it.
      </div>
    );
  }
  const noteTooShort = note.trim().length < REVIEW_NOTE_MIN;
  const run = (kind: "approve" | "send") => {
    setTried(kind);
    if (!reviewer) return;
    if (kind === "send" && noteTooShort) return;
    let res: StatusResult = { ok: true };
    edit((x) => { res = kind === "approve" ? approveItem(x, id, reviewer, note) : sendBackItem(x, id, reviewer, note); });
    if (!res.ok) { toast.warning(kind === "approve" ? "Can't approve yet" : "Can't send back yet", { description: res.reason }); return; }
    toast.success(kind === "approve" ? `Approved: ${name}` : `Sent back: ${name}`);
  };
  return (
    <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-2.5 print:hidden" data-testid={`review-${id}`}>
      <p className="text-xs font-medium">Waiting for review: a second person checks the evidence, then approves it or sends it back.</p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <Select value={reviewer} onValueChange={setReviewer}>
          <SelectTrigger className="h-8 text-xs" aria-label={`Reviewer for ${name}`}><SelectValue placeholder="Who reviews it?" /></SelectTrigger>
          <SelectContent>{options.map((r) => <SelectItem key={r.id} value={r.id}>{r.holder} · {r.name}</SelectItem>)}</SelectContent>
        </Select>
        <Input value={note} maxLength={REVIEW_NOTE_MAX} onChange={(e) => setNote(e.target.value)} className="h-8 text-xs" placeholder="Note (needed to send back)" aria-label={`Review note for ${name}`} />
      </div>
      {tried && !reviewer && <p className="text-xs text-destructive">Choose who reviews it.</p>}
      {tried === "send" && reviewer && noteTooShort && <p className="text-xs text-destructive">Say in a few words what is missing.</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="h-7 text-xs" onClick={() => run("approve")}>Approve</Button>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => run("send")}>Send back</Button>
      </div>
    </div>
  );
}

/** Short line saying who approved an item, or why it was sent back. */
export function ReviewNote({ id }: { id: string }) {
  const m = useModel();
  const r = (m.delivery ?? {})[id]?.review;
  if (!r || r.state === "awaiting") return null;
  const who = getRole(m, r.reviewerRoleId)?.holder ?? getRole(m, r.reviewerRoleId)?.name ?? "A reviewer";
  if (r.state === "sent_back") {
    return <p className="mt-1.5 text-xs text-destructive" role="status">Sent back by {who}{r.at ? ` on ${r.at}` : ""}: “{r.note}”. Fix it, then mark it done again.</p>;
  }
  return <p className="mt-1.5 text-xs text-muted-foreground">Approved by {who}{r.at ? ` on ${r.at}` : ""}{r.note ? `: “${r.note}”` : ""}</p>;
}
