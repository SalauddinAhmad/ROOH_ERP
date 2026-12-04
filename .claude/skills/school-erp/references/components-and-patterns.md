# Components and patterns

Exact code: `assets/source/components/`. Import path in the repo: `@/components/app/...`.

## Contents
1. Shared blocks · 2. Forms · 3. Tables and lists · 4. Buttons · 5. Overlays and feedback · 6. Module wrappers · 7. Page recipes

## 1. Shared blocks (`ui.tsx`) — never re-create
| Component | Props | Notes |
|---|---|---|
| `PageHeader` | title, subtitle?, action?, back? | includes back pill and `PageTools` |
| `Card` | title?, link? ("View all"), action?, className | `rounded-3xl border bg-card p-4 sm:p-5 shadow-soft` |
| `StatCard` | icon, label, value, sub?, tone default/brand/success/danger | icon in `bg-secondary` square |
| `HeroCard` | children | teal gradient; max one per page |
| `Pill` | tone neutral/brand/success/danger/info | status chip |
| `IconTile` | icon, tone | |
| `ProgressBar` | value 0–100, tone brand/primary/success | `h-2` rounded |

Portal (`portal-ui.tsx`): `PortalPage`, `ListCard`, `Field(label,value)`, `Empty(text)`, `dmy()`.
Front office (`front-ui.tsx`): config-driven `CrudPage` + `FrontGate`, `FileChip`, `safeDataUrl`.
Settings (`settings-ui.tsx`): `sInput`, `sBtn`, `Field`, `Table`, `report(err, okMessage)`, `SettingsGate`.
Fees (`fees-ui.tsx`): `FeesPage`, `CollectPanel`, `Receipt`, `ForwardForm`, `MonthField`, `StudentFeeRow`, `KV`, `approvalTone`.
Academics: `AcademicsPage`, `useClassPicker`, `useClassStudents`, `useTeachers`, `PickFirst`, `StudentChips`, `TaskPage`.
Others: `exams-ui` (ReportCard, MarkEntry), `spr-ui`, `hr-ui` (+ letters, profile, month-input), `talent-ui`, `finance-ui`, `finance-close-ui`, `ops-ui`, `canteen-ui`, `calendar-ui` (month grid, MiniCalendar), `workflow-ui`, `StudentForm`, `AdmissionExtras`, `EligibleList`, `discount-recommendation-ui`.
Identity: `StudentIdLink`, `StudentIdSearch`, `StudentPhoto`, `IdCardPair`, `GatePass`.

## 2. Forms (`forms.tsx`)
- `inputCls` = `h-11 w-full rounded-xl border bg-background px-3 text-sm focus:border-brand focus:ring-2 focus:ring-brand/20`.
- Fields: `Field` (date type auto-uses `DateField`), `SelectField` (native select, "Select" placeholder), `TextArea` (3 rows, max 1000), `FileField` (max 5 MB; JPG/PNG/WebP/PDF), `CampusSelect` ("Branch · Building"), `DateField` (branded popover calendar; teal header, Today/Done; submits `YYYY-MM-DD`). Never use a bare native date input.
- Layout: `FormGrid` (1 / 2 / 3 columns), `FormSection` (orange uppercase legend), `ConfirmBox` ("Are you sure to submit?"), `SubmitBtn`, `GhostBtn` (default/danger/success), `PrintBtn`.
- Validation: zod + `parseForm(schema, form)` which toasts the first error using `data-label`. Helpers `v.req, v.opt, v.date, v.phone, v.optPhone, v.money, v.oneOf`, `confirmSchema`.
- Submit flow: `e.preventDefault()` → `parseForm` → store action → if it returns an error string `toast.error`, else `toast.success`, reset with a `key` bump.
- Use `noValidate` on forms; keep long forms (admission) with draft autosave and Restore/Discard.
- Attachments are metadata or small data URLs in the demo; only `safeDataUrl` types become download links.

## 3. Tables and lists
- `DataTable<T>({cols, rows, rowKey, empty})`, `Col = {label, cell, primary?}`: table from `md`, stacked rows on phone.
- `SearchBar` (+ `FilterSelect` children), `matches(q, ...fields)`.
- Columns with empty heading or named "Action"/"Actions"/"Select" are excluded from exports. `data-no-export` excludes a table. Checked checkboxes restrict print/PDF to selected rows.
- Exports neutralise formula cells (`= + - @` get a leading quote).
- If a page has its own input whose placeholder starts with "Search", PageTools hides its own search.
- Student IDs in lists are always `StudentIdLink`.

## 4. Buttons
| Kind | Classes |
|---|---|
| Primary | `h-11/h-12 rounded-xl bg-brand text-sm font-semibold text-brand-foreground` (`hover:bg-brand/90` or `opacity-90`) |
| Secondary strong | `rounded-xl bg-primary text-primary-foreground` (e.g. "Auto fees forward", Export) |
| Tool | `h-10 rounded-xl border bg-card px-3 text-xs font-semibold text-primary hover:bg-muted` |
| Ghost | `GhostBtn` `h-9 rounded-xl px-3 text-xs font-semibold` |
| Icon | `size-10`/`size-11 rounded-full` with `aria-label` |
| Segmented | container `rounded-full border bg-card p-1`; active `bg-primary text-primary-foreground` |

## 5. Overlays and feedback
- Toasts: `sonner`, `position="top-center"`.
- Sheet: right for detail/edit; left for Task Navigator; bottom `rounded-t-3xl` for "More".
- Dialog: `max-w-sm|md rounded-2xl`, teal title.
- Delete: gate with `deletionCheck` and confirm first; prefer status changes over deletion.
- Approval status colors via `approvalTone`: Approved success, Rejected danger, Pending brand ("Awaiting approval").
- Accessibility: every icon button has `aria-label`; toggles use `aria-pressed`; tabs use `role="tab"`.

## 6. Module wrappers
`ModulePage({perm, section, sectionLabel, title, subtitle, action})` = `RequirePerm` + `PageHeader` + `space-y-5`. Each section has a thin wrapper (`FeesPage`, `StudentsPage`, `AcademicsPage`, `FinancePage`, …). Use the wrapper of the section.

## 7. Page recipes

### Staff list page
```tsx
export const Route = createFileRoute("/staff/fees/example")({
  head: () => ({ meta: [{ title: "Example — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: ExamplePage,
});

function ExamplePage() {
  const rows = useStudents((s) => s.students.filter((x) => x.status === "Active"));
  const [q, setQ] = useState("");
  const list = rows.filter((s) => matches(q, s.id, fullName(s)));
  return (
    <FeesPage title="Example" subtitle="One plain sentence about the page.">
      <Card title={`${list.length} students`}>
        <div className="mb-3"><SearchBar value={q} onChange={setQ} placeholder="Search name or ID…" /></div>
        <DataTable rowKey={(r) => r.id} rows={list} cols={[
          { label: "Student Name", cell: (r) => fullName(r), primary: true },
          { label: "Student ID", cell: (r) => <StudentIdLink id={r.id} /> },
        ]} />
      </Card>
    </FeesPage>
  );
}
```

### Guardian inner page
```tsx
function Example() {
  const s = usePortalStudent();
  const items = useSomething((x) => x.items.filter((i) => i.studentId === s.id));
  return (
    <PortalPage title="Example" subtitle={`${s.className} · Section ${s.section}`}>
      {items.length ? <ListCard>{items.map((i) => <div key={i.id} className="py-3.5">…</div>)}</ListCard>
        : <Empty text="Nothing yet" />}
    </PortalPage>
  );
}
```
Then add the tile or nav entry in `portal.index.tsx` / `portal.academics.tsx` / `portal.tsx`.
