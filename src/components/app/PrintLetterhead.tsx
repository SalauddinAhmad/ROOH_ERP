import { SCHOOL } from "@/lib/print-pad";

/** School pad header, visible only on paper. Pages that print their own cards add `data-no-pad`. */
export function PrintLetterhead() {
  return (
    <div className="print-letterhead mb-4 hidden border-b-2 border-primary pb-2 text-center font-serif print:block">
      <img src={SCHOOL.logo} alt={SCHOOL.name} className="mx-auto h-14 w-auto object-contain" />
      <p className="mt-1 text-[11px]">{SCHOOL.address}</p>
      <p className="text-[11px]">{SCHOOL.phone} · {SCHOOL.web}</p>
    </div>
  );
}
