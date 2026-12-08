// ---------------------------------------------------------------------------
// FB-14 (Customer Feedback 07/12/2569): ค้นหาทั้งระบบที่ใช้ง่าย
//   ช่องค้นหาบนหัวเว็บเดิมพาไปหน้าใบงานอย่างเดียว ทั้งที่ข้อความบอกว่าค้น "ชื่อลูกค้า เบอร์โทร SN เลขสัญญา"
//   → หน้า /search แสดงผลแยกหมวด (ใบงาน · คิว · ลูกค้า/สาขา · เครื่อง · สัญญา · ใบเสนอราคา) ตามสิทธิ์ของผู้ใช้
//   ผลลัพธ์ทุกหมวดมาจาก API รายการเดิม (backend กรองสิทธิ์/ขอบเขตข้อมูลเหมือนหน้ารายการ) — หน้านี้ไม่กรองสิทธิ์เอง
// ไฟล์นี้เป็น pure function (ไม่มี React / fetch) ทดสอบด้วย node --test
// ---------------------------------------------------------------------------

export type SearchSectionKey = "jobs" | "queues" | "customers" | "equipment" | "contracts" | "quotations";

export interface SearchSection {
  key: SearchSectionKey;
  label: string;
  /** สิทธิ์ที่ต้องมีอย่างน้อยหนึ่งข้อ (ตรงกับเมนูของหน้านั้น) */
  perms: string[];
  /** หน้ารายการเต็มพร้อมคำค้น */
  listHref: (q: string) => string;
}

export const SEARCH_MIN_CHARS = 2;
/** จำนวนผลต่อหมวดที่แสดงในหน้าค้นหารวม (ที่เหลือกด "ดูทั้งหมด") */
export const SEARCH_PER_SECTION = 5;

const enc = encodeURIComponent;

export const SEARCH_SECTIONS: SearchSection[] = [
  { key: "jobs", label: "ใบงาน", perms: ["jobs:view"], listHref: (q) => `/jobs?status=ALL&q=${enc(q)}` },
  { key: "queues", label: "คิวช่าง", perms: ["svcqueue:view"], listHref: (q) => `/service-queue?q=${enc(q)}` },
  { key: "customers", label: "ลูกค้า / สาขา", perms: ["partners:view"], listHref: (q) => `/customers?q=${enc(q)}` },
  { key: "equipment", label: "เครื่อง (SN / รุ่น)", perms: ["inventory:view"], listHref: (q) => `/equipment?q=${enc(q)}` },
  { key: "contracts", label: "สัญญาเช่า", perms: ["contracts:view"], listHref: (q) => `/contracts?q=${enc(q)}` },
  { key: "quotations", label: "ใบเสนอราคา", perms: ["quotations:view"], listHref: (q) => `/quotations?stage=all&q=${enc(q)}` },
];

/** หมวดที่ผู้ใช้ค้นได้ตามสิทธิ์ */
export function sectionsFor(has: (perm: string) => boolean): SearchSection[] {
  return SEARCH_SECTIONS.filter((s) => s.perms.some((p) => has(p)));
}

const THAI_DIGITS = "๐๑๒๓๔๕๖๗๘๙";

/**
 * จัดคำค้นให้พร้อมส่ง: ตัดช่องว่างหัวท้าย · ช่องว่างหลายตัวเหลือตัวเดียว · เลขไทย → เลขอารบิก
 * (ผู้ใช้พิมพ์เลขไทยจากแป้นภาษาไทยได้โดยไม่ต้องสลับแป้น)
 */
export function normalizeQuery(raw: string): string {
  return String(raw ?? "")
    .replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

/** คำค้นยาวพอให้ค้นหรือยัง · ข้อความบอกผู้ใช้เมื่อยังไม่พอ ("" = พร้อมค้น) */
export function queryHint(q: string): string {
  const n = normalizeQuery(q).length;
  if (n === 0) return "พิมพ์เลขงาน เลขคิว ชื่อร้าน เบอร์โทร SN หรือเลขสัญญา แล้วกด Enter";
  if (n < SEARCH_MIN_CHARS) return `พิมพ์อย่างน้อย ${SEARCH_MIN_CHARS} ตัวอักษร`;
  return "";
}

/** ข้อความสรุปผลรวม (อ่านให้ screen reader ด้วย aria-live) */
export function resultSummary(counts: Partial<Record<SearchSectionKey, number>>, loading: boolean): string {
  if (loading) return "กำลังค้นหา…";
  const total = Object.values(counts).reduce((a: number, b) => a + (Number(b) || 0), 0);
  if (!total) return "ไม่พบผลลัพธ์ — ลองพิมพ์คำสั้นลง หรือค้นด้วยเบอร์โทร / SN";
  return `พบ ${total.toLocaleString("th-TH")} รายการ`;
}
