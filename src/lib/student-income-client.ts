// One student's income rows for the student record, read from the school server each time the card
// opens and kept only while it is open.
import { useCallback, useEffect, useState } from "react";
import { studentIncomeFn } from "./finance-entries.functions";
import { incomeFromRow } from "./finance-entry-sync";
import type { Income } from "./finance-store";

/** `rows` is null until the server answers, so an empty list always means "none". */
export function useStudentIncome(studentId: string) {
  const [state, setState] = useState<{ id: string; rows: Income[] | null; failed: boolean }>({
    id: studentId,
    rows: null,
    failed: false,
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ id: studentId, rows: null, failed: false });
    studentIncomeFn({ data: { studentId } })
      .then((rows) => {
        if (live) setState({ id: studentId, rows: rows.map(incomeFromRow), failed: false });
      })
      .catch(() => {
        if (live) setState({ id: studentId, rows: null, failed: true });
      });
    return () => void (live = false);
  }, [studentId, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // Never another student's rows while the page moves from one record to the next.
  const own = state.id === studentId;
  return { rows: own ? state.rows : null, failed: own && state.failed, retry };
}
