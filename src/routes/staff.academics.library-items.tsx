import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BookCopy, Boxes, HandHelping, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, Pill, StatCard } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import {
  DataTable,
  FilterSelect,
  GhostBtn,
  SearchBar,
  inputCls,
  matches,
} from "@/components/app/forms";
import { spr, useSpr } from "@/lib/spr-client";
import { outOnLoan, type LibItem } from "@/lib/spr-rules";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/library-items")({
  head: () => ({
    meta: [{ title: "Library Items — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: LibraryItemsPage,
});

function LibraryItemsPage() {
  const st = useSpr((s) => s);
  const [q, setQ] = useState(""),
    [cat, setCat] = useState("");
  const [edit, setEdit] = useState<LibItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const del = async (i: LibItem) => {
    if (!confirm(`Delete "${i.title}"?`)) return;
    const err = await spr.removeItem(i.id);
    if (err) toast.error(err);
    else toast.success("Item deleted");
  };
  const cats = [...new Set(st.items.map((i) => i.category))].sort();
  const rows = st.items.filter((i) => (!cat || i.category === cat) && matches(q, i.id, i.title));
  const loan = st.issues.filter((i) => !i.returnedOn).reduce((a, i) => a + i.qty, 0);
  return (
    <AcademicsPage
      title="Library Items"
      subtitle="Everything in the library, with stock and items on loan."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={BookCopy} label="Titles" value={String(st.items.length)} />
        <StatCard
          icon={Boxes}
          label="Copies in stock"
          value={String(st.items.reduce((a, i) => a + i.qty, 0))}
          tone="success"
        />
        <StatCard icon={HandHelping} label="On loan" value={String(loan)} tone="brand" />
      </div>
      <Card>
        <SearchBar value={q} onChange={setQ} placeholder="Search title or item ID…">
          <FilterSelect value={cat} onChange={setCat} options={cats} placeholder="All categories" />
        </SearchBar>
      </Card>
      <Card
        title={`Items (${rows.length})`}
        action={
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-brand-foreground"
          >
            Add Book
          </button>
        }
      >
        <DataTable
          rowKey={(i) => i.id}
          rows={rows}
          cols={[
            { label: "Item ID", cell: (i) => i.id },
            {
              label: "Title",
              cell: (i) => <b className="text-primary">{i.title}</b>,
              primary: true,
            },
            { label: "Category", cell: (i) => i.category },
            { label: "Price", cell: (i) => taka(i.price) },
            { label: "Total", cell: (i) => i.qty },
            {
              label: "Available",
              cell: (i) => {
                const free = i.qty - outOnLoan(i.id, st);
                return (
                  <Pill tone={free > 5 ? "success" : free > 0 ? "brand" : "danger"}>{free}</Pill>
                );
              },
            },
            {
              label: "Action",
              cell: (i) => (
                <div className="flex gap-1">
                  <GhostBtn onClick={() => setEdit(i)}>
                    <Pencil className="inline size-4" /> Edit
                  </GhostBtn>
                  <GhostBtn tone="danger" onClick={() => del(i)}>
                    <Trash2 className="inline size-4" />
                    <span className="sr-only">Delete</span>
                  </GhostBtn>
                </div>
              ),
            },
          ]}
        />
      </Card>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit item {edit?.id}</DialogTitle>
          </DialogHeader>
          {edit && (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const err = await spr.editItem(edit.id, { ...itemOf(f), seenQty: edit.qty });
                if (err) return void toast.error(err);
                toast.success("Item updated");
                setEdit(null);
              }}
            >
              <ItemFields item={edit} />
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-brand text-sm font-semibold text-brand-foreground"
              >
                Save changes
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Book</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setSaving(true);
              const err = await spr.addItem(itemOf(f));
              setSaving(false);
              if (err) return void toast.error(err);
              toast.success("Book added");
              setAdding(false);
            }}
          >
            <ItemFields />
            <button
              type="submit"
              disabled={saving}
              className="h-11 w-full rounded-xl bg-brand text-sm font-semibold text-brand-foreground disabled:opacity-50"
            >
              Add Book
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </AcademicsPage>
  );
}

const itemOf = (f: FormData) => ({
  title: String(f.get("title") ?? ""),
  category: String(f.get("category") ?? ""),
  price: Number(f.get("price")),
  qty: Number(f.get("qty")),
});

/** The fields of the Add Book and Edit item forms. */
function ItemFields({ item }: { item?: LibItem }) {
  return (
    <>
      <label className="block text-xs font-semibold text-muted-foreground">
        Title
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={item?.title}
          className={inputCls}
        />
      </label>
      <label className="block text-xs font-semibold text-muted-foreground">
        Category
        <input
          name="category"
          required
          maxLength={60}
          defaultValue={item?.category}
          className={inputCls}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-semibold text-muted-foreground">
          Price (৳)
          <input
            name="price"
            type="number"
            min={0}
            step="0.01"
            required
            defaultValue={item?.price}
            className={inputCls}
          />
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">
          Total copies
          <input
            name="qty"
            type="number"
            min={0}
            step={1}
            required
            defaultValue={item?.qty ?? 1}
            className={inputCls}
          />
        </label>
      </div>
    </>
  );
}
