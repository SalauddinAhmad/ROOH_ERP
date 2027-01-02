// Branches and buildings from the school server. Forms and record screens read them from here.
import { useMemo } from "react";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import { createServerList } from "./server-list";
import {
  addBuildingFn,
  archiveBranchFn,
  archiveBuildingFn,
  loadBranchesFn,
  saveBranchFn,
} from "./settings.functions";
import type { BranchRow } from "./settings-rules";
import type { SettingsResult } from "./settings.server";

const list = createServerList<BranchRow[]>(() => loadBranchesFn());
const keys = sessionKeyStore();

export const refreshBranches = list.refresh;

/** The branches and buildings in use: archived ones are left out. */
export const inUse = (rows: readonly BranchRow[]) =>
  rows
    .filter((b) => !b.archived)
    .map((b) => ({ ...b, buildings: b.buildings.filter((x) => !x.archived) }));

/** "Branch · Building" for a saved record, archived ones included. "—" when it is not known. */
export function campusLabel(
  rows: readonly BranchRow[] | null,
  branchId: string,
  buildingId: string,
): string {
  const b = rows?.find((x) => x.id === branchId);
  return b ? `${b.name} · ${b.buildings.find((x) => x.id === buildingId)?.name ?? "—"}` : "—";
}

/** `branches` is empty until `loaded`, so a screen must not read empty as "there are none". */
export function useBranches() {
  const { data, failed } = list.use();
  const branches = useMemo(() => inUse(data ?? []), [data]);
  return { branches, all: data, loaded: data !== null, failed };
}

/** Null when the server saved it; otherwise the sentence to show. The list reloads either way. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<SettingsResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, { branches: details }, call, () => crypto.randomUUID());
  await list.refresh();
  return out.kind === "saved" ? null : out.message;
}

export const branchApi = {
  addBranch(name: string, address: string): Promise<string | null> {
    if (!name.trim()) return Promise.resolve("Enter a branch name");
    return send({ name, address }, (idempotencyKey) =>
      saveBranchFn({ data: { name, address, idempotencyKey } }),
    );
  },
  removeBranch(id: string): Promise<string | null> {
    return send({ archiveBranch: id }, (idempotencyKey) =>
      archiveBranchFn({ data: { id, idempotencyKey } }),
    );
  },
  addBuilding(branchId: string, name: string): Promise<string | null> {
    if (!name.trim()) return Promise.resolve("Enter a building name");
    return send({ branchId, name }, (idempotencyKey) =>
      addBuildingFn({ data: { branchId, name, idempotencyKey } }),
    );
  },
  removeBuilding(id: string): Promise<string | null> {
    return send({ archiveBuilding: id }, (idempotencyKey) =>
      archiveBuildingFn({ data: { id, idempotencyKey } }),
    );
  },
};
