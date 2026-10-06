import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { CampusSelect, ConfirmBox, Field, FileField, FormGrid, FormSection, SelectField, SubmitBtn, TextArea, campusSchema, confirmSchema, parseForm, readFile, splitCampus, v } from "@/components/app/forms";
import { CLASSES, GENDERS, RELIGIONS, SESSIONS, ageOf, getStudents, students, useStudents, type SchoolHistory, type SoldForm } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/admission-form")({
  head: () => ({ meta: [{ title: "Admission Form — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: AdmissionFormPage,
});

const yesNo = z.enum(["Yes", "No"]).default("No");
const schema = z.object({
  formNo: v.req(30), session: v.oneOf(SESSIONS), submittedOn: v.date(), campus: campusSchema,
  firstName: v.req(), lastName: v.req(), classFor: v.oneOf(CLASSES), dob: v.date(), gender: v.oneOf(GENDERS),
  placeOfBirth: v.opt(80), nationality: v.req(40), religion: v.oneOf(RELIGIONS), birthCert: v.opt(30), passport: v.opt(30),
  fatherName: v.req(), fatherPhone: v.phone(), motherName: v.req(), motherPhone: v.phone(), address: v.req(200),
  curName: v.opt(), curStart: v.opt(10), curFinish: v.opt(10), curFrom: v.opt(20), curTo: v.opt(20), curMedium: v.opt(20),
  prevName: v.opt(), prevStart: v.opt(10), prevFinish: v.opt(10), prevFrom: v.opt(20), prevTo: v.opt(20), prevMedium: v.opt(20),
  specialNeeds: yesNo, medicalCondition: yesNo, siblingInSchool: yesNo, confirm: confirmSchema,
});
const history = (name: string, startDate: string, finishDate: string, fromClass: string, toClass: string, medium: string): SchoolHistory | undefined =>
  name ? { name, startDate, finishDate, fromClass, toClass, medium } : undefined;

function SchoolBlock({ p, title }: { p: "cur" | "prev"; title: string }) {
  return (
    <FormSection title={title}>
      <FormGrid>
        <Field label="School Name" name={`${p}Name`} />
        <Field label="Start Date" name={`${p}Start`} type="date" />
        <Field label="Finished Date" name={`${p}Finish`} type="date" />
        <Field label="From Grade/Class" name={`${p}From`} />
        <Field label="To Grade/Class" name={`${p}To`} />
        <SelectField label="Medium" name={`${p}Medium`} options={["Bangla", "English", "Arabic"]} />
      </FormGrid>
    </FormSection>
  );
}
function YesNo({ name, label }: { name: string; label: string }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm">
      <span>{label}</span>
      <span className="flex gap-4">{["Yes", "No"].map((o) => <label key={o} className="flex items-center gap-1.5"><input type="radio" name={name} value={o} defaultChecked={o === "No"} className="size-4 accent-[var(--color-brand)]" />{o}</label>)}</span>
    </div>
  );
}

function AdmissionFormPage() {
  const sold = useStudents((s) => s.soldForms);
  const applicants = useStudents((s) => s.applicants);
  const open = sold.filter((f) => !applicants.some((a) => a.formNo === f.formNo));
  const [pick, setPick] = useState<SoldForm | null>(null);
  const navigate = useNavigate();

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    if (!getStudents().soldForms.some((f) => f.formNo === d.formNo)) return void toast.error("This form number was not sold — record it in Sold Form first");
    const photo = readFile(form, "photo", ["image"]);
    if (photo === false) return;
    const err = students.submitApplication({
      ...splitCampus(d.campus), formNo: d.formNo, session: d.session, submittedOn: d.submittedOn, classFor: d.classFor,
      firstName: d.firstName, lastName: d.lastName, dob: d.dob, gender: d.gender, placeOfBirth: d.placeOfBirth, nationality: d.nationality,
      religion: d.religion, birthCert: d.birthCert, passport: d.passport, photo, fatherName: d.fatherName, fatherPhone: d.fatherPhone,
      motherName: d.motherName, motherPhone: d.motherPhone, address: d.address,
      currentSchool: history(d.curName, d.curStart, d.curFinish, d.curFrom, d.curTo, d.curMedium),
      previousSchool: history(d.prevName, d.prevStart, d.prevFinish, d.prevFrom, d.prevTo, d.prevMedium),
      specialNeeds: d.specialNeeds === "Yes", medicalCondition: d.medicalCondition === "Yes", siblingInSchool: d.siblingInSchool === "Yes",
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
              <Field label="Birth Certificate" name="birthCert" />
              <Field label="Passport Number" name="passport" />
              <FileField label="Student's Image" name="photo" accept="image/jpeg,image/png,image/webp" />
            </FormGrid>
          </FormSection>
          <FormSection title="Parents">
            <FormGrid>
              <Field label="Father's Name" name="fatherName" required />
              <Field label="Father Contact" name="fatherPhone" type="tel" required defaultValue={pick?.fatherPhone} />
              <Field label="Mother's Name" name="motherName" required />
              <Field label="Mother Contact" name="motherPhone" type="tel" required defaultValue={pick?.motherPhone} />
            </FormGrid>
            <TextArea label="Address" name="address" required />
          </FormSection>
          <SchoolBlock p="cur" title="Current school" />
          <SchoolBlock p="prev" title="Previous school" />
          <FormSection title="Other information">
            <div className="grid gap-2 lg:grid-cols-3">
              <YesNo name="specialNeeds" label="Any special educational needs?" />
              <YesNo name="medicalCondition" label="Any medical condition?" />
              <YesNo name="siblingInSchool" label="Sibling studying at ROOH?" />
            </div>
          </FormSection>
          <ConfirmBox />
          <SubmitBtn>Save & Submit</SubmitBtn>
        </form>
      </Card>
    </StudentsPage>
  );
}
