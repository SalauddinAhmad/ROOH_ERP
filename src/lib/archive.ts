// School data is never erased. "Delete" on a page moves the row here: it leaves every list, total and
// search, but stays in the saved data and can be brought back.
import { today } from "./dates";

export interface ArchivedRow {
  /** Name of the list the row came from, such as "complaints". */
  list: string;
  archivedOn: string;
  row: { id: string };
}
/** Every store state whose rows can be removed on a page extends this. */
export interface WithArchive {
  archive?: ArchivedRow[] | undefined;
}
type ListKey<S> = {
  [K in keyof S]-?: S[K] extends { id: string }[] ? K : never;
}[keyof S] &
  string;

/** Returns the state with one row moved from `list` to the archive. Unknown IDs change nothing. */
export function archiveRow<S extends WithArchive>(state: S, list: ListKey<S>, id: string): S {
  const rows = state[list] as { id: string }[];
  const row = rows.find((r) => r.id === id);
  if (!row) return state;
  return {
    ...state,
    [list]: rows.filter((r) => r.id !== id),
    archive: [{ list, archivedOn: today(), row }, ...(state.archive ?? [])],
  };
}
