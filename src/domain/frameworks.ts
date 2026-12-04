/**
 * Short, static references used in page "Learn more" sections.
 * Checked 2 December 2026. Not legal advice; official texts prevail; dates can move.
 */

export interface FrameworkRef {
  id: string;
  name: string;
  blurb: string;
  href: string;
}

export const FRAMEWORKS: Record<string, FrameworkRef> = {
  "ai-act": {
    id: "ai-act",
    name: "EU AI Act",
    blurb: "Regulation (EU) 2024/1689. Risk-based rules for AI systems (prohibited, high-risk, limited / transparency, minimal). Provider and deployer duties. Prohibitions and AI literacy since 2 February 2025 (since July 2026 the literacy duty reads: take measures to support the AI literacy of staff), general-purpose AI rules since 2 August 2025, transparency duties (Article 50) and enforcement since 2 August 2026; generative AI already on the market before that date had four more months to add machine-readable marking. High-risk duties apply from 2 December 2027 (Annex III uses) and 2 August 2028 (AI in regulated products), as amended by Regulation (EU) 2026/1744. See the primer on AI data rules.",
    href: "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai",
  },
  gdpr: {
    id: "gdpr",
    name: "GDPR",
    blurb: "Regulation (EU) 2016/679. Rules for personal data, including purpose, minimisation, security and a record of processing activities (Article 30) for most organisations.",
    href: "https://commission.europa.eu/law/law-topic/data-protection_en",
  },
  "iso-25012": {
    id: "iso-25012",
    name: "ISO/IEC 25012",
    blurb: "A data-quality model with 15 characteristics (2008, confirmed 2025), including accuracy, completeness, consistency and currentness. This app also uses common complements such as uniqueness and validity; they are not all named in 25012.",
    href: "https://www.iso.org/standard/35736.html",
  },
  "iso-8000": {
    id: "iso-8000",
    name: "ISO 8000",
    blurb: "A series on data quality (overview: ISO 8000-1:2022). It sets principles for well-specified, portable data, including master data, rather than a single score.",
    href: "https://www.iso.org/standard/81745.html",
  },
  "iso-8000-8": {
    id: "iso-8000-8",
    name: "ISO 8000-8",
    blurb: "Information and data quality: concepts and measuring (2015, confirmed 2022). It separates syntactic, semantic and pragmatic quality and sets the prerequisites for measuring each, including stating the scale used. It does not set thresholds for you.",
    href: "https://www.iso.org/standard/60805.html",
  },
  "iso-8000-61": {
    id: "iso-8000-61",
    name: "ISO 8000-61",
    blurb: "Data quality management: process reference model (2016, confirmed 2022). It describes the processes needed to plan, control, assure and improve data quality, and can be used to assess how mature they are.",
    href: "https://www.iso.org/standard/63086.html",
  },
  "iso-42001": {
    id: "iso-42001",
    name: "ISO/IEC 42001",
    blurb: "A 2023 management-system standard for organisations that provide or use AI: roles, risk, impact and continual improvement. This app helps you record decisions; it is not a certification audit.",
    href: "https://www.iso.org/standard/81230.html",
  },
  "iso-38505": {
    id: "iso-38505",
    name: "ISO/IEC 38505-1",
    blurb: "Guidance for governing bodies on the use of data (2026 edition), applying the evaluate–direct–monitor model of ISO/IEC 38500. It is principles, not an operations manual.",
    href: "https://www.iso.org/standard/87195.html",
  },
  nis2: {
    id: "nis2",
    name: "NIS2",
    blurb: "Directive (EU) 2022/2555 on cybersecurity of network and information systems. Rules apply from 18 October 2024 through national law. Organisations in listed sectors that are medium-sized or larger under Recommendation 2003/361/EC (Article 2(1); in short, not a small enterprise: 50 or more staff, or, with fewer staff, both annual turnover and balance sheet above EUR 10 million; partner and linked companies count too) are essential or important entities. Some are in scope whatever their size (Article 2(2)), for example trust service providers, top-level domain registries and DNS service providers, public electronic communications providers, the sole provider of an essential service in a country, and public administration entities; Annex II covers manufacturers of certain products (for example machinery, electrical equipment, motor vehicles, electronics, medical devices) and the distribution of chemicals and food, usually as important entities. Article 21 sets risk-management measures; under Article 23 significant incidents need an early warning within 24 hours, a notification within 72 hours and a final report within one month. Check your national transposition.",
    href: "https://digital-strategy.ec.europa.eu/en/policies/nis2-directive",
  },
};

export const DISCLAIMER = "Short plain-language orientation only — not legal advice, not a complete statement of the law, and not a claim of certification. Official texts prevail. EU rules and dates can change.";

export function refsFor(ids: string[]): FrameworkRef[] {
  return ids.map((id) => FRAMEWORKS[id]).filter((x): x is FrameworkRef => Boolean(x));
}
