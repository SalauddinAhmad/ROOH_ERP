// Rules-only purchase-bill check: no AI, no network, no API key — it runs in the browser.
// It suggests an expense head from the supplier/notes keywords, writes a plain-English voucher
// summary, and lists the details an auditor would expect but are absent. Suggestions are advisory:
// staff confirm the head before saving. The school's own rule list is the single source of truth.
import { amountInWords } from "./print-pad";
import { today } from "./dates";

export interface BillCheckInput {
  supplier: string;
  billNo: string;
  poNo: string;
  date: string;
  amount: number;
  contact: string;
  notes: string;
  hasFile?: boolean | undefined;
}
export interface BillCheckResult {
  head: string;
  reason: string;
  summary: string;
  missing: string[];
  matched: string[];
}

/** head = which expense-head name this concept covers; words = phrases that point to it. A trailing * means "starts with". */
interface Concept {
  head: RegExp;
  words: string[];
}

const CONCEPTS: Concept[] = [
  {
    head: /electric|power (?:bill|supply)|kwh/i,
    words: [
      "electricity",
      "electric",
      "DESCO",
      "power bill",
      "kwh",
      "meter reading",
      "meter",
      "transformer",
      "sub station",
      "wiring",
    ],
  },
  {
    head: /internet|broadband|wi-?fi|network|telecom|connectivity/i,
    words: [
      "internet",
      "broadband",
      "wi-fi",
      "wifi",
      "router",
      "modem",
      "btl",
      "fiber@home",
      "link3",
      "ctg",
      "connection charge",
      "bandwidth",
      "monthly internet",
    ],
  },
  {
    head: /water|gas|teleph|phone|wasa|titas|utility/i,
    words: [
      "water bill",
      "wasa",
      "gas bill",
      "titas",
      "telephone",
      "phone bill",
      "landline",
      "utility",
    ],
  },
  {
    head: /clean|hygien|sanit|wash|sweep|pest|mosquito|foggi|garbage|dustbin/i,
    words: [
      "cleaning",
      "soap",
      "detergent",
      "bleach",
      "phenyl",
      "floor cleaner",
      "mop",
      "broom",
      "dustbin",
      "garbage",
      "pest control",
      "mosquito",
      "foggling",
      "sanitizer",
      "tissue",
      "toilet",
      "duster",
      "dishwash",
    ],
  },
  {
    head: /meal|food|cater|lunch|tiffin|grocery|kitchen|pantry/i,
    words: [
      "meal",
      "food",
      "rice",
      "dal",
      "lentil",
      "cooking oil",
      "soybean oil",
      "vegetable",
      "egg",
      "chicken",
      "beef",
      "mutton",
      "fish",
      "onion",
      "potato",
      "sugar",
      "tea",
      "milk",
      "biscuit",
      "lunch",
      "catering",
      "grocery",
      "kitchen",
      "spice",
      "salt",
      "gas cylinder",
      "water bottle",
      "snack",
      "fruit",
      "banana",
      "khejur",
      "cake",
      "refreshment",
    ],
  },
  {
    head: /book|notebook|stationer|paper|diary|library|copy/i,
    words: [
      "notebook",
      "copy paper",
      "paper",
      "pen",
      "pencil",
      "eraser",
      "sharpener",
      "scale",
      "cardboard",
      "file",
      "folder",
      "marker",
      "whiteboard",
      "chalk",
      "photocopy",
      "xerox",
      "diary",
      "chart",
      "register",
      "ledger",
      "stapler",
      "clip",
      "envelope",
      "glue",
      "colour",
      "crayon",
      "slate",
      "bag",
    ],
  },
  {
    head: /advertis|market|brand|publicity|media/i,
    words: [
      "advertis*",
      "banner",
      "poster",
      "flyer",
      "brochure",
      "social media",
      "facebook",
      "campaign",
      "signboard",
      "hoarding",
      "promotion",
      "sticker",
      "leaflet",
      "photographer",
      "videographer",
    ],
  },
  {
    head: /asset|furniture|equipment|machine|vehicle|computer|laptop|printer|device|infrastructure|capex|fixed/i,
    words: [
      "furniture",
      "chair",
      "desk",
      "bench",
      "table",
      "almirah",
      "cupboard",
      "fan",
      "cooler",
      "AC",
      "air conditioner",
      "TV",
      "television",
      "projector",
      "computer",
      "CPU",
      "monitor",
      "laptop",
      "printer",
      "photocopier",
      "scanner",
      "generator",
      "inverter",
      "battery",
      "UPS",
      "refrigerator",
      "fridge",
      "water purifier",
      "CCTV",
      "camera",
      "pump",
      "motor",
      "geyser",
      "microwave",
      "stove",
      "playground",
      "swing",
      "mounting",
      "installation",
    ],
  },
  {
    head: /transport|fuel|petrol|diesel|cng|vehicle|rickshaw|bus|micro|auto|driver|travel/i,
    words: [
      "petrol",
      "diesel",
      "CNG",
      "octane",
      "fuel",
      "rickshaw",
      "microbus",
      "taxi",
      "bus",
      "driver",
      "fare",
      "transport",
      "toll",
      "parking",
      "garage",
      "tyre",
      "servicing",
      "trip",
      "travel",
      "advance to driver",
    ],
  },
  {
    head: /repair|maint|servic|plumbing|paint|upkeep/i,
    words: [
      "repair",
      "maint*",
      "servic*",
      "plumbing",
      "painting",
      "paint",
      "carpentry",
      "welding",
      "overhaul",
      "spare part",
      "gas filling",
    ],
  },
  {
    head: /medical|health|medicine|clinic|first.?aid|doctor|nurse/i,
    words: [
      "medicine",
      "medical",
      "first aid",
      "doctor",
      "clinic",
      "health camp",
      "ambulance",
      "bandage",
      "dressing",
      "paracetamol",
      "oral saline",
      "syringe",
      "glove",
    ],
  },
  {
    head: /event|program|ceremony|annual|prize|award|guest|hospitality|celebrat/i,
    words: [
      "event",
      "program",
      "ceremony",
      "annual day",
      "prize",
      "award",
      "shield",
      "trophy",
      "medal",
      "guest",
      "flower",
      "decoration",
      "sound system",
      "stage",
      "tent",
      "pandal",
      "souvenir",
      "gift",
      "memento",
    ],
  },
  {
    head: /train|workshop|seminar|orientation|conference|develop/i,
    words: [
      "training",
      "workshop",
      "seminar",
      "orientation",
      "conference",
      "facilitator",
      "handout",
    ],
  },
  {
    head: /software|licence|license|subscription|website|domain|hosting|portal|membership|magazine|newspaper|journal/i,
    words: [
      "software",
      "licence",
      "license",
      "renewal",
      "domain",
      "hosting",
      "website",
      "antivirus",
      "subscription",
      "newspaper",
      "magazine",
      "journal",
      "google workspace",
      "microsoft 365",
      "zoom",
      "canva",
      "LMS",
      "ERP",
    ],
  },
  {
    head: /security|guard|watchman/i,
    words: ["security", "guard", "watchman", "salar", "uniform", "walkie talkie"],
  },
  {
    head: /salary|payroll|wage|stipend|allowance|bonus/i,
    words: [
      "salary",
      "payroll",
      "wage",
      "stipend",
      "allowance",
      "festival bonus",
      "boishakh allowance",
    ],
  },
  { head: /rent|lease|hire|occupancy/i, words: ["rent", "lease", "hire", "occupancy"] },
  {
    head: /karz|charit|donat|zakat|sadaqah|welfare/i,
    words: ["karz", "charity", "donation", "zakat", "sadaqah", "welfare", "orphan"],
  },
  {
    head: /print|publication|press/i,
    words: [
      "printing",
      "publication",
      "press",
      "question paper",
      "report card",
      "admit card",
      "id card",
      "invitation",
    ],
  },
];

const STOP = new Set([
  "and",
  "the",
  "for",
  "with",
  "of",
  "to",
  "an",
  "other",
  "general",
  "expenses",
  "expense",
  "head",
  "items",
  "services",
  "bills",
  "purchase",
]);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const taka = (n: number) => "৳" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Capital-only terms: in small letters they are ordinary words ("follow-ups", "a/c"). */
const CASE_SENSITIVE = new Set(["AC", "UPS"]);
/** Whole-word keyword match, singular or plural. A trailing * matches any ending. */
function hit(raw: string, low: string, w: string): boolean {
  const stem = w.endsWith("*");
  const k = stem ? w.slice(0, -1) : w;
  if (!k) return false;
  const tail = stem ? "" : "(?:e?s)?(?![A-Za-z0-9])";
  const text = CASE_SENSITIVE.has(k) ? raw : low;
  const word = CASE_SENSITIVE.has(k) ? k : k.toLowerCase();
  return new RegExp(`(^|[^A-Za-z0-9])${esc(word)}${tail}`).test(text);
}

/** Words taken straight from the head's own name — the strongest signal of all. */
const nameWords = (name: string) =>
  name
    .toLowerCase()
    .split(/[^a-z0-9+&]+/)
    .filter((w) => w.length > 3 && !STOP.has(w));

export function suggestHead(
  supplier: string,
  notes: string,
  heads: string[],
): { head: string; score: number; hits: string[] } {
  const raw = `${supplier} ${notes}`;
  const low = raw.toLowerCase();
  let best = { head: "", score: 0, hits: [] as string[] };
  for (const h of heads) {
    const hits: string[] = [];
    let score = 0;
    for (const c of CONCEPTS)
      if (c.head.test(h))
        for (const w of c.words)
          if (hit(raw, low, w)) {
            hits.push(w.replace(/\*$/, ""));
            score += 1;
          }
    for (const w of nameWords(h))
      if (low.includes(w)) {
        hits.push(w);
        score += 3;
      }
    if (score > best.score) best = { head: h, score, hits: [...new Set(hits)] };
  }
  return best;
}

const QTY_UNITS =
  "pcs|pc|pieces?|piece|nos?|units?|unit|dozen|doz|pkts?|packets?|packet|boxes|box|cartons?|carton|reams?|ream|copies|copy|sets?|set|kgs?|kg|litres?|litre|ltrs?|ltr|bottles?|bottle|pairs?|pair|days?|day|months?|month|hours?|hour|feet|ft|meters?|meter|cups?|cup|plates?|plate|heads?|head|bags?|bag|books?|book|notebooks?|notebook|pens?|pen|chalk|cardboard|files?|file|bundles?|bundle|gallons?|gallon|cartons?";
const hasQty = (t: string) =>
  new RegExp(`\\b\\d+\\s*(?:${QTY_UNITS})\\b`, "i").test(t) ||
  /\bqty\b|\bquantity\b/i.test(t) ||
  /\d+\s*[x×]\s*\d+/.test(t);
const hasRate = (t: string) =>
  /(?:৳|\b(?:tk|taka|rs)\.?)\s*\d+/i.test(t) ||
  /\d+(?:\.\d+)?\s*(?:৳|(?:tk|taka|rs)\b)/i.test(t) ||
  /\b(?:rate|per|@)\s*[:=]?\s*\d+/i.test(t) ||
  /\d+(?:\.\d+)?\s*\/\s*(?:pcs?|pc|piece|copy|kg|litre|ltr|bottle|box|set|month|day|hour|dozen|ream|feet|ft|gallon)\b/i.test(
    t,
  );
const hasVat = (t: string) => /\bvat\b|\bAIT\b|value added tax/i.test(t);
const hasOrderedBy = (t: string) =>
  /ordered by|requested by|approved by|approv|sanction|requisition|\bMR\b|indent|authority|principal|chairman/i.test(
    t,
  );
const hasDelivery = (t: string) =>
  /deliver|received on|service (?:from|period|for)|supply(?:ed)? on|installation on|deployment/i.test(
    t,
  );
const hasQuote = (t: string) => /quotation|quote|proforma|comparison|tender|samples? from/i.test(t);

/** The money total written in the notes. "total 100 notebooks" is a quantity, so it does not count. */
function totalInNotes(t: string): number | null {
  const label = "(?:total|amount|sum|gross)";
  const number = "(\\d[\\d,]{2,}(?:\\.\\d+)?)(?![\\d,]*\\d)";
  const withCurrency = new RegExp(
    `${label}[^\\d\\n]{0,8}(?:৳|\\b(?:tk|taka|rs)\\.?)\\s*${number}`,
    "i",
  );
  const alone = new RegExp(
    `${label}\\D{0,10}${number}(?=\\s*(?:৳|/-|[.,;)\\n]|$|(?:tk|taka|rs|only|incl\\w*|with|for|after|and|paid)\\b))`,
    "i",
  );
  const found = (withCurrency.exec(t) ?? alone.exec(t))?.[1];
  if (!found) return null;
  const n = Number(found.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Words that describe the paperwork, not the goods — kept out of the "what was bought" phrase. */
const MONTH_WORDS = new Set([
  "jan",
  "january",
  "feb",
  "february",
  "mar",
  "march",
  "apr",
  "april",
  "may",
  "jun",
  "june",
  "jul",
  "july",
  "aug",
  "august",
  "sep",
  "sept",
  "september",
  "oct",
  "october",
  "nov",
  "november",
  "dec",
  "december",
]);
const DROP = new Set([
  "each",
  "per",
  "rate",
  "total",
  "amount",
  "sum",
  "gross",
  "bill",
  "invoice",
  "against",
  "vide",
  "with",
  "for",
  "of",
  "to",
  "the",
  "a",
  "an",
  "in",
  "on",
  "at",
  "and",
  "or",
  "is",
  "it",
  "we",
  "as",
  "by",
  "from",
  "this",
  "that",
  "same",
  "kindly",
  "done",
  "included",
  "including",
  "quotation",
  "quotations",
  "quote",
  "ordered",
  "approved",
  "requested",
  "delivered",
  "delivery",
  "received",
  "attached",
  "dated",
  "date",
  "taka",
  "tk",
  "rs",
  "vat",
  "ait",
  "principal",
  "chairman",
  "manager",
  "admin",
  "sir",
  "madam",
  "items",
  "item",
  "units",
  "unit",
]);

/** The first meaningful words of the notes — money, numbers and paperwork language stripped out. */
function itemsPhrase(notes: string): string {
  const cleaned = notes
    .replace(/[@@]\s*\d+(?:[.,]\d+)?/g, " ")
    .replace(/(?:৳|\b(?:tk|taka|rs)\.?)\s*\d+(?:[.,]\d+)?/gi, " ")
    .replace(/\d+(?:[.,]\d+)?\s*(?:৳|(?:tk|taka|rs)\b\.?)/gi, " ")
    .replace(/\b(?:rate|per)\s*[:=]?\s*\d+(?:[.,]\d+)?/gi, " ")
    .replace(/\d/g, " ")
    .replace(/[^\w\s/&+-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return cleaned
    .split(" ")
    .filter((w) => w.length > 1 && !DROP.has(w) && !MONTH_WORDS.has(w))
    .slice(0, 9)
    .join(" ");
}

function longDate(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  if (!y || !m || !day || !MONTHS[m - 1]) return d;
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

export function checkBill(input: BillCheckInput, heads: string[]): BillCheckResult {
  const supplier = input.supplier.trim(),
    notes = input.notes.trim(),
    amount = Number(input.amount) || 0;
  const { head, hits } = suggestHead(supplier, notes, heads);

  const missing: string[] = [];
  if (!supplier) missing.push("Supplier name");
  if (!input.billNo.trim()) missing.push("Bill number");
  if (!input.poNo.trim()) missing.push("Purchase order (PO) number");
  if (!input.contact.trim()) missing.push("Supplier contact number");
  else if (!/^01\d{9}$/.test(input.contact.trim()))
    missing.push("Supplier contact number is not an 11-digit mobile number");
  if (!input.date) missing.push("Bill date");
  else if (input.date > today()) missing.push("Bill date is in the future");
  if (!(amount > 0)) missing.push("Bill amount");
  if (!notes) missing.push("Item details — what was bought, how much");
  else {
    if (!hasQty(notes)) missing.push("Quantity of each item");
    if (!hasRate(notes)) missing.push("Unit price of each item");
    if (!hasVat(notes) && amount >= 5000) missing.push("VAT/AIT — not mentioned on the bill");
    if (!hasOrderedBy(notes)) missing.push("Who ordered or approved it");
    if (!hasDelivery(notes)) missing.push("Delivery or service date");
    if (amount >= 50000 && !hasQuote(notes))
      missing.push(`Price quotations — needed for bills of ${taka(50000)} and above`);
    const total = totalInNotes(notes);
    if (total !== null && amount > 0 && Math.abs(total - amount) > 1)
      missing.push(`Amount differs from the total written in the notes (${taka(total)})`);
  }
  if (!input.hasFile) missing.push("Bill image or PDF not attached");

  const items = itemsPhrase(notes) || head.replace(/\s*\/\s*/g, " ").toLowerCase() || "goods";
  const s1 =
    `Purchase of ${items} from ${supplier || "(supplier not named)"}` +
    (input.poNo.trim() ? ` against PO ${input.poNo.trim()}` : "") +
    (input.billNo.trim() ? ` vide bill no. ${input.billNo.trim()}` : "") +
    (input.date ? ` dated ${longDate(input.date)}` : "") +
    ".";
  const s2 =
    amount > 0 ? `Total ${taka(amount)} (${amountInWords(amount)}).` : "Amount not entered.";
  const s3 = hasVat(notes)
    ? "VAT/AIT is mentioned on the bill."
    : amount >= 5000
      ? "No VAT/AIT mentioned — confirm the deduction before payment."
      : "";
  const s4 = input.hasFile ? "Bill image attached." : "Bill image not attached.";
  const summary = [s1, s2, s3, s4].filter(Boolean).join(" ").slice(0, 800);

  return {
    head,
    reason: hits.length
      ? `matched on ${hits.slice(0, 5).join(", ")}`
      : "no keyword matched — please choose the head yourself",
    summary,
    missing: missing.slice(0, 10),
    matched: hits,
  };
}
