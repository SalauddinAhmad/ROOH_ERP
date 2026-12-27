// Saving files from the browser. The BOM makes Excel read Bangla text correctly.
import { csvCell } from "./csv";

export function saveFile(name: string, type: string, body: string): void {
  const url = URL.createObjectURL(new Blob(["\ufeff" + body], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const downloadCsv = (name: string, rows: (string | number)[][]): void =>
  saveFile(name, "text/csv;charset=utf-8", rows.map((r) => r.map(csvCell).join(",")).join("\n"));
