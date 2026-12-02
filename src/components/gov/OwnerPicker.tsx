import { useMemo, useState, type MouseEvent } from "react";
import { Check, Plus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { ModelState } from "@/domain/types";
import { addRoleTo, assignPerson, markRoleVacant, PERSON_NAME_MAX, ROLE_GROUPS, ROLE_NAME_MAX, roleGroupId } from "@/domain/starter-roles";
import { getRole, roleTriggerLabel } from "@/domain/engine/helpers";
import { useGov } from "@/store/model";
import { defaultRoleIds } from "@/domain/engine/helpers";

type Mode = "list" | "add" | "assign";

/**
 * Grouped owner/role picker used everywhere an owner is chosen.
 * Shows the role and the assigned person, and lets you add a role or name a person without leaving the field.
 */
export function OwnerPicker({
  m, value, onChange, allowNone, className, label,
}: {
  m: ModelState;
  value?: string | null | undefined;
  onChange: (v: string | undefined) => void;
  allowNone?: boolean | undefined;
  className?: string | undefined;
  label?: string | undefined;
}) {
  const edit = useGov((s) => s.edit);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<Mode>("list");
  const [newName, setNewName] = useState("");
  const [newBody, setNewBody] = useState(m.bodies[0]?.id ?? "");
  const [newPerson, setNewPerson] = useState("");
  const [person, setPerson] = useState("");
  const [assignId, setAssignId] = useState<string | null>(null);
  const selected = getRole(m, value);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (r: typeof m.roles[number]) => !q || r.name.toLowerCase().includes(q) || (r.holder ?? "").toLowerCase().includes(q);
    return ROLE_GROUPS.map((g) => ({ ...g, roles: m.roles.filter((r) => roleGroupId(r, m) === g.id && match(r)) })).filter((g) => g.roles.length);
  }, [m, query]);

  const reset = () => { setMode("list"); setQuery(""); setNewName(""); setNewPerson(""); setPerson(""); setAssignId(null); };

  const choose = (id: string | undefined) => {
    onChange(id);
    setOpen(false);
    reset();
  };

  const startAssign = (id: string, e?: MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    const r = getRole(m, id);
    setAssignId(id);
    setPerson(r?.holder ?? "");
    setMode("assign");
  };

  const savePerson = () => {
    if (!assignId) return;
    const name = person.trim();
    if (!name) return;
    edit((x) => { assignPerson(x, assignId, name); });
    onChange(assignId);
    setOpen(false);
    reset();
  };

  const saveRole = () => {
    let createdId: string | undefined;
    edit((x) => {
      const d = defaultRoleIds(x);
      const input: Parameters<typeof addRoleTo>[1] = { name: newName };
      if (newBody) input.bodyId = newBody;
      if (newPerson.trim()) input.holder = newPerson;
      if (d.escalation || d.owner) input.backupRoleId = d.escalation || d.owner;
      const role = addRoleTo(x, input);
      createdId = role?.id;
    });
    if (createdId) choose(createdId);
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label ?? "Owner"}
          className={cn(
            "flex h-8 w-full items-center justify-between rounded-md border border-input bg-background px-2.5 text-left text-xs shadow-sm hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <span className="min-w-0 truncate">{selected ? roleTriggerLabel(selected) : allowNone ? "— none —" : "Choose a role"}</span>
          <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">▾</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-2" align="start">
        {mode === "list" && (
          <div className="space-y-2">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search roles or people" className="h-8 text-xs" />
            <div className="max-h-64 overflow-y-auto">
              {allowNone && (
                <button type="button" onClick={() => choose(undefined)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-muted">
                  <span className="w-4">{!value ? <Check className="h-3.5 w-3.5" /> : null}</span>
                  — none —
                </button>
              )}
              {groups.map((g) => (
                <div key={g.id} className="mt-1">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</div>
                  {g.roles.map((r) => {
                    const on = r.id === value;
                    return (
                      <div key={r.id} className={cn("flex items-center gap-1 rounded px-1", on && "bg-muted")}>
                        <button type="button" onClick={() => choose(r.id)} className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-left text-xs">
                          <span className="w-4 shrink-0">{on ? <Check className="h-3.5 w-3.5" /> : null}</span>
                          <span className="min-w-0 truncate">
                            <span className="font-medium">{r.name}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {r.holder ? r.holder : r.template ? "Assign a person" : "Vacant"}
                            </span>
                          </span>
                        </button>
                        <button type="button" className="shrink-0 rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground" aria-label={`Assign a person to ${r.name}`} onClick={(e) => startAssign(r.id, e)}>
                          <UserPlus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
              {groups.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">No roles match.</p>}
            </div>
            <div className="flex gap-1 border-t pt-2">
              <Button type="button" variant="ghost" size="sm" className="h-7 flex-1 text-xs" onClick={() => setMode("add")}><Plus className="h-3.5 w-3.5" />Add a role</Button>
              {value && <Button type="button" variant="ghost" size="sm" className="h-7 flex-1 text-xs" onClick={() => startAssign(value)}><UserPlus className="h-3.5 w-3.5" />Assign a person</Button>}
            </div>
          </div>
        )}
        {mode === "add" && (
          <div className="space-y-2">
            <p className="text-xs font-medium">Add a role</p>
            <div className="space-y-1"><Label className="text-[11px]">Role name</Label><Input value={newName} maxLength={ROLE_NAME_MAX} onChange={(e) => setNewName(e.target.value)} className="h-8 text-xs" placeholder="For example, Data Owner — Marketing" /></div>
            <div className="space-y-1">
              <Label className="text-[11px]">Sits in</Label>
              <Select value={newBody || "__none"} onValueChange={(v) => setNewBody(v === "__none" ? "" : v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Choose a body" /></SelectTrigger>
                <SelectContent>{m.bodies.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-[11px]">Person (optional)</Label><Input value={newPerson} maxLength={PERSON_NAME_MAX} onChange={(e) => setNewPerson(e.target.value)} className="h-8 text-xs" placeholder="Leave blank to assign later" /></div>
            <div className="flex justify-end gap-1 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMode("list")}>Back</Button>
              <Button type="button" size="sm" disabled={!newName.trim()} onClick={saveRole}>Add role</Button>
            </div>
          </div>
        )}
        {mode === "assign" && (
          <div className="space-y-2">
            <p className="text-xs font-medium">Assign a person{assignId ? ` · ${getRole(m, assignId)?.name ?? ""}` : ""}</p>
            <Input value={person} maxLength={PERSON_NAME_MAX} onChange={(e) => setPerson(e.target.value)} className="h-8 text-xs" placeholder="Full name" onKeyDown={(e) => { if (e.key === "Enter") savePerson(); }} />
            <div className="flex justify-between gap-1 pt-1">
              <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={!assignId} onClick={() => { if (!assignId) return; edit((x) => { markRoleVacant(x, assignId); }); if (value === assignId) onChange(assignId); setOpen(false); reset(); }}>Mark vacant</Button>
              <span className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => setMode("list")}>Back</Button>
                <Button type="button" size="sm" disabled={!person.trim()} onClick={savePerson}>Save</Button>
              </span>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
