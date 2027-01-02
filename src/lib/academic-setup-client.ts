// Browser side of the academic setup. The server is the only source: what is shown is kept in memory
// for this page session, never in browser storage, and is empty until the server answers. Every write
// goes to the server first, and the screen then reloads what the server holds.
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
  addPeriodFn,
  addSectionFn,
  addSubjectFn,
  academicDataFn,
  approveSectionFn,
  approveSubjectFn,
  archiveAcademicFn,
  editSubjectFn,
  guardianAcademicsFn,
  markSubstituteDoneFn,
  removeSectionFn,
  removeSubjectFn,
  saveExtraClassFn,
  saveMeetingFn,
  saveRoutineSlotFn,
  saveSubstituteFn,
  saveWeeklyPlanFn,
  setClassStaffFn,
  setSectionOrderFn,
  setSubjectEligibleFn,
  updatePeriodFn,
  type ClassStaffInput,
  type ExtraInput,
  type SectionNewInput,
  type SlotInput,
  type SubjectInput,
  type SubjectNewInput,
  type SubstituteFormInput,
  type WeeklyInput,
} from "./academic-setup.functions";
import type {
  AcademicData,
  GuardianAcademics,
  RemovableKind,
  RoutineSlotInput,
  SetupResult,
  SubjectFields,
} from "./academic-setup.server";
import type {
  ClassSection,
  ExtraClass,
  Meeting,
  SubstituteInput,
  WeeklyPlan,
} from "./academic-setup-rules";

export type { AcademicData, GuardianAcademics };

const EMPTY: AcademicData = {
  sections: [],
  staff: [],
  subjects: [],
  periods: [],
  routine: {},
  weekly: [],
  substitutes: [],
  extras: [],
  meetings: [],
};

let data: AcademicData = EMPTY;
const listeners = new Set<() => void>();
/** Only the answer to the newest request is shown; an older one can arrive later. */
let newest = 0;
let mounting: Promise<void> | null = null;

const publish = (next: AcademicData) => {
  data = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";

/** Fetches again. A refused or unreachable server empties the screen and says so. */
export async function refreshAcademics(): Promise<void> {
  const mine = ++newest;
  try {
    const next = await academicDataFn();
    if (mine === newest) publish(next);
  } catch {
    if (mine !== newest) return;
    publish(EMPTY);
    toast.error("Could not load academic data from the school server", { id: "academics-load" });
  }
}

/** Staff screens. The portal has its own read (useGuardianAcademics) and never asks for this one. */
export function useAcademics<T>(select: (d: AcademicData) => T): T {
  const value = useSyncExternalStore(
    subscribe,
    () => data,
    () => EMPTY,
  );
  useEffect(() => {
    if (window.location.pathname.startsWith("/portal")) return;
    mounting ??= refreshAcademics().finally(() => {
      mounting = null;
    });
  }, []);
  return select(value);
}

/** Guardian portal: the signed-in student's class. Null until answered, or when not signed in. */
export function useGuardianAcademics(): GuardianAcademics | null {
  const [got, setGot] = useState<GuardianAcademics | null>(null);
  useEffect(() => {
    let live = true;
    void guardianAcademicsFn()
      .then((r) => {
        if (live) setGot(r);
      })
      .catch(() => {
        if (!live) return;
        setGot(null);
        toast.error("Could not load academic data from the school server", {
          id: "academics-load",
        });
      });
    return () => {
      live = false;
    };
  }, []);
  return got;
}

/** Null when the server saved it; otherwise the sentence to show. The screen reloads either way. */
async function send(call: () => Promise<SetupResult>): Promise<string | null> {
  let result: SetupResult;
  try {
    result = await call();
  } catch (e) {
    return errorText(e);
  }
  await refreshAcademics();
  return result.ok ? null : result.message;
}

const archive = (kind: RemovableKind, id: string) =>
  send(() => archiveAcademicFn({ data: { kind, id } }));

/** The screens hold class, session and day as plain text; the server function checks every value. */
export const academicSetup = {
  addSection: (d: Omit<ClassSection, "id" | "approved" | "schoolType">) =>
    send(() => addSectionFn({ data: d as SectionNewInput })),
  approveSection: (id: string) => send(() => approveSectionFn({ data: { id } })),
  setSectionOrder: (id: string, order: number) =>
    send(() => setSectionOrderFn({ data: { id, order } })),
  removeSection: (id: string) => send(() => removeSectionFn({ data: { id } })),
  setClassStaff: (d: Omit<ClassStaffInput, "className"> & { className: string }) =>
    send(() => setClassStaffFn({ data: d as ClassStaffInput })),
  addSubject: (d: SubjectFields & { session: string }) =>
    send(() => addSubjectFn({ data: d as SubjectNewInput })),
  editSubject: (id: string, d: SubjectFields) =>
    send(() => editSubjectFn({ data: { id, ...(d as SubjectInput) } })),
  setSubjectEligible: (id: string, examEligible: boolean) =>
    send(() => setSubjectEligibleFn({ data: { id, examEligible } })),
  approveSubject: (id: string) => send(() => approveSubjectFn({ data: { id } })),
  removeSubject: (id: string) => send(() => removeSubjectFn({ data: { id } })),
  addPeriod: () => send(() => addPeriodFn()),
  updatePeriod: (no: number, patch: { start?: string; end?: string }) =>
    send(() => updatePeriodFn({ data: { no, ...patch } })),
  saveRoutineSlot: (d: RoutineSlotInput) => send(() => saveRoutineSlotFn({ data: d as SlotInput })),
  saveWeekly: (d: Omit<WeeklyPlan, "id">) =>
    send(() => saveWeeklyPlanFn({ data: d as WeeklyInput })),
  removeWeekly: (id: string) => archive("weekly", id),
  saveSubstitute: (d: SubstituteInput & { id?: string }) =>
    send(() => saveSubstituteFn({ data: d as SubstituteFormInput })),
  markSubstitute: (id: string) => send(() => markSubstituteDoneFn({ data: { id } })),
  removeSubstitute: (id: string) => archive("substitute", id),
  saveExtra: (d: Omit<ExtraClass, "id" | "by">) =>
    send(() => saveExtraClassFn({ data: d as ExtraInput })),
  removeExtra: (id: string) => archive("extra", id),
  saveMeeting: (d: Omit<Meeting, "id"> & { id?: string }) => send(() => saveMeetingFn({ data: d })),
  removeMeeting: (id: string) => archive("meeting", id),
};
