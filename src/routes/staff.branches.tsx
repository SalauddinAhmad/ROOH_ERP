import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Building, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, IconTile, PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { hr, useHR, type Branch } from "@/lib/hr-store";
import { studentsInBranch } from "@/lib/student-store";

export const Route = createFileRoute("/staff/branches")({
  head: () => ({
    meta: [{ title: "Branches & Buildings — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <RequirePerm perm="module.settings">
      <BranchesPage />
    </RequirePerm>
  ),
});

const input =
  "h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:border-brand";

function BranchesPage() {
  const branches = useHR((s) => s.branches);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (hr.addBranch(name, address)) {
      toast.success("Branch added");
      setName("");
      setAddress("");
    } else toast.error("Enter a branch name");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Branches & Buildings"
        subtitle={`${branches.length} branch · ${branches.reduce((a, b) => a + b.buildings.length, 0)} building`}
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {branches.map((b) => (
            <BranchCard key={b.id} b={b} canRemove={branches.length > 1} />
          ))}
        </div>
        <Card title="Add a branch">
          <form onSubmit={add} className="space-y-3">
            <input
              className={input}
              placeholder="Branch name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              className={input}
              placeholder="Address"
              value={address}
              maxLength={160}
              onChange={(e) => setAddress(e.target.value)}
            />
            <button className="h-11 w-full rounded-xl bg-brand text-sm font-semibold text-brand-foreground">
              Add branch
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}

function BranchCard({ b, canRemove }: { b: Branch; canRemove: boolean }) {
  const [bName, setBName] = useState("");
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (hr.addBuilding(b.id, bName)) {
      toast.success("Building added");
      setBName("");
    } else toast.error("Enter a building name");
  };
  return (
    <Card
      title={b.name}
      action={
        canRemove ? (
          <button
            onClick={() => {
              if (!confirm(`Remove ${b.name}?`)) return;
              const error = hr.removeBranch(b.id, studentsInBranch(b.id));
              if (error) toast.error(error);
            }}
            className="rounded-full p-2 text-destructive hover:bg-destructive/10"
            aria-label={`Remove ${b.name}`}
          >
            <Trash2 className="size-4" />
          </button>
        ) : (
          <Pill tone="brand">Main</Pill>
        )
      }
    >
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <MapPin className="size-4" /> {b.address || "No address"}
      </p>
      <ul className="mt-3 divide-y">
        {b.buildings.map((x) => (
          <li key={x.id} className="flex min-h-14 items-center gap-3">
            <IconTile icon={Building} tone="info" />
            <span className="flex-1 text-sm font-medium">{x.name}</span>
            <button
              onClick={() => hr.removeBuilding(b.id, x.id)}
              className="rounded-full p-2 text-muted-foreground hover:bg-muted"
              aria-label={`Remove ${x.name}`}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
        {b.buildings.length === 0 && (
          <li className="py-4 text-center text-sm text-muted-foreground">No buildings yet</li>
        )}
      </ul>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          className={input}
          placeholder="New building name"
          value={bName}
          maxLength={80}
          onChange={(e) => setBName(e.target.value)}
        />
        <button
          className="grid h-11 shrink-0 place-items-center rounded-xl bg-brand px-4 text-brand-foreground"
          aria-label="Add building"
        >
          <Plus className="size-5" />
        </button>
      </form>
    </Card>
  );
}
