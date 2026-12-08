// ---------------------------------------------------------------------------
// FB-09 · Unified Import — ชนิดข้อมูล + ฟังก์ชันบริสุทธิ์ของหน้า "นำเข้าลูกค้าและเครื่องเดิม" (ทดสอบด้วย node --test)
// ---------------------------------------------------------------------------
export type Action = "CREATE" | "FILL" | "CHANGE" | "UNCHANGED" | "REVIEW";
export interface UiIssue {
  level: "BLOCK" | "WARN";
  code: string;
  rowNos: number[];
  entity?: "CUSTOMER" | "BRANCH" | "EQUIPMENT" | "FILE";
  ref?: string;
  field?: string;
  message: string;
}
export interface UiCounts {
  total: number;
  create: number;
  fill: number;
  change: number;
  unchanged: number;
  review: number;
}
export interface UiSummary {
  rowsRead: number;
  rowsExcluded: number;
  rowsWithEquipment: number;
  customers: UiCounts;
  branches: UiCounts;
  equipment: UiCounts;
  blocking: number;
  warnings: number;
  pmReady: number;
  pmWaiting: number;
  moves: number;
}
export interface UiCandidate {
  id: string;
  label: string;
  why: string;
}
export interface UiEntity {
  ref: string;
  action: Action;
  existingId: string;
  code: string;
  generateCode: boolean;
  name: string;
  reason: string;
  candidates: UiCandidate[];
  changes: Array<{ field: string; label: string; before: string; after: string; kind: string }>;
}
export interface UiEquipment {
  ref: string;
  rowNo: number;
  action: Action;
  existingId: string;
  serial: string;
  importKey: string;
  useTmp: boolean;
  reason: string;
  values: Record<string, string>;
  pm: { state: string; message: string };
  move: { needsConfirm: boolean } | null;
}
export interface UiRow {
  rowNo: number;
  excluded: boolean;
  customerRef: string;
  branchRef: string;
  equipmentRef: string;
  blocking: number;
  warnings: number;
  values: Record<string, string>;
}
export interface UiPlan {
  customers: UiEntity[];
  branches: UiEntity[];
  equipment: UiEquipment[];
  rows: UiRow[];
  issues: UiIssue[];
  summary: UiSummary;
  canCommit: boolean;
}
export interface UiDecisions {
  rowEdits?: Record<string, Record<string, string>>;
  excludeRows?: number[];
  customerMatch?: Record<string, string>;
  branchMatch?: Record<string, string>;
  equipmentMatch?: Record<string, string>;
  fieldChoice?: Record<string, Record<string, string>>;
  skipChange?: Record<string, string[]>;
  clearFields?: Record<string, string[]>;
  moveConfirm?: Record<string, { reason: string }>;
  acceptSuggestedKeys?: boolean;
}
export interface UiBatch {
  id: string;
  status: "NEEDS_REVIEW" | "READY" | "COMMITTING" | "COMPLETED" | "FAILED" | "CANCELLED";
  statusLabel: string;
  migrationSource: string;
  fileName: string;
  revision: number;
  previewToken: string;
  decisions: UiDecisions;
  unknownHeaders: string[];
  blankRowsSkipped: number;
  createdByName: string;
  createdAt: string;
  commit: { byName: string; finishedAt?: string; error?: string } | null;
  result: { created: Record<string, number>; updated: Record<string, number> } | null;
  pm: { status: "NONE" | "PENDING" | "DONE" | "FAILED"; pendingCount: number; lastError: string } | null;
  plan: UiPlan | null;
}

export const BATCH_STEP_LABELS = ["เลือกไฟล์", "ตรวจสอบข้อมูล", "แก้ไขรายการที่มีปัญหา", "ยืนยันนำเข้า", "ดูผลการนำเข้า"] as const;
export const ACTION_TH: Record<Action, string> = {
  CREATE: "สร้างใหม่",
  FILL: "เติมข้อมูล",
  CHANGE: "เปลี่ยนข้อมูล",
  UNCHANGED: "ไม่เปลี่ยน",
  REVIEW: "ต้องตรวจสอบ",
};

/** ขั้นที่แสดงใน Step Indicator (0-based) */
export function stepOfBatch(b: Pick<UiBatch, "status"> | null, view: "check" | "fix" | "confirm"): number {
  if (!b) return 0;
  if (b.status === "COMPLETED") return 4;
  if (b.status === "COMMITTING") return 3;
  if (view === "fix") return 2;
  if (view === "confirm") return 3;
  return 1;
}

export type FixKind = "MATCH" | "CHOOSE_VALUE" | "MOVE" | "SKIP_CHANGE" | "EDIT_ROW" | "NONE";
/** ปุ่มแก้ที่เหมาะกับปัญหาแต่ละแบบ (ไม่ต้องจำ ไม่ต้องเดา) */
export function issueFixKind(i: Pick<UiIssue, "code" | "level" | "field" | "rowNos">): FixKind {
  if (["NAME_MATCHES_EXISTING", "CODE_NOT_FOUND"].includes(i.code)) return "MATCH";
  if (i.code === "GROUP_CONFLICT") return "CHOOSE_VALUE";
  if (i.code === "MOVE_NEEDS_CONFIRM") return "MOVE";
  if (i.level === "WARN" && ["CHANGE_VALUE", "PM_CHANGE"].includes(i.code)) return "SKIP_CHANGE";
  if (i.level === "BLOCK" && i.field && i.rowNos.length === 1 && !["NO_CUSTOMER_KEY", "NO_BRANCH_KEY", "NO_EQUIPMENT_KEY"].includes(i.code)) return "EDIT_ROW";
  return "NONE";
}

/** สรุปก่อนยืนยันเป็นประโยคภาษาง่าย (ไม่แสดงบรรทัดที่เป็น 0 ยกเว้นรายการที่ต้องแก้) */
export function summarySentences(s: UiSummary): string[] {
  const out: string[] = [];
  const push = (n: number, t: string) => n > 0 && out.push(t.replace("{n}", n.toLocaleString("th-TH")));
  push(s.customers.create, "ลูกค้าใหม่ {n} ราย");
  push(s.customers.fill + s.customers.change, "อัปเดตลูกค้าเดิม {n} ราย");
  push(s.branches.create, "สาขาใหม่ {n} สาขา");
  push(s.branches.fill + s.branches.change, "อัปเดตสาขาเดิม {n} สาขา");
  push(s.equipment.create, "เครื่องใหม่ {n} เครื่อง");
  push(s.equipment.fill + s.equipment.change, "อัปเดตเครื่องเดิม {n} เครื่อง");
  push(s.customers.unchanged + s.branches.unchanged + s.equipment.unchanged, "รายการที่ไม่เปลี่ยน {n} รายการ");
  push(s.pmReady, "ตั้งค่ารอบ PM {n} เครื่อง");
  push(s.pmWaiting, "เครื่องที่รอกำหนดรอบ PM {n} เครื่อง");
  out.push(`รายการที่ต้องแก้ไข ${s.blocking.toLocaleString("th-TH")} รายการ`);
  return out;
}

/** idempotencyKey ต่อชุด + รุ่นผลตรวจ — เก็บใน sessionStorage: กดซ้ำ/รีเฟรชระหว่างบันทึกแล้วส่งใหม่ = key เดิม (ไม่บันทึกซ้ำ) */
export function newIdempotencyKey(batchId: string, previewToken: string, store: Pick<Storage, "getItem" | "setItem"> | null = typeof window !== "undefined" ? window.sessionStorage : null): string {
  const slot = `ui-commit-${batchId}-${previewToken}`;
  try {
    const cur = store?.getItem(slot);
    if (cur) return cur;
  } catch {
    /* sessionStorage ใช้ไม่ได้ (โหมดส่วนตัว) — ใช้ key ใหม่ในหน่วยความจำ */
  }
  const rnd = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("");
  const key = `ui-${batchId.slice(-8)}-${rnd}`.slice(0, 80);
  try {
    store?.setItem(slot, key);
  } catch {
    /* ไม่เป็นไร */
  }
  return key;
}

/** ชื่อช่องภาษาไทย (ตรงกับแถว 2 ของเทมเพลต) — ใช้บอกผู้ใช้ว่ากำลังแก้ช่องไหน (DEF-UI-07) */
export const FIELD_LABELS: Record<string, string> = {
  customerImportKey: "กลุ่มลูกค้าสำหรับนำเข้า", customerCode: "รหัสลูกค้า", customerName: "ชื่อลูกค้า", branchImportKey: "กลุ่มสาขาสำหรับนำเข้า",
  branchCode: "รหัสสาขา", branchName: "ชื่อร้าน/สาขา", equipmentImportKey: "อ้างอิงเครื่องสำหรับนำเข้า", equipmentSerial: "SN เครื่อง",
  equipmentModel: "รุ่นเครื่อง", equipmentStatus: "สถานะเครื่อง", equipmentBusinessType: "ประเภทการขาย/เช่า", customerType: "บริษัท/บุคคล",
  customerPhone: "เบอร์ลูกค้า", customerEmail: "อีเมลลูกค้า", customerTaxId: "เลขผู้เสียภาษี", customerAddress: "ที่อยู่ลูกค้า",
  customerContact: "ผู้ติดต่อลูกค้า", branchContact: "ผู้ติดต่อสาขา", branchPhone: "เบอร์สาขา", branchAddress: "ที่อยู่สาขา",
  branchSubdistrict: "ตำบล/แขวง", branchDistrict: "อำเภอ/เขต", branchProvince: "จังหวัดสาขา", branchPostcode: "รหัสไปรษณีย์สาขา",
  branchLatitude: "ละติจูดสาขา", branchLongitude: "ลองจิจูดสาขา", branchMapUrl: "ลิงก์แผนที่", branchNote: "หมายเหตุสาขา",
  equipmentCategory: "หมวดหมู่เครื่อง", equipmentMachineType: "ประเภทเครื่อง", equipmentSupplier: "ผู้จำหน่าย", equipmentWarehouse: "คลังเครื่อง",
  equipmentZone: "โซน", equipmentAddress: "ที่อยู่เครื่องเฉพาะตัว", equipmentDistrict: "อำเภอ/เขตของเครื่อง", equipmentProvince: "จังหวัดของเครื่อง",
  equipmentPostcode: "รหัสไปรษณีย์ของเครื่อง", equipmentInboundDate: "วันที่รับเข้าคลัง", pmIntervalMonths: "รอบ PM ทุกกี่เดือน",
  lastPmDate: "วันที่ PM ล่าสุด", equipmentFilterUnit: "เครื่องกรอง", equipmentInstallDate: "วันที่ติดตั้ง", equipmentNote: "หมายเหตุเครื่อง",
  salesOwner: "เซลล์ผู้รับผิดชอบ", equipmentTechnician: "ช่างผู้รับผิดชอบ",
};
