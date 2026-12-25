// Old-ERP admission details shared by Admission Form, Student Admission and Student Details:
// repeatable school history, extra personal/parent/guardian info, Yes/No questions, and a read-only view.
import { Fragment, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Field, FormGrid, FormSection, SelectField, TextArea } from "./forms";
import {
  BLOOD_GROUPS,
  MEDIUMS,
  type ApplicantExtra,
  type SchoolHistory,
} from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";

export const LANGS = ["Bangla", "English", "Arabic", "Urdu", "Hindi"] as const;
const MAX_SCHOOLS = 10;
const PHONE = /^(\+?[0-9 -]{7,20})?$/;

export interface Flags {
  specialNeeds: boolean;
  medicalCondition: boolean;
  siblingInSchool: boolean;
}
const str = (fd: FormData, k: string, max = 120) =>
  String(fd.get(k) ?? "")
    .trim()
    .slice(0, max);

// ---------- School history ----------
function SchoolFields({
  p,
  title,
  d,
  onRemove,
}: {
  p: string;
  title: string;
  d?: SchoolHistory | undefined;
  onRemove?: (() => void) | undefined;
}) {
  return (
    <div className="rounded-2xl border bg-secondary/30 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-bold text-primary">{title}</p>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="size-3.5" />
            Remove
          </button>
        )}
      </div>
      <FormGrid>
        <Field label="School Name" name={`${p}Name`} defaultValue={d?.name} />
        <Field label="Start Date" name={`${p}Start`} type="date" defaultValue={d?.startDate} />
        <Field label="Finished Date" name={`${p}Finish`} type="date" defaultValue={d?.finishDate} />
        <Field label="From Grade/Class" name={`${p}From`} defaultValue={d?.fromClass} />
        <Field label="To Grade/Class" name={`${p}To`} defaultValue={d?.toClass} />
        <SelectField
          label="Medium"
          name={`${p}Medium`}
          options={MEDIUMS}
          defaultValue={d?.medium}
        />
      </FormGrid>
    </div>
  );
}

/** Current school + any number of previous schools. Read back with readSchools(). */
export function SchoolHistoryEditor({
  current,
  previous = [],
}: {
  current?: SchoolHistory | undefined;
  previous?: SchoolHistory[];
}) {
  const [rows, setRows] = useState(() =>
    (previous.length ? previous : [undefined]).map((d, i) => ({ k: i, d })),
  );
  const [next, setNext] = useState(rows.length);
  return (
    <>
      <FormSection title="Current school">
        <SchoolFields p="cur" title="Current school" d={current} />
      </FormSection>
      <FormSection title="Previous schools">
        <input type="hidden" name="_schoolKeys" value={rows.map((r) => r.k).join(",")} />
        <div className="space-y-3">
          {rows.map((r, n) => (
            <SchoolFields
              key={r.k}
              p={`prev${r.k}`}
              d={r.d}
              title={`Previous school ${n + 1}`}
              onRemove={
                rows.length > 1 ? () => setRows((s) => s.filter((x) => x.k !== r.k)) : undefined
              }
            />
          ))}
          {rows.length < MAX_SCHOOLS && (
            <button
              type="button"
              onClick={() => {
                setRows((s) => [...s, { k: next, d: undefined }]);
                setNext((x) => x + 1);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/40 py-3 text-sm font-semibold text-brand hover:bg-brand-soft"
            >
              <Plus className="size-4" />
              Add another previous school
            </button>
          )}
        </div>
      </FormSection>
    </>
  );
}
export function readSchools(form: HTMLFormElement): {
  currentSchool?: SchoolHistory | undefined;
  previousSchools: SchoolHistory[];
} {
  const fd = new FormData(form);
  const one = (p: string): SchoolHistory | undefined => {
    const name = str(fd, `${p}Name`);
    if (!name) return undefined;
    const date = (k: string) => {
      const v = str(fd, k, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
    };
    const medium = str(fd, `${p}Medium`, 20);
    return {
      name,
      startDate: date(`${p}Start`),
      finishDate: date(`${p}Finish`),
      fromClass: str(fd, `${p}From`, 20),
      toClass: str(fd, `${p}To`, 20),
      medium: (MEDIUMS as readonly string[]).includes(medium) ? medium : "",
    };
  };
  const keys = str(fd, "_schoolKeys", 200)
    .split(",")
    .filter((k) => /^\d+$/.test(k));
  return {
    currentSchool: one("cur"),
    previousSchools: keys.map((k) => one(`prev${k}`)).filter((x): x is SchoolHistory => !!x),
  };
}

// ---------- Extra details ----------
function YesNo({
  name,
  label,
  note,
  noteLabel,
  yes: initYes = false,
  noteValue,
}: {
  name: string;
  label: string;
  note: string;
  noteLabel: string;
  yes?: boolean;
  noteValue?: string | undefined;
}) {
  const [yes, setYes] = useState(initYes);
  return (
    <div className="space-y-2 rounded-xl border px-3 py-2 text-sm">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <span>{label}</span>
        <span className="flex gap-4">
          {["Yes", "No"].map((o) => (
            <label key={o} className="flex items-center gap-1.5">
              <input
                type="radio"
                name={name}
                value={o}
                defaultChecked={(o === "Yes") === initYes}
                onChange={() => setYes(o === "Yes")}
                className="size-4 accent-[var(--color-brand)]"
              />
              {o}
            </label>
          ))}
        </span>
      </div>
      {yes && (
        <TextArea
          label={noteLabel}
          name={note}
          {...(noteValue ? { defaultValue: noteValue } : {})}
        />
      )}
    </div>
  );
}

/** Blood group, languages, parent occupation/NID, local guardian and the three Yes/No questions. */
export function ExtraFields({
  e,
  flags,
  withHand = false,
  children,
}: {
  e?: Partial<ApplicantExtra> | undefined;
  flags?: Partial<Flags> | undefined;
  withHand?: boolean;
  children?: ReactNode;
}) {
  const langs = e?.languages ?? ["Bangla"];
  return (
    <>
      <FormSection title="More about the student">
        <FormGrid>
          <SelectField
            label="Blood Group"
            name="bloodGroup"
            options={BLOOD_GROUPS}
            defaultValue={e?.bloodGroup}
          />
          {withHand && (
            <SelectField
              label="Hand Category"
              name="handX"
              options={["Right Hand", "Left Hand"]}
              defaultValue={e?.hand}
            />
          )}
          {children}
        </FormGrid>
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            Languages the student speaks
          </p>
          <div className="flex flex-wrap gap-2">
            {LANGS.map((l) => (
              <label
                key={l}
                className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand"
              >
                <input
                  type="checkbox"
                  name="languages"
                  value={l}
                  defaultChecked={langs.includes(l)}
                  className="size-4 accent-[var(--color-brand)]"
                />
                {l}
              </label>
            ))}
          </div>
        </div>
      </FormSection>
      <FormSection title="Parents — work & NID">
        <FormGrid>
          <Field
            label="Father's Occupation"
            name="fatherOccupation"
            defaultValue={e?.fatherOccupation}
          />
          <Field label="Father's NID" name="fatherNid" defaultValue={e?.fatherNid} />
          <Field
            label="Mother's Occupation"
            name="motherOccupation"
            defaultValue={e?.motherOccupation}
          />
          <Field label="Mother's NID" name="motherNid" defaultValue={e?.motherNid} />
        </FormGrid>
      </FormSection>
      <FormSection title="Local guardian (if different)">
        <FormGrid>
          <Field label="Guardian Name" name="guardianName" defaultValue={e?.guardianName} />
          <Field label="Relation" name="guardianRelation" defaultValue={e?.guardianRelation} />
          <Field
            label="Guardian Contact"
            name="guardianPhone"
            type="tel"
            defaultValue={e?.guardianPhone}
          />
        </FormGrid>
        <div className="mt-4">
          <TextArea
            label="Guardian Address"
            name="guardianAddress"
            {...(e?.guardianAddress ? { defaultValue: e.guardianAddress } : {})}
          />
        </div>
      </FormSection>
      <FormSection title="Other information">
        <div className="grid gap-2 lg:grid-cols-3">
          <YesNo
            name="specialNeeds"
            label="Any special educational needs?"
            note="specialNeedsNote"
            noteLabel="Please describe"
            yes={!!flags?.specialNeeds}
            noteValue={e?.specialNeedsNote}
          />
          <YesNo
            name="medicalCondition"
            label="Any medical condition / allergy?"
            note="medicalNote"
            noteLabel="Please describe"
            yes={!!flags?.medicalCondition}
            noteValue={e?.medicalNote}
          />
          <YesNo
            name="siblingInSchool"
            label="Sibling studying at ROOH?"
            note="siblingNote"
            noteLabel="Sibling name / Student ID"
            yes={!!flags?.siblingInSchool}
            noteValue={e?.siblingNote}
          />
        </div>
      </FormSection>
    </>
  );
}

/** Reads ExtraFields; returns an error message string when something is invalid. */
export function readExtra(
  form: HTMLFormElement,
  hand = "",
): { extra: ApplicantExtra; flags: Flags } | string {
  const fd = new FormData(form);
  const yes = (k: string) => fd.get(k) === "Yes";
  const blood = str(fd, "bloodGroup", 4);
  const guardianPhone = str(fd, "guardianPhone", 20);
  if (!PHONE.test(guardianPhone)) return "Guardian Contact must be a valid phone number";
  const flags = {
    specialNeeds: yes("specialNeeds"),
    medicalCondition: yes("medicalCondition"),
    siblingInSchool: yes("siblingInSchool"),
  };
  const handX = str(fd, "handX", 12);
  return {
    flags,
    extra: {
      bloodGroup: (BLOOD_GROUPS as readonly string[]).includes(blood) ? blood : "",
      hand: ["Right Hand", "Left Hand"].includes(handX) ? handX : hand,
      fatherOccupation: str(fd, "fatherOccupation", 80),
      fatherNid: str(fd, "fatherNid", 20),
      motherOccupation: str(fd, "motherOccupation", 80),
      motherNid: str(fd, "motherNid", 20),
      guardianName: str(fd, "guardianName"),
      guardianRelation: str(fd, "guardianRelation", 40),
      guardianPhone,
      guardianAddress: str(fd, "guardianAddress", 200),
      languages: fd
        .getAll("languages")
        .map(String)
        .filter((l) => (LANGS as readonly string[]).includes(l)),
      specialNeedsNote: flags.specialNeeds ? str(fd, "specialNeedsNote", 500) : "",
      medicalNote: flags.medicalCondition ? str(fd, "medicalNote", 500) : "",
      siblingNote: flags.siblingInSchool ? str(fd, "siblingNote", 200) : "",
    },
  };
}

// ---------- Read-only view ----------
function Rows({ items }: { items: [string, string | undefined][] }) {
  const shown = items.filter(([, v]) => v);
  if (!shown.length) return <p className="text-sm text-muted-foreground">Not provided</p>;
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm">
      {shown.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="font-medium break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h4 className="text-[11px] font-bold tracking-widest text-brand uppercase">{title}</h4>
      {children}
    </section>
  );
}
const yn = (b: boolean | undefined, note?: string) =>
  b === undefined ? "Not recorded" : b ? `Yes${note ? ` — ${note}` : ""}` : "No";
export function SchoolList({
  current,
  previous,
}: {
  current?: SchoolHistory | undefined;
  previous: SchoolHistory[];
}) {
  const all = [
    ...(current ? [{ tag: "Current", s: current }] : []),
    ...previous.map((s, i) => ({ tag: `Previous ${i + 1}`, s })),
  ];
  if (!all.length) return <p className="text-sm text-muted-foreground">No school history</p>;
  return (
    <div className="space-y-2">
      {all.map(({ tag, s }) => (
        <div key={tag + s.name} className="rounded-xl border bg-secondary/30 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="text-primary">{s.name}</b>
            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand uppercase">
              {tag}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {[
              s.fromClass && s.toClass ? `${s.fromClass} → ${s.toClass}` : s.fromClass || s.toClass,
              s.startDate && fmtDate(s.startDate),
              s.finishDate && `to ${fmtDate(s.finishDate)}`,
              s.medium && `${s.medium} medium`,
            ]
              .filter(Boolean)
              .join(" · ") || "—"}
          </p>
        </div>
      ))}
    </div>
  );
}
export function ProfileView({
  e,
  flags,
  current,
  previous,
  placeOfBirth,
  passport,
}: {
  e?: ApplicantExtra | undefined;
  flags?: Partial<Flags> | undefined;
  current?: SchoolHistory | undefined;
  previous: SchoolHistory[];
  placeOfBirth?: string | undefined;
  passport?: string | undefined;
}) {
  return (
    <div className="space-y-5">
      <Block title="Personal">
        <Rows
          items={[
            ["Blood group", e?.bloodGroup],
            ["Hand", e?.hand],
            ["Place of birth", placeOfBirth],
            ["Passport", passport],
            ["Languages", e?.languages?.join(", ")],
          ]}
        />
      </Block>
      <Block title="Parents">
        <Rows
          items={[
            ["Father's occupation", e?.fatherOccupation],
            ["Father's NID", e?.fatherNid],
            ["Mother's occupation", e?.motherOccupation],
            ["Mother's NID", e?.motherNid],
          ]}
        />
      </Block>
      <Block title="Local guardian">
        <Rows
          items={[
            ["Name", e?.guardianName],
            ["Relation", e?.guardianRelation],
            ["Contact", e?.guardianPhone],
            ["Address", e?.guardianAddress],
          ]}
        />
      </Block>
      <Block title="Other information">
        <dl className="grid gap-2 text-sm">
          {(
            [
              ["Special needs", yn(flags?.specialNeeds, e?.specialNeedsNote)],
              ["Medical / allergy", yn(flags?.medicalCondition, e?.medicalNote)],
              ["Sibling at ROOH", yn(flags?.siblingInSchool, e?.siblingNote)],
            ] as const
          ).map(([k, v]) => (
            <Fragment key={k}>
              <div className="flex justify-between gap-3 rounded-lg border px-3 py-2">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            </Fragment>
          ))}
        </dl>
      </Block>
      <Block title="School history">
        <SchoolList current={current} previous={previous} />
      </Block>
    </div>
  );
}
