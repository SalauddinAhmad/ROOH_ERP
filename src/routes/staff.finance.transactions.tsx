import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { FeeTransactionsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/transactions")({
  head: () => ({ meta: [{ title: "Transaction Reports — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <RequirePerm perm="finance.reports"><FeeTransactionsPage /></RequirePerm>,
});
