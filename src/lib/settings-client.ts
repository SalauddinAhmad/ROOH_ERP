// Browser side of the four settings screens. The school server is the only source, and every write
// goes there first; the screen then reloads what it holds. The old browser copy is not read or changed.
import { sessionKeyStore, writeOnce } from "./canteen-write";
import { createServerList } from "./server-list";
import {
  archiveSettingFn,
  loadSettingsFn,
  savePeriodFn,
  savePrefixFn,
  saveSchoolFn,
  saveSessionFn,
} from "./settings.functions";
import {
  emailProblem,
  periodProblem,
  prefixProblem,
  sessionProblem,
  type IdPrefix,
  type School,
  type Session,
  type SettingsList,
} from "./settings-rules";
import type { SettingsResult } from "./settings.server";

const list = createServerList(() => loadSettingsFn());
const keys = sessionKeyStore();

export const useServerSettings = list.use;
export const refreshSettings = list.refresh;

export const activeSessionName = (sessions: readonly Session[] | undefined) =>
  sessions?.find((s) => s.active)?.name ?? "";

const NOT_LOADED = "The settings have not loaded from the school server yet";

/** Null when the server saved it; otherwise the sentence to show. The screen reloads either way. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<SettingsResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, { settings: details }, call, () => crypto.randomUUID());
  await list.refresh();
  return out.kind === "saved" ? null : out.message;
}

/** The checks here only save a round trip; the server repeats every one of them. */
export const settingsApi = {
  async saveSchool(x: Omit<School, "id"> & { id?: string | undefined }): Promise<string | null> {
    if (!x.name.trim()) return "Enter the school name";
    const badEmail = emailProblem(x.email);
    if (badEmail) return badEmail;
    const input = {
      id: x.id,
      name: x.name.trim(),
      type: x.type,
      phone: x.phone,
      email: x.email,
      address: x.address,
      active: x.active,
    };
    return send({ school: input }, (idempotencyKey) =>
      saveSchoolFn({ data: { ...input, idempotencyKey } }),
    );
  },
  async saveSession(x: {
    id?: string | undefined;
    start: string;
    end: string;
    active: boolean;
  }): Promise<string | null> {
    const data = list.get().data;
    if (!data) return NOT_LOADED;
    const problem = sessionProblem(x.start, x.end, data.sessions, x.id);
    if (problem) return problem;
    const input = { id: x.id, startsOn: x.start, endsOn: x.end, active: x.active };
    return send({ session: input }, (idempotencyKey) =>
      saveSessionFn({ data: { ...input, idempotencyKey } }),
    );
  },
  async savePrefix(x: {
    id?: string | undefined;
    type: IdPrefix["type"];
    prefix: string;
    session: string;
  }): Promise<string | null> {
    const data = list.get().data;
    if (!data) return NOT_LOADED;
    if (!x.session) return "Set an active session first (Settings → Session)";
    const prefix = x.prefix.trim().toUpperCase();
    const problem = prefixProblem(prefix);
    if (problem) return problem;
    // Adding never replaces a saved prefix by surprise: it is changed with Edit.
    if (data.prefixes.some((p) => p.type === x.type && p.session === x.session && p.id !== x.id))
      return `${x.type} prefix already set for ${x.session}`;
    const input = { id: x.id, type: x.type, prefix, sessionName: x.session };
    return send({ prefix: input }, (idempotencyKey) =>
      savePrefixFn({ data: { ...input, idempotencyKey } }),
    );
  },
  async savePeriod(x: {
    id?: string | undefined;
    name: string;
    start: string;
    end: string;
    session: string;
  }): Promise<string | null> {
    if (!x.session) return "Set an active session first (Settings → Session)";
    const problem = periodProblem(x.name, x.start, x.end);
    if (problem) return problem;
    const input = {
      id: x.id,
      name: x.name.trim(),
      startTime: x.start,
      endTime: x.end,
      sessionName: x.session,
    };
    return send({ period: input }, (idempotencyKey) =>
      savePeriodFn({ data: { ...input, idempotencyKey } }),
    );
  },
  /** Archives the row. Nothing is deleted. */
  remove(kind: SettingsList, id: string): Promise<string | null> {
    return send({ archive: kind, id }, (idempotencyKey) =>
      archiveSettingFn({ data: { list: kind, id, idempotencyKey } }),
    );
  },
};
