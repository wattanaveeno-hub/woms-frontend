// ---------------------------------------------------------------------------
// FB-15 (Customer Feedback 07/12/2569): การ์ดคิวช่าง — รุ่นเครื่อง (รองรับหลายเครื่อง)
//   1 รุ่น          → "IM-45CA" / "IM-45CA ×2"
//   2 รุ่น          → "IM-45CA ×2 · SRM-45A"
//   มากกว่า 2 รุ่น   → "IM-45CA ×2 · SRM-45A +2 รุ่น"
//   ยังไม่ระบุรุ่น   → นับเป็น "ยังไม่ระบุรุ่น" (ไม่ซ่อนเครื่องที่รอยืนยันรุ่น)
// ---------------------------------------------------------------------------
export interface ModelItem {
  model?: string;
}

export function queueModelsLabel(items: ModelItem[] | null | undefined, maxShown = 2): string {
  const counts = new Map<string, number>();
  for (const it of items ?? []) {
    const m = String(it?.model ?? "").trim() || "ยังไม่ระบุรุ่น";
    counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  if (!counts.size) return "";
  const list = [...counts.entries()];
  const shown = list.slice(0, maxShown).map(([m, n]) => (n > 1 ? `${m} ×${n}` : m));
  const rest = list.length - shown.length;
  return shown.join(" · ") + (rest > 0 ? ` +${rest} รุ่น` : "");
}

/** จำนวนเครื่องทั้งหมดในคิว (ใช้แสดง "3 เครื่อง") */
export function queueMachineCount(items: ModelItem[] | null | undefined): number {
  return (items ?? []).length;
}
