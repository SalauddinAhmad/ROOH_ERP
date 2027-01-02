// One guardian-session list read for the portal pages. Null until the server has answered, so a page
// never says "nothing yet" when it has not been told. A failed read says so.
import { useEffect, useState } from "react";
import { toast } from "sonner";

export function useGuardianList<T>(read: () => Promise<T[] | null>): T[] | null {
  const [rows, setRows] = useState<T[] | null>(null);
  useEffect(() => {
    let live = true;
    const failed = () =>
      toast.error("Could not load this from the school server", { id: "portal-load" });
    void read()
      .then((r) => {
        if (live && r) setRows(r);
      })
      .catch(() => {
        if (live) failed();
      });
    return () => {
      live = false;
    };
    // The server functions are module constants; one read for each page visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return rows;
}
