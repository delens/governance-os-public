import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const OFFICIAL_ACT = "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai";
const OFFICIAL_TIMELINE = "https://ai-act-service-desk.ec.europa.eu/en/ai-act/eu-ai-act-implementation-timeline";
const GDPR = "https://commission.europa.eu/law/law-topic/data-protection_en";
const EURLEX_ACT = "https://eur-lex.europa.eu/eli/reg/2024/1689/oj/eng";
const EURLEX_OMNIBUS = "https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng";

/** Short, static primer. Dates and article wording checked on EUR-Lex (Regulation (EU) 2024/1689 and 2026/1744), 4 Dec 2026. */
export function AiActPrimer() {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-lg border bg-card p-4" aria-labelledby="ai-source-heading">
      <h2 id="ai-source-heading" className="text-sm font-semibold">What is an AI source?</h2>
      <p className={cn("mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground", !open && "line-clamp-2 sm:line-clamp-none")} data-testid="ai-primer-lead">
        An AI source is any store of company data that people might paste into, connect to, or train an AI tool on — a mailbox, a customer file, a warehouse system, a contract library. These rules say, source by source, whether that is allowed, who owns the decision, and under what conditions.
      </p>
      <p className={cn("mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground", !open && "hidden sm:block")} data-testid="ai-primer-gdpr">
        If the data is about people, the{" "}
        <a href={GDPR} className="font-medium text-foreground underline-offset-2 hover:underline" target="_blank" rel="noreferrer">
          EU GDPR
        </a>{" "}
        also applies. This page records your decisions. It does not enforce them in any tool, and it is not legal advice.
      </p>
      <Button type="button" variant="link" size="sm" className="mt-1 h-auto gap-1 px-0 text-xs" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? "Hide" : "Learn more"}: EU AI Act in brief
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </Button>
      {open && (
        <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            The EU AI Act (Regulation (EU) 2024/1689) sets rules for AI systems by risk. Official overview:{" "}
            <a href={OFFICIAL_ACT} className="font-medium text-foreground underline-offset-2 hover:underline" target="_blank" rel="noreferrer">European Commission</a>.
            Dates:{" "}
            <a href={OFFICIAL_TIMELINE} className="font-medium text-foreground underline-offset-2 hover:underline" target="_blank" rel="noreferrer">AI Act Service Desk timeline</a>.
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><span className="font-medium text-foreground">Prohibited</span> — some practices are banned, such as social scoring and certain biometric uses.</li>
            <li><span className="font-medium text-foreground">High-risk</span> — uses that can seriously affect health, safety or fundamental rights (for example some uses in employment, education or critical infrastructure). They need a named owner, good data, logging, human oversight and documentation.</li>
            <li><span className="font-medium text-foreground">Limited / transparency</span> — people should know they are dealing with AI, or that content was AI-generated.</li>
            <li><span className="font-medium text-foreground">Minimal</span> — everyday tools with little risk. Most workplace uses sit here, but you still decide what data may be used.</li>
          </ul>
          <p>
            <span className="font-medium text-foreground">Roles.</span> A <span className="text-foreground">provider</span> places an AI system or general-purpose model on the market, or puts it into service under their name. A <span className="text-foreground">deployer</span> uses an AI system under their authority — typical when a company uses a purchased or internal tool. Some organisations are both.
          </p>
          <p>
            <span className="font-medium text-foreground">High-risk data governance.</span> For high-risk systems, training, validation and test data should be relevant, representative and as clean as reasonably possible, with a record of how the data was collected and prepared, and a check for bias. That is why a high-risk rule here needs a named owner and logging.
          </p>
          <p>
            <span className="font-medium text-foreground">AI literacy (Article 4).</span> Providers and deployers must take measures to support the AI literacy of their staff and of others who use AI systems on their behalf, matched to their knowledge and to how the system is used. Since the July 2026 amendment the text says plainly that no specific level has to be guaranteed for each person. The duty has applied since 2 February 2025.
          </p>
          <p>
            <span className="font-medium text-foreground">Transparency (Article 50, from 2 August 2026).</span> Tell people when they are talking to an AI system unless it is obvious (a provider duty). Providers of generative AI must mark outputs in a machine-readable way; systems already on the market before 2 August 2026 had four more months. As a deployer, you disclose deep fakes, and AI-generated text published to inform the public on matters of public interest, and you tell people exposed to emotion recognition or biometric categorisation.
          </p>
          <p>
            <span className="font-medium text-foreground">Using a high-risk system (Article 26, from 2 December 2027 for Annex III uses).</span> Use it as the instructions say; give human oversight to people with the competence, training and authority to do it; where you control the input data, make sure it is relevant and sufficiently representative; monitor it; keep the logs under your control for at least six months; and tell workers and their representatives before using it at work. Public bodies, private entities providing public services and the deployers listed in Annex III, point 5(b) and (c), also carry out a fundamental rights impact assessment (Article 27) and may cross-refer to their GDPR data protection impact assessment.
          </p>
          <p>
            <span className="font-medium text-foreground">External AI tools and personal data.</span> When a vendor&apos;s AI tool processes personal data on your behalf, the vendor is your processor: GDPR Article 28 requires a contract (a data processing agreement) that covers documented instructions, confidentiality, security, sub-processors and deletion or return of the data at the end.
          </p>
          <p>
            <span className="font-medium text-foreground">Timeline</span> (as published by the Commission and the AI Act Service Desk, checked December 2026). The Act entered into force on 1 August 2024. Prohibitions and AI literacy have applied since 2 February 2025. Rules for general-purpose AI models have applied since 2 August 2025. From 2 August 2026 the Act applies more generally: transparency rules start, and enforcement is available for the rules that are already in force. Most high-risk obligations were deferred by Regulation (EU) 2026/1744 (the “Digital Omnibus on AI”, in force since 27 July 2026): 2 December 2027 for stand-alone high-risk systems (Annex III) and 2 August 2028 for high-risk AI built into regulated products (Annex I). Always check the official text.
          </p>
          <p className="text-xs">Official texts on EUR-Lex: <a href={EURLEX_ACT} className="font-medium text-foreground underline-offset-2 hover:underline" target="_blank" rel="noreferrer">AI Act</a>, <a href={EURLEX_OMNIBUS} className="font-medium text-foreground underline-offset-2 hover:underline" target="_blank" rel="noreferrer">Digital Omnibus on AI</a>.</p>
          <p className="text-xs">This is a short plain-language summary for orientation, not legal advice and not a complete statement of the law.</p>
        </div>
      )}
    </section>
  );
}
