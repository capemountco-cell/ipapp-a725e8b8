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

export const getRegister = (id: RegisterId): Register | undefined =>
  REGISTERS.find((r) => r.id === id);
