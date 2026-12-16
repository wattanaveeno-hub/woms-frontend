/**
 * Full QA 16 ธ.ค. 69 (QA-017): คำทักทาย + ชื่อผู้ใช้
 *   ชื่อไทยต่อท้ายคำนำหน้าได้เลย (สวัสดีคุณสมชาย) · ชื่อที่ขึ้นต้นด้วยอักษรอื่น (QA, John, 01) เว้นวรรค (สวัสดีคุณ QA …)
 * ห้าม import React / alias "@/" (เทสต์รันด้วย node --test ตรง ๆ)
 */
export function greet(prefix: string, name: string | null | undefined): string {
  const n = (name ?? "").trim();
  if (!n) return prefix;
  return /^[฀-๿]/.test(n) ? `${prefix}${n}` : `${prefix} ${n}`;
}
