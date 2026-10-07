// Official ROOH print pad: every printed page and downloaded PDF uses this one letterhead
// (old-ERP parity: a prepared pad, never a screenshot of the screen).
import logo from "@/assets/rooh-international-school-logo.png.asset.json";

export const SCHOOL = {
  name: "ROOH International School",
  address: "House 35, Road 05, Sector 13, Uttara, Dhaka-1230",
  phone: "+880 1317-247472",
  web: "www.roohschool.edu.bd",
  logo: logo.url,
};

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n: number) => (n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`);
const three = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "", two(n % 100)].filter(Boolean).join(" ");
/** Bangladeshi system (crore/lakh/thousand), e.g. 125000 → "One Lakh Twenty Five Thousand Taka Only". */
export function amountInWords(amount: number): string {
  let n = Math.floor(Math.abs(amount));
  if (!Number.isFinite(n) || n === 0) return "Zero Taka Only";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(`${crore >= 100 ? amountInWords(crore).replace(" Taka Only", "") : two(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (n) parts.push(three(n));
  return `${parts.join(" ")} Taka Only`;
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const slug = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim() || "Report";
const stamp = () => new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export interface PadDoc { title: string; subtitle?: string | undefined; tables: string[][][]; signatures?: string[] | undefined; printedBy?: string | undefined }

/** Prints a clean A4 pad (logo, address, title, bordered tables, signatures, footer) in a hidden frame. */
export function printPad(d: PadDoc) {
  const sig = d.signatures?.length ? `<div class="sig">${d.signatures.map((s) => `<div><span></span>${esc(s)}</div>`).join("")}</div>` : "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>
  @page{size:A4;margin:14mm 12mm 16mm}
  *{box-sizing:border-box}body{font-family:"Times New Roman",Times,serif;color:#111;margin:0}
  .pad{text-align:center;border-bottom:2px solid #00393C;padding-bottom:8px;margin-bottom:10px}
  .pad img{height:56px;object-fit:contain}.pad p{margin:2px 0;font-size:11px}
  h1{font-size:16px;text-align:center;margin:8px 0 2px;text-transform:uppercase;letter-spacing:.5px}
  .sub{text-align:center;font-size:11px;margin:0 0 10px}
  table{width:100%;border-collapse:collapse;font-size:10.5px;margin-bottom:12px;page-break-inside:auto}
  th,td{border:1px solid #444;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eee}
  tr{page-break-inside:avoid}thead{display:table-header-group}
  .sig{display:flex;justify-content:space-between;gap:24px;margin-top:48px;font-size:11px}
  .sig div{flex:1;text-align:center}.sig span{display:block;border-top:1px solid #111;margin-bottom:4px}
  .foot{position:fixed;bottom:0;left:0;right:0;font-size:9px;color:#555;display:flex;justify-content:space-between;border-top:1px solid #ccc;padding-top:3px}
  </style></head><body>
  <div class="pad"><img src="${esc(new URL(SCHOOL.logo, location.origin).href)}" alt=""><p>${esc(SCHOOL.address)}</p><p>${esc(SCHOOL.phone)} · ${esc(SCHOOL.web)}</p></div>
  <h1>${esc(d.title)}</h1>${d.subtitle ? `<p class="sub">${esc(d.subtitle)}</p>` : ""}
  ${d.tables.map((rows) => `<table><thead><tr>${(rows[0] ?? []).map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`).join("")}
  ${sig}<div class="foot"><span>${esc(SCHOOL.name)}</span><span>Printed ${esc(stamp())}${d.printedBy ? " by " + esc(d.printedBy) : ""}</span></div>
  </body></html>`;
  const f = Object.assign(document.createElement("iframe"), { title: "print" });
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  const doc = f.contentDocument!;
  doc.open(); doc.write(html); doc.close();
  const go = () => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 1500); };
  const img = doc.querySelector("img");
  if (img && !img.complete) { img.onload = go; img.onerror = go; } else setTimeout(go, 50);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

/** Builds a real A4 PDF on the pad and downloads it as "<Title> - <date>.pdf". */
export async function downloadPadPdf(d: PadDoc, filename?: string) {
  const [{ jsPDF }, { default: autoTable }, img] = await Promise.all([import("jspdf"), import("jspdf-autotable"), loadImage(SCHOOL.logo)]);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
  const head = () => {
    let y = 10;
    if (img) { const h = 14, w = (img.naturalWidth / img.naturalHeight) * h; pdf.addImage(img, "PNG", (W - w) / 2, y, w, h); y += h + 4; }
    pdf.setFont("times", "normal").setFontSize(9).setTextColor(40);
    pdf.text(SCHOOL.address, W / 2, y, { align: "center" }); y += 4;
    pdf.text(`${SCHOOL.phone} · ${SCHOOL.web}`, W / 2, y, { align: "center" }); y += 3;
    pdf.setDrawColor(0, 57, 60).setLineWidth(0.6).line(12, y, W - 12, y);
    return y + 6;
  };
  let y = head();
  pdf.setFont("times", "bold").setFontSize(13).setTextColor(0).text(d.title.toUpperCase(), W / 2, y, { align: "center" }); y += 5;
  if (d.subtitle) { pdf.setFont("times", "normal").setFontSize(9).text(d.subtitle, W / 2, y, { align: "center" }); y += 5; }
  for (const rows of d.tables) {
    if (!rows.length) continue;
    autoTable(pdf, {
      head: [rows[0]!], body: rows.slice(1), startY: y + 2, margin: { left: 12, right: 12, top: 18, bottom: 16 },
      styles: { font: "times", fontSize: 8.5, cellPadding: 1.6, lineColor: 80, lineWidth: 0.15, textColor: 20 },
      headStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: "bold" },
    });
    y = ((pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
  }
  if (d.signatures?.length) {
    if (y + 30 > H - 18) { pdf.addPage(); y = 30; }
    const gap = 8, w = (W - 24 - gap * (d.signatures.length - 1)) / d.signatures.length;
    pdf.setFont("times", "normal").setFontSize(9);
    d.signatures.forEach((s, i) => { const x = 12 + i * (w + gap); pdf.setDrawColor(0).setLineWidth(0.2).line(x, y + 22, x + w, y + 22); pdf.text(s, x + w / 2, y + 27, { align: "center" }); });
  }
  const pages = pdf.getNumberOfPages(), at = stamp();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p).setFont("times", "normal").setFontSize(7.5).setTextColor(90);
    pdf.text(`${SCHOOL.name} · Printed ${at}${d.printedBy ? " by " + d.printedBy : ""}`, 12, H - 8);
    pdf.text(`Page ${p} of ${pages}`, W - 12, H - 8, { align: "right" });
  }
  pdf.save(`${slug(filename ?? `${d.title} - ${new Date().toISOString().slice(0, 10)}`)}.pdf`);
}
