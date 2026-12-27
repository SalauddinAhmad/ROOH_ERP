// Shared Front Office UI: one config-driven list + form page used by every Front Office menu.
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Eye, Paperclip, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { DateField } from "@/components/app/DateField";
import { RequirePerm } from "@/components/app/RequirePerm";
import { report, sBtn, sInput } from "@/components/app/settings-ui";
import { checkFile, FILE_TYPES, type FileInfo } from "@/lib/front-store";
import { useEmployee } from "@/lib/session";
import type { LucideIcon } from "lucide-react";

export const FrontGate = ({ children }: { children: ReactNode }) => (
  <RequirePerm perm="module.front-office">{children}</RequirePerm>
);

export type FieldDef<T> = {
  key: keyof T & string;
  label: string;
  required?: boolean;
  wide?: boolean;
  kind: "text" | "textarea" | "select" | "date" | "time" | "tel" | "file" | "yesno";
  options?: readonly string[];
  max?: number;
  placeholder?: string;
};
export type Col<T> = { label: string; cell: (r: T) => ReactNode };

export interface CrudConfig<T extends { id: string }> {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  noun: string;
  rows: T[];
  blank: () => Record<string, unknown>;
  fields: FieldDef<T>[];
  cols: Col<T>[];
  search: (r: T) => string;
  save: (draft: Record<string, unknown>, by: string) => string | null;
  remove: (id: string) => void;
  stats?: { label: string; value: string; tone?: "brand" | "success" | "danger" }[];
  filter?: { label: string; options: readonly string[]; get: (r: T) => string };
  rowActions?: (r: T) => ReactNode;
  formOnly?: boolean | undefined;
}

const fileSize = (n: number) =>
  n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
export const FileChip = ({ f }: { f?: FileInfo | undefined }) => {
  if (!f) return null;
  const inner = (
    <>
      <Paperclip className="size-3.5" />
      {f.name} · {fileSize(f.size)}
    </>
  );
  return safeDataUrl(f.dataUrl) ? (
    <a
      href={f.dataUrl}
      download={f.name}
      className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline"
      title="Download attachment"
    >
      {inner}
    </a>
  ) : (
    <span
      className="inline-flex items-center gap-1 text-xs text-muted-foreground"
      title="File stored on school server"
    >
      {inner}
    </span>
  );
};
/** Only data URLs of non-executable document/image types may become download links. */
export const safeDataUrl = (u?: string) =>
  !!u &&
  /^data:(image\/(jpeg|png|webp)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|text\/plain);base64,/.test(
    u,
  );
const MAX_INLINE = 1.5 * 1024 * 1024;
export const readDataUrl = (file: File) =>
  new Promise<string | undefined>((res) => {
    if (file.size > MAX_INLINE) return res(undefined);
    const r = new FileReader();
    r.onload = () => res(typeof r.result === "string" ? r.result : undefined);
    r.onerror = () => res(undefined);
    r.readAsDataURL(file);
  });

export function CrudPage<T extends { id: string }>(c: CrudConfig<T>) {
  const me = useEmployee();
  const [draft, setDraft] = useState<Record<string, unknown>>(c.blank);
  const [sure, setSure] = useState(false);
  const [q, setQ] = useState("");
  const [fv, setFv] = useState("All");
  const [view, setView] = useState<T | null>(null);
  const editing = typeof draft["id"] === "string";

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return c.rows.filter(
      (r) =>
        (!t || c.search(r).toLowerCase().includes(t)) &&
        (!c.filter || fv === "All" || c.filter.get(r) === fv),
    );
  }, [c, q, fv]);

  const reset = () => {
    setDraft(c.blank());
    setSure(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    if (!sure) {
      report("Tick “Are you sure to submit?” first", "");
      return;
    }
    if (report(c.save(draft, me.id), editing ? `${c.noun} updated` : `${c.noun} saved`)) reset();
  };
  const setF = (k: string, v: unknown) => setDraft((d) => ({ ...d, [k]: v }));

  const form = (
    <Card
      title={editing ? `Edit ${c.noun.toLowerCase()}` : `Add ${c.noun.toLowerCase()}`}
      action={
        editing ? (
          <button
            onClick={reset}
            className="rounded-full p-1.5 hover:bg-muted"
            aria-label="Cancel edit"
          >
            <X className="size-4" />
          </button>
        ) : undefined
      }
    >
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {c.fields.map((f) => (
          <FieldInput key={f.key} f={f} value={draft[f.key]} onChange={(v) => setF(f.key, v)} />
        ))}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={sure}
            onChange={(e) => setSure(e.target.checked)}
            className="size-4 accent-[var(--color-brand)]"
          />{" "}
          Are you sure to submit?
        </label>
        <button className={`${sBtn} sm:col-span-2`} disabled={!me}>
          {editing ? (
            "Save changes"
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Plus className="size-4" /> Add
            </span>
          )}
        </button>
      </form>
    </Card>
  );

  return (
    <div className="space-y-5">
      <PageHeader title={c.title} subtitle={c.subtitle} />
      {c.stats && (
        <div className="grid gap-3 sm:grid-cols-3">
          {c.stats.map((s) => (
            <StatCard
              key={s.label}
              icon={c.icon}
              label={s.label}
              value={s.value}
              tone={s.tone ?? "default"}
            />
          ))}
        </div>
      )}
      <div className={c.formOnly ? "space-y-5" : "grid gap-5 xl:grid-cols-5"}>
        <div className={c.formOnly ? "" : "min-w-0 xl:col-span-3"}>
          <Card
            title={`${c.noun} records`}
            action={
              <div className="flex min-w-0 flex-wrap justify-end gap-2 sm:flex-nowrap">
                {c.filter && (
                  <select
                    aria-label={c.filter.label}
                    className={`${sInput} h-9 w-36`}
                    value={fv}
                    onChange={(e) => setFv(e.target.value)}
                  >
                    <option>All</option>
                    {c.filter.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                )}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <input
                    aria-label="Search"
                    className={`${sInput} h-9 w-44 pl-9`}
                    placeholder="Search…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">SL</th>
                    {c.cols.map((h) => (
                      <th key={h.label} className="py-2 pr-3 font-medium">
                        {h.label}
                      </th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r, i) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-3 text-muted-foreground">{i + 1}</td>
                      {c.cols.map((h) => (
                        <td key={h.label} className="pr-3 align-middle">
                          {h.cell(r)}
                        </td>
                      ))}
                      <td className="whitespace-nowrap text-right">
                        {c.rowActions?.(r)}
                        <button
                          onClick={() => setView(r)}
                          className="rounded-full p-2 hover:bg-muted"
                          aria-label="View"
                        >
                          <Eye className="size-4" />
                        </button>
                        <button
                          onClick={() => {
                            setDraft({ ...r });
                            setSure(false);
                          }}
                          className="rounded-full p-2 hover:bg-muted"
                          aria-label="Edit"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete this ${c.noun.toLowerCase()}?`)) {
                              c.remove(r.id);
                              if (draft["id"] === r.id) reset();
                              report(null, `${c.noun} deleted`);
                            }
                          }}
                          className="rounded-full p-2 text-destructive hover:bg-destructive/10"
                          aria-label="Delete"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && (
                <p className="py-8 text-center text-sm text-muted-foreground">No records found</p>
              )}
            </div>
          </Card>
        </div>
        <div className={c.formOnly ? "" : "xl:col-span-2"}>{form}</div>
      </div>
      {view && (
        <ViewDialog title={c.noun} fields={c.fields} row={view} onClose={() => setView(null)} />
      )}
    </div>
  );
}

function ViewDialog<T>({
  title,
  fields,
  row,
  onClose,
}: {
  title: string;
  fields: FieldDef<T>[];
  row: T;
  onClose: () => void;
}) {
  const r = row as Record<string, unknown>;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} details`}
      className="fixed inset-0 z-50 grid place-items-center bg-foreground/30 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-card p-6 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary">{title} details</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        <dl className="space-y-3 text-sm">
          {fields.map((f) => {
            const v = r[f.key];
            return (
              <div key={f.key}>
                <dt className="text-xs font-semibold text-muted-foreground">{f.label}</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {f.kind === "file" ? (
                    v ? (
                      <FileChip f={v as FileInfo} />
                    ) : (
                      "—"
                    )
                  ) : f.kind === "yesno" ? (
                    v ? (
                      "Yes"
                    ) : (
                      "No"
                    )
                  ) : (
                    String(v ?? "") || "—"
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}

function FieldInput<T>({
  f,
  value,
  onChange,
}: {
  f: FieldDef<T>;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const label = (
    <span className="text-xs font-semibold text-muted-foreground">
      {f.label}
      {f.required && <span className="text-destructive"> *</span>}
    </span>
  );
  const wrap = (el: ReactNode) => (
    <label
      className={`block space-y-1.5 ${f.wide || f.kind === "textarea" || f.kind === "file" ? "sm:col-span-2" : ""}`}
    >
      {label}
      {el}
    </label>
  );
  const s = typeof value === "string" ? value : "";
  switch (f.kind) {
    case "date":
      return (
        <div className="space-y-1.5">
          <DateField
            label={`${f.label}${f.required ? " *" : ""}`}
            value={s}
            onChange={(v) => onChange(v)}
          />
        </div>
      );
    case "textarea":
      return wrap(
        <textarea
          className={`${sInput} h-24 py-2`}
          maxLength={f.max ?? 2000}
          value={s}
          placeholder={f.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />,
      );
    case "select":
      return wrap(
        <select className={sInput} value={s} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select</option>
          {f.options?.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>,
      );
    case "yesno":
      return wrap(
        <select
          className={sInput}
          value={value ? "yes" : "no"}
          onChange={(e) => onChange(e.target.value === "yes")}
        >
          <option value="no">No</option>
          <option value="yes">Yes</option>
        </select>,
      );
    case "time":
      return wrap(
        <input
          type="time"
          className={sInput}
          value={s}
          onChange={(e) => onChange(e.target.value)}
        />,
      );
    case "tel":
      return wrap(
        <input
          type="tel"
          inputMode="tel"
          className={sInput}
          maxLength={16}
          placeholder="01XXXXXXXXX"
          value={s}
          onChange={(e) => onChange(e.target.value)}
        />,
      );
    case "file": {
      const fi = value as FileInfo | undefined;
      return wrap(
        <div className="flex items-center gap-2">
          <input
            type="file"
            accept={FILE_TYPES.join(",")}
            className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:py-2 file:text-sm file:font-semibold"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const info = { name: file.name.slice(0, 120), size: file.size, type: file.type };
              const err = checkFile(info);
              if (err) {
                report(err, "");
                e.target.value = "";
                return;
              }
              // Small files are kept inline (demo) so they can be downloaded; the real server must store files privately.
              void readDataUrl(file).then((dataUrl) =>
                onChange(safeDataUrl(dataUrl) ? { ...info, dataUrl } : info),
              );
            }}
          />
          {fi && (
            <>
              <FileChip f={fi} />
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="rounded-full p-1 hover:bg-muted"
                aria-label="Remove attachment"
              >
                <X className="size-3.5" />
              </button>
            </>
          )}
        </div>,
      );
    }
    default:
      return wrap(
        <input
          className={sInput}
          maxLength={f.max ?? 120}
          placeholder={f.placeholder}
          value={s}
          onChange={(e) => onChange(e.target.value)}
        />,
      );
  }
}

export { Pill };
