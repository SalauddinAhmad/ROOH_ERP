import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { Plus, Search, Pencil, Trash2 } from "lucide-react";
import {
  createStaffAccountFn,
  listStaffAccountsFn,
  resetStaffAccountPasswordFn,
} from "@/lib/staff-accounts.functions";
import {
  changeStaffRoleFn,
  setStaffLoginActiveFn,
  createStaffDirectoryFn,
  listStaffDirectoryFn,
  updateStaffProfileFn,
} from "@/lib/staff-directory.functions";
import { mergeServerStaff, toStaffRecord } from "@/lib/staff-directory-rules";
import { assignableRolesFor, holderRoleProblem } from "@/lib/role-grant-rules";
import { toast } from "sonner";
import { Card, PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { useEmployeeCtx } from "@/components/app/context";
import { DateField } from "@/components/app/DateField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { ROLE_LABEL, attendanceLog, can, getEmployee, hr, useHR } from "@/lib/hr-store";
import {
  blankProfile,
  type ChecklistItem,
  type Employee,
  type Role,
  type StaffProfile,
} from "@/lib/staff-data";
import { isoDate, today } from "@/lib/dates";
import { joiningDateProblem, usePayroll } from "@/lib/payroll-store";
import { useHrData } from "@/lib/hr-payroll-client";

export const Route = createFileRoute("/staff/team")({
  head: () => ({ meta: [{ title: "Staff Directory — ROOH Staff Workspace" }] }),
  component: () => (
    <RequirePerm perm="staff.view">
      <Team />
    </RequirePerm>
  ),
});

const DEPARTMENTS = [
  "School Administration",
  "Academic Department",
  "Hifz Department",
  "Human Resources & Administration",
  "Finance & Parent Relations",
];
const TYPES: Employee["employeeType"][] = ["Academic", "Admin", "Support Staff"];

function Team() {
  const me = useEmployeeCtx();
  const state = useHR((s) => s);
  const canManage = can(me, "staff.manage", state);
  // Today's check-ins and the resignation records are on the school server.
  const hrKnown = !!useHrData().data;
  const checkins = usePayroll((s) => s.people?.checkins);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Employee | null>(null);

  // The server directory is the source of truth: merge it into this browser's cache on open.
  // If the server cannot be reached, the browser keeps what it has and says so.
  useEffect(() => {
    listStaffDirectoryFn()
      .then((entries) =>
        hr.upsertEmployees(
          entries.map((e) =>
            mergeServerStaff(
              getEmployee(e.record.id) ?? undefined,
              e.record,
              e.hasLogin ? e.loginActive : undefined,
            ),
          ),
        ),
      )
      .catch((err: unknown) => toast.error(errorText(err)));
  }, []);
  const list = state.employees.filter((e) =>
    `${e.name} ${e.id} ${e.designation} ${e.department}`.toLowerCase().includes(q.toLowerCase()),
  );
  const today = isoDate();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Staff"
        subtitle={`${state.employees.length} employees`}
        action={
          canManage && (
            <Button
              onClick={() => setEditing(blank(hr.nextEmployeeId()))}
              className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
            >
              <Plus className="size-4" /> Add staff
            </Button>
          )
        }
      />
      {canManage && <ServerLogins isSuper={me.role === "super_admin"} meId={me.id} />}
      <div className="relative">
        <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, ID, designation…"
          className="h-12 rounded-xl bg-card pl-10"
        />
      </div>
      <Card>
        <div className="divide-y">
          {list.map((e) => {
            const t = attendanceLog(e, checkins?.[e.id]).find((r) => r.date === today);
            return (
              <div key={e.id} className="flex items-center gap-3 py-3.5">
                {e.profile?.photo ? (
                  <img
                    src={e.profile.photo}
                    alt={e.name}
                    className="size-10 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-accent-foreground">
                    {e.name
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{e.name}</p>
                    <Pill
                      tone={
                        e.role === "super_admin"
                          ? "danger"
                          : e.role === "hr_admin"
                            ? "brand"
                            : "info"
                      }
                    >
                      {ROLE_LABEL[e.role]}
                    </Pill>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {e.profile?.title ? `${e.profile.title} ` : ""}
                    {e.id} · {e.designation} · {e.department}
                    {e.profile?.stage ? ` · ${e.profile.stage}` : ""}
                  </p>
                </div>
                <div className="hidden text-right text-xs sm:block">
                  <p className="text-muted-foreground">Today</p>
                  <p className="font-medium">
                    {t ? `In ${t.inTime}` : hrKnown ? "Not checked in" : "—"}
                  </p>
                </div>
                {canManage && (e.role !== "super_admin" || me.role === "super_admin") && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(e)}
                    aria-label={`Edit ${e.name}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      {editing && (
        <EmployeeDialog
          emp={editing}
          isNew={!state.employees.some((x) => x.id === editing.id)}
          allowSuper={me.role === "super_admin"}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function blank(id: string): Employee {
  return {
    id,
    password: "",
    role: "teacher",
    employeeType: "Academic",
    name: "",
    designation: "",
    department: DEPARTMENTS[1]!,
    reportsTo: "",
    phone: "",
    email: "",
    joined: today(),
    workingHours: "08:00-16:00",
    leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
    jobSummary: "",
    responsibilities: [],
    checklist: [],
    kpis: [
      { id: "k1", name: "Daily checklist completion", target: "≥ 95%", weight: 100, score: 0 },
    ],
    history: [],
  };
}

const errorText = (e: unknown) =>
  e instanceof Error && !e.message.startsWith("[")
    ? e.message
    : "Could not save. Check the fields.";

function EmployeeDialog({
  emp,
  isNew,
  allowSuper,
  onClose,
}: {
  emp: Employee;
  isNew: boolean;
  allowSuper: boolean;
  onClose: () => void;
}) {
  const [e, setE] = useState<Employee>(emp);
  const employees = useHR((s) => s.employees);
  const [resp, setResp] = useState(emp.responsibilities.join("\n"));
  const set = <K extends keyof Employee>(k: K, v: Employee[K]) => setE((p) => ({ ...p, [k]: v }));
  // The selector follows the same rule as the server: only a Super Admin sees Super Admin-only roles.
  const roles: Role[] = assignableRolesFor(allowSuper ? "super_admin" : "hr_admin", [
    "super_admin",
    "hr_admin",
    "teacher",
    "head_accountant",
    "accountant",
    "canteen_cashier",
    "staff",
  ]);
  // Keep the person's own role in the list, so the selector never shows a different one.
  if (!roles.includes(emp.role)) roles.push(emp.role);
  const [start = "08:00", end = "16:00"] = e.workingHours.split("-");

  const [saving, setSaving] = useState(false);

  const save = async () => {
    const id = isNew ? e.id.trim().toUpperCase() || hr.nextEmployeeId() : e.id;
    const pr = e.profile;
    if (
      pr &&
      ((pr.traineeFrom && pr.traineeTo && pr.traineeTo < pr.traineeFrom) ||
        (pr.probationFrom && pr.probationTo && pr.probationTo < pr.probationFrom))
    ) {
      toast.error("End date cannot be before start date");
      return;
    }
    if (pr?.nid && !/^\d{10}$|^\d{13}$|^\d{17}$/.test(pr.nid)) {
      toast.error("NID must be 10, 13 or 17 digits");
      return;
    }
    if (isNew && employees.some((x) => x.id.toUpperCase() === id)) {
      toast.error(`Employee ID ${id} already exists`);
      return;
    }
    const problem = isNew ? null : joiningDateProblem(id, e.joined);
    if (problem) {
      toast.error(problem);
      return;
    }
    const responsibilities = resp
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const cached: Employee = { ...e, id, responsibilities };

    // The server saves first (new person: insert; existing: update). The browser cache follows only on success.
    setSaving(true);
    try {
      const record = toStaffRecord(cached);
      const r = isNew
        ? await createStaffDirectoryFn({ data: { record } })
        : await updateStaffProfileFn({ data: { employeeId: id, record } });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      hr.upsertEmployee(cached);
      toast.success(
        isNew
          ? `${e.name} added (${id}). Create their login above so they can sign in.`
          : "Staff record saved on the server",
      );
      onClose();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };
  const updDuty = (i: number, p: Partial<ChecklistItem>) =>
    set(
      "checklist",
      e.checklist.map((c, j) => (j === i ? { ...c, ...p } : c)),
    );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-primary">
            {isNew ? "Add staff" : `Edit ${emp.name}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          <Section title="Basic information">
            <F label={isNew ? "Employee ID (auto — editable)" : "Employee ID"}>
              <Input
                value={e.id}
                disabled={!isNew}
                placeholder={hr.nextEmployeeId()}
                onChange={(v) => set("id", v.target.value)}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Full name">
              <Input
                value={e.name}
                onChange={(v) => set("name", v.target.value)}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Employee type">
              <Sel
                value={e.employeeType}
                options={TYPES}
                onChange={(v) => set("employeeType", v as Employee["employeeType"])}
              />
            </F>
            <F label="Access role">
              <Sel
                value={e.role}
                options={roles}
                labels={ROLE_LABEL}
                onChange={(v) => set("role", v as Role)}
              />
            </F>
            <F label="Designation">
              <Input
                value={e.designation}
                onChange={(v) => set("designation", v.target.value)}
                placeholder="e.g. Class Teacher"
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Department">
              <Sel
                value={e.department}
                options={DEPARTMENTS}
                onChange={(v) => set("department", v)}
              />
            </F>
            <F label="Reports to">
              <Input
                value={e.reportsTo}
                onChange={(v) => set("reportsTo", v.target.value)}
                className="h-11 rounded-xl"
              />
            </F>
            <DateField label="Joining date" value={e.joined} onChange={(v) => set("joined", v)} />
            <F label="Phone">
              <Input
                value={e.phone}
                onChange={(v) => set("phone", v.target.value)}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Email">
              <Input
                type="email"
                value={e.email}
                onChange={(v) => set("email", v.target.value)}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Office start">
              <Input
                type="time"
                value={start}
                onChange={(v) => set("workingHours", `${v.target.value}-${end}`)}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Office end">
              <Input
                type="time"
                value={end}
                onChange={(v) => set("workingHours", `${start}-${v.target.value}`)}
                className="h-11 rounded-xl"
              />
            </F>
            {e.role === "teacher" && (
              <F label="Assigned class">
                <Input
                  value={e.assignedClass ?? ""}
                  onChange={(v) => set("assignedClass", v.target.value || undefined)}
                  placeholder="Grade 4-A"
                  className="h-11 rounded-xl"
                />
              </F>
            )}
          </Section>

          <ProfileSections p={e.profile ?? blankProfile()} onChange={(p) => set("profile", p)} />

          <Section title="Yearly leave allowance">
            {(Object.keys(e.leaveQuota) as (keyof Employee["leaveQuota"])[]).map((t) => (
              <F key={t} label={`${t} (days)`}>
                <Input
                  type="number"
                  min={0}
                  value={e.leaveQuota[t]}
                  onChange={(v) =>
                    set("leaveQuota", { ...e.leaveQuota, [t]: Number(v.target.value) })
                  }
                  className="h-11 rounded-xl"
                />
              </F>
            ))}
          </Section>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-primary">Job description</h3>
            <Textarea
              value={e.jobSummary}
              onChange={(v) => set("jobSummary", v.target.value)}
              placeholder="Short summary of the role"
              className="rounded-xl"
            />
            <Textarea
              value={resp}
              onChange={(v) => setResp(v.target.value)}
              placeholder="Key responsibilities — one per line"
              className="min-h-28 rounded-xl"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-primary">Daily duties (checklist)</h3>
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() =>
                  set("checklist", [
                    ...e.checklist,
                    { id: "t" + Date.now(), title: "", proof: "check" },
                  ])
                }
              >
                <Plus className="size-4" /> Add duty
              </Button>
            </div>
            {e.checklist.length === 0 && (
              <p className="text-xs text-muted-foreground">No daily duties yet.</p>
            )}
            {e.checklist.map((c, i) => (
              <div key={c.id} className="flex gap-2">
                <Input
                  value={c.title}
                  onChange={(v) => updDuty(i, { title: v.target.value })}
                  placeholder="Duty"
                  className="h-11 flex-1 rounded-xl"
                />
                <Sel
                  value={c.proof}
                  options={["check", "note", "file"]}
                  labels={{ check: "Tick", note: "Note", file: "File" }}
                  onChange={(v) => updDuty(i, { proof: v as ChecklistItem["proof"] })}
                  className="w-28"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    set(
                      "checklist",
                      e.checklist.filter((_, j) => j !== i),
                    )
                  }
                  aria-label="Remove duty"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>

          <Button
            disabled={!e.name.trim() || !e.designation.trim() || saving}
            onClick={save}
            className="h-11 w-full rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
          >
            {isNew ? "Add staff" : "Save changes"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const STAGES: StaffProfile["stage"][] = ["Trainee", "Probation", "Permanent", "Contract"];

function resizePhoto(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = 240 / Math.max(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * Math.min(1, s));
      c.height = Math.round(img.height * Math.min(1, s));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

function ProfileSections({
  p,
  onChange,
}: {
  p: StaffProfile;
  onChange: (p: StaffProfile) => void;
}) {
  const u = <K extends keyof StaffProfile>(k: K, v: StaffProfile[K]) => onChange({ ...p, [k]: v });
  type TextField = Exclude<keyof StaffProfile, "stage" | "experience">;
  const txt = (k: TextField, label: string, ph = "") => (
    <F label={label}>
      <Input
        value={p[k]}
        placeholder={ph}
        onChange={(v) => u(k, v.target.value)}
        className="h-11 rounded-xl"
      />
    </F>
  );
  const date = (k: TextField, label: string) => (
    <DateField label={label} value={p[k]} onChange={(v) => u(k, v)} />
  );
  const exp = (i: number, patch: Partial<StaffProfile["experience"][number]>) =>
    u(
      "experience",
      p.experience.map((x, j) => (j === i ? { ...x, ...patch } : x)),
    );
  return (
    <>
      <Section title="Office file">
        <div className="flex items-center gap-4 sm:col-span-2">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border bg-muted text-xs text-muted-foreground">
            {p.photo ? (
              <img src={p.photo} alt="Staff photo" className="size-full object-cover" />
            ) : (
              "No photo"
            )}
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Staff photo (JPG/PNG)</Label>
            <div className="flex gap-2">
              <Input
                type="file"
                accept="image/png,image/jpeg"
                className="h-11 rounded-xl"
                onChange={async (v) => {
                  const f = v.target.files?.[0];
                  if (!f) return;
                  if (f.size > 5_000_000) return void toast.error("Photo must be under 5 MB");
                  try {
                    u("photo", await resizePhoto(f));
                  } catch {
                    toast.error("Could not read this image");
                  }
                }}
              />
              {p.photo && (
                <Button variant="ghost" onClick={() => u("photo", "")}>
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>
        <F label="Title">
          <Sel
            value={p.title}
            options={["", "Mr.", "Ms.", "Mrs.", "Dr.", "Maulana", "Hafez", "Ustaz", "Ustaza"]}
            onChange={(v) => u("title", v)}
          />
        </F>
        {txt("fileNo", "File number", "e.g. HR-2026-014")}
        <F label="School / campus">
          <Sel
            value={p.campus}
            options={["Campus-1", "Old Campus"]}
            onChange={(v) => u("campus", v)}
          />
        </F>
        {txt("subject", "Assigned subject", "e.g. Mathematics")}
      </Section>

      <Section title="Employment stage">
        <F label="Current stage">
          <Sel
            value={p.stage}
            options={STAGES}
            onChange={(v) => u("stage", v as StaffProfile["stage"])}
          />
        </F>
        {date("permanentOn", "Permanent from")}
        {date("traineeFrom", "Trainee start")}
        {date("traineeTo", "Trainee end")}
        {date("probationFrom", "Probation start")}
        {date("probationTo", "Probation end")}
      </Section>

      <Section title="Personal information">
        <F label="Gender">
          <Sel value={p.gender} options={["", "Male", "Female"]} onChange={(v) => u("gender", v)} />
        </F>
        {date("dob", "Date of birth")}
        <F label="Blood group">
          <Sel value={p.bloodGroup} options={BLOOD} onChange={(v) => u("bloodGroup", v)} />
        </F>
        <F label="Religion">
          <Sel
            value={p.religion}
            options={["", "Islam", "Hinduism", "Buddhism", "Christianity"]}
            onChange={(v) => u("religion", v)}
          />
        </F>
        {txt("nationality", "Nationality")}
        <F label="Marital status">
          <Sel
            value={p.marital}
            options={["", "Single", "Married", "Widowed", "Divorced"]}
            onChange={(v) => u("marital", v)}
          />
        </F>
        {txt("nid", "NID number")}
        {txt("birthCert", "Birth certificate number")}
        <div className="sm:col-span-2">
          {txt(
            "qualification",
            "Educational qualification",
            "e.g. M.A. in English, Dhaka University",
          )}
        </div>
        <F label="Present address">
          <Textarea
            value={p.presentAddress}
            onChange={(v) => u("presentAddress", v.target.value)}
            className="rounded-xl"
          />
        </F>
        <F label="Permanent address">
          <Textarea
            value={p.permanentAddress}
            onChange={(v) => u("permanentAddress", v.target.value)}
            className="rounded-xl"
          />
        </F>
      </Section>

      <Section title="Guardian / emergency contact">
        {txt("guardianName", "Guardian name")}
        {txt("guardianRelation", "Relation", "e.g. Father, Spouse")}
        {txt("guardianNid", "Guardian NID")}
        {txt("guardianPhone", "Guardian phone")}
      </Section>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-primary">Previous work experience</h3>
          <Button
            size="sm"
            variant="outline"
            className="rounded-lg"
            onClick={() =>
              u("experience", [...p.experience, { org: "", position: "", from: "", to: "" }])
            }
          >
            <Plus className="size-4" /> Add experience
          </Button>
        </div>
        {p.experience.length === 0 && (
          <p className="text-xs text-muted-foreground">No previous institution added.</p>
        )}
        {p.experience.map((x, i) => (
          <div key={i} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_auto]">
            <Input
              value={x.org}
              onChange={(v) => exp(i, { org: v.target.value })}
              placeholder="Institution"
              className="h-11 rounded-xl"
            />
            <Input
              value={x.position}
              onChange={(v) => exp(i, { position: v.target.value })}
              placeholder="Position"
              className="h-11 rounded-xl"
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                u(
                  "experience",
                  p.experience.filter((_, j) => j !== i),
                )
              }
              aria-label="Remove experience"
            >
              <Trash2 className="size-4" />
            </Button>
            <DateField label="From" value={x.from} onChange={(v) => exp(i, { from: v })} />
            <DateField label="To" value={x.to} onChange={(v) => exp(i, { to: v })} />
          </div>
        ))}
        <F label="Special achievements">
          <Textarea
            value={p.achievements}
            onChange={(v) => u("achievements", v.target.value)}
            placeholder="Awards, certifications, Hifz completion…"
            className="rounded-xl"
          />
        </F>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-primary">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}
type ServerAccount = Awaited<ReturnType<typeof listStaffAccountsFn>>[number];
type ShownPassword = { name: string; employeeId: string; password: string };

/** Server logins (the database): create a login and reset a password. The password is shown once. */
function ServerLogins({ isSuper, meId }: { isSuper: boolean; meId: string }) {
  const [rows, setRows] = useState<ServerAccount[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<ShownPassword | null>(null);
  const blankForm = { employeeId: "", name: "", role: "teacher", username: "" };
  const [form, setForm] = useState(blankForm);
  const anchor = useRef<HTMLDivElement>(null);
  // Settings → User Settings redirects here: bring the card into view.
  useEffect(() => {
    if (window.location.hash === "#staff-logins") anchor.current?.scrollIntoView();
  }, []);
  const actorRole = isSuper ? "super_admin" : "hr_admin";
  const roles = assignableRolesFor(actorRole, Object.keys(ROLE_LABEL) as Role[]);
  /** The server refuses role and password changes on these for anyone but a Super Admin. */
  const locked = (role: string) => holderRoleProblem(actorRole, role) !== null;

  useEffect(() => {
    listStaffAccountsFn()
      .then(setRows)
      .catch(() => toast.error("Could not load server logins"));
  }, []);

  const reload = () =>
    listStaffAccountsFn()
      .then(setRows)
      .catch(() => toast.error("Could not load server logins"));

  const create = async () => {
    setBusy(true);
    try {
      const r = await createStaffAccountFn({
        data: { ...form, username: form.username.trim() || null },
      });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setShown({ name: form.name.trim(), employeeId: r.employeeId, password: r.password });
      setForm(blankForm);
      setAdding(false);
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const reset = async (a: ServerAccount) => {
    if (!window.confirm(`Reset the password of ${a.name}? The old password stops working at once.`))
      return;
    setBusy(true);
    try {
      const r = await resetStaffAccountPasswordFn({ data: { employeeId: a.employeeId } });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setShown({ name: a.name, employeeId: r.employeeId, password: r.password });
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const changeRole = async (a: ServerAccount, role: string) => {
    setBusy(true);
    try {
      const r = await changeStaffRoleFn({ data: { employeeId: a.employeeId, role } });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      hr.syncServerStaff({ employeeId: a.employeeId, name: a.name, role });
      toast.success(`${a.name} is now ${ROLE_LABEL[role as Role] ?? role}`);
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleLogin = async (a: ServerAccount) => {
    const active = !a.loginActive;
    const verb = active ? "turn on" : "turn off";
    if (!window.confirm(`Do you want to ${verb} the login of ${a.name}?`)) return;
    setBusy(true);
    try {
      const r = await setStaffLoginActiveFn({ data: { employeeId: a.employeeId, active } });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(`${a.name}'s login is ${active ? "on" : "off"}`);
      await reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="staff-logins" ref={anchor} className="scroll-mt-24">
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-primary">Staff logins</h2>
            <p className="text-sm text-muted-foreground">
              Stored on the school server. This is the only place to create, turn off or reset a
              staff login.
            </p>
          </div>
          {!adding && (
            <Button
              onClick={() => setAdding(true)}
              disabled={busy}
              className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
            >
              <Plus className="size-4" /> Create login
            </Button>
          )}
        </div>

        {shown && (
          <div className="space-y-2 rounded-xl bg-cream/70 p-4 text-sm">
            <p>
              New password for <strong>{shown.name}</strong> ({shown.employeeId}):{" "}
              <code className="font-mono font-semibold select-all">{shown.password}</code>
            </p>
            <p className="text-xs text-muted-foreground">
              Shown only once. Give it to them in person. Write it down now; it cannot be shown
              again.
            </p>
            <Button variant="outline" className="h-9 rounded-xl" onClick={() => setShown(null)}>
              Done
            </Button>
          </div>
        )}

        {adding && (
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Employee ID">
              <Input
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Full name">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="h-11 rounded-xl"
              />
            </F>
            <F label="Role">
              <Sel
                value={form.role}
                options={roles}
                labels={ROLE_LABEL}
                onChange={(v) => setForm({ ...form, role: v })}
              />
            </F>
            <F label="Username (optional)">
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="h-11 rounded-xl"
              />
            </F>
            <div className="flex gap-2 sm:col-span-2">
              <Button
                onClick={create}
                disabled={busy}
                className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
              >
                Create login
              </Button>
              <Button
                variant="outline"
                className="h-11 rounded-xl"
                onClick={() => setAdding(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {rows === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No server logins yet.</p>
        ) : (
          <div className="divide-y">
            {rows.map((a) => (
              <div key={a.employeeId} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 grow basis-full xl:basis-48">
                  <p className="truncate font-medium">{a.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {a.employeeId} · {ROLE_LABEL[a.role as Role] ?? a.role}
                    {a.username ? ` · ${a.username}` : ""}
                    {!a.loginActive || a.status !== "active" ? " · turned off" : ""}
                  </p>
                </div>
                <Sel
                  value={a.role}
                  options={roles.includes(a.role as Role) ? roles : [...roles, a.role]}
                  labels={ROLE_LABEL}
                  disabled={busy || a.employeeId === meId || locked(a.role)}
                  onChange={(v) => changeRole(a, v)}
                  className="sm:w-52"
                />
                <Button
                  variant="outline"
                  disabled={
                    busy ||
                    a.employeeId === meId ||
                    (a.role === "super_admin" && !isSuper) ||
                    (!a.loginActive && locked(a.role))
                  }
                  onClick={() => toggleLogin(a)}
                  className="h-9 rounded-xl"
                >
                  {a.loginActive ? "Turn off" : "Turn on"}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || locked(a.role)}
                  onClick={() => reset(a)}
                  className="h-9 rounded-xl"
                >
                  Reset password
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Label className="block space-y-1.5 font-normal">
      <span className="block text-xs font-medium">{label}</span>
      {children}
    </Label>
  );
}
function Sel({
  value,
  options,
  labels,
  onChange,
  className = "",
  disabled = false,
}: {
  value: string;
  options: readonly string[];
  labels?: Record<string, string>;
  onChange: (v: string) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn("h-11 w-full rounded-xl border bg-background px-3 text-sm", className)}
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {labels?.[o] ?? o}
        </option>
      ))}
    </select>
  );
}
