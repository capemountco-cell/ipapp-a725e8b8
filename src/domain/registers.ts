/**
 * The registers prop can cite, and where a person can go to check a record.
 *
 * Kept in the domain rather than in an adapter: a record names its register, and
 * any screen showing that record needs the label and link regardless of which
 * adapter retrieved it.
 */
import type { Register, RegisterId } from "./types";

export const REGISTERS: Register[] = [
  {
    id: "uspto-tsdr",
    label: "USPTO Trademark Register",
    authority: "United States Patent and Trademark Office",
    searchUrl: "https://tsdr.uspto.gov/",
  },
  {
    id: "uspto-patent-center",
    label: "USPTO Open Data Portal",
    authority: "United States Patent and Trademark Office",
    searchUrl: "https://patentcenter.uspto.gov/",
  },
  {
    id: "uspto-assignments",
    label: "USPTO Assignment Search",
    authority: "United States Patent and Trademark Office",
    searchUrl: "https://assignment.uspto.gov/",
  },
  {
    id: "wipo-brand-db",
    label: "WIPO Global Brand Database",
    authority: "World Intellectual Property Organization",
    searchUrl: "https://branddb.wipo.int/",
  },
  {
    id: "euipo-esearch",
    label: "EUIPO eSearch",
    authority: "European Union Intellectual Property Office",
    searchUrl: "https://euipo.europa.eu/eSearch/",
  },
  {
    id: "ipo-uk",
    label: "UK IPO",
    authority: "UK Intellectual Property Office",
    searchUrl: "https://www.gov.uk/search-for-trademark",
  },
];

/**
 * Where a person checks ONE mark, by its application serial number.
 *
 * Here rather than inline because there were already two spellings of this URL
 * in the codebase — `caseType=SERIAL_NO` on every source record `markbase.ts`
 * builds, and `caseSearchType=US_APPLICATION&caseType=DEFAULT` in the design
 * panel. Both resolve, which is exactly why a third would have gone unnoticed.
 * The record spelling wins: it is the one already attached to retrieved rows.
 *
 * Returns nothing without a serial. TSDR takes a serial and no other handle —
 * a registration number will not open a record here (§ The universal input) —
 * so a row prop holds no serial for gets no link rather than a guessed one.
 */
export function trademarkRecordUrl(serialNumber: string | undefined): string | undefined {
  const serial = serialNumber?.replace(/\D/g, "");
  return serial
    ? `https://tsdr.uspto.gov/#caseNumber=${serial}&caseType=SERIAL_NO&searchType=statusSearch`
    : undefined;
}

export const getRegister = (id: RegisterId): Register | undefined =>
  REGISTERS.find((r) => r.id === id);
