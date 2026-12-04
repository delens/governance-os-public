import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/** A small search box for a long table or list. */
export function FilterBox({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-72 print:hidden"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-9 w-full pl-8 text-sm" aria-label={label} /></div>
  );
}
