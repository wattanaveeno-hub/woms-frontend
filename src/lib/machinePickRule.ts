// ---------------------------------------------------------------------------
// FB-11 (Customer Feedback 07/12/2569): หน้าเปิดงาน/ใบงานยังดึงเครื่องที่มีเจ้าของแล้วมาให้เลือก
// ตัวเลือกของ MachinePicker ตามประเภทงาน — กติกาเดียวกับ backend (domain/jobEquipmentEligibility)
//   ติดตั้ง (ทุกแบบ) · ส่งเครื่อง        → เครื่องว่างในคลังเท่านั้น
//   PM · ซ่อม · ย้าย · เก็บคืน · ถอน · อะไหล่ → เครื่องที่อยู่กับลูกค้า/สาขาของใบงาน (ยังไม่เลือกลูกค้า = ให้เลือกก่อน)
//   ยังไม่เลือกประเภทงาน / งานอื่น ๆ       → พฤติกรรมเดิม (ทุกเครื่อง · backend ยังกันเครื่องของลูกค้ารายอื่น)
// ---------------------------------------------------------------------------
// ไม่ import installType เพื่อให้ไฟล์นี้รันใน node --test ได้ตรง ๆ — เทสต์ยืนยันว่าตรงกับ usesStockMachines เสมอ
const STOCK_JOB_TYPES = ["INSTALL", "INSTALL_RENT", "INSTALL_SALE", "INSTALL_HIRE_PURCHASE", "DELIVERY"];
const CUSTOMER_JOB_TYPES = ["PM", "CM", "PM_CM", "MOVE", "RETRIEVE", "REMOVE", "PART_REPLACE"];

export interface MachinePickRule {
  availableOnly: boolean;
  /** undefined = ไม่กรองตามลูกค้า · null = ต้องเลือกลูกค้าก่อน */
  atCustomer: { customerId: string; siteId?: string } | null | undefined;
}

/**
 * requireCustomer: หน้าเปิดงานใหม่ = true (ต้องเลือกลูกค้าก่อน เหมือนหน้าเปิดคิว D-R2-01)
 *                  ใบงานเก่าที่ไม่ได้ผูกลูกค้า = false (คงพฤติกรรมเดิม ไม่ล็อกการแก้ใบงานเก่า)
 */
export function machinePickRule(jobType: string, customerId = "", siteId = "", requireCustomer = true): MachinePickRule {
  if (STOCK_JOB_TYPES.includes(jobType)) return { availableOnly: true, atCustomer: undefined };
  if (CUSTOMER_JOB_TYPES.includes(jobType)) {
    // งานย้ายเครื่อง: ปลายทางเป็นสาขาอื่นได้ → แสดงเครื่องทุกสาขาของลูกค้า
    return { availableOnly: false, atCustomer: customerId ? { customerId, ...(jobType === "MOVE" ? {} : { siteId }) } : requireCustomer ? null : undefined };
  }
  return { availableOnly: false, atCustomer: undefined };
}
