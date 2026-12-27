// Printable ID cards on the old-ERP pattern: CR80 portrait card (54 × 86 mm), front + back,
// logo header, photo, key fields, website strip; back carries terms and school contacts.
import type { ReactNode } from "react";
import { SCHOOL } from "@/lib/print-pad";

const Side = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div
    className={`print-card relative flex h-[86mm] w-[54mm] shrink-0 flex-col overflow-hidden rounded-[3mm] border bg-card text-card-foreground ${className}`}
  >
    {children}
  </div>
);

function Back({ terms, validity }: { terms: [string, string][]; validity?: string | undefined }) {
  return (
    <Side>
      <div className="grid place-items-center bg-muted/60 py-3">
        <img src={SCHOOL.logo} alt="" className="h-9 w-auto object-contain" />
      </div>
      <div className="flex-1 px-3 py-2">
        <p className="mb-1 text-center text-[8px] font-bold tracking-wider text-primary uppercase">
          Terms &amp; Conditions
        </p>
        <ul className="space-y-1 text-[6.5px] leading-snug">
          {terms.map(([k, v]) => (
            <li key={k}>
              <b>{k}:</b> {v}
            </li>
          ))}
        </ul>
        {validity && (
          <p className="mt-2 text-center text-[7px]">
            Valid till <b>{validity}</b>
          </p>
        )}
      </div>
      <div className="space-y-0.5 bg-primary px-3 py-2 text-[6.5px] text-primary-foreground">
        <p>{SCHOOL.address}</p>
        <p>{SCHOOL.phone}</p>
        <p>{SCHOOL.web}</p>
      </div>
    </Side>
  );
}

function Photo({ src, initials }: { src?: string | undefined; initials: string }) {
  return (
    <div className="mx-auto -mt-7 size-[22mm] overflow-hidden rounded-full border-[3px] border-card bg-brand-soft shadow-soft">
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center text-lg font-bold text-accent-foreground">
          {initials}
        </span>
      )}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex text-[7.5px] leading-tight">
    <span className="w-[38%] shrink-0 text-muted-foreground">{k}</span>
    <span className="min-w-0 truncate font-semibold">: {v || "—"}</span>
  </div>
);

export interface CardPerson {
  id: string;
  name: string;
  photo?: string | undefined;
  rows: [string, string][];
  badge: string;
}

export function IdCardPair({
  p,
  terms,
  validity,
}: {
  p: CardPerson;
  terms: [string, string][];
  validity?: string | undefined;
}) {
  const initials = p.name
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");
  return (
    <div className="print-card id-card-grid flex flex-wrap justify-center gap-3">
      <Side>
        <div className="flex h-[24mm] flex-col items-center justify-start bg-primary pt-2.5">
          <img
            src={SCHOOL.logo}
            alt={SCHOOL.name}
            className="h-7 w-auto object-contain brightness-0 invert"
          />
          <span className="mt-1 text-[6.5px] font-bold tracking-[0.2em] text-brand uppercase">
            {p.badge}
          </span>
        </div>
        <div className="flex-1 px-3">
          <Photo src={p.photo} initials={initials} />
          <p className="mt-1.5 truncate text-center text-[10px] font-bold text-primary">{p.name}</p>
          <p className="mb-1.5 text-center font-mono text-[9px] font-bold text-brand">{p.id}</p>
          <div className="space-y-0.5">
            {p.rows.map(([k, v]) => (
              <Row key={k} k={k} v={v} />
            ))}
          </div>
        </div>
        <div className="bg-foreground py-1 text-center text-[7px] text-background">
          {SCHOOL.web}
        </div>
      </Side>
      <Back terms={terms} validity={validity} />
    </div>
  );
}

/** Guardian gate-pass (old "pickup card"): the bearer may collect the student. */
export function GatePass({
  id,
  name,
  cls,
  contact,
  validity,
  photo,
}: {
  id: string;
  name: string;
  cls: string;
  contact: string;
  validity: string;
  photo?: string | undefined;
}) {
  return (
    <div className="print-card mx-auto w-full max-w-[150mm] overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between bg-primary px-4 py-2">
        <img src={SCHOOL.logo} alt="" className="h-8 w-auto object-contain brightness-0 invert" />
        <span className="text-xs font-bold tracking-widest text-brand uppercase">Gate Pass</span>
      </div>
      <div className="flex gap-4 p-4">
        <div className="size-24 shrink-0 overflow-hidden rounded-lg bg-brand-soft">
          {photo ? <img src={photo} alt="" className="size-full object-cover" /> : null}
        </div>
        <div className="space-y-1 text-sm">
          <p className="text-base font-bold text-primary">{name}</p>
          <p>
            <span className="text-muted-foreground">ID</span>: <b className="font-mono">{id}</b> ·{" "}
            {cls}
          </p>
          <p>
            <span className="text-muted-foreground">Contact</span>: {contact || "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Validity</span>: {validity}
          </p>
        </div>
      </div>
      <div className="flex items-end justify-between gap-6 px-4 pb-4 text-xs">
        <p className="font-semibold">The bearer of this card will receive the student.</p>
        <div className="flex gap-6">
          {["Guardian’s Signature", "Principal’s Signature"].map((s) => (
            <span key={s} className="w-28 border-t border-foreground pt-1 text-center">
              {s}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export const STUDENT_TERMS: [string, string][] = [
  ["Identification", "Carry this card at all times inside the campus."],
  ["Personal use", "The card is not transferable and must not be shared."],
  ["Loss", "Report a lost card to the school office immediately."],
  ["Found", `If found, please return to ${SCHOOL.name}.`],
];
export const STAFF_TERMS: [string, string][] = [
  ["Identification", "Carry your ID card at all times during work hours."],
  ["Official Use Only", "The ID card is for official use and should not be shared."],
  ["Loss", "If the ID card is lost, report it to the institution immediately."],
];
/** Cards are valid until 31 December of the session's final year. */
export const validityOf = (session: string) =>
  `31 Dec ${session.split("-")[1] ?? new Date().getFullYear()}`;
