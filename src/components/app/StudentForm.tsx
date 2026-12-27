// Student record form, shared by Student Admission and the edit sheet in Student Details.
import { z } from "zod";
import {
  CampusSelect,
  Field,
  FileField,
  FormGrid,
  FormSection,
  SelectField,
  TextArea,
  campusSchema,
  splitCampus,
  v,
} from "./forms";
import { ExtraFields, SchoolHistoryEditor, readExtra, readSchools } from "./AdmissionExtras";
import {
  CLASSES,
  CURRENT_SESSION,
  GENDERS,
  RELIGIONS,
  SECTIONS_LIST,
  SESSIONS,
  useStudents,
  type StudentProfile,
  type StudentRec,
} from "@/lib/student-store";
import { today } from "@/lib/dates";

export const studentSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{3,30}$/, "must be 3–30 letters, numbers or dashes"),
  campus: campusSchema,
  session: v.oneOf(SESSIONS),
  className: v.oneOf(CLASSES),
  section: v.oneOf(SECTIONS_LIST),
  hand: z.enum(["Left Hand", "Right Hand"]).default("Right Hand"),
  house: v.opt(40),
  firstName: v.req(),
  lastName: v.req(),
  dob: v.date(),
  gender: v.oneOf(GENDERS),
  nationality: v.req(40),
  religion: v.oneOf(RELIGIONS),
  birthCert: v.opt(30),
  fatherName: v.req(),
  fatherPhone: v.phone(),
  motherName: v.req(),
  motherPhone: v.phone(),
  address: v.req(200),
});
export type StudentInput = z.infer<typeof studentSchema>;
export const toRecord = (d: StudentInput, base: Partial<StudentRec> = {}): StudentRec => {
  const { campus, ...rest } = d;
  return {
    status: "Active",
    admittedOn: today(),
    ...base,
    ...rest,
    ...splitCampus(campus),
  };
};

/** Reads the old-ERP extras (place of birth, passport, schools, guardian, Yes/No) from the form. */
export function readProfile(form: HTMLFormElement, hand: string): StudentProfile | string {
  const x = readExtra(form, hand);
  if (typeof x === "string") return x;
  const fd = new FormData(form);
  const t = (k: string, max: number) =>
    String(fd.get(k) ?? "")
      .trim()
      .slice(0, max);
  return {
    placeOfBirth: t("placeOfBirth", 80),
    passport: t("passport", 30),
    ...readSchools(form),
    extra: x.extra,
    ...x.flags,
  };
}

type Defaults = Partial<Omit<StudentRec, "photo">> & { campus?: string };
export function StudentFields({
  d = {},
  idLocked = false,
  withPhoto = false,
}: {
  d?: Defaults;
  idLocked?: boolean;
  withPhoto?: boolean;
}) {
  const houses = useStudents((s) => s.houses.filter((h) => h.approved).map((h) => h.name));
  const campus = d.campus ?? (d.branchId ? `${d.branchId}|${d.buildingId}` : undefined);
  return (
    <div className="space-y-6">
      <FormSection title="Enrolment">
        <FormGrid>
          <Field label="Student ID" name="id" required defaultValue={d.id} readOnly={idLocked} />
          <CampusSelect {...(campus ? { defaultValue: campus } : {})} />
          <SelectField
            label="Session"
            name="session"
            required
            options={SESSIONS}
            defaultValue={d.session ?? CURRENT_SESSION}
          />
          <SelectField
            label="Class"
            name="className"
            required
            options={CLASSES}
            defaultValue={d.className}
          />
          <SelectField
            label="Section"
            name="section"
            required
            options={SECTIONS_LIST}
            defaultValue={d.section}
          />
          <SelectField
            label="House"
            name="house"
            options={houses}
            defaultValue={d.house}
            placeholder="Select house"
          />
          <SelectField
            label="Hand Category"
            name="hand"
            options={["Left Hand", "Right Hand"]}
            defaultValue={d.hand ?? "Right Hand"}
          />
        </FormGrid>
      </FormSection>
      <FormSection title="Student">
        <FormGrid>
          <Field label="First Name" name="firstName" required defaultValue={d.firstName} />
          <Field label="Last Name" name="lastName" required defaultValue={d.lastName} />
          <Field label="Date of Birth" name="dob" type="date" required defaultValue={d.dob} />
          {d.dob && (
            <Field
              label="Age (years)"
              name="_age"
              readOnly
              value={String(
                Math.max(0, Math.floor((Date.now() - new Date(d.dob).getTime()) / 31557600000)),
              )}
            />
          )}
          <SelectField
            label="Gender"
            name="gender"
            required
            options={GENDERS}
            defaultValue={d.gender}
          />
          <Field
            label="Nationality"
            name="nationality"
            required
            defaultValue={d.nationality ?? "Bangladeshi"}
          />
          <SelectField
            label="Religion"
            name="religion"
            required
            options={RELIGIONS}
            defaultValue={d.religion ?? "Islam"}
          />
          <Field
            label="Place of Birth"
            name="placeOfBirth"
            defaultValue={d.profile?.placeOfBirth}
          />
          <Field label="Birth Certificate" name="birthCert" defaultValue={d.birthCert} />
          <Field label="Passport Number" name="passport" defaultValue={d.profile?.passport} />
          {withPhoto && (
            <FileField
              label="Student's Image"
              name="photo"
              accept="image/jpeg,image/png,image/webp"
            />
          )}
        </FormGrid>
      </FormSection>
      <FormSection title="Parents">
        <FormGrid>
          <Field label="Father's Name" name="fatherName" required defaultValue={d.fatherName} />
          <Field
            label="Father Contact"
            name="fatherPhone"
            type="tel"
            required
            defaultValue={d.fatherPhone}
          />
          <Field label="Mother's Name" name="motherName" required defaultValue={d.motherName} />
          <Field
            label="Mother Contact"
            name="motherPhone"
            type="tel"
            required
            defaultValue={d.motherPhone}
          />
        </FormGrid>
        <TextArea
          label="Address"
          name="address"
          required
          {...(d.address ? { defaultValue: d.address } : {})}
        />
      </FormSection>
      <ExtraFields e={d.profile?.extra} flags={d.profile} />
      <SchoolHistoryEditor
        current={d.profile?.currentSchool}
        previous={d.profile?.previousSchools ?? []}
      />
    </div>
  );
}

/** Select one active (or alumni) student. */
export function StudentSelect({
  name = "studentId",
  label = "Student",
  alumni = false,
  defaultValue,
}: {
  name?: string;
  label?: string;
  alumni?: boolean;
  defaultValue?: string;
}) {
  const list = useStudents((s) =>
    s.students.filter((x) => (alumni ? true : x.status === "Active")),
  );
  return (
    <SelectField
      label={label}
      name={name}
      required
      defaultValue={defaultValue}
      placeholder="Select student"
      options={list.map((x) => ({
        value: x.id,
        label: `${x.id} · ${x.firstName} ${x.lastName} · ${x.className}-${x.section}`,
      }))}
    />
  );
}
