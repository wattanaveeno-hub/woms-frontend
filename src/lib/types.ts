import type { InstallChargeSnapshot, StandardCostSnapshot } from "./installPrice";
// MOVE (ย้ายเครื่อง) เพิ่มรอบ Requirement.xlsx
// Round 8 (JOB-01): เพิ่มแบบ additive — ค่าเดิมยังใช้ได้
export type JobType =
  | "INSTALL"
  | "INSTALL_RENT"
  | "INSTALL_SALE"
  | "INSTALL_HIRE_PURCHASE"
  | "PM"
  | "CM"
  | "PM_CM"
  | "MOVE"
  | "RETRIEVE"
  /** FB-13 ส่งเครื่อง */
  | "DELIVERY"
  | "REMOVE"
  | "PART_REPLACE"
  | "OTHER";
/** ประเภทลูกค้าในหรือนอก (JOB-01) */
export type CustomerType = "" | "IN" | "OUT";
export type JobSubType = "PICKUP_REPAIR" | "RETURN" | "";
export type JobStatus = "OPEN" | "HOLD" | "CLOSED" | "CANCELLED";

export type Role = "developer" | "ceo" | "admin" | "manager" | "acc" | "tech" | "sales" | "store" | "viewer";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  team?: string;
  zones?: string[];
  phone?: string;
  /** FB-12: รหัสเซลล์ ใช้ในเลขที่สัญญา ("" = ยังไม่ตั้ง) */
  salesCode?: string;
  dailyCapacity?: number;
  /** D-04: ต้องเปลี่ยนรหัสผ่านก่อนใช้งาน (บัญชีใหม่ / ถูกรีเซ็ต) — ไม่มีค่า = ไม่บังคับ */
  mustChangePassword?: boolean;
  /** OD-RBAC-02 (รอบ 7): token กันบันทึกทับ */
  updatedAt?: string;
  /** RBAC-D01 (รอบ 7): ผู้ดูแลระบบสูงสุด (Protected System Admin) — backend คำนวณ */
  protectedAdmin?: boolean;
  /** AUTH-01: สิทธิ์รายบุคคล (ไม่มี = ตามบทบาทอย่างเดียว) */
  permissionOverrides?: { grant: string[]; deny: string[]; updatedAt?: string; updatedBy?: string };
  /** เข้าระบบสำเร็จครั้งล่าสุด (ISO) และอุปกรณ์ */
  lastLoginAt?: string;
  lastLoginDevice?: "mobile" | "desktop" | "";
  /** ล็อกอินผิดในรอบปัจจุบัน / ถูกระงับชั่วคราว (GET /api/users) */
  loginFailures?: number;
  loginLocked?: boolean;
  loginRetryAfterSec?: number;
}

export interface Job {
  /** D-15: ตำบล/แขวงของสาขา (GET /api/jobs/:id อ่านจากสาขาปัจจุบัน · ไม่มี = "") */
  siteSubdistrict?: string;
  /** Q-R3-03: ใบงานที่ยกเลิก — ช่างได้มุมมองประวัติย่อ (ไม่มีเครื่อง/SN/ที่อยู่) */
  restricted?: boolean;
  restrictedReason?: string;
  /** Q-R3-13: ฉบับแก้ไขหลังปิดงานปัจจุบัน (ไม่มี/0 = ฉบับปิดงาน) และสถานะการลงนามใหม่ */
  currentRevisionNo?: number;
  revisionSignatureStatus?: "" | "NOT_REQUIRED" | "PENDING_RESIGN" | "RESIGNED";
  closedById?: string;
  closedByName?: string;
  /** FB-24 รอตรวจปิดงาน */
  closeReview?: JobCloseReview;
  jobId: string;
  jobType: JobType;
  jobSubType: JobSubType;
  jobName: string;
  technicianTeam: string;
  /** ผู้รับผิดชอบรายบุคคล (users._id) — [] = ใบงานเก่าที่มอบหมายด้วยทีมอย่างเดียว */
  technicianIds?: string[];
  /** สาขา/สถานที่ปฏิบัติงาน (customer_sites._id) */
  siteId?: string;
  /** ลูกค้า (partners._id) */
  customerId?: string;
  /** Round 8 — ประเภทลูกค้าใน/นอก และรหัสสาขา 2 หลัก (ข้อความ) */
  customerType?: CustomerType;
  branchNo?: string;
  /** ที่อยู่ติดตั้งระดับใบงาน (SCR-JOB-001) */
  installAddress?: string;
  /** D-03 snapshot ลูกค้า/สาขา ณ ตอนเปิดงาน (backend ตั้งให้ — ฟอร์มไม่ส่ง) · ใบงานเก่าไม่มี */
  customerCode?: string;
  customerName?: string;
  storeName?: string;
  siteLat?: number;
  siteLng?: number;
  /** จำนวนเครื่องในใบงาน (backend นับให้) */
  equipmentCount?: number;
  // ---- workflow ที่เพิ่มรอบ Requirement.xlsx ----
  stage?: JobStage | "";
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  startedAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  // พักงาน (JOB-02)
  holdAt?: string;
  holdBy?: string;
  holdReason?: string;
  rescheduleRequests?: RescheduleRequest[];
  /** MOM-19: ประวัติเซลล์แจ้งเลื่อนงาน (ใหม่สุดท้ายรายการ) */
  salesPostpones?: SalesPostpone[];
  revenueAmount?: number;
  costAmount?: number;
  financeNote?: string;
  financeBy?: string;
  financeAt?: string;
  salesPerson: string;
  model: string;
  filterUnit: string;
  contactName: string;
  phone: string;
  jobDate: string;
  jobTime: string;
  mapLink: string;
  note: string;
  status: JobStatus;
  createdAt: string;
  /** ผู้เปิดใบงาน (ใบงานก่อน 12 พ.ย. 69 ไม่มี) */
  createdById?: string;
  createdByName?: string;
  updatedAt: string;
  closedAt: string;
  signerName: string;
  closeNote: string;
  signature: string;
  photos: string[];
}

/**
 * ใบงานที่ได้จาก endpoint แบบรายการ (Phase 9.1)
 *
 * รายการใบงานไม่ส่งรูปหน้างานและลายเซ็นกลับมา เพราะเป็น base64 ที่หนักมาก
 * (ใบละได้ถึง ~8 MB) หน้าไหนที่ต้องใช้หลักฐานต้องเปิดใบงานนั้นด้วย api.getJob()
 * — ห้ามไล่ยิง getJob ทีละแถวในรายการ
 */
export type JobListItem = Omit<Job, "signature" | "photos">;

export interface Options {
  jobTypes: { value: string; label: string }[];
  jobSubTypes: { value: string; label: string }[];
  teams: string[];
  models: string[];
  zones: string[];
  categories: string[];
  warehouses: string[];
  /** รายชื่อเซลล์ผู้รับผิดชอบ (ข้อมูลพื้นฐาน) */
  salespeople?: string[];
  /** MOM-09: รายการเครื่องกรองน้ำ (ข้อมูลหลัก) */
  filterUnits?: string[];
}

export interface CloseEvidence {
  signerName: string;
  closeNote: string;
  signature: string;
  photos: string[];
}

// Master data: editable lookup lists that feed the job-form dropdowns.
// pm_package (Audit A D-19): backend มีรายการนี้อยู่แล้วแต่เดิมเปิดจากหน้าเว็บไม่ได้
export type MasterKind = "team" | "model" | "zone" | "category" | "warehouse" | "salesperson" | "pm_package" | "filter_unit";

export interface MasterItem {
  id: string;
  kind: MasterKind;
  value: string;
  /** IDX-01 Model Index (เฉพาะ kind = model) */
  machineType?: string;
  standardPrice?: number;
  /** BD-11 */
  disabled?: boolean;
  sortOrder?: number;
  usageCount?: number;
  usage?: { label: string; count: number }[];
}

// Equipment (stock unit) — serial-tracked machine with warranty.
export type EquipmentStatus = "IN_STOCK" | "RESERVED" | "RENTED" | "SOLD" | "REPAIR" | "RETIRED" | "EXTERNAL";
export type WarrantyStatus = "NONE" | "ACTIVE" | "EXPIRING" | "EXPIRED";
export type WarrantyProvider = "BRAND" | "AGENT" | "OTHER";

// ประกันหนึ่งชุด — เครื่องหนึ่งเครื่องมีได้หลายชุด (แบรนด์ / ตัวแทน / อื่น ๆ)
export interface Warranty {
  provider: WarrantyProvider;
  providerName: string;
  start: string;
  months: number;
  coverage: string;
  note: string;
}

export interface WarrantyView extends Warranty {
  end: string;
  status: WarrantyStatus;
  daysLeft: number;
}

// ประวัติของเครื่อง (stock movement / audit trail)
export type EquipmentEventType =
  | "CREATE"
  | "MOVE"
  | "STATUS"
  | "ASSIGN"
  | "RETURN"
  | "WARRANTY"
  | "EDIT"
  | "CHECK"
  | "SERIAL"
  | "DELETE"
  | "REPLACE";

export interface EquipmentEvent {
  id: string;
  edited: boolean;
  editedAt: string;
  editedById: string;
  editedByName: string;
  originalNote: string;
  equipmentId: string;
  serial: string;
  type: EquipmentEventType;
  label: string;
  at: string;
  byId: string;
  byName: string;
  fromStatus: string;
  toStatus: string;
  fromLocation: string;
  toLocation: string;
  lat: number;
  lng: number;
  customerName: string;
  // ---- ผูกลูกค้า/สาขาด้วย id (เพิ่มรอบ Requirement.xlsx) — event เก่าไม่มีฟิลด์นี้ ----
  partnerId?: string;
  siteId?: string;
  refType: "" | "CONTRACT" | "JOB" | "DOCUMENT";
  refId: string;
  note: string;
}

export interface Equipment {
  id: string;
  serial: string;
  hasRealSerial: boolean;
  model: string;
  category: string;
  status: EquipmentStatus;
  customerName: string;
  // ---- ผูกฐานข้อมูลลูกค้าด้วย id (เพิ่มรอบ Requirement.xlsx) ----
  // "" = เครื่องเก่าที่ยังผูกด้วยชื่อลูกค้าอย่างเดียว
  customerId: string;
  siteId: string;
  /** ป้ายชื่อสาขา — backend เติมให้เฉพาะ endpoint ที่ join กับ customer_sites */
  siteLabel: string;
  supplier: string;
  warehouse: string;
  location: string;
  address: string;
  /** ตำบล/แขวง (เพิ่ม 16 พ.ย. 2569 · เครื่องเก่าไม่มี) */
  subdistrict?: string;
  district: string;
  province: string;
  postcode: string;
  zone: string;
  addressFull: string;
  inboundDate: string;
  /** วันที่ติดตั้ง (BR-10.1) — "" = ยังไม่ระบุ; คนละค่ากับวันเริ่มประกัน */
  installDate: string;
  lat: number;
  lng: number;
  /** QA 3/12/69: พิกัดสาขาที่ติดตั้ง (รายการเครื่อง) — หน้าแผนที่ใช้แทนเมื่อเครื่องไม่มีพิกัดของตัวเอง */
  siteLat?: number;
  siteLng?: number;
  warranties: WarrantyView[];
  supplierWarrantyStart: string;
  supplierWarrantyMonths: number;
  customerWarrantyStart: string;
  customerWarrantyMonths: number;
  note: string;
  supplierWarrantyEnd: string;
  supplierWarrantyStatus: WarrantyStatus;
  customerWarrantyEnd: string;
  customerWarrantyStatus: WarrantyStatus;
  warrantyEnd: string;
  warrantyStatus: WarrantyStatus;
  warrantyDaysLeft: number;
  needsSerial: boolean; // true = ยังเป็น serial ชั่วคราว ต้องตามลง SN จริง
  /** MCH-02: เครื่องเช่าที่ยังไม่ผูกสัญญา (backend คำนวณ) */
  rentalWithoutContract?: boolean;
  // ---- Round 8 · MCH-01/02/04 (optional — backend รุ่นเก่าไม่ส่งมา) ----
  /** ประเภทเครื่อง: ตู้แช่ / เครื่องทำน้ำแข็ง / อื่น ๆ (รายละเอียดอื่น ๆ อยู่ในหมายเหตุ) */
  machineType?: MachineType;
  /** เครื่องกรอง */
  filterUnit?: string;
  /** FB-03 สภาพเครื่องที่บันทึก ("" = ไม่ระบุ) และค่าที่ใช้จริง (อนุมานจากสถานะคลังเมื่อไม่ระบุ) */
  condition?: "" | "NEW" | "USED" | "DEMO";
  conditionEffective?: "NEW" | "USED" | "DEMO";
  /** MOM-01: เครื่องที่ใช้คู่กัน (id) · linked = รายละเอียดสำหรับแสดง (มีเฉพาะ GET /api/equipment/:id) */
  linkedIds?: string[];
  linked?: { id: string; serial: string; model: string; machineType: string; status: string }[];
  /** MOM-29: อายุเครื่อง / อายุการใช้งานจริง (มีเฉพาะ GET /api/equipment/:id) */
  age?: {
    ageFrom: string;
    ageSource: "inboundDate" | "createdAt" | "";
    ageDays: number;
    ageText: string;
    activeDays: number;
    activeText: string;
    periods: { from: string; to: string; days: number; source: string }[];
  };
  /** ผู้ถือครองที่แสดง — "ETE" เมื่อเครื่องไม่มีผู้ถือครอง */
  holderName?: string;
  holderIsDefault?: boolean;
  /** ที่อยู่ปัจจุบันตามสาขา (หรือคลังเมื่อเครื่องว่าง) */
  currentBranch?: string;
  /** อายุเครื่อง (วัน) จากวันรับเข้า · null = ไม่มีข้อมูล */
  machineAgeDays?: number | null;
  /** จำนวนวันใช้งานจากวันติดตั้ง · null = ยังไม่ติดตั้ง */
  daysInUse?: number | null;
  supplierWarrantyBrand?: string;
  companyWarrantyEnd?: string;
  companyWarrantyStatus?: WarrantyStatus;
  /** MCH-04: เครื่องนี้ถูกแทนด้วย / มาแทนเครื่อง */
  replacedById?: string;
  replacesId?: string;
  replacedAt?: string;
  replacedBySerial?: string;
  replacesSerial?: string;
  // ---- ประเภทธุรกิจ + PM (คำนวณจาก backend ทั้งหมด ห้ามคำนวณซ้ำฝั่งหน้าเว็บ) ----
  businessType: BusinessType;
  pmIntervalMonths: number;
  lastPmDate: string;
  nextPmDate: string;
  pmStatus: PmStatus;
  pmDaysLeft: number;
  // ---- MCH-02 การ์ด PM (Audit A D-03) — optional: backend รุ่นเก่าไม่ส่งมา ----
  /** ประเภท PM: RENTAL = เช่า · PACKAGE = Package · "" = ไม่ระบุ */
  pmMode?: "" | "RENTAL" | "PACKAGE";
  /** ระยะสัญญา PM แบบเช่า (ปี) */
  pmRentalYears?: number;
  /** FB-29 */
  pmRentalMonths?: number;
  pmPackageRoundsTotal?: number;
  pmPackageRoundsUsed?: number;
  /** รอบ Package ที่เหลือ (backend คำนวณ) */
  pmPackageRemaining?: number;
  /** FB-10 เปลี่ยนไส้กรองทุก N รอบ PM (0 = ไม่ใช้) · รอบที่ทำแล้วนับจากเปลี่ยนล่าสุด · ข้อความรอบถัดไป (backend) */
  filterChangeEveryRounds?: number;
  filterRoundsSinceChange?: number;
  filterNote?: string;
  /** D-10: true = มีใบงาน PM ปิดแล้ว วัน PM ล่าสุดแก้จากหน้าเครื่องไม่ได้ (เฉพาะ GET /api/equipment/:id) */
  pmBaselineLocked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BusinessType = "" | "SALE" | "RENTAL";

// สถานะ PM — มาจาก backend (domain/pm.ts) เท่านั้น
export type PmStatus = "NOT_CONFIGURED" | "ON_SCHEDULE" | "DUE_SOON" | "OVERDUE";

/** มุมมองช่วงวันนัดของใบงาน — เทียบกับวันที่ของเซิร์ฟเวอร์ (ไม่ใช่สถานะใหม่ของใบงาน) */
export type JobDateScope = "TODAY" | "OVERDUE";

// ---- ไทม์ไลน์ของเครื่อง (Phase 3 backend: /api/equipment/:id/timeline) ----
export const TIMELINE_TABS = ["all", "job", "pm", "cm", "move"] as const;
export type TimelineTab = (typeof TIMELINE_TABS)[number];

export interface TimelineItem {
  kind: "EVENT" | "JOB";
  at: string;
  title: string;
  detail: string;
  jobId: string;
  eventType: string;
  jobType: string;
  status: string;
  by: string;
  id: string;
}

/** ใบงานที่เครื่องนี้เคยเข้า (/api/equipment/:id/jobs) */
export interface EquipmentJobRow {
  jobId: string;
  jobType: string;
  jobName: string;
  jobDate: string;
  jobTime: string;
  status: string;
  technicianTeam: string;
  contactName: string;
  lineId: string;
  note: string;
}

/**
 * สิ่งที่ส่งไป backend เพื่อผูกเครื่องกับใบงาน
 *  - ส่ง equipmentId  = เลือกเครื่องที่มีอยู่ในคลัง
 *  - ส่ง serial       = อ้างด้วย serial จริง (ถ้าไม่มีในคลัง backend จะปฏิเสธ — ไม่สร้างให้)
 *  - ไม่ส่งทั้งสองอย่าง = ยังไม่มี SN จริง ให้ backend ออกเลขชั่วคราวให้ (ห้ามสร้างเลข TMP เองที่หน้าเว็บ)
 */
export interface JobEquipmentInput extends Partial<Omit<JobEquipmentLineFields, "note">> {
  equipmentId?: string;
  serial?: string;
  /** SCR-JOB-001 เพิ่มเครื่องใหม่ด้วย SN จริง (สร้างเครื่องในคลัง) */
  createNew?: boolean;
  model?: string;
  note?: string;
  /** FB-07 สัญญาเช่าของเครื่องนี้ */
  contractId?: string;
  /** EQ-02 / Q-R3-14: แถว Equipment Model Master ที่เลือก (รุ่นชื่อซ้ำต่างหมวดหมู่) — backend ตรวจความถูกต้องเอง */
  modelMasterId?: string;
}

/** เครื่องหนึ่งตัวในใบงาน (Phase 3 backend) */
export interface JobEquipmentLine {
  id: string;
  jobId: string;
  equipmentId: string;
  serial: string;
  model: string;
  hasRealSerial: boolean;
  note: string;
  linked: boolean;
  needsSerial: boolean;
  source: "JOB" | "QUEUE" | "MIGRATION";
  createdAt: string;
  /** FB-07 สัญญาเช่าที่ผูกกับเครื่องนี้ในใบงาน */
  contractId?: string;
  contractNo?: string;
  /** §13.3 / D10-MIG — สิทธิ์ Package ที่เลือกใช้ในรอบ PM นี้ ("LEGACY" = ชุดเดิมบนเครื่อง · "" = ตามนโยบายระบบ) */
  pmPackageChoice?: string;
  pmPackageChoiceBy?: string;
  /** ตัดสิทธิ์แล้ว (ปิด PM) · ชุดที่ตัด */
  pmRoundCounted?: boolean;
  pmPackageId?: string;
  /** ต้นทุนมาตรฐาน ณ ตอนเพิ่มเครื่อง (ค่าอ้างอิง ไม่ใช่รายรับ) · standardCost = null ถ้าไม่มีสิทธิ์ดูต้นทุน */
  standardCostSnapshot?: StandardCostSnapshot;
  /** ราคาค่าติดตั้งจาก Model Index ณ ตอนเพิ่มเครื่อง (รายรับ — ยังไม่ยืนยัน ADV3-01) · ไม่มี = รายการเดิม */
  installChargeSnapshot?: InstallChargeSnapshot;
  /** FB-04 ข้อมูลเครื่องจากคลัง (PM/ประกัน/เครื่องกรอง) — GET /api/jobs/:id/equipment */
  equipmentInfo?: {
    machineType: string;
    filterUnit: string;
    condition: string;
    pmMode: string;
    pmEveryMonths: number;
    pmPackageRoundsTotal: number;
    pmPackageRoundsUsed: number;
    pmPackageRemaining: number;
    pmRentalYears: number;
    pmRentalMonths?: number;
    lastPmDate: string;
    nextPmDate: string;
    companyWarrantyMonths: number;
    companyWarrantyStart: string;
    companyWarrantyEnd: string;
    installDate: string;
    /** FB-10 รอบเปลี่ยนไส้กรอง (ณ ตอนนี้ — รอบ PM ถัดไป) */
    filterChangeEveryRounds?: number;
    filterRoundsSinceChange?: number;
    filterChangeDue?: boolean;
    filterNote?: string;
  } | null;
  /** FB-10 ช่างระบุตอนบันทึกเครื่องเสร็จ (ไม่มี = ตามแผน) · ผลที่ระบบนับตอนปิดใบงาน */
  filterChanged?: boolean;
  filterRoundCounted?: boolean;
  filterChangeApplied?: boolean;
  // ---- Round 8 (JOB-01 / JOB-03) — backend เติมค่าเริ่มต้นให้แถวเก่าเสมอ ----
  machineType?: MachineType;
  filterUnit?: string;
  warrantyMonths?: number;
  warrantyStart?: string;
  pmMode?: LinePmMode;
  pmRounds?: number;
  pmEveryMonths?: number;
  pmYears?: number;
  pmMonths?: number;
  installDiscount?: number;
  snPhotos?: string[];
  workPhotos?: string[];
  result?: string;
  /** FB-23 ช่างแจ้งว่าดำเนินงานไม่ได้ → คิวใหม่ */
  cannotService?: boolean;
  cannotServiceBy?: string;
  cannotServiceAt?: string;
  carryOverQueueId?: string;
  carryOverQueueNo?: string;
  completedAt?: string;
  pmRoundNo?: number;
  /** VFB แถว 9 — ผู้บันทึกว่าเครื่องนี้เสร็จ และประวัติการบันทึก/ยกเลิก */
  completedBy?: string;
  resultLog?: { action: "DONE" | "REOPEN"; at: string; by: string; note: string }[];
  /** รายละเอียดงานที่ทำของเครื่องนี้ (บันทึกตอนกด "บันทึกเครื่องนี้เสร็จ") */
  /** D-10: วันที่ติดตั้งเสร็จจริงที่ช่างยืนยัน (YYYY-MM-DD) */
  /** CR-PM01 P1.1: วันที่ทำ PM จริงที่ช่างยืนยัน (ใบงาน PM) */
  servicedOn?: string;
  /** CR-PM02 P2: ช่างผู้ทำงานจริง (แยกจากผู้กดบันทึก completedBy) */
  performedById?: string;
  performedBy?: string;
  installedOn?: string;
  installedOnBy?: string;
  resultNote?: string;
  /** VFB แถว 7 — เอกสารอ้างอิงแทนรูป SN (เครื่องที่ยังไม่มี SN จริง) */
  noSnRef?: {
    kind: "DELIVERY_NOTE" | "INVOICE";
    docNo: string;
    documentId: string;
    photos: string[];
    note: string;
    serialAtRecord: string;
    at: string;
    by: string;
  };
}

/** VFB แถว 21 — คำขออนุมัติการแก้ไข/ลบของ Admin */
export interface ChangeRequest {
  id: string;
  requestNo: string;
  actionKey: string;
  module: string;
  kind: "UPDATE" | "DELETE";
  label: string;
  entityId: string;
  entityLabel: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changes: { field: string; before: string; after: string }[];
  reason: string;
  status: "PENDING" | "APPLYING" | "APPROVED" | "REJECTED" | "CANCELLED" | "STALE" | "FAILED";
  statusLabel: string;
  requestedById: string;
  requestedBy: string;
  requestedRole: string;
  requestedAt: string;
  decidedBy: string;
  decidedAt: string;
  decisionNote: string;
  appliedAt: string;
  resultMessage: string;
}

// D-07A: ประเภทเพิ่มได้จาก Equipment Model Master (เช่น "ตู้ฟรีส") — backend ตรวจรายการที่ยอมรับ
export type MachineType = "" | "ตู้แช่" | "เครื่องทำน้ำแข็ง" | "อื่น ๆ" | (string & {});

/** D-07A Equipment Model Master: ประเภท → หมวดหมู่ → รุ่น + ต้นทุนมาตรฐาน (owner decision 30 ต.ค. 69) */
export interface EquipmentModelMaster {
  id: string;
  type: string;
  category: string;
  model: string;
  /** ยี่ห้อ ("" = ยังไม่ระบุ · backend รุ่นเก่าไม่ส่งมา) */
  brand?: string;
  /** ต้นทุนมาตรฐาน (บาท) — ค่าอ้างอิง ไม่ใช่ราคาค่าติดตั้ง/รายรับ · null = ผู้ใช้ไม่มีสิทธิ์ดูต้นทุน */
  standardCost: number | null;
  costStatus?: "APPROVED" | "UNAPPROVED";
  costStatusLabel?: string;
  costVersion?: number;
  costApprovedAt?: string;
  costApprovedBy?: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy?: string;
  deactivatedAt?: string;
}
export interface EquipmentModelCascade {
  types: string[];
  categories: string[];
  models: Array<Pick<EquipmentModelMaster, "id" | "type" | "category" | "model" | "standardCost" | "costStatus">>;
}
export type LinePmMode = "" | "RENTAL" | "PACKAGE";
export interface JobEquipmentLineFields {
  machineType: MachineType;
  filterUnit: string;
  warrantyMonths: number;
  warrantyStart: string;
  pmMode: LinePmMode;
  pmRounds: number;
  pmEveryMonths: number;
  pmYears: number;
  /** FB-29 */
  pmMonths: number;
  installDiscount: number;
  note: string;
}

export type EquipmentFormValues = Pick<
  Equipment,
  | "serial"
  | "model"
  | "category"
  | "status"
  | "customerName"
  | "customerId"
  | "siteId"
  | "supplier"
  | "warehouse"
  | "location"
  | "address"
  | "subdistrict"
  | "district"
  | "province"
  | "postcode"
  | "zone"
  | "inboundDate"
  | "installDate"
  | "lat"
  | "lng"
  | "note"
> & {
  warranties: Warranty[];
  machineType?: MachineType;
  filterUnit?: string;
  /** D-09 ประเภทการขาย/เช่า ("" = ไม่ระบุ) */
  businessType?: BusinessType;
  /** FB-03 สภาพเครื่อง ("" = ให้ระบบอนุมานจากสถานะคลัง) */
  condition?: "" | "NEW" | "USED" | "DEMO";
};

// ย้ายเครื่อง / อัปเดตที่อยู่ปัจจุบัน
export interface MoveEquipmentValues {
  location?: string;
  address?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  postcode?: string;
  zone?: string;
  lat?: number;
  lng?: number;
  note?: string;
  refType?: "" | "CONTRACT" | "JOB" | "DOCUMENT";
  refId?: string;
}

export interface InventoryRow {
  category: string;
  model: string;
  total: number;
  inStock: number;
  rented: number;
  sold: number;
  repair: number;
  retired: number;
  /** Phase 7: จองแล้ว */
  reserved?: number;
}

/** Phase 7: เครื่องในคลังแยกตามคลัง × รุ่น */
export interface WarehouseStockRow { warehouse: string; model: string; inStock: number; reserved: number }

export interface EquipmentSummary {
  total: number;
  byStatus: Record<string, number>;
  warrantyExpiring: number;
  warrantyExpired: number;
}

// ---- แดชบอร์ด (Phase 8) — ค่าทุกตัว derive จาก backend ห้ามคำนวณซ้ำในหน้าเว็บ ----
export interface PmAttentionItem {
  id: string;
  serial: string;
  model: string;
  customerName: string;
  location: string;
  nextPmDate: string;
  pmStatus: PmStatus;
  /** ติดลบ = เกินกำหนดมาแล้วกี่วัน */
  pmDaysLeft: number;
  needsSerial: boolean;
}

export interface EquipmentDashboard {
  total: number;
  byPmStatus: Record<PmStatus, number>;
  byWarranty: Record<WarrantyStatus, number>;
  needsSerial: number;
  /** MCH-02: เครื่องเช่าที่ยังไม่ผูกสัญญา */
  rentalWithoutContract?: number;
  /** MOM-32: เครื่องในคลัง แยกใหม่ / เก่า (used) */
  inStockNew?: number;
  inStockUsed?: number;
  /** FB-03 */
  inStockDemo?: number;
  pmAttention: PmAttentionItem[];
  pmAttentionTotal: number;
  // ---- Round 8 · MCH-02 แถวสรุป ----
  sold?: number;
  rental?: number;
  companyWarrantyExpired?: number;
  /** กติกาการนับของการ์ด — confirmed = false คือยังรอยืนยัน (question = Q-xx) */
  rules?: { key: string; label: string; rule: string; confirmed: boolean; question: string }[];
}

export interface JobDashboard {
  total: number;
  open: number;
  closed: number;
  /** จำนวนงานที่นัดวันนี้ (ยังไม่ปิด) */
  today: number;
  /** ยังเปิดอยู่ + เลยวันนัดมาแล้ว */
  overdue: number;
  /** วันที่ที่เซิร์ฟเวอร์ใช้ตัดสิน (YYYY-MM-DD) */
  serverDate: string;
  /** VFB แถว 19 — บัญชีบทบาทช่างที่ใช้งานอยู่ · null = ไม่มีสิทธิ์/อ่านไม่ได้ · ไม่มีใน Backend รุ่นก่อน */
  technicianCount?: number | null;
}

// Contracts — rental / hire-purchase / sale agreements.
export type ContractType = "RENTAL" | "HIRE_PURCHASE" | "SALE";
// DRAFT / EXPIRED เพิ่มรอบ Requirement.xlsx (CON-FN-007)
export type ContractStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "EXPIRED" | "CANCELLED";
export type ContractLifecycle = "DRAFT" | "ACTIVE" | "EXPIRING" | "EXPIRED" | "COMPLETED" | "CANCELLED";

export const CONTRACT_LIFECYCLE_LABEL: Record<ContractLifecycle, string> = {
  DRAFT: "ร่างสัญญา",
  ACTIVE: "ใช้งานอยู่",
  EXPIRING: "ใกล้หมดอายุ",
  EXPIRED: "หมดอายุ",
  COMPLETED: "ชำระครบแล้ว",
  CANCELLED: "ยกเลิก",
};
export type InstallmentStatus = "PENDING" | "PAID";

export interface Installment {
  no: number;
  dueDate: string;
  amount: number;
  status: InstallmentStatus;
  paidDate: string;
  receiptNo?: string; // เลขที่ใบเสร็จของงวดนี้ ("" = ยังไม่ได้ออก)
  // Round 8 — หลักฐานการชำระ (CON-01)
  paymentRef?: string;
  evidenceFileId?: string;
  evidenceName?: string;
  paidById?: string;
  paidBy?: string;
  paidAt?: string;
  /** BR-06/07 — ยอดจ่ายแล้ว/คงค้าง และรายการชำระของงวด (คำนวณที่ backend) */
  payment?: import("@/lib/paymentsApi").PaymentSummary;
  payments?: import("@/lib/paymentsApi").PaymentRecord[];
}

export interface Contract {
  id: string;
  contractNo: string;
  /** FB-12: เซลล์ผู้รับผิดชอบ + รูปแบบเลขสัญญา (สัญญาเดิมไม่มีฟิลด์) */
  salesId?: string;
  salesName?: string;
  salesCode?: string;
  salesSource?: string;
  contractNoFormat?: "COMPANY" | "LEGACY";
  contractNoNote?: string;
  type: ContractType;
  status: ContractStatus;
  /** Round 6 — ลูกค้า/สาขาแบบ id ("" = สัญญาเดิมที่ยังไม่ผูก) */
  partnerId: string;
  siteId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  siteAddress: string;
  siteLat: number;
  siteLng: number;
  zone: string;
  siteAddressFull: string;
  serial: string;
  model: string;
  startDate: string;
  rentPerMonth: number;
  periodMonths: number;
  /** MOM-26 — เช่ารายวัน (Event) · ไม่มี = รายเดือน */
  rentUnit?: "MONTH" | "DAY";
  rentPerDay?: number;
  periodDays?: number;
  deposit: number;
  totalPrice: number;
  downPayment: number;
  installmentCount: number;
  installments: Installment[];
  note: string;
  createdAt: string;
  updatedAt: string;
  // derived
  endDate: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  paidCount: number;
  nextDueDate: string;
  // ---- เพิ่มรอบ Requirement.xlsx ----
  statusLabel?: string;
  lifecycle?: ContractLifecycle;
  lifecycleLabel?: string;
  daysToExpiry?: number;
  overdue?: boolean;
  /** ยอด/จำนวนงวดที่เลยกำหนดและยังไม่ชำระ (BR-06.2) */
  overdueAmount?: number;
  overdueCount?: number;
  // Round 8 — สถานะการชำระแยกจากสถานะสัญญา + สายการต่อสัญญา (CON-02 / CON-03)
  paymentState?: "ON_TIME" | "OVERDUE" | "NONE";
  paymentStateLabel?: string;
  previousContractNo?: string;
  /** ทำจากใบเสนอราคา */
  quotationId?: string;
  quotationNo?: string;
  renewedFromId?: string;
  renewedToId?: string;
  renewedToNo?: string;
  renewCount?: number;
  /** UAT2-18 — ข้อกำหนดเพิ่มเติมในสัญญา (เฉพาะสัญญาเช่า) · ไม่มี/[] = ไม่มี */
  additionalClauses?: { order: number; text: string }[];
  /** DEF-01 — เฉพาะ GET /api/contracts/:id: เครื่องใน Machine Master ที่ผูกด้วย serial (null/"" = ยังไม่ผูกหรือไม่มีในทะเบียน) */
  equipmentId?: string;
  equipment?: { id: string; serial: string; model: string; status: string; /** ยี่ห้อจากรุ่นในข้อมูลหลัก ("" = ไม่พบ/ไม่ชัด) */ brand?: string } | null;
  history?: Array<{
    type: string;
    at: string;
    byName: string;
    fromStatus: string;
    toStatus: string;
    note: string;
    fromEndDate: string;
    toEndDate: string;
  }>;
}

export type ContractFormValues = Pick<
  Contract,
  | "type"
  | "customerName"
  | "customerPhone"
  | "customerAddress"
  | "siteAddress"
  | "siteLat"
  | "siteLng"
  | "zone"
  | "serial"
  | "model"
  | "startDate"
  | "rentPerMonth"
  | "periodMonths"
  | "deposit"
  | "totalPrice"
  | "downPayment"
  | "installmentCount"
  | "note"
> &
  Partial<Pick<Contract, "partnerId" | "siteId" | "quotationId" | "additionalClauses" | "rentUnit" | "rentPerDay" | "periodDays">> & {
    /** FB-12: เซลล์ผู้รับผิดชอบที่เลือก ("" = ให้ระบบหาจากคิวที่ติดตั้งเครื่อง/ลูกค้า) */
    salesId?: string;
  };

// Partner (คู่ค้า) — customers / suppliers.
export type PartnerType = "CUSTOMER" | "SUPPLIER" | "BOTH";

export interface Partner {
  id: string;
  name: string;
  type: PartnerType;
  phone: string;
  email: string;
  address: string;
  taxId: string;
  contactPerson: string;
  note: string;
  /** Round 8 · CUS-01 — รหัสลูกค้า (ข้อความอิสระ ไม่ซ้ำเมื่อกรอก · ข้อมูลเดิม = "") */
  customerCode?: string;
  /** Round 8 · CUS-01 — บริษัท / บุคคล ("" = ยังไม่ระบุ) */
  customerKind?: CustomerKind;
  /** ENTECH redesign — สำนักงานตามเลขผู้เสียภาษี ("สำนักงานใหญ่" / "สาขา 00001") */
  taxBranch?: string;
  /** ENTECH redesign — ลูกค้าใน/นอก ค่าตั้งต้น */
  customerType?: "" | "IN" | "OUT";
  /** MOM-08 — ชื่อลูกค้า/บริษัทที่ใช้เปิดบิล ("" = ใช้ชื่อลูกค้า) */
  billingName?: string;
  createdAt: string;
  updatedAt: string;
}

/** MOM-30 — ไฟล์ที่แนบภายหลังในใบเสนอราคา */
export interface QuotationAttachment {
  fileId: string;
  name: string;
  note: string;
  addedById: string;
  addedBy: string;
  addedAt: string;
}

/** MOM-08 — ชื่อที่ใช้ออกบิล: ใช้ชื่อเปิดบิลถ้ากรอก ไม่กรอกใช้ชื่อลูกค้า (กติกาเดียวกับ backend) */
export function billingNameOf(p: { name?: string; billingName?: string } | null | undefined): string {
  const b = String(p?.billingName ?? "").trim();
  return b || String(p?.name ?? "").trim();
}

export type CustomerKind = "" | "COMPANY" | "PERSON" | "AGENCY";

export type PartnerFormValues = Pick<
  Partner,
  "name" | "type" | "phone" | "email" | "address" | "taxId" | "contactPerson" | "note" | "customerCode" | "customerKind" | "billingName"
>;

// Quotation (ใบเสนอราคา)
export type QuotationStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "CANCELLED";

export interface QuotationLine {
  no: number;
  description: string;
  qty: number;
  unitPrice: number;
  /** ส่วนลดของบรรทัดนี้ (บาท) */
  discount?: number;
  // Round 8 — ชนิดรายการ / เครื่อง / อะไหล่ (QUO-02) · serial, partName เติมโดยเซิร์ฟเวอร์
  kind?: "SERVICE" | "PART" | "PM_PACKAGE" | "MACHINE_SALE" | "RENTAL_PACKAGE" | "OTHER";
  equipmentId?: string;
  serial?: string;
  partId?: string;
  partName?: string;
  /** CR-QT01 P3: ขอบเขตรายการค่าใช้จ่ายร่วม (เครื่องในใบนี้) — ไม่กระจายยอดลงรายเครื่อง */
  sharedEquipmentIds?: string[];
  sharedSerials?: string[];
  /** CR-PK01 P4: เงื่อนไข Package PM (บรรทัด PM_PACKAGE) */
  pmRounds?: number;
  pmIntervalMonths?: number;
  pmTermMonths?: number;
  /** FB-07: ขายเครื่อง — รุ่นจากข้อมูลหลัก (modelMasterId) หรือพิมพ์เอง */
  modelMasterId?: string;
  model?: string;
  machineType?: string;
  /** FB-08: Package เช่า — ระยะสัญญา (เดือน) · unitPrice = ค่าเช่าต่อเดือน */
  rentTermMonths?: number;
}

export interface Quotation {
  /** FB-08 (07/12/69): เงื่อนไขการรับประกัน · รูปสินค้า · ลายเซ็นเซลล์ (ใช้ได้เฉพาะ Revision/ยอดที่ลงนาม) */
  warrantyTerms?: string;
  images?: { id: string; image: string; caption: string; addedAt: string }[];
  salesSignoff?: { signoffId: string; userId: string; userName: string; signedAt: string; revision: number; total: number } | null;
  salesSignValid?: boolean;
  /** FB-07: คิวที่เปิดจากใบเสนอราคานี้ */
  queueId?: string;
  queueNo?: string;
  /** QT-01 v2: ผูกกับใบงานที่มีอยู่แล้ว (ว่าง = เปิดงานจากใบเสนอราคา) */
  jobLinkedAt?: string;
  id: string;
  quotationNo: string;
  status: QuotationStatus;
  partnerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  issueDate: string;
  validUntil: string;
  lines: QuotationLine[];
  vatRate: number;
  // ---- เพิ่มรอบ Requirement.xlsx (QUO-FN-005 / QUO-FN-011) ----
  discount?: number;
  externalCustomer?: boolean;
  /** Round 8 — สาขาลูกค้า / ใบงานที่เปิดจากใบนี้ (QUO-01) */
  siteId?: string;
  jobId?: string;
  grossTotal?: number;
  discountTotal?: number;
  note: string;
  createdAt: string;
  updatedAt: string;
  lineTotals: number[];
  subtotal: number;
  vatAmount: number;
  total: number;
  // ---- D-11 Financial Workflow v1.0 (backend src/domain/quotation.ts) ----
  /** ยอดที่ต้องชำระ = ยอดรวมของ Revision ปัจจุบัน */
  amountDue?: number;
  revision?: number;
  revisionHistory?: QuotationRevisionSnapshot[];
  createdById?: string;
  createdBy?: string;
  sentAt?: string;
  sentBy?: string;
  approval?: QuotationApproval | null;
  /** MOM-30 — รูป/หลักฐานที่แนบภายหลัง (append-only) */
  attachments?: QuotationAttachment[];
  statusReason?: string;
  jobLinkHistory?: { action: "UNLINK"; jobId: string; linkedAt: string; linkedBy: string; at: string; byId: string; byName: string; reason: string }[];
}

export interface QuotationApproval {
  result: "ACCEPTED" | "REJECTED";
  date: string;
  note: string;
  evidenceFileIds: string[];
  recordedById: string;
  recordedBy: string;
  recordedAt: string;
}

export interface QuotationRevisionSnapshot {
  revision: number;
  status: QuotationStatus;
  customerName: string;
  lines: QuotationLine[];
  vatRate: number;
  discount: number;
  note: string;
  total: number;
  sentAt: string;
  sentBy: string;
  approval: QuotationApproval | null;
  statusReason: string;
  archivedAt: string;
  archivedBy: string;
}

export type QuotationFormValues = Pick<
  Quotation,
  | "partnerId"
  | "customerName"
  | "customerPhone"
  | "customerAddress"
  | "issueDate"
  | "validUntil"
  | "lines"
  | "vatRate"
  | "note"
> & { discount?: number; externalCustomer?: boolean; siteId?: string; warrantyTerms?: string };

export interface CalendarEvent {
  jobId: string;
  title: string;
  team: string;
  jobType: JobType;
  date: string;
  time: string;
  status: JobStatus;
  technicianIds?: string[];
  /** BR-01 C-2 / CAL-D01: นัดที่ช่างต้องไปจริง (OPEN และยังไม่ถูกยุติด้วย HOLD) — backend รุ่นเดิมไม่ส่งค่า */
  activeAppointment?: boolean;
  /** งานพัก (HOLD) — วันเดิมเป็นประวัติ ไม่ใช่นัดที่ต้องไป */
  onHold?: boolean;
}

export interface CalendarResponse {
  from?: string;
  to?: string;
  month?: string;
  lanes: { team: string; events: CalendarEvent[] }[];
}

// Form payload — the editable subset of a Job.
export type JobFormValues = Pick<
  Job,
  | "jobType"
  | "jobSubType"
  | "jobName"
  | "technicianTeam"
  | "salesPerson"
  | "model"
  | "filterUnit"
  | "contactName"
  | "phone"
  | "jobDate"
  | "jobTime"
  | "mapLink"
  | "note"
> & {
  // Round 8 (JOB-01) — optional เพื่อให้ฟอร์ม/หน้าเดิมที่ไม่ส่งยังใช้ได้
  customerType?: CustomerType;
  customerId?: string;
  siteId?: string;
  /** ที่อยู่ติดตั้งระดับใบงาน (SCR-JOB-001 "ที่อยู่ติดตั้ง *") */
  installAddress?: string;
  /** ผู้รับผิดชอบรายบุคคล (TECH-01) — ช่างเห็นใบงานเฉพาะที่มีชื่อตัวเอง (VFB) */
  technicianIds?: string[];
};

/** ร่างใบงาน (JOB-01) — ค่าฟอร์มตามที่กรอก (ยังไม่ครบได้) ตรวจเต็มชุดตอนส่งเปิดงาน */
export interface JobDraft {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  values: Partial<JobFormValues>;
  equipment: Record<string, unknown>[];
  status: "DRAFT" | "SUBMITTING" | "SUBMITTED" | "DISCARDED";
  jobId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  submittedAt: string;
}

// ---- Job chat + work submissions (แชทส่งงาน) ----
export type SubmissionStatus = "PENDING" | "CONFIRMED" | "REJECTED";

export interface ChatMessage {
  msgId: string;
  jobId: string;
  userId: string;
  userName: string;
  role: string;
  text: string;
  isSubmission: boolean;
  system: boolean;
  createdAt: string;
}

export interface Submission {
  subId: string;
  jobId: string;
  msgId: string;
  submittedById: string;
  submittedBy: string;
  text: string;
  status: SubmissionStatus;
  reviewedBy: string;
  reviewedAt: string;
  reviewNote: string;
  createdAt: string;
  seen?: boolean; // ผู้เรียกดูอ่านห้องแชทงานนี้หลังการส่งงานแล้วหรือยัง
}

export interface ChatRead {
  jobId: string;
  userId: string;
  userName: string;
  lastReadAt: string;
}

export interface UnreadChat {
  jobId: string;
  count: number;
  lastFrom: string;
  lastText: string;
  lastAt: string;
}

// ห้องแชทงาน — สรุปห้องละแถวสำหรับหน้ารวมแชท
export interface ChatRoomSummary {
  jobId: string;
  jobName: string; // "" ถ้าไม่พบข้อมูลงาน
  jobStatus: JobStatus | "";
  technicianTeam: string;
  lastAt: string;
  lastFrom: string;
  lastText: string;
  lastSystem: boolean;
  msgCount: number;
  everRead: boolean; // เราเคยเปิดอ่านห้องนี้แล้วหรือยัง
  unread: boolean;
}

// ---- เอกสารการขาย (ใบเสร็จ / ใบกำกับ / ใบลดหนี้ / ใบส่งของ / สัญญา) ----
export type DocumentType =
  | "INVOICE"
  | "RECEIPT"
  | "TAX_INVOICE"
  | "CREDIT_NOTE"
  | "DELIVERY_NOTE"
  | "CONTRACT"
  | "WARRANTY_CARD";

export type DocumentStatus = "ISSUED" | "VOID";

export type PaymentMethod = "CASH" | "TRANSFER" | "CHEQUE" | "CARD" | "CREDIT" | "OTHER";

export interface DocumentLine {
  no: number;
  description: string;
  qty: number;
  unitPrice: number;
}

export interface SalesDocument {
  id: string;
  docNo: string;
  type: DocumentType;
  status: DocumentStatus;
  issueDate: string;
  contractId: string;
  contractNo: string;
  quotationId: string;
  quotationNo: string;
  jobId: string;
  installmentNo: number;
  refDocId: string;
  refDocNo: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerTaxId: string;
  serial: string;
  model: string;
  lines: DocumentLine[];
  discount: number;
  vatRate: number;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  note: string;
  voidReason: string;
  voidedAt: string;
  voidedById: string;
  voidedByName: string;
  createdAt: string;
  updatedAt: string;
  createdById: string;
  createdByName: string;
  // derived
  typeLabel: string;
  statusLabel: string;
  lineTotals: number[];
  subtotal: number;
  vatAmount: number;
  total: number;
  creditedAmount: number;
  netTotal: number;
}

export interface DocumentFormValues {
  type: DocumentType;
  issueDate?: string;
  contractId?: string;
  quotationId?: string;
  jobId?: string;
  installmentNo?: number;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerTaxId?: string;
  serial?: string;
  model?: string;
  lines: { description: string; qty: number; unitPrice: number }[];
  discount?: number;
  vatRate?: number;
  paymentMethod?: PaymentMethod;
  paymentRef?: string;
  note?: string;
}

export interface IssueReceiptValues {
  contractId: string;
  installmentNo: number;
  type?: "RECEIPT" | "TAX_INVOICE";
  issueDate?: string;
  paymentMethod?: PaymentMethod;
  paymentRef?: string;
  vatRate?: number;
  customerTaxId?: string;
  note?: string;
}

// ---- คิวจัดส่ง / คิวซ่อม ----
export type SlotStatus = "OPEN" | "BLOCKED";

export interface Slot {
  id: string;
  techId: string;
  techName: string;
  date: string;
  start: string;
  end: string;
  zone: string;
  capacity: number;
  status: SlotStatus;
  note: string;
  booked: number;
  available: number;
  createdAt: string;
  updatedAt: string;
}

export interface SuggestedSlot extends Slot {
  score: number;
  daysAhead: number;
  detourKm: number;
  zoneMatch: boolean;
  reason: string;
}

export type BookingType = "DELIVERY" | "REPAIR" | "INSTALL" | "PM" | "PICKUP";
export type BookingStatus = "BOOKED" | "ON_THE_WAY" | "ARRIVED" | "DONE" | "CANCELLED";

export interface Booking {
  id: string;
  bookingNo: string;
  type: BookingType;
  status: BookingStatus;
  slotId: string;
  techId: string;
  techName: string;
  date: string;
  start: string;
  end: string;
  zone: string;
  customerName: string;
  phone: string;
  address: string;
  lat: number;
  lng: number;
  serial: string;
  contractId: string;
  contractNo: string;
  jobId: string;
  note: string;
  startedAt: string;
  arrivedAt: string;
  doneAt: string;
  cancelReason: string;
  createdAt: string;
  updatedAt: string;
  createdById: string;
  createdByName: string;
  typeLabel: string;
  statusLabel: string;
}

export interface BookingFormValues {
  slotId: string;
  type: BookingType;
  customerName: string;
  phone?: string;
  address?: string;
  lat?: number;
  lng?: number;
  serial?: string;
  contractId?: string;
  contractNo?: string;
  note?: string;
  createJob?: boolean;
}

// ---- ติดตามตำแหน่ง ----
export interface TechnicianPosition {
  userId: string;
  userName: string;
  lat: number;
  lng: number;
  at: string;
  minutesAgo: number;
  bookingId: string;
  jobId: string;
  destination: {
    bookingNo: string;
    customerName: string;
    address: string;
    lat: number;
    lng: number;
    distanceKm: number;
    etaMinutes: number;
    status: string;
  } | null;
}

export interface BookingEta {
  bookingNo: string;
  available: boolean;
  message: string;
  techName?: string;
  status?: BookingStatus;
  lat?: number;
  lng?: number;
  at?: string;
  minutesAgo?: number;
  distanceKm?: number;
  etaMinutes?: number;
  arrivedAt?: string;
}

export interface GeofenceResult {
  serial: string;
  contractNo: string;
  matched: boolean;
  distanceKm: number;
  distanceM: number;
  radiusM: number;
  checkedAt: string;
  siteLat: number;
  siteLng: number;
  siteAddress: string;
  checkedLat: number;
  checkedLng: number;
  message: string;
}

// ---- โปรไฟล์ประกันสำเร็จรูป (ตั้งค่าในข้อมูลพื้นฐาน) ----
export interface WarrantyPresetItem {
  provider: WarrantyProvider;
  providerName: string;
  months: number;
  coverage: string;
}

export interface WarrantyPreset {
  id: string;
  name: string;
  items: WarrantyPresetItem[];
  isDefault: boolean;
  note: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
}

export interface WarrantyPresetFormValues {
  name: string;
  items: WarrantyPresetItem[];
  isDefault?: boolean;
  note?: string;
}


// ---------------------------------------------------------------------------
// สาขา / ร้าน / สถานที่ติดตั้งของลูกค้า (ระบบฐานข้อมูลลูกค้า)
// ---------------------------------------------------------------------------
export interface CustomerSite {
  id: string;
  partnerId: string;
  branchNo: string;
  storeName: string;
  contactPerson: string;
  phone: string;
  address: string;
  /** D-15: ตำบล/แขวง (ไม่บังคับ · สาขาเดิมไม่มีค่า) */
  subdistrict?: string;
  district: string;
  province: string;
  postcode: string;
  zone: string;
  lat: number;
  lng: number;
  /** CUS-02 (D-08): ลิงก์แผนที่ของสาขา ตามที่กรอก · optional — backend รุ่นเก่าไม่ส่งมา */
  mapLink?: string;
  active: boolean;
  note: string;
  addressFull: string;
  label: string;
  createdAt: string;
  updatedAt: string;
}

export type CustomerSiteFormValues = Pick<
  CustomerSite,
  | "branchNo"
  | "storeName"
  | "contactPerson"
  | "phone"
  | "address"
  | "district"
  | "province"
  | "postcode"
  | "zone"
  | "lat"
  | "lng"
  | "active"
  | "note"
> & { mapLink?: string; subdistrict?: string };

export interface CustomerSearchResult {
  query: string;
  customers: Array<{
    id: string;
    name: string;
    type: PartnerType;
    phone: string;
    matchedBy: "customer" | "related";
    /**
     * QA BUG-014 — เหตุผลจริงที่แถวนี้ถูกดึงมา (backend เพิ่มให้ใหม่)
     * เดิมคอลัมน์ "พบจาก" ตัดสินจาก matchedBy อย่างเดียว ค้นด้วยเบอร์โทร
     * จึงรายงานว่า "ชื่อลูกค้า" ซึ่งไม่จริง · optional ไว้เผื่อ backend รุ่นเก่า
     */
    matchedField?: string;
    matchedLabel?: string;
  }>;
  sites: Array<{
    id: string;
    partnerId: string;
    label: string;
    branchNo: string;
    storeName: string;
    phone: string;
    addressFull: string;
    active: boolean;
  }>;
  equipment: Array<{
    id: string;
    serial: string;
    model: string;
    status: EquipmentStatus;
    customerId: string;
    customerName: string;
    siteId: string;
    siteLabel: string;
    needsSerial: boolean;
  }>;
  counts: { customers: number; sites: number; equipment: number };
}

export interface HoldingPeriod {
  customerName: string;
  partnerId: string;
  siteId: string;
  siteLabel: string;
  from: string;
  to: string;
  sourceEventId: string;
  sourceType: string;
}

// ---------------------------------------------------------------------------
// Audit log (NFR Audit Log / USR-FN-007)
// ---------------------------------------------------------------------------
export type AuditAction =
  | "LOGIN"
  | "LOGIN_FAILED"
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "STATUS"
  | "CLOSE"
  | "APPROVE"
  | "REJECT"
  | "IMPORT"
  | "EXPORT"
  // DEF-10 — ตรงกับ AUDIT_ACTIONS ของ backend (src/domain/audit.ts)
  | "REQUEST"
  | "PAYMENT"
  | "PAYMENT_CORRECTION"
  // Activity Log (slice act)
  | "LOGOUT"
  | "LOGIN_LOCKED"
  | "PASSWORD_CHANGE"
  | "PASSWORD_RESET"
  | "ROLE_CHANGE"
  | "ACCESS_DENIED"
  | "VIEW_SENSITIVE"
  | "SCRIPT"
  | "PROTECTED_ADMIN_GRANT"
  | "PROTECTED_ADMIN_REVOKE"
  | "PERMISSION_CHANGE";

export type AuditEntity =
  | "auth"
  | "users"
  | "jobs"
  | "equipment"
  | "customer_sites"
  | "partners"
  | "contracts"
  | "quotations"
  | "documents"
  | "pm_schedules"
  | "parts"
  | "stock"
  | "tech_bills"
  | "master"
  // DEF-10 — ตรงกับ AUDIT_ENTITIES ของ backend
  | "change_requests"
  | "service_queues"
  | "group_chat"
  | "job_drafts"
  | "equipment_models"
  // D-11 Financial Workflow v1.0
  | "quotation_payments"
  | "accounting_documents"
  // Activity Log (slice act)
  | "audit"
  | "settings"
  | "system"
  | "queue_bookings"
  | "roles";

/** ผลของเหตุการณ์ (Activity Log) — เอกสารเก่าที่ไม่มีผล backend ส่ง SUCCESS */
export type AuditResult = "SUCCESS" | "FAILURE" | "DENIED";

export interface AuditLog {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: AuditAction;
  actionLabel: string;
  entity: AuditEntity;
  entityId: string;
  entityLabel: string;
  changes: Array<{ field: string; before: string | null; after: string | null }>;
  summary: string;
  ip: string;
  // ---- Activity Log (backend ส่งมาเสมอ — เอกสารเก่าได้ค่าเติมจาก backend) ----
  eventId?: string;
  timestamp?: string;
  entityType?: string;
  module?: string;
  changedFields?: string[];
  before?: unknown;
  after?: unknown;
  reason?: string;
  result?: AuditResult;
  resultLabel?: string;
  source?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  correlationId?: string;
  metadata?: Record<string, unknown>;
  schemaVersion?: number;
}

// ---------------------------------------------------------------------------
// หัวเอกสารบริษัท
// ---------------------------------------------------------------------------
export interface CompanyProfile {
  name: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  logoDataUrl: string;
  approved: boolean;
  approvedBy: string;
  approvedAt: string;
  note: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// ผลการนำเข้า Excel (ตรวจที่เซิร์ฟเวอร์)
// ---------------------------------------------------------------------------
export interface ImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; message: string; field?: string; key?: string }>;
  /** FB-19 คอลัมน์ที่จับคู่ได้/ไม่ได้ + คำเตือนระดับไฟล์ */
  columns?: { mapped: { header: string; field: string }[]; unmapped: string[] };
  warnings?: string[];
}


// ---------------------------------------------------------------------------
// ขั้นของใบงาน + คำขอเลื่อนนัด (เพิ่มรอบ Requirement.xlsx)
// ---------------------------------------------------------------------------
export type JobStage =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "CONFIRMED"
  | "CANCELLED";

/*
 * ป้ายของ "ขั้นปฏิบัติงาน" (stage) — คนละแกนกับ "สถานะเอกสาร" (status)
 * QA ข้อสังเกตที่ AC-JOBD-01: ทั้งสองแกนเคยใช้คำว่า "เปิดงาน" เหมือนกัน
 * ทำให้หน้าจอเดียวมีคำว่า "เปิดงาน" สองที่ที่หมายความคนละเรื่อง
 */
export const JOB_STAGE_LABEL: Record<JobStage, string> = {
  OPEN: "ยังไม่เริ่มงาน",
  ACKNOWLEDGED: "ช่างรับทราบแล้ว",
  IN_PROGRESS: "กำลังดำเนินการ",
  SUBMITTED: "ช่างส่งตรวจ — รอ Admin ยืนยัน",
  CONFIRMED: "Admin ยืนยันปิดงานแล้ว",
  CANCELLED: "ยกเลิก",
};

export type RescheduleReason = "LATE" | "IN_PROGRESS" | "POSTPONE";
export type RescheduleStatus = "PENDING" | "APPROVED" | "REJECTED";

export const RESCHEDULE_REASON_LABEL: Record<RescheduleReason, string> = {
  LATE: "เข้างานไม่ทันเวลานัด",
  IN_PROGRESS: "กำลังดำเนินการ ขอเวลาเพิ่ม",
  POSTPONE: "ขอเลื่อนวันนัด",
};

/** MOM-19: เซลล์แจ้งเลื่อนงาน — INDEFINITE = ไม่มีกำหนด (ขอให้ Admin พักงาน) · SHORT = เลื่อนไม่นาน (ขอให้ Admin เช็คคิวใหม่) */
export type SalesPostponeKind = "INDEFINITE" | "SHORT";
export interface SalesPostpone {
  id: string;
  kind: SalesPostponeKind;
  reason: string;
  preferredDate: string;
  preferredTime: string;
  byId: string;
  by: string;
  at: string;
  /** FB-18: เลื่อนไม่นาน → ส่งเข้าเช็คคิวใหม่อัตโนมัติ (เลขคิว) หรือเหตุผลที่ส่งไม่ได้ */
  queueId?: string;
  queueNo?: string;
  requeueError?: string;
}

export interface RescheduleRequest {
  id: string;
  reason: RescheduleReason;
  note: string;
  requestedDate: string;
  requestedTime: string;
  requestedById: string;
  requestedBy: string;
  requestedAt: string;
  status: RescheduleStatus;
  decidedById: string;
  decidedBy: string;
  decidedAt: string;
  decisionNote: string;
}

// ---------------------------------------------------------------------------
// ตาราง PM รายเดือน
// ---------------------------------------------------------------------------
export type PmPlanStatus = "DRAFT" | "APPROVED" | "SENT" | "CLOSED" | "CANCELLED";
export type PmItemStatus = "PLANNED" | "JOB_CREATED" | "DONE" | "SKIPPED";

export const PM_PLAN_STATUS_LABEL: Record<PmPlanStatus, string> = {
  DRAFT: "ร่าง",
  APPROVED: "อนุมัติแล้ว",
  SENT: "ส่งให้ช่างแล้ว",
  CLOSED: "ปิดรอบเดือน",
  CANCELLED: "ยกเลิก",
};

export const PM_ITEM_STATUS_LABEL: Record<PmItemStatus, string> = {
  PLANNED: "อยู่ในแผน",
  JOB_CREATED: "เปิดใบงานแล้ว",
  DONE: "ทำ PM แล้ว",
  SKIPPED: "ตัดออกจากแผน",
};

export interface PmPlanItem {
  id: string;
  equipmentId: string;
  serial: string;
  model: string;
  customerId: string;
  customerName: string;
  siteId: string;
  siteLabel: string;
  zone: string;
  dueDate: string;
  plannedDate: string;
  plannedTime: string;
  contractNo: string;
  pmPackage: string;
  status: PmItemStatus;
  /** PM-01 v2: คิวช่างที่ช่างเสนอวันจากรายการนี้ */
  queueId?: string;
  queueNo?: string;
  jobId: string;
  jobCreatedAt: string;
  skipReason: string;
  note: string;
  addedBy: string;
  addedAt: string;
  // ---- PM-01 (Round 8) — backend เติมจากสาขา/ใบงาน/แถวเครื่อง ----
  branchNo?: string;
  storeName?: string;
  contactName?: string;
  phone?: string;
  mapLink?: string;
  filterUnit?: string;
  salesPerson?: string;
  queueStatus?: string;
  queueStatusLabel?: string;
}

/** แถวของตาราง PM แบบรายการ (GET /api/pm/items) */
export interface PmItemRow extends PmPlanItem {
  planId: string;
  month: string;
  technicianId: string;
  technicianName: string;
  planStatus: PmPlanStatus;
}

export interface PmPlan {
  id: string;
  month: string;
  technicianId: string;
  technicianName: string;
  team: string;
  status: PmPlanStatus;
  statusLabel: string;
  items: PmPlanItem[];
  counts: Record<PmItemStatus, number>;
  total: number;
  visibleToTechnician: boolean;
  approvedBy: string;
  approvedAt: string;
  sentAt: string;
  cancelReason: string;
  note: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PmCandidate {
  equipmentId: string;
  serial: string;
  model: string;
  customerId: string;
  customerName: string;
  siteId: string;
  siteLabel: string;
  zone: string;
  dueDate: string;
  pmStatus: PmStatus;
  pmDaysLeft: number;
  pmPackage: string;
  pmIntervalMonths: number;
  lastPmDate: string;
  contractNo: string;
}

// ---------------------------------------------------------------------------
// การแจ้งเตือนของระบบ
// ---------------------------------------------------------------------------
export type NotificationKind =
  | "JOB_CLOSE_OVERDUE"
  | "JOB_RESCHEDULE_REQUEST"
  | "JOB_CHANGED"
  | "PM_DUE_SOON"
  | "PM_DUE"
  | "PM_OVERDUE"
  | "CONTRACT_EXPIRING"
  | "CONTRACT_OVERDUE_PAYMENT"
  | "WARRANTY_EXPIRING"
  | "STOCK_BELOW_REORDER"
  // คิวช่าง (Chat & Queue v1)
  | "QUEUE_CREATED"
  | "QUEUE_ASSIGNED"
  | "QUEUE_TECH_RESPONSE"
  | "QUEUE_ACCEPTED"
  | "QUEUE_NEW_DATE_REQUEST"
  | "QUEUE_CUSTOMER_CONFIRMED"
  | "QUEUE_RELEASED"
  | "QUEUE_RESCHEDULED"
  | "QUEUE_CANCELLED"
  // BR-08 — แจ้ง Manager เมื่อมีการแก้ไขรายการชำระ (DEF-18: ตรงกับ NOTIFICATION_KINDS ของ backend)
  | "PAYMENT_CORRECTED"
  // FB-17 วางบิลช่าง
  | "BILL_SUBMITTED"
  | "BILL_INFO_REQUESTED"
  | "BILL_RETURNED"
  | "BILL_APPROVED"
  | "BILL_PAYMENT_RECORDED"
  | "BILL_AWAIT_RECEIPT"
  | "BILL_RECEIPT_CONFIRMED"
  // D-13 แท็กในแชทกลุ่ม
  | "CHAT_MENTION"
  // D-11 Financial Workflow v1.0 หัวข้อ 7 (ตรงกับ NOTIFICATION_KINDS ของ backend)
  | "FIN_PAYMENT_SUBMITTED"
  | "FIN_PAYMENT_VERIFIED"
  | "FIN_PAYMENT_REJECTED"
  | "FIN_PAYMENT_VOIDED"
  | "FIN_DOC_READY"
  // P-04: คำขอยกเลิก/แก้ไขเอกสารบัญชี รออนุมัติ / ผลการพิจารณา
  | "FIN_DOC_CANCEL_REQUESTED"
  | "FIN_DOC_CANCEL_DECIDED"
  // OD-R9-02 (AC25): ช่างรอบ PM ไม่ใช่ผู้ดูแลเครื่อง
  | "PM_CARETAKER_MISMATCH"
  // FIN-1b (ปิดไว้): Package เปิดสิทธิ์แล้วแต่ยอดเงินยืนยันไม่ครบหลังยกเลิกรายการรับเงิน
  | "FIN_PACKAGE_EXCEPTION"
  // QA 3/12/69: ใบงานติดตั้ง/ส่งเครื่องรอจัดเครื่อง (ถึง Admin คิว)
  | "JOB_NEEDS_ALLOCATION"
  | "QUEUE_FOLLOW_UP"
  | "JOB_ISSUE_REPORTED";

export type NotificationSeverity = "INFO" | "WARNING" | "URGENT";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  kindLabel: string;
  severity: NotificationSeverity;
  title: string;
  body: string;
  url: string;
  entity: string;
  entityId: string;
  createdAt: string;
  read: boolean;
  /** FB-16: ยังต้องดำเนินการ (แยกจาก "ยังไม่อ่าน") */
  actionRequired?: boolean;
  /** ปิดเรื่องแล้วเมื่อ (เงื่อนไขหายไป/เอกสารเดินไปขั้นถัดไป) */
  resolvedAt?: string;
  resolvedReason?: string;
}


// ---------------------------------------------------------------------------
// ระบบสต๊อกอะไหล่
// ---------------------------------------------------------------------------
export type StockLocationType = "MAIN" | "TECH";
export type StockMove = "RECEIVE" | "ISSUE" | "TRANSFER" | "RETURN" | "ADJUST";
export type ValuationMethod = "" | "STANDARD" | "MOVING_AVERAGE" | "LATEST_COST";

export const STOCK_MOVE_LABEL: Record<StockMove, string> = {
  RECEIVE: "รับเข้า",
  ISSUE: "เบิกจ่าย",
  TRANSFER: "โอนย้าย",
  RETURN: "คืนอะไหล่",
  ADJUST: "ปรับยอด",
};

export interface Part {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  sellPrice: number;
  standardCost: number;
  reorderPoint: number;
  active: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
  /** รูปอะไหล่ (URL จากที่เก็บไฟล์ หรือ data URL) — ไม่มีก็ได้ */
  image?: string;
  compatibleModels?: string[];
}

export interface StockLocation {
  id: string;
  code: string;
  name: string;
  type: StockLocationType;
  typeLabel: string;
  ownerUserId: string;
  ownerName: string;
  active: boolean;
  note: string;
}

export interface StockTransaction {
  id: string;
  partId: string;
  partCode: string;
  partName: string;
  move: StockMove;
  moveLabel: string;
  fromLocationId: string;
  fromLocationName: string;
  toLocationId: string;
  toLocationName: string;
  qty: number;
  unitCost: number;
  jobId: string;
  note: string;
  byName: string;
  at: string;
}

export interface PartBalanceRow {
  partId: string;
  code: string;
  name: string;
  unit: string;
  reorderPoint: number;
  byLocation: Array<{ locationId: string; locationName: string; type: StockLocationType; qty: number }>;
  totalQty: number;
  belowReorder: boolean;
  unitCost: number | null;
  totalValue: number | null;
}

export interface StockBalancesResponse {
  items: PartBalanceRow[];
  count: number;
  /** null = ผู้ใช้เห็นเฉพาะคลังของตัวเอง (BUG-V2-17) */
  belowReorder: number | null;
  /** hidden = ช่าง: API ไม่ส่งต้นทุน/มูลค่า */
  valuation: { method: ValuationMethod; methodLabel: string; reason: string; totalValue: number | null; hidden?: boolean };
  byLocation: Array<{ locationId: string; locationName: string; qty: number; value: number | null }>;
}

// ---------------------------------------------------------------------------
// ระบบวางบิลช่าง
// ---------------------------------------------------------------------------
// Round 8 — BILL-05..07 เพิ่ม UNDER_REVIEW / ON_HOLD / PRINTED / PAYMENT_PENDING
export type BillStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "ON_HOLD"
  | "RETURNED"
  | "APPROVED"
  | "PRINTED"
  /** FB-21 รออนุมัติจ่ายเงิน (หลังออกใบวางบิล) */
  | "PAYMENT_APPROVAL"
  | "PAYMENT_PENDING"
  | "PAID"
  | "CANCELLED";

export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  DRAFT: "ร่าง",
  SUBMITTED: "ส่งตรวจแล้ว",
  UNDER_REVIEW: "กำลังตรวจสอบ",
  ON_HOLD: "พักรอข้อมูล",
  RETURNED: "ส่งกลับให้แก้ไข",
  APPROVED: "อนุมัติแล้ว",
  PRINTED: "ออกใบวางบิลแล้ว",
  PAYMENT_APPROVAL: "รออนุมัติจ่ายเงิน",
  PAYMENT_PENDING: "รอจ่ายเงิน",
  PAID: "จ่ายแล้ว",
  CANCELLED: "ยกเลิก",
};

export interface BillJobItem {
  jobId: string;
  jobName: string;
  jobType: string;
  jobDate: string;
  customerName: string;
  laborAmount: number;
  note: string;
}

export interface BillDayItem {
  date: string;
  distanceKm: number;
  travelAmount: number;
  note: string;
}

export interface BillExpenseItem {
  id: string;
  label: string;
  amount: number;
  attachment: string;
  note: string;
}

export interface TechBill {
  id: string;
  /** FB-20/21 ผู้ดูกดอนุมัติ / อนุมัติจ่ายได้ (ตามรายชื่อผู้อนุมัติที่ตั้งค่า) — มากับ GET /api/bills/:id */
  canApprove?: boolean;
  /** E2E 08/12/69: SoD เปิด — เหตุผลที่ผู้ใช้นี้อนุมัติบิลนี้ไม่ได้ ("" = อนุมัติได้) */
  approveBlockedReason?: string;
  canApprovePayment?: boolean;
  paymentApprovedBy?: string;
  paymentApprovedAt?: string;
  paymentRejectedBy?: string;
  paymentApprovalNote?: string;
  billNo: string;
  technicianId: string;
  technicianName: string;
  periodFrom: string;
  periodTo: string;
  status: BillStatus;
  statusLabel: string;
  items: BillJobItem[];
  days: BillDayItem[];
  expenses: BillExpenseItem[];
  note: string;
  reviewedBy: string;
  reviewNote: string;
  approvedBy: string;
  approvedAt: string;
  cancelReason: string;
  editable: boolean;
  totals: {
    laborTotal: number;
    travelTotal: number;
    expenseTotal: number;
    grandTotal: number;
    jobCount: number;
    dayCount: number;
    distanceTotalKm: number;
  };
  datesMissingTravel?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BillableJob {
  jobId: string;
  jobName: string;
  jobType: string;
  jobDate: string;
  customerName: string;
  alreadyBilled: boolean;
}

export interface BillSummaryRow {
  technicianId: string;
  technicianName: string;
  billCount: number;
  jobCount: number;
  laborTotal: number;
  travelTotal: number;
  expenseTotal: number;
  grandTotal: number;
  byStatus: Record<string, number>;
  /** MOM-23 — ค่าใช้จ่ายรวมแยกหมวด (เซิร์ฟเวอร์เก่าไม่ส่ง = ไม่แสดงตาราง) */
  costs?: { distanceKm: number; travel: number; hotel: number; parking: number; equipment: number; porter: number; other: number };
}

// ---------------------------------------------------------------------------
// รายรับ/รายจ่ายรายเครื่อง
// ---------------------------------------------------------------------------
export interface EquipmentFinance {
  equipmentId: string;
  serial: string;
  lines: Array<{
    source: string;
    sourceLabel: string;
    ref: string;
    date: string;
    description: string;
    revenue: number;
    cost: number;
  }>;
  revenueTotal: number;
  costTotal: number;
  net: number;
  bySource: Array<{ source: string; label: string; revenue: number; cost: number }>;
  excluded: Array<{ source: string; reason: string }>;
}


// ---------------------------------------------------------------------------
// สรุปผลแดชบอร์ด (DASH-FN-001..010)
// ---------------------------------------------------------------------------
export type StockValuationStatus = "OK" | "METHOD_UNSET" | "COST_INCOMPLETE" | "ERROR";

export interface DashboardSummary {
  filter: { from?: string; to?: string; jobType?: string; team?: string; technicianId?: string };
  serverDate: string;
  /** ขอบเขตของตัวเลขแต่ละส่วน (optional เพื่ออ่าน response รุ่นก่อนได้) */
  scope?: {
    dateBasis: "jobDate";
    jobVisibility: "ALL" | "ASSIGNED";
    filteredSections: string[];
    unfilteredSections: string[];
  };
  jobs: {
    total: number;
    byType: Record<string, number>;
    byStatus: Record<string, number>;
    byTechnicianTeam: Record<string, number>;
    /** null = ผู้ใช้ไม่มีสิทธิ์ดูยอดเงิน (Round 2 N-2) */
    revenueTotal: number | null;
    costTotal: number | null;
    net: number | null;
  };
  pm: {
    total?: number;
    done: number;
    openJobs: number;
    hold?: number;
    cancelled?: number;
    dueSoon: number;
    overdue: number;
    planItems: Record<string, number>;
  };
  /** null = ไม่มีสิทธิ์ดูสต๊อก หรือโหลดไม่สำเร็จ (ดู sectionErrors) */
  stock: {
    parts: number;
    totalQty: number;
    belowReorder: number;
    valuationMethod: string;
    valuationMethodLabel?: string;
    /** ไม่มีในรุ่นก่อน — หน้าเว็บอนุมานจาก totalValue/valuationMethod */
    valuationStatus?: StockValuationStatus;
    totalValue: number | null;
    partsMissingCost?: number;
    valuationNote: string;
  } | null;
  /** null = ไม่มีสิทธิ์ดูสัญญา หรือโหลดไม่สำเร็จ (ดู sectionErrors) */
  contracts: {
    total: number;
    active: number;
    expiring: number;
    expired: number;
    overdue: number;
  } | null;
  /** ส่วนที่โหลดไม่สำเร็จ เช่น "stock", "contracts" */
  sectionErrors?: string[];
  /** ใช้กระทบยอดกับหน้ารายการต้นทาง */
  sources: { jobsScanned: number; jobsMatchedFilter: number; equipmentScanned: number };
}

// CUS-01 / BR-13.2 — ยอดลูกค้าเช่า/ซื้อ/ทั้งสอง
export type CustomerRelation = "RENTAL" | "SALE" | "BOTH" | "NONE";
export interface CustomerSummaryRow {
  id: string;
  name: string;
  phone: string;
  /** Round 8 — optional เพื่อให้อ่าน response เก่าได้ */
  customerCode?: string;
  customerKind?: CustomerKind;
  activeRentalContracts?: number;
  activeSaleContracts?: number;
  siteCount: number;
  equipmentCount: number;
  rentalCount: number;
  saleCount: number;
  relation: CustomerRelation;
  // ---- P4-02 (optional — backend เก่าไม่ส่ง) ----
  contactName?: string;
  contactPhone?: string;
  models?: Array<{ model: string; count: number }>;
  ownerSale?: { id: string; name: string } | null;
  siteOwnerSales?: string[];
  /** มีเฉพาะผู้มีสิทธิ์ดูสัญญา */
  contractSummary?: { liveContracts: number; overdueContracts: number; overdueInstallments: number; overdueAmount: number; oldestOverdueDays: number };
  /** มีเฉพาะผู้มีสิทธิ์ดูใบงาน · null = ยังไม่มีใบงาน */
  latestJob?: { jobId: string; jobName: string; jobType: string; status: string; stage: string; jobDate: string; jobTime: string } | null;
}
export interface CustomerSummaryResponse {
  totals: { customers: number; rental: number; sale: number; both: number; none: number };
  /** Round 8 — ลูกค้าเช่า/ซื้อ แบบนับรวมกลุ่ม "ทั้งสอง" */
  inclusive?: { rental: number; sale: number };
  items: CustomerSummaryRow[];
  count: number;
  /** P4-02: ฟิลด์ที่ผู้ใช้มีสิทธิ์เห็น */
  fields?: { contractSummary: boolean; latestJob: boolean };
  /** โหมดแบ่งหน้า (ส่ง page) — items = แถวในหน้า · total = จำนวนหลังกรอง · kindCounts/totalSites นับจากทุกแถวในขอบเขต */
  total?: number;
  page?: number;
  pageSize?: number;
  pageCount?: number;
  kindCounts?: { COMPANY: number; PERSON: number; AGENCY: number; UNSET: number };
  totalSites?: number;
}

/** Round 8 — ผลตรวจ/นำเข้าลูกค้า + สาขา (POST /api/customers/import) */
export type CustomerImportRowStatus = "VALID" | "INVALID" | "DUPLICATE";
export interface CustomerImportResult {
  dryRun: boolean;
  /** FB-19 คอลัมน์ที่ระบบไม่รู้จัก (ข้อมูลไม่ถูกนำเข้า) */
  unmappedColumns?: string[];
  warnings?: string[];
  total: number;
  valid: number;
  invalid: number;
  duplicate: number;
  newCustomers: number;
  newBranches: number;
  createdCustomers: number;
  createdBranches: number;
  rows: Array<{
    row: number;
    status: CustomerImportRowStatus;
    statusLabel: string;
    customerCode: string;
    customerName: string;
    branchNo: string;
    storeName: string;
    createCustomer: boolean;
    createBranch: boolean;
    existingPartnerId: string;
    messages: string[];
  }>;
}

/** FB-03 แถวผลลัพธ์ของตัวเลือกเครื่อง (GET /api/equipment/picker) */
export interface MachinePickItem {
  id: string;
  serial: string;
  hasRealSerial: boolean;
  pendingSerial: boolean;
  /** รหัสเครื่องภายใน (เลขชั่วคราว) — แยกเครื่องที่ยังไม่มี SN */
  internalCode: string;
  /** "SN / รุ่น" หรือ "Pending Serial · รหัสภายใน · รุ่น" */
  display: string;
  model: string;
  machineType: string;
  condition: "NEW" | "USED" | "DEMO";
  conditionLabel: string;
  conditionSource: "RECORDED" | "DERIVED";
  status: string;
  statusLabel: string;
  holderName: string;
  customerId: string;
  siteId: string;
  filterUnit: string;
}

/** ประวัติต้นทุนมาตรฐาน (GET /api/equipment-models/:id/cost-history) — เฉพาะผู้มีสิทธิ์ดูต้นทุน */
export interface EquipmentModelPriceHistoryRow {
  id: string;
  masterId: string;
  type: string;
  category: string;
  model: string;
  action: "CREATE" | "CHANGE" | "APPROVE" | "COMBO_CHANGED" | "OWNER_CONFIRM" | "OWNER_CONFIRM_ROLLBACK";
  oldCost: number | null;
  newCost: number | null;
  oldStatus: string | null;
  newStatus: string;
  costVersion: number;
  requestedBy: string;
  approvedBy: string;
  requestNo: string;
  effectiveAt: string;
  note: string;
}

// UAT2-16 ใบรับเครื่องเข้าคลัง (Phase 7)
export interface EquipmentReceiptLineInput { model: string; category?: string; machineType?: string; quantity: number; serials: string[]; condition?: "" | "NEW" | "USED" | "DEMO"; unitCost?: number; warrantyPresetId?: string; warranties?: { provider: string; providerName: string; months: number; start: string }[] }
export interface EquipmentReceiptInput {
  warehouse: string; inboundDate: string; supplierId?: string; supplier?: string; refNo?: string; warrantyPresetId?: string; note?: string;
  lines: EquipmentReceiptLineInput[];
}
export interface EquipmentReceipt {
  id: string; receiptNo: string; warehouse: string; inboundDate: string; supplierId: string; supplier: string; refNo: string;
  warrantyPresetId: string; warrantyPresetName: string; note: string;
  lines: { model: string; category: string; machineType: string; condition: string; quantity: number; equipmentIds: string[]; serials: string[]; tempSerialCount: number; unitCost?: number | null; lineCost?: number | null; warrantyPresetName?: string; manualWarrantyCount?: number }[];
  totalMachines: number; tempSerialCount: number; createdById: string; createdBy: string; createdAt: string;
  /** BD-02 — ไม่มีฟิลด์ = ผู้ใช้ไม่มีสิทธิ์ดูต้นทุน (costHidden) · null = ไม่ได้บันทึกต้นทุน */
  totalCost?: number | null;
  costHidden?: boolean;
  /** BD-12 */
  status?: "POSTED" | "PARTIALLY_CANCELLED" | "CANCELLED";
  version?: number;
  cancellations?: { equipmentIds: string[]; serials: string[]; reason: string; byId: string; by: string; at: string }[];
  revisions?: { at: string; byId: string; by: string; reason: string; changes: { field: string; before: unknown; after: unknown }[] }[];
}
export interface EquipmentReceiptCorrection { version?: number; supplier?: string; supplierId?: string; refNo?: string; note?: string; lineCosts?: { line: number; unitCost: number | null }[]; reason: string }

// ฟอร์มลูกค้าใหม่ — ตัวช่วยที่อยู่
export interface ThaiAddressEntry {
  subdistrict: string;
  district: string;
  province: string;
  postcode: string;
}
export interface MapGeoResult {
  resolvedLink: string;
  lat: number | null;
  lng: number | null;
  street: string;
  subdistrict: string;
  district: string;
  province: string;
  postcode: string;
  matched: boolean;
  source: "google" | "nominatim" | "none";
  warnings: string[];
}


/** FB-24 (Feedback 30/11/69): ช่างปิดงานแล้ว รอ Admin ตรวจ */
export interface JobCloseReview {
  status: "PENDING" | "REVIEWED";
  closedById: string;
  closedByName: string;
  closedAt: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  note?: string;
}
