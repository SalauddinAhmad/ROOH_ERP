import { SCHOOL } from "@/lib/print-pad";

/** School pad header, visible only on paper. Pages that print their own cards add `data-no-pad`. */
export function PrintLetterhead() {
  return (
    <div className="print-letterhead hidden print:block">
      <div className="school-letterhead">
        <img src={SCHOOL.logo} alt={SCHOOL.name} />
        <div className="school-letterhead-contact">
          <p className="school-letterhead-phone">{SCHOOL.phone}</p>
          <p className="school-letterhead-web">{SCHOOL.web}</p>
          <p className="school-letterhead-address">{SCHOOL.address}</p>
        </div>
      </div>
    </div>
  );
}
