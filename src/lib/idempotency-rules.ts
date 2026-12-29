// Shared rule for retried money writes. A key that was already used must carry the same details; if the
// details differ, the server refuses instead of silently dropping the new entry.
export const REPLAY_MISMATCH =
  "This entry was already saved with different details. Refresh the page and try again.";
