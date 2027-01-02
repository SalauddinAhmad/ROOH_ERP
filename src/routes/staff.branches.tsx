import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Building, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, IconTile, PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { ServerState } from "@/components/app/settings-ui";
import { branchApi, refreshBranches, useBranches } from "@/lib/branches-client";
import type { BranchRow } from "@/lib/settings-rules";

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
  const { branches, loaded, failed } = useBranches();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const error = await branchApi.addBranch(name, address);
    setSaving(false);
    if (error) return void toast.error(error);
    toast.success("Branch added");
    setName("");
    setAddress("");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Branches & Buildings"
        subtitle={
          loaded
            ? `${branches.length} branch · ${branches.reduce((a, b) => a + b.buildings.length, 0)} building`
            : "Campuses of the school"
        }
      />
      {!loaded && <ServerState failed={failed} onRetry={() => void refreshBranches()} />}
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
            <button
              disabled={saving || !loaded}
              className="h-11 w-full rounded-xl bg-brand text-sm font-semibold text-brand-foreground disabled:opacity-50"
            >
              Add branch
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}

function BranchCard({ b, canRemove }: { b: BranchRow; canRemove: boolean }) {
  const [bName, setBName] = useState("");
  const [saving, setSaving] = useState(false);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const error = await branchApi.addBuilding(b.id, bName);
    setSaving(false);
    if (error) return void toast.error(error);
    toast.success("Building added");
    setBName("");
  };
  const remove = async () => {
    if (!confirm(`Remove ${b.name}?`)) return;
    const error = await branchApi.removeBranch(b.id);
    if (error) toast.error(error);
    else toast.success("Branch removed");
  };
  const removeBuilding = async (id: string, label: string) => {
    if (!confirm(`Remove ${label}?`)) return;
    const error = await branchApi.removeBuilding(id);
    if (error) toast.error(error);
    else toast.success("Building removed");
  };
  return (
    <Card
      title={b.name}
      action={
        canRemove ? (
          <button
            onClick={() => void remove()}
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
              onClick={() => void removeBuilding(x.id, x.name)}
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
          disabled={saving}
          className="grid h-11 shrink-0 place-items-center rounded-xl bg-brand px-4 text-brand-foreground"
          aria-label="Add building"
        >
          <Plus className="size-5" />
        </button>
      </form>
    </Card>
  );
}
