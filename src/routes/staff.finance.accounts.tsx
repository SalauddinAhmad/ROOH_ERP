import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/accounts")({
  head: () => ({ meta: [{ title: "Transaction Accounts — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <RequirePerm perm="finance.close"><AccountsPage /></RequirePerm>,
});
