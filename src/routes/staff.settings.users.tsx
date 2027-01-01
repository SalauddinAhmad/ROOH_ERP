// Staff logins live on the school server and are managed on the Staff page. The old controls here
// changed only this browser. The address stays so old links and bookmarks still arrive.
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/staff/settings/users")({
  beforeLoad: () => {
    throw redirect({ to: "/staff/team", hash: "staff-logins", replace: true });
  },
});
