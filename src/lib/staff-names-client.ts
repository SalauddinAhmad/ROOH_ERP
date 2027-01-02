// Staff names for pickers, from the school server; kept in memory only.
import { createServerList } from "./server-list";
import { staffNamesFn } from "./staff-names.functions";
import type { StaffName } from "./staff-names.server";

const list = createServerList<StaffName[]>(() => staffNamesFn());
const NONE: StaffName[] = [];

export function useStaffNames() {
  const { data, failed } = list.use();
  const staff = data ?? NONE;
  return {
    staff,
    /** For pickers: people who still work here. */
    options: staff
      .filter((e) => e.active)
      .map((e) => ({ value: e.id, label: `${e.name} (${e.id})` })),
    loading: data === null && !failed,
    failed,
    load: () => void list.refresh(),
  };
}
