import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { FeeTransactionsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/transactions")({
  head: () => ({
    meta: [
      { title: "Transaction Reports — ROOH ERP" },
      {
        name: "description",
        content: "Transaction Reports in the ROOH International School workspace.",
      },
      { property: "og:title", content: "Transaction Reports — ROOH ERP" },
      {
        property: "og:description",
        content: "Transaction Reports in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequirePerm perm="finance.reports">
      <FeeTransactionsPage />
    </RequirePerm>
  ),
});
