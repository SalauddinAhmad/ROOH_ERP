// Branded date picker: replaces the browser's native calendar. Submits "YYYY-MM-DD" via a hidden input.
import { useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";

const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromISO = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(+m[1]!, +m[2]! - 1, +m[3]!) : undefined;
};
const nice = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export function DateField({
  label,
  name,
  required,
  defaultValue,
  className = "",
  disabled,
  value,
  onChange,
  min,
}: {
  label: string;
  name?: string | undefined;
  value?: string | undefined;
  onChange?: ((v: string) => void) | undefined;
  min?: string | undefined;
  required?: boolean | undefined;
  defaultValue?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
}) {
  const [own, setOwn] = useState(defaultValue ?? "");
  const val = value ?? own;
  const setVal = (v: string) => {
    setOwn(v);
    onChange?.(v);
  };
  const [open, setOpen] = useState(false);
  const date = fromISO(val);
  const pick = (d?: Date) => {
    setVal(d ? toISO(d) : "");
    setOpen(false);
  };
  const now = new Date();
  return (
    <div className={`space-y-1.5 ${className}`}>
      <span className="block text-xs font-semibold text-muted-foreground">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      {name && <input type="hidden" name={name} value={val} data-label={label} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={disabled}>
          <button
            type="button"
            aria-label={`${label || "Date"}: ${date ? nice(date) : "not chosen"}`}
            className="group flex h-11 w-full items-center gap-3 rounded-xl border bg-background px-3 text-left text-sm outline-none transition hover:border-brand focus:border-brand focus:ring-2 focus:ring-brand/20 data-[state=open]:border-brand"
          >
            <span className="grid size-7 place-items-center rounded-lg bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-brand-foreground">
              <CalendarDays className="size-4" />
            </span>
            <span className={date ? "font-medium text-foreground" : "text-muted-foreground"}>
              {date ? nice(date) : "Pick a date"}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-auto overflow-hidden rounded-2xl border-brand/30 p-0 shadow-soft"
        >
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div>
              <p className="text-[10px] font-semibold tracking-widest uppercase opacity-70">
                {label}
              </p>
              <p className="text-lg font-bold">{date ? nice(date) : "No date"}</p>
            </div>
            {date && (
              <button
                type="button"
                onClick={() => pick()}
                aria-label="Clear date"
                className="rounded-full p-1.5 opacity-80 hover:bg-primary-foreground/10 hover:opacity-100"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <Calendar
            mode="single"
            selected={date}
            disabled={min ? { before: fromISO(min) ?? new Date(0) } : undefined}
            onSelect={(d) => pick(d)}
            defaultMonth={date ?? now}
            captionLayout="dropdown"
            startMonth={new Date(now.getFullYear() - 80, 0)}
            endMonth={new Date(now.getFullYear() + 5, 11)}
            className="pointer-events-auto bg-card p-3 [--cell-size:2.4rem]"
            classNames={{
              today: "rounded-md bg-brand-soft text-brand font-bold",
              dropdown_root: "relative rounded-lg border border-brand/30 bg-secondary/40",
            }}
          />
          <div className="flex justify-between border-t bg-secondary/40 px-3 py-2">
            <button
              type="button"
              onClick={() => pick(now)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            >
              Done
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
