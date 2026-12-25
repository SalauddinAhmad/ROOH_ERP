import { createFileRoute } from "@tanstack/react-router";
import { ProfileTable } from "@/components/app/hr-profile";
import { PAY_TYPES } from "@/lib/payroll-store";

export const Route = createFileRoute("/staff/hr/bank-accounts")({
  head: () => ({
    meta: [{ title: "Bank Account Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <ProfileTable
      title="Bank Account Management"
      subtitle="How each employee is paid: bank account details or cash."
      cols={[
        { key: "payType", label: "Payable type", kind: PAY_TYPES },
        { key: "bankName", label: "Bank", kind: "text" },
        { key: "branch", label: "Branch", kind: "text" },
        { key: "accountName", label: "Account name", kind: "text" },
        { key: "accountNo", label: "Account no.", kind: "text" },
      ]}
    />
  ),
});
