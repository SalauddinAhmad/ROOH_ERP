// Student record form, shared by Student Admission and the edit sheet in Student Details.
import { z } from "zod";
import { CampusSelect, Field, FileField, FormGrid, FormSection, SelectField, TextArea, campusSchema, splitCampus, v } from "./forms";
import { CLASSES, CURRENT_SESSION, GENDERS, RELIGIONS, SECTIONS_LIST, SESSIONS, useStudents, type StudentRec } from "@/lib/student-store";

export const studentSchema = z.object({
  id: z.string().trim().regex(/^[A-Za-z0-9-]{3,30}$/, "must be 3–30 letters, numbers or dashes"),
  campus: campusSchema, session: v.oneOf(SESSIONS), className: v.oneOf(CLASSES), section: v.oneOf(SECTIONS_LIST),
  hand: z.enum(["Left Hand", "Right Hand"]).default("Right Hand"), house: v.opt(40),
  firstName: v.req(), lastName: v.req(), dob: v.date(), gender: v.oneOf(GENDERS), nationality: v.req(40),
  religion: v.oneOf(RELIGIONS), birthCert: v.opt(30),
  fatherName: v.req(), fatherPhone: v.phone(), motherName: v.req(), motherPhone: v.phone(), address: v.req(200),
});
export type StudentInput = z.infer<typeof studentSchema>;
export const toRecord = (d: StudentInput, base: Partial<StudentRec> = {}): StudentRec => {
  const { campus, ...rest } = d;
  return { status: "Active", admittedOn: new Date().toISOString().slice(0, 10), ...base, ...rest, ...splitCampus(campus) };
};

type Defaults = Partial<Omit<StudentRec, "photo">> & { campus?: string };
export function StudentFields({ d = {}, idLocked = false, withPhoto = false }: { d?: Defaults; idLocked?: boolean; withPhoto?: boolean }) {
  const houses = useStudents((s) => s.houses.filter((h) => h.approved).map((h) => h.name));
  const campus = d.campus ?? (d.branchId ? `${d.branchId}|${d.buildingId}` : undefined);
  return (
    <div className="space-y-6">
      <FormSection title="Enrolment">
        <FormGrid>
          <Field label="Student ID" name="id" required defaultValue={d.id} readOnly={idLocked} />
          <CampusSelect {...(campus ? { defaultValue: campus } : {})} />
          <SelectField label="Session" name="session" required options={SESSIONS} defaultValue={d.session ?? CURRENT_SESSION} />
          <SelectField label="Class" name="className" required options={CLASSES} defaultValue={d.className} />
          <SelectField label="Section" name="section" required options={SECTIONS_LIST} defaultValue={d.section} />
          <SelectField label="House" name="house" options={houses} defaultValue={d.house} placeholder="Select house" />
          <SelectField label="Hand Category" name="hand" options={["Left Hand", "Right Hand"]} defaultValue={d.hand ?? "Right Hand"} />
        </FormGrid>
      </FormSection>
      <FormSection title="Student">
        <FormGrid>
          <Field label="First Name" name="firstName" required defaultValue={d.firstName} />
          <Field label="Last Name" name="lastName" required defaultValue={d.lastName} />
          <Field label="Date of Birth" name="dob" type="date" required defaultValue={d.dob} />
          <SelectField label="Gender" name="gender" required options={GENDERS} defaultValue={d.gender} />
          <Field label="Nationality" name="nationality" required defaultValue={d.nationality ?? "Bangladeshi"} />
          <SelectField label="Religion" name="religion" required options={RELIGIONS} defaultValue={d.religion ?? "Islam"} />
          <Field label="Birth Certificate" name="birthCert" defaultValue={d.birthCert} />
          {withPhoto && <FileField label="Student's Image" name="photo" accept="image/jpeg,image/png,image/webp" />}
        </FormGrid>
      </FormSection>
      <FormSection title="Parents">
        <FormGrid>
          <Field label="Father's Name" name="fatherName" required defaultValue={d.fatherName} />
          <Field label="Father Contact" name="fatherPhone" type="tel" required defaultValue={d.fatherPhone} />
          <Field label="Mother's Name" name="motherName" required defaultValue={d.motherName} />
          <Field label="Mother Contact" name="motherPhone" type="tel" required defaultValue={d.motherPhone} />
        </FormGrid>
        <TextArea label="Address" name="address" required {...(d.address ? { defaultValue: d.address } : {})} />
      </FormSection>
    </div>
  );
}

/** Select one active (or alumni) student. */
export function StudentSelect({ name = "studentId", label = "Student", alumni = false, defaultValue }: { name?: string; label?: string; alumni?: boolean; defaultValue?: string }) {
  const list = useStudents((s) => s.students.filter((x) => (alumni ? true : x.status === "Active")));
  return <SelectField label={label} name={name} required defaultValue={defaultValue} placeholder="Select student" options={list.map((x) => ({ value: x.id, label: `${x.id} · ${x.firstName} ${x.lastName} · ${x.className}-${x.section}` }))} />;
}
