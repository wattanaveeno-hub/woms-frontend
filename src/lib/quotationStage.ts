/**
 * Full QA 16 ธ.ค. 69 (QA-020): หน้า /quotations เปิดที่ขั้น "ส่งแล้ว รอลูกค้าตอบ" เป็นค่าเริ่มต้น
 *   ถ้าผู้ใช้ไม่ได้เลือกขั้นเอง (ไม่มี ?stage= ใน URL) และขั้นนั้นว่าง แต่ขั้นอื่นมีใบ → แสดงทั้งหมด ("all")
 *   เลือกเอง / ยังโหลดจำนวนไม่เสร็จ / ขั้นเริ่มต้นมีใบ / ไม่มีใบเลย → ไม่เปลี่ยน (null)
 * ห้าม import React / alias "@/" (เทสต์รันด้วย node --test ตรง ๆ)
 */
export function quotationStageFallback(input: {
  explicit: boolean;
  current: string;
  stages: Record<string, { count: number }> | null | undefined;
}): "all" | null {
  const { explicit, current, stages } = input;
  if (explicit || !stages || !current || current === "all") return null;
  if ((stages[current]?.count ?? 0) > 0) return null;
  return Object.values(stages).some((s) => (s?.count ?? 0) > 0) ? "all" : null;
}
