// The finance and fee approval screens check the limit in this browser before they ask the server.
// This copies the server's figure in, so a limit raised on the server takes effect for approvers.
import { DEFAULT_APPROVAL_LIMIT } from "./finance-controls-rules";
import { getApprovalLimitFn } from "./finance-controls.functions";
import { hr } from "./hr-store";

/** Use the saved limit; with none saved, the starting figure the server itself applies. */
export function applyServerApprovalLimit(saved: number | null): void {
  hr.setFinanceLimit(saved ?? DEFAULT_APPROVAL_LIMIT);
}

export async function refreshApprovalLimit(): Promise<void> {
  try {
    applyServerApprovalLimit((await getApprovalLimitFn()).approvalLimit);
  } catch {
    // No finance access, or the server did not answer. The server still decides every approval.
  }
}
