/**
 * Full QA 16 ธ.ค. 69 รอบ 3 (QA-026): เพดานความยาวที่ backend ใช้ (ตรงกับ zod ของ backend) และการตัดค่าที่หน้าเว็บเติมเอง
 *   ใช้ตัดเฉพาะค่าเริ่มต้นที่ระบบเติมให้ (ผู้ใช้แก้ต่อได้) — ไม่ใช้ตัดสิ่งที่ผู้ใช้พิมพ์
 * ห้าม import React / alias "@/" (เทสต์รันด้วย node --test ตรง ๆ)
 */
export const TEXT_LIMITS = {
  quotationCustomerName: 200,
  queueJobName: 200,
  jobName: 300,
  openJobNote: 1900, // หมายเหตุใบงาน 2000 − บรรทัด "เปิดจากใบเสนอราคา QT-…"
} as const;

/** ตัดให้ยาวไม่เกิน max ตัวอักษร (นับแบบ code point) · ถูกตัด = ท้ายด้วย … */
export function fitText(v: string | null | undefined, max: number): string {
  const s = String(v ?? "").trim();
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max - 1).join("") + "…";
}

/** ชื่องาน (ชื่อร้าน/บริษัท) ของคิวที่เติมจากชื่อลูกค้าในใบเสนอราคา */
export function queueJobNameFromQuotation(customerName: string | null | undefined): string {
  return fitText(customerName, TEXT_LIMITS.queueJobName);
}
