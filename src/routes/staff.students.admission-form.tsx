import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  CampusSelect,
  ConfirmBox,
  Field,
  FileField,
  FormGrid,
  FormSection,
  SelectField,
  SubmitBtn,
  TextArea,
  campusSchema,
  confirmSchema,
  parseForm,
  readFile,
  splitCampus,
  v,
} from "@/components/app/forms";
import {
  ExtraFields,
  SchoolHistoryEditor,
  readExtra,
  readSchools,
} from "@/components/app/AdmissionExtras";
import {
  CLASSES,
  GENDERS,
  RELIGIONS,
  SESSIONS,
  ageOf,
  getStudents,
  saveApplicantOnServer,
  useStudents,
  type SoldForm,
} from "@/lib/student-store";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/students/admission-form")({
  head: () => ({
    meta: [{ title: "Admission Form — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AdmissionFormPage,
});

const schema = z.object({
  formNo: v.req(30),
  session: v.oneOf(SESSIONS),
  submittedOn: v.date(),
  campus: campusSchema,
  firstName: v.req(),
  lastName: v.req(),
  classFor: v.oneOf(CLASSES),
  dob: v.date(),
  gender: v.oneOf(GENDERS),
  placeOfBirth: v.opt(80),
  nationality: v.req(40),
  religion: v.oneOf(RELIGIONS),
  birthCert: v.opt(30),
  passport: v.opt(30),
  fatherName: v.req(),
  fatherPhone: v.phone(),
  motherName: v.req(),
  motherPhone: v.phone(),
  address: v.req(200),
  confirm: confirmSchema,
});

function AdmissionFormPage() {
  const sold = useStudents((s) => s.soldForms);
  const applicants = useStudents((s) => s.applicants);
  const open = sold.filter((f) => !applicants.some((a) => a.formNo === f.formNo));
  const [pick, setPick] = useState<SoldForm | null>(null);
  const navigate = useNavigate();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    if (!getStudents().soldForms.some((f) => f.formNo === d.formNo))
      return void toast.error("This form number was not sold — record it in Sold Form first");
    const photo = readFile(form, "photo", ["image"]);
    if (photo === false) return;
    const x = readExtra(form);
    if (typeof x === "string") return void toast.error(x);
    const { currentSchool, previousSchools } = readSchools(form);
    const err = await saveApplicantOnServer(
      {
        status: "Pending",
        ...splitCampus(d.campus),
        formNo: d.formNo,
        session: d.session,
        submittedOn: d.submittedOn,
        classFor: d.classFor,
        firstName: d.firstName,
        lastName: d.lastName,
        dob: d.dob,
        gender: d.gender,
        placeOfBirth: d.placeOfBirth,
        nationality: d.nationality,
        religion: d.religion,
        birthCert: d.birthCert,
        passport: d.passport,
        photo,
        fatherName: d.fatherName,
        fatherPhone: d.fatherPhone,
        motherName: d.motherName,
        motherPhone: d.motherPhone,
        address: d.address,
        currentSchool,
        previousSchool: previousSchools[0],
        previousSchools,
        ...x.flags,
        extra: x.extra,
      },
      "submit",
    );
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
              <SelectField
                label="Form Number"
                name="formNo"
                required
                options={open.map((f) => f.formNo)}
                defaultValue={pick?.formNo}
                placeholder="Select a sold form"
                onChange={(val) => setPick(open.find((f) => f.formNo === val) ?? null)}
              />
              <SelectField
                label="Session"
                name="session"
                required
                options={SESSIONS}
                defaultValue={pick?.session}
              />
              <Field
                label="Submission Date"
                name="submittedOn"
                type="date"
                required
                defaultValue={today()}
              />
              <CampusSelect
                {...(pick ? { defaultValue: `${pick.branchId}|${pick.buildingId}` } : {})}
              />
            </FormGrid>
          </FormSection>
          <FormSection title="Student">
            <FormGrid>
              <Field
                label="Student First Name"
                name="firstName"
                required
                defaultValue={pick?.firstName}
              />
              <Field
                label="Student Last Name"
                name="lastName"
                required
                defaultValue={pick?.lastName}
              />
              <SelectField
                label="Applying For Class"
                name="classFor"
                required
                options={CLASSES}
                defaultValue={pick?.classFor}
              />
              <Field
                label="Date of Birth"
                name="dob"
                type="date"
                required
                defaultValue={pick?.dob}
              />
              <Field label="Age (years)" name="_age" readOnly value={pick ? ageOf(pick.dob) : ""} />
              <SelectField
                label="Gender"
                name="gender"
                required
                options={GENDERS}
                defaultValue={pick?.gender}
              />
              <Field label="Place of Birth" name="placeOfBirth" />
              <Field label="Nationality" name="nationality" required defaultValue="Bangladeshi" />
              <SelectField
                label="Religion"
                name="religion"
                required
                options={RELIGIONS}
                defaultValue="Islam"
              />
              <Field label="Birth Certificate" name="birthCert" />
              <Field label="Passport Number" name="passport" />
              <FileField
                label="Student's Image"
                name="photo"
                accept="image/jpeg,image/png,image/webp"
              />
            </FormGrid>
          </FormSection>
          <FormSection title="Parents">
            <FormGrid>
              <Field label="Father's Name" name="fatherName" required />
              <Field
                label="Father Contact"
                name="fatherPhone"
                type="tel"
                required
                defaultValue={pick?.fatherPhone}
              />
              <Field label="Mother's Name" name="motherName" required />
              <Field
                label="Mother Contact"
                name="motherPhone"
                type="tel"
                required
                defaultValue={pick?.motherPhone}
              />
            </FormGrid>
            <div className="mt-4">
              <TextArea label="Address" name="address" required />
            </div>
          </FormSection>
          <ExtraFields withHand />
          <SchoolHistoryEditor />
          <ConfirmBox />
          <SubmitBtn>Save & Submit</SubmitBtn>
        </form>
      </Card>
    </StudentsPage>
  );
}
