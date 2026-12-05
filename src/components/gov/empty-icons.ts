import { AlertCircle, BookOpen, Building2, Database, FileText, Gauge, Inbox, ListChecks, type LucideIcon, Scale, Search, Server, ShieldCheck, Sparkles, Users, Workflow } from "lucide-react";

const EMPTY_ICONS: [RegExp, LucideIcon][] = [
  [/matches|nothing changed/i, Search],
  [/role/i, Users],
  [/glossary|term/i, BookOpen],
  [/data element|batch|lot or material|master data|code list/i, Database],
  [/system/i, Server],
  [/flow|workflow|lineage/i, Workflow],
  [/control|measure|decision right/i, ShieldCheck],
  [/rule/i, ListChecks],
  [/issue/i, AlertCircle],
  [/document|report|processing|retention/i, FileText],
  [/ai |dataset|model breaks/i, Sparkles],
  [/bod(y|ies)/i, Building2],
  [/ethics/i, Scale],
  [/dashboard/i, Gauge],
];
export function emptyIcon(title: string): LucideIcon {
  return EMPTY_ICONS.find(([re]) => re.test(title))?.[1] ?? Inbox;
}
