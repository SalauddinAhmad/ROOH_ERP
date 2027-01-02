// One generator for every HR letter (Letters, NOC, Experience Certificate).
import { useState } from "react";
import { toast } from "sonner";
import { Eye, Trash2 } from "lucide-react";
import { Card } from "./ui";
import { DataTable, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { HRPage, LetterDoc, empOptions, useStaff } from "./hr-ui";
import type { Employee } from "@/lib/staff-data";
import { usePayroll, type Letter } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { fmtDate } from "@/lib/portal-data";
import { printPad } from "@/lib/print-pad";
import { isoDate } from "@/lib/dates";

/** Starting text for each letter type; HR edits it before generating. */
function template(kind: string, e: Employee, start: string) {
  const who = `${e.name} (ID ${e.id}), ${e.designation}, ${e.department}`;
  const T: Record<string, string> = {
    "Show cause": `It has come to the management's notice that you, ${who}, have not followed the school's code of conduct.\nYou are requested to explain in writing within three working days why disciplinary action should not be taken against you.`,
    Appointment: `We are pleased to appoint you, ${e.name}, as ${e.designation} in the ${e.department} of ROOH International School, effective from ${fmtDate(e.joined)}.\nYour office hours are ${e.workingHours}. Other terms follow the school's HR policy.`,
    Confirmation: `We are pleased to confirm your employment, ${who}, after successful completion of the probation period.\nWe look forward to your continued contribution.`,
    Warning: `This letter is a formal warning to ${who} regarding repeated breaches of school policy.\nFurther breaches may lead to stronger disciplinary action.`,
    Terminate: `With regret, the management has decided to end the employment of ${who}.\nPlease complete clearance with all departments. Your final settlement will follow school policy.`,
    "NOC General": `This is to certify that ${who}, is employed at ROOH International School since ${fmtDate(e.joined)}.\nThe school has no objection to the purpose stated in the request.`,
    "NOC Medical Purpose": `This is to certify that ${who}, is employed at ROOH International School.\nThe school has no objection to the employee taking medical treatment from ${fmtDate(start)}.`,
    "NOC Abroad": `This is to certify that ${who}, is employed at ROOH International School.\nThe school has no objection to the employee travelling abroad from ${fmtDate(start)} during approved leave.`,
    "Experience Certificate": `This is to certify that ${e.name} worked at ROOH International School as ${e.designation} in the ${e.department} from ${fmtDate(e.joined)}.\nDuring this period we found the employee sincere, punctual and dedicated. We wish every success in the future.`,
  };
  return T[kind] ?? "";
}

export function LetterPage({
  title,
  subtitle,
  kinds,
  withStart,
}: {
  title: string;
  subtitle: string;
  kinds: readonly string[];
  withStart?: boolean;
}) {
  const emps = useStaff();
  const letters = usePayroll((s) => s.letters).filter((l) => kinds.includes(l.kind));
  const today = isoDate();
  const [kind, setKind] = useState(kinds.length === 1 ? kinds[0]! : ""),
    [empId, setEmp] = useState(""),
    [date, setDate] = useState(today),
    [start, setStart] = useState(today);
  const [body, setBody] = useState(""),
    [sure, setSure] = useState(false),
    [view, setView] = useState<Letter | null>(null);
  const e = emps.find((x) => x.id === empId);
  const loadTemplate = () => {
    if (!e || !kind) return void toast.error("Choose the letter type and employee first");
    setBody(template(kind, e, start));
  };
  const generate = async () => {
    if (!e || !kind) return void toast.error("Choose the letter type and employee");
    if (!body.trim()) return void toast.error("Letter text is empty — click See Template");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    const err = await payrollServer.issueLetter({
      employeeId: e.id,
      kind,
      day: date,
      startDay: withStart ? start : null,
      body: body.slice(0, 4000),
    });
    if (err) return void toast.error(err);
    toast.success("Letter generated");
    setBody("");
    setSure(false);
  };
  const emp = (id: string) => emps.find((x) => x.id === id);
  return (
    <HRPage title={title} subtitle={subtitle}>
      <Card title="Generate letter">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {kinds.length > 1 && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Letter type</span>
                <select
                  value={kind}
                  onChange={(x) => setKind(x.target.value)}
                  className={inputCls}
                  aria-label="Letter type"
                >
                  <option value="">Select</option>
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Employee</span>
              <select
                value={empId}
                onChange={(x) => setEmp(x.target.value)}
                className={inputCls}
                aria-label="Employee"
              >
                <option value="">Select employee</option>
                {empOptions(emps).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <DateField label="Create Date" value={date} onChange={setDate} />
            {withStart && <DateField label="Start Date" value={start} onChange={setStart} />}
          </div>
          <div className="flex justify-end">
            <GhostBtn onClick={loadTemplate}>See Template</GhostBtn>
          </div>
          <textarea
            value={body}
            onChange={(x) => setBody(x.target.value)}
            rows={7}
            maxLength={4000}
            placeholder="Letter text — click See Template to start"
            aria-label="Letter text"
            className={`${inputCls} h-auto py-3 leading-relaxed`}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={sure}
              onChange={(x) => setSure(x.target.checked)}
              className="size-4 accent-brand"
            />{" "}
            Are you sure to submit?
          </label>
          <button
            type="button"
            onClick={generate}
            className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
          >
            Generate
          </button>
        </div>
      </Card>
      <Card title={`Issued (${letters.length})`}>
        <DataTable
          rowKey={(l) => l.id}
          rows={letters}
          empty="No letter issued yet"
          cols={[
            { label: "Date", cell: (l) => fmtDate(l.date) },
            {
              label: "Employee",
              cell: (l) => `${emp(l.empId)?.name ?? l.empId} (${l.empId})`,
              primary: true,
            },
            { label: "Type", cell: (l) => l.kind },
            {
              label: "Action",
              cell: (l) => (
                <div className="flex gap-1">
                  <GhostBtn onClick={() => setView(l)}>
                    <Eye className="inline size-4" /> View
                  </GhostBtn>
                  <GhostBtn
                    tone="danger"
                    onClick={async () => {
                      const err = await payrollServer.withdrawLetter(l.id);
                      if (err) toast.error(err);
                      else if (view?.id === l.id) setView(null);
                    }}
                  >
                    <Trash2 className="inline size-4" />
                  </GhostBtn>
                </div>
              ),
            },
          ]}
        />
      </Card>
      {view && (
        <div className="space-y-2">
          <div className="flex justify-end print:hidden">
            <GhostBtn
              onClick={() =>
                printPad({
                  title: view.kind,
                  subtitle: fmtDate(view.date),
                  tables: [
                    [
                      ["To", `${emp(view.empId)?.name ?? view.empId} (${view.empId})`],
                      ["Designation", emp(view.empId)?.designation ?? "—"],
                    ],
                    [["Letter"], [view.body]],
                  ],
                  signatures: ["Prepared (HR)", "Approved (MD)"],
                })
              }
            >
              Print on school pad
            </GhostBtn>
            <GhostBtn onClick={() => setView(null)}>Close</GhostBtn>
          </div>
          <LetterDoc
            title={view.kind}
            date={view.date}
            to={`To: ${emp(view.empId)?.name ?? view.empId} (${view.empId})`}
            body={view.body}
          />
        </div>
      )}
    </HRPage>
  );
}
