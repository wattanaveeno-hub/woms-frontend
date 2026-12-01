import type {
  PmStatus,
  PartnerType,
  WarrantyProvider,
  EquipmentEventType,
  DocumentType,
  DocumentStatus,
  PaymentMethod,
  BookingType,
  BookingStatus,
  SlotStatus,
  JobType,
  JobSubType,
  JobStatus,
  MasterKind,
  EquipmentStatus,
  WarrantyStatus,
  ContractType,
  ContractStatus,
  QuotationStatus,
} from "./types";

export const partnerTypeLabel: Record<PartnerType, string> = {
  CUSTOMER: "ลูกค้า",
  SUPPLIER: "ผู้จัดจำหน่าย",
  BOTH: "ลูกค้า/ผู้จัดจำหน่าย",
};

export const masterLabel: Record<MasterKind, string> = {
  team: "ทีมช่าง",
  model: "รุ่นเครื่อง",
  zone: "โซนบริการ",
  category: "หมวดหมู่เครื่อง",
  warehouse: "คลังจัดเก็บ",
  salesperson: "เซลล์ผู้รับผิดชอบ",
  filter_unit: "เครื่องกรองน้ำ",
  pm_package: "Package PM",
};

export const warrantyProviderLabel: Record<WarrantyProvider, string> = {
  // Round 8 · MCH-02: แยกประกัน Supplier กับประกันบริษัท (ตรงกับ backend WARRANTY_PROVIDER_LABELS)
  BRAND: "ประกัน Supplier",
  AGENT: "ประกันบริษัท (ETE)",
  OTHER: "ประกันอื่น ๆ",
};

export const equipmentEventLabel: Record<EquipmentEventType, string> = {
  CREATE: "รับเข้าคลัง",
  MOVE: "ย้ายที่อยู่",
  STATUS: "เปลี่ยนสถานะ",
  ASSIGN: "ส่งมอบลูกค้า",
  RETURN: "รับคืนเข้าคลัง",
  WARRANTY: "แก้ไขประกัน",
  EDIT: "แก้ไขข้อมูล",
  CHECK: "ตรวจสอบตำแหน่ง",
  SERIAL: "ลง Serial จริง",
  DELETE: "ลบออกจากระบบ",
  REPLACE: "เปลี่ยนเครื่องทดแทน",
};

export const pmStatusLabel: Record<PmStatus, string> = {
  NOT_CONFIGURED: "ยังไม่ตั้งรอบ PM",
  ON_SCHEDULE: "ตามกำหนด",
  DUE_SOON: "ใกล้ครบกำหนด",
  OVERDUE: "เกินกำหนด",
};

export const equipmentStatusLabel: Record<EquipmentStatus, string> = {
  IN_STOCK: "ว่าง (ในคลัง)",
  RESERVED: "จอง",
  RENTED: "ปล่อยเช่า",
  SOLD: "ขายแล้ว",
  REPAIR: "ส่งซ่อม",
  RETIRED: "ปลดระวาง",
  EXTERNAL: "เครื่องลูกค้าภายนอก",
};

export const warrantyStatusLabel: Record<WarrantyStatus, string> = {
  NONE: "ไม่มีข้อมูล",
  ACTIVE: "อยู่ในประกัน",
  EXPIRING: "ใกล้หมดประกัน",
  EXPIRED: "หมดประกัน",
};

export const contractTypeLabel: Record<ContractType, string> = {
  RENTAL: "เช่า",
  HIRE_PURCHASE: "เช่าซื้อ",
  SALE: "ขาย",
};

// DEF-05 — ป้ายชุดเดียวกับ backend (src/domain/contract.ts CONTRACT_STATUS_LABELS / CONTRACT_LIFECYCLE_LABELS)
// คำตาม CON-02 p.8 · COMPLETED = "สิ้นสุดสัญญา" (ไม่ใช่ "ชำระครบแล้ว" เพราะปิดด้วยมือได้) · แยก COMPLETED/EXPIRED รอ DEC-03
export const contractStatusLabel: Record<ContractStatus, string> = {
  DRAFT: "ร่างสัญญา",
  ACTIVE: "กำลังใช้งาน",
  COMPLETED: "สิ้นสุดสัญญา",
  EXPIRED: "หมดอายุ",
  CANCELLED: "ยกเลิกสัญญา",
};

/** สถานะที่ผู้ใช้เห็น (lifecycle) = สถานะที่เก็บ + "ใกล้หมดสัญญา" ที่คำนวณจากวันสิ้นสุด */
export const contractLifecycleLabel: Record<ContractStatus | "EXPIRING", string> = {
  ...contractStatusLabel,
  EXPIRING: "ใกล้หมดสัญญา",
};

export const quotationStatusLabel: Record<QuotationStatus, string> = {
  DRAFT: "ร่าง",
  SENT: "รอตอบรับ", // QUO-03 p.9 — ส่งลูกค้าแล้ว รอตอบรับ
  ACCEPTED: "ตอบรับ",
  REJECTED: "ปฏิเสธ",
  EXPIRED: "หมดอายุ",
  // ค่าใหม่จาก backend รอบนี้ (D-7) — ป้ายต้องตรงกับ QUOTATION_STATUS_LABELS
  CANCELLED: "ยกเลิก",
};

/**
 * ลำดับสถานะที่อนุญาตของใบเสนอราคา — QA BUG-029 / D-3
 * เดิมหน้าจอเสนอปุ่มทุกสถานะเสมอ ใบที่ลูกค้า "ตอบรับ" แล้วจึงถอยกลับเป็น
 * "ปฏิเสธ" หรือ "ส่งแล้ว" ได้โดยไม่มีอะไรห้าม
 * ตารางนี้คัดลอกจาก QUOTATION_TRANSITIONS ของ backend (src/domain/quotation.ts)
 */
// D-11 4.1 (อนุมัติ 30 ต.ค. 69): ไม่มีเส้นทางใหม่เข้า EXPIRED · เสนอใหม่หลังปฏิเสธ/หมดอายุ = สร้าง Revision ใหม่
export const quotationTransitions: Record<QuotationStatus, QuotationStatus[]> = {
  DRAFT: ["SENT", "CANCELLED"],
  SENT: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["CANCELLED"],
  REJECTED: ["CANCELLED"],
  EXPIRED: ["CANCELLED"],
  CANCELLED: [],
};

export function fmtMoney(n: number): string {
  return (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export const jobTypeLabel: Record<JobType, string> = {
  INSTALL: "ติดตั้ง",
  PM: "PM",
  CM: "CM",
  PM_CM: "PM/CM", // D-11 ตามข้อกำหนด p5 (ต้องตรงกับ backend JOB_TYPE_LABELS)
  REMOVE: "ซ่อมถอน",
  MOVE: "ย้ายเครื่อง",
  INSTALL_RENT: "ติดตั้งเช่า",
  INSTALL_SALE: "ติดตั้งขาย",
  INSTALL_HIRE_PURCHASE: "ติดตั้งเช่าซื้อ",
  RETRIEVE: "เก็บเครื่อง",
  DELIVERY: "ส่งเครื่อง",
  PART_REPLACE: "เปลี่ยนอะไหล่",
  OTHER: "อื่น ๆ",
};

export const subTypeLabel: Record<Exclude<JobSubType, "">, string> = {
  PICKUP_REPAIR: "ยกเครื่องซ่อม",
  RETURN: "ยกเครื่องคืน",
};

export const statusLabel: Record<JobStatus, string> = {
  OPEN: "เปิดงาน",
  HOLD: "พักงาน",
  CLOSED: "ปิดงาน",
  CANCELLED: "ยกเลิก",
};

export function fmtDateTime(date: string, time: string): string {
  if (!date) return "—";
  // UAT 2026-11-16: วว/ดด/ปปปป (ค.ศ.)
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : date;
  return time ? `${d} ${time}` : d;
}

export const documentTypeLabel: Record<DocumentType, string> = {
  INVOICE: "ใบแจ้งหนี้ / ใบวางบิล",
  RECEIPT: "ใบเสร็จรับเงิน",
  TAX_INVOICE: "ใบเสร็จรับเงิน / ใบกำกับภาษี",
  CREDIT_NOTE: "ใบลดหนี้",
  DELIVERY_NOTE: "ใบส่งของ / ใบส่งมอบงาน",
  CONTRACT: "หนังสือสัญญา",
  WARRANTY_CARD: "ใบรับประกัน",
};

export const documentStatusLabel: Record<DocumentStatus, string> = {
  ISSUED: "ออกแล้ว",
  VOID: "ยกเลิก (void)",
};

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  CASH: "เงินสด",
  TRANSFER: "โอนเงิน",
  CHEQUE: "เช็ค",
  CARD: "บัตรเครดิต",
  CREDIT: "เครดิต (ยังไม่ชำระ)",
  OTHER: "อื่น ๆ",
};

export const bookingTypeLabel: Record<BookingType, string> = {
  DELIVERY: "จัดส่ง",
  REPAIR: "ซ่อม",
  INSTALL: "ติดตั้ง",
  PM: "PM (บำรุงรักษา)",
  PICKUP: "ยกเครื่องกลับ",
};

export const bookingStatusLabel: Record<BookingStatus, string> = {
  BOOKED: "จองคิวแล้ว",
  ON_THE_WAY: "กำลังเดินทาง",
  ARRIVED: "ถึงหน้างานแล้ว",
  DONE: "เสร็จสิ้น",
  CANCELLED: "ยกเลิก",
};

export const slotStatusLabel: Record<SlotStatus, string> = {
  OPEN: "เปิดรับคิว",
  BLOCKED: "ปิดรับคิว",
};
