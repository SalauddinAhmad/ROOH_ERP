import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { CampusSelect, ConfirmBox, Field, FileField, FormGrid, FormSection, SelectField, SubmitBtn, TextArea, campusSchema, confirmSchema, parseForm, readFile, splitCampus, v } from "@/components/app/forms";
import { BLOOD_GROUPS, CLASSES, GENDERS, MEDIUMS, RELIGIONS, SESSIONS, ageOf, getStudents, students, useStudents, type SchoolHistory, type SoldForm } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/admission-form")({
  head: () => ({ meta: [{ title: "Admission Form — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: AdmissionFormPage,
});

const yesNo = z.enum(["Yes", "No"]).default("No");
const LANGS = ["Bangla", "English", "Arabic", "Urdu", "Hindi"] as const;
const MAX_SCHOOLS = 10;
const schema = z.object({
  formNo: v.req(30), session: v.oneOf(SESSIONS), submittedOn: v.date(), campus: campusSchema,
  firstName: v.req(), lastName: v.req(), classFor: v.oneOf(CLASSES), dob: v.date(), gender: v.oneOf(GENDERS),
  placeOfBirth: v.opt(80), nationality: v.req(40), religion: v.oneOf(RELIGIONS), birthCert: v.opt(30), passport: v.opt(30),
  bloodGroup: v.opt(4), hand: v.opt(12),
  fatherName: v.req(), fatherPhone: v.phone(), fatherOccupation: v.opt(80), fatherNid: v.opt(20),
  motherName: v.req(), motherPhone: v.phone(), motherOccupation: v.opt(80), motherNid: v.opt(20), address: v.req(200),
  guardianName: v.opt(), guardianRelation: v.opt(40), guardianPhone: v.optPhone(), guardianAddress: v.opt(200),
  curName: v.opt(), curStart: v.opt(10), curFinish: v.opt(10), curFrom: v.opt(20), curTo: v.opt(20), curMedium: v.opt(20),
  specialNeeds: yesNo, medicalCondition: yesNo, siblingInSchool: yesNo,
  specialNeedsNote: v.opt(500), medicalNote: v.opt(500), siblingNote: v.opt(200), confirm: confirmSchema,
});

function SchoolFields({ p, onRemove, title }: { p: string; title: string; onRemove?: () => void }) {
  return (
    <div className="rounded-2xl border bg-secondary/30 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-bold text-primary">{title}</p>
        {onRemove && <button type="button" onClick={onRemove} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"><Trash2 className="size-3.5" />Remove</button>}
      </div>
      <FormGrid>
        <Field label="School Name" name={`${p}Name`} />
        <Field label="Start Date" name={`${p}Start`} type="date" />
        <Field label="Finished Date" name={`${p}Finish`} type="date" />
        <Field label="From Grade/Class" name={`${p}From`} />
        <Field label="To Grade/Class" name={`${p}To`} />
        <SelectField label="Medium" name={`${p}Medium`} options={MEDIUMS} />
      </FormGrid>
    </div>
  );
}
function YesNo({ name, label, note, noteLabel }: { name: string; label: string; note: string; noteLabel: string }) {
  const [yes, setYes] = useState(false);
  return (
    <div className="space-y-2 rounded-xl border px-3 py-2 text-sm">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
        <span>{label}</span>
        <span className="flex gap-4">{["Yes", "No"].map((o) => <label key={o} className="flex items-center gap-1.5"><input type="radio" name={name} value={o} defaultChecked={o === "No"} onChange={() => setYes(o === "Yes")} className="size-4 accent-[var(--color-brand)]" />{o}</label>)}</span>
      </div>
      {yes && <TextArea label={noteLabel} name={note} />}
    </div>
  );
}
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim().slice(0, 120);

function AdmissionFormPage() {
  const sold = useStudents((s) => s.soldForms);
  const applicants = useStudents((s) => s.applicants);
  const open = sold.filter((f) => !applicants.some((a) => a.formNo === f.formNo));
  const [pick, setPick] = useState<SoldForm | null>(null);
  const [schools, setSchools] = useState<number[]>([0]);
  const [next, setNext] = useState(1);
  const navigate = useNavigate();

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    if (!getStudents().soldForms.some((f) => f.formNo === d.formNo)) return void toast.error("This form number was not sold — record it in Sold Form first");
    const photo = readFile(form, "photo", ["image"]);
    if (photo === false) return;
    const fd = new FormData(form);
    const hist = (p: string): SchoolHistory | undefined => {
      const name = str(fd, `${p}Name`);
      return name ? { name, startDate: str(fd, `${p}Start`), finishDate: str(fd, `${p}Finish`), fromClass: str(fd, `${p}From`), toClass: str(fd, `${p}To`), medium: str(fd, `${p}Medium`) } : undefined;
    };
    const previousSchools = schools.map((i) => hist(`prev${i}`)).filter((x): x is SchoolHistory => !!x);
    const languages = fd.getAll("languages").map(String).filter((l) => (LANGS as readonly string[]).includes(l));
    const err = students.submitApplication({
      ...splitCampus(d.campus), formNo: d.formNo, session: d.session, submittedOn: d.submittedOn, classFor: d.classFor,
      firstName: d.firstName, lastName: d.lastName, dob: d.dob, gender: d.gender, placeOfBirth: d.placeOfBirth, nationality: d.nationality,
      religion: d.religion, birthCert: d.birthCert, passport: d.passport, photo, fatherName: d.fatherName, fatherPhone: d.fatherPhone,
      motherName: d.motherName, motherPhone: d.motherPhone, address: d.address,
      currentSchool: hist("cur"), previousSchool: previousSchools[0], previousSchools,
      specialNeeds: d.specialNeeds === "Yes", medicalCondition: d.medicalCondition === "Yes", siblingInSchool: d.siblingInSchool === "Yes",
      extra: {
        bloodGroup: d.bloodGroup, hand: d.hand, fatherOccupation: d.fatherOccupation, fatherNid: d.fatherNid, motherOccupation: d.motherOccupation, motherNid: d.motherNid,
        guardianName: d.guardianName, guardianRelation: d.guardianRelation, guardianPhone: d.guardianPhone, guardianAddress: d.guardianAddress, languages,
        specialNeedsNote: d.specialNeeds === "Yes" ? d.specialNeedsNote : "", medicalNote: d.medicalCondition === "Yes" ? d.medicalNote : "", siblingNote: d.siblingInSchool === "Yes" ? d.siblingNote : "",
      },
    });
    if (err) return void toast.error(err);
    toast.success("Application submitted");
    navigate({ to: "/staff/students/applicants" });
  };

  return (
    <StudentsPage title="Admission Form" subtitle="Fill in the full application for a sold form.">
      <Card>
        <form key={pick?.formNo ?? "new"} onSubmit={submit} className="space-y-6" noValidate>
          <FormSection title="Form">
            <FormGrid>
              <SelectField label="Form Number" name="formNo" required options={open.map((f) => f.formNo)} defaultValue={pick?.formNo} placeholder="Select a sold form"
                onChange={(val) => setPick(open.find((f) => f.formNo === val) ?? null)} />
              <SelectField label="Session" name="session" required options={SESSIONS} defaultValue={pick?.session} />
              <Field label="Submission Date" name="submittedOn" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
              <CampusSelect {...(pick ? { defaultValue: `${pick.branchId}|${pick.buildingId}` } : {})} />
            </FormGrid>
          </FormSection>
          <FormSection title="Student">
            <FormGrid>
              <Field label="Student First Name" name="firstName" required defaultValue={pick?.firstName} />
              <Field label="Student Last Name" name="lastName" required defaultValue={pick?.lastName} />
              <SelectField label="Applying For Class" name="classFor" required options={CLASSES} defaultValue={pick?.classFor} />
              <Field label="Date of Birth" name="dob" type="date" required defaultValue={pick?.dob} />
              <Field label="Age (years)" name="_age" readOnly value={pick ? ageOf(pick.dob) : ""} />
              <SelectField label="Gender" name="gender" required options={GENDERS} defaultValue={pick?.gender} />
              <Field label="Place of Birth" name="placeOfBirth" />
              <Field label="Nationality" name="nationality" required defaultValue="Bangladeshi" />
              <SelectField label="Religion" name="religion" required options={RELIGIONS} defaultValue="Islam" />
              <SelectField label="Blood Group" name="bloodGroup" options={BLOOD_GROUPS} />
              <SelectField label="Hand Category" name="hand" options={["Right Hand", "Left Hand"]} />
              <Field label="Birth Certificate" name="birthCert" />
              <Field label="Passport Number" name="passport" />
              <FileField label="Student's Image" name="photo" accept="image/jpeg,image/png,image/webp" />
            </FormGrid>
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Languages the student speaks</p>
              <div className="flex flex-wrap gap-2">{LANGS.map((l) => (
                <label key={l} className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand">
                  <input type="checkbox" name="languages" value={l} defaultChecked={l === "Bangla"} className="size-4 accent-[var(--color-brand)]" />{l}
                </label>))}</div>
            </div>
          </FormSection>
          <FormSection title="Parents">
            <FormGrid>
              <Field label="Father's Name" name="fatherName" required />
              <Field label="Father Contact" name="fatherPhone" type="tel" required defaultValue={pick?.fatherPhone} />
              <Field label="Father's Occupation" name="fatherOccupation" />
              <Field label="Father's NID" name="fatherNid" />
              <Field label="Mother's Name" name="motherName" required />
              <Field label="Mother Contact" name="motherPhone" type="tel" required defaultValue={pick?.motherPhone} />
              <Field label="Mother's Occupation" name="motherOccupation" />
              <Field label="Mother's NID" name="motherNid" />
            </FormGrid>
            <div className="mt-4"><TextArea label="Address" name="address" required /></div>
          </FormSection>
          <FormSection title="Local guardian (if different)">
            <FormGrid>
              <Field label="Guardian Name" name="guardianName" />
              <Field label="Relation" name="guardianRelation" />
              <Field label="Guardian Contact" name="guardianPhone" type="tel" />
            </FormGrid>
            <div className="mt-4"><TextArea label="Guardian Address" name="guardianAddress" /></div>
          </FormSection>
          <FormSection title="Current school">
            <SchoolFields p="cur" title="Current school" />
          </FormSection>
          <FormSection title="Previous schools">
            <div className="space-y-3">
              {schools.map((i, n) => <SchoolFields key={i} p={`prev${i}`} title={`Previous school ${n + 1}`} {...(schools.length > 1 ? { onRemove: () => setSchools((s) => s.filter((x) => x !== i)) } : {})} />)}
              {schools.length < MAX_SCHOOLS && (
                <button type="button" onClick={() => { setSchools((s) => [...s, next]); setNext((x) => x + 1); }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/40 py-3 text-sm font-semibold text-brand hover:bg-brand-soft">
                  <Plus className="size-4" />Add another previous school
                </button>
              )}
            </div>
          </FormSection>
          <FormSection title="Other information">
            <div className="grid gap-2 lg:grid-cols-3">
              <YesNo name="specialNeeds" label="Any special educational needs?" note="specialNeedsNote" noteLabel="Please describe" />
              <YesNo name="medicalCondition" label="Any medical condition / allergy?" note="medicalNote" noteLabel="Please describe" />
              <YesNo name="siblingInSchool" label="Sibling studying at ROOH?" note="siblingNote" noteLabel="Sibling name / Student ID" />
            </div>
          </FormSection>
          <ConfirmBox />
          <SubmitBtn>Save & Submit</SubmitBtn>
        </form>
      </Card>
    </StudentsPage>
  );
}
