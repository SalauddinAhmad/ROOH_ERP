// Browser side of the usage check. Returns the full message to show when a class-section or subject
// cannot be removed or renamed, or null when the server found no use. A failed or refused check blocks
// the change: the browser never assumes "not used" when the server could not answer.
import { academicUseFn } from "./academic-usage.functions";

export type UseQuery =
  { className: string; section: string } | { className: string; subject: string };

export async function blockedByServerUse(query: UseQuery, ending: string): Promise<string | null> {
  try {
    const r = await academicUseFn({ data: query });
    if (!r.ok) return `${r.message} — ${ending}`;
    return r.use ? `Used in ${r.use} — ${ending}` : null;
  } catch {
    return `The server could not confirm it is unused — ${ending}`;
  }
}
