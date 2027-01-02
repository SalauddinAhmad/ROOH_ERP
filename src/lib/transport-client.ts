// Browser side of school transport. The school server is the only source: what is shown is kept in
// memory for this page session, never in browser storage, and is null until the server answers.
// Every write goes to the server first, and the screen then reloads what it holds.
import { useCallback, useEffect, useState } from "react";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import type { WriteResult } from "./staff-write.server";
import { createServerList } from "./server-list";
import {
  archiveRouteFn,
  assignRiderFn,
  endRideFn,
  saveRouteFn,
  studentTransportFn,
  transportDataFn,
} from "./transport.functions";
import {
  routeProblem,
  type RiderKind,
  type RouteFields,
  type StudentRide,
  type TransportData,
} from "./transport-rules";

const list = createServerList<TransportData>(() => transportDataFn());
export const useTransport = list.use;
export const refreshTransport = list.refresh;
const keys = sessionKeyStore();

/** Null when the server saved it; otherwise the sentence to show. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<WriteResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await list.refresh();
  return out.kind === "saved" ? null : out.message;
}

export const transport = {
  async saveRoute(fields: RouteFields, id?: string): Promise<string | null> {
    const problem = routeProblem(fields);
    if (problem) return problem;
    const input = { ...fields, ...(id ? { id } : {}) };
    return send({ route: input }, (idempotencyKey) =>
      saveRouteFn({ data: { ...input, idempotencyKey } }),
    );
  },
  removeRoute(id: string): Promise<string | null> {
    return send({ removeRoute: id }, (idempotencyKey) =>
      archiveRouteFn({ data: { id, idempotencyKey } }),
    );
  },
  async assign(d: {
    routeId: string;
    kind: RiderKind;
    personId: string;
    checkpoint: string;
  }): Promise<string | null> {
    if (!d.routeId) return "Choose a route";
    return send({ assign: d }, (idempotencyKey) =>
      assignRiderFn({ data: { ...d, idempotencyKey } }),
    );
  },
  unassign(riderId: string): Promise<string | null> {
    return send({ endRide: riderId }, (idempotencyKey) =>
      endRideFn({ data: { riderId, idempotencyKey } }),
    );
  },
};

/** One student's route, read when the card opens. `data` is null until the server answers. */
export function useStudentTransport(studentId: string) {
  const [state, setState] = useState<{
    id: string;
    data: { ride: StudentRide | null } | null;
    failed: boolean;
  }>({ id: studentId, data: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const done = (data: { ride: StudentRide | null } | null) => {
      if (live) setState({ id: studentId, data, failed: data === null });
    };
    setState({ id: studentId, data: null, failed: false });
    studentTransportFn({ data: { studentId } })
      .then(done)
      .catch(() => done(null));
    return () => void (live = false);
  }, [studentId, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // Never another student's route while the page moves from one record to the next.
  const own = state.id === studentId;
  return { data: own ? state.data : null, failed: own && state.failed, retry };
}
