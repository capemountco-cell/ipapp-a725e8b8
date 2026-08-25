/**
 * EUIPO trade mark search payloads.
 *
 * THESE ARE NOT CAPTURED OFF THE LIVE API, AND THAT IS SAID OUT LOUD BECAUSE
 * EVERY OTHER FIXTURE IN THIS DIRECTORY IS. § Test fixtures says responses here
 * are captured from the live APIs, and the reason is that invariants asserted
 * over hand-written data only prove the data was written to satisfy them.
 *
 * These rows come from the SPECIFICATION EUIPO publishes — the `example` nodes
 * of `trademark-search 1.1.0` — so they are the vendor's own statement of what
 * a response looks like rather than prop's guess at one. That is a real step
 * below a live capture and a long way above invention: the shapes, the field
 * names, the ISO dates and the integer Nice classes are all EUIPO's.
 *
 * ONE OF THEM IS THE REASON THIS FILE IS WORTH READING. EUIPO's own example
 * carries `applicants: [{office, identifier}]` with NO name — the anonymisation
 * the client-credentials flow performs, published by the vendor in their own
 * sample. `unattributed` exists because of that row.
 *
 * REPLACE THESE WITH A LIVE CAPTURE once a credential can reach the API, and
 * delete this notice with them. Until then anything asserted here proves the
 * mapper handles the documented shape, never that the shape is what arrives.
 */
import type { EuipoSearchResponse } from "../euipo";

/**
 * EUIPO's published search-result example, verbatim.
 *
 * Note what it does NOT contain: an applicant name, a registration number
 * (an EUTM keeps one number for life), or goods and services (the search
 * projection omits them; the per-record endpoint carries them).
 */
export const euipoSearchExample: EuipoSearchResponse = {
  trademarks: [
    {
      applicationNumber: "000984401",
      markKind: "INDIVIDUAL",
      markFeature: "WORD",
      markBasis: "EU_TRADEMARK",
      wordMarkSpecification: { verbalElement: "White wine" },
      niceClasses: [33],
      applicants: [{ office: "EM", identifier: "1516" }],
      applicationDate: "1997-02-10",
      registrationDate: "1998-10-28",
      expiryDate: "2027-02-10",
      publications: [
        { bulletinNumber: "1998/054", publicationSection: "A.1", publicationDate: "1998-07-20" },
        { bulletinNumber: "1999/012", publicationSection: "B.1", publicationDate: "1999-03-29" },
      ],
      status: "REGISTERED",
    },
  ],
  size: 10,
  totalElements: 1,
  totalPages: 1,
  page: 0,
};

/**
 * The shapes the mapper has to survive, assembled from the published schema.
 *
 * Every row here is legal against `trademark-search 1.1.0` and awkward on
 * purpose — a figurative mark with no words, a Madrid designation, a status
 * outside the mapped set, an applicant who IS named, and a mark carrying
 * punctuation that RSQL would otherwise read as an operator.
 */
export const euipoAwkwardRows: EuipoSearchResponse = {
  trademarks: [
    {
      // Named applicant — what an identified flow returns, and what the
      // anonymous one withholds. Both paths have to map.
      applicationNumber: "018692868",
      markKind: "INDIVIDUAL",
      markFeature: "WORD",
      markBasis: "EU_TRADEMARK",
      wordMarkSpecification: { verbalElement: "SPOTS" },
      niceClasses: [9, 35, 42],
      applicants: [{ office: "EM", identifier: "1516", name: "Example Holdings B.V." }],
      applicationDate: "2022-04-01",
      status: "REGISTERED",
    },
    {
      // Madrid designating the EU. A right prop must count as EU, not as
      // something international sitting outside every jurisdiction.
      applicationNumber: "W01234567",
      markKind: "INDIVIDUAL",
      markFeature: "WORD",
      markBasis: "INTERNATIONAL_TRADEMARK",
      wordMarkSpecification: { verbalElement: "SPOTS AND STRIPES" },
      niceClasses: [25],
      applicants: [{ office: "EM", identifier: "9001" }],
      designationDate: "2019-11-02",
      status: "REGISTERED",
    },
    {
      // Figurative: no verbal element at all. Dropped and counted, never
      // titled with something prop made up.
      applicationNumber: "018000001",
      markKind: "INDIVIDUAL",
      markFeature: "FIGURATIVE",
      markBasis: "EU_TRADEMARK",
      niceClasses: [25],
      applicants: [{ office: "EM", identifier: "4242" }],
      applicationDate: "2021-06-15",
      status: "REGISTERED",
    },
    {
      // A live registration with a cancellation filed against it. Still a
      // right until the action succeeds.
      applicationNumber: "018000002",
      markFeature: "WORD",
      markBasis: "EU_TRADEMARK",
      wordMarkSpecification: { verbalElement: "SPOTS" },
      niceClasses: [33],
      applicationDate: "2015-01-09",
      registrationDate: "2015-09-30",
      status: "CANCELLATION_PENDING",
    },
    {
      // A value outside the published enum. Vocabularies grow; this must not
      // become "dead".
      applicationNumber: "018000003",
      markFeature: "WORD",
      markBasis: "EU_TRADEMARK",
      wordMarkSpecification: { verbalElement: "SPOTSWORTH" },
      niceClasses: [12],
      applicationDate: "2024-02-02",
      status: "SOME_FUTURE_STATE",
    },
    {
      // No date at all, and a mark whose text carries RSQL's own operators.
      applicationNumber: "018000004",
      markFeature: "WORD",
      markBasis: "EU_TRADEMARK",
      wordMarkSpecification: { verbalElement: "HEY, YOU; SPOTS" },
      applicants: [{ office: "EM", identifier: "77" }],
      status: "OPPOSITION_PENDING",
    },
  ],
  size: 10,
  // Deliberately larger than the rows returned: a page of six out of a real
  // ninety-four is exactly the case `truncated` exists to state.
  totalElements: 94,
  totalPages: 10,
  page: 0,
};
