// Holds back a screen until the school server has sent the staff and payroll records, so nothing is
// computed or shown from an empty or stale list.
import type { ReactNode } from "react";
import { Card } from "./ui";
import { refreshHr, useHrData } from "@/lib/hr-payroll-client";

export function HrData({ children }: { children: ReactNode }) {
  const { data, failed } = useHrData();
  if (data) return <>{children}</>;
  return (
    <Card>
      <div className="space-y-3 py-6 text-center text-sm text-muted-foreground">
        {failed ? (
          <>
            <p>Could not load the records from the school server.</p>
            <button
              type="button"
              onClick={() => void refreshHr()}
              className="h-11 rounded-xl border px-5 font-semibold text-primary"
            >
              Try again
            </button>
          </>
        ) : (
          <p>Loading from the school server…</p>
        )}
      </div>
    </Card>
  );
}
