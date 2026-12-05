// ---------------------------------------------------------------------------
// QA 3/12/69 (เปิดคิวงานติดตั้ง): เซลล์ระบุ "เครื่องที่ต้องการ" เป็นรายการ — รุ่น + จำนวน + สภาพ + เครื่องกรอง/PM
//   แล้ว Admin/สโตร์จัดเครื่องจริงให้ภายหลัง · ไม่ทราบรุ่น = ระบุประเภท + จำนวน + ความต้องการ (รอยืนยันรุ่น)
//   ข้อมูลที่ส่ง backend ยังเป็น 1 รายการต่อ 1 เครื่องเหมือนเดิม — รายการเดียวกันผูกด้วย requestGroup
//   (ไม่เปลี่ยนการเปิดใบงาน/เลขชั่วคราว/การจัดเครื่องเดิม)
// ---------------------------------------------------------------------------
import type { QueueItemInput } from "./serviceQueueApi";

export const MAX_QUEUE_ITEMS = 50;

export interface RequirementGroup {
  key: string;
  /** ตำแหน่งใน items ของทุกเครื่องในรายการนี้ (เรียงตามลำดับ) */
  indexes: number[];
}

/** เครื่องที่เลือกจากคลังแล้ว (มี Machine Record) — ไม่ใช่รายการความต้องการ */
export const isStockItem = (it: QueueItemInput) => !!(it.equipmentId ?? "").trim();

export const groupKeyOf = (it: QueueItemInput, index: number) => ((it.requestGroup ?? "").trim() ? `g:${it.requestGroup!.trim()}` : `i:${index}`);

/** รวมรายการที่ยังไม่ได้เลือกเครื่องจากคลังตาม requestGroup (รายการเดิมที่ไม่มีกลุ่ม = รายการละ 1 เครื่อง) */
export function requirementGroups(items: QueueItemInput[]): RequirementGroup[] {
  const out: RequirementGroup[] = [];
  const byKey = new Map<string, RequirementGroup>();
  items.forEach((it, i) => {
    if (isStockItem(it)) return;
    const key = groupKeyOf(it, i);
    const g = byKey.get(key);
    if (g) g.indexes.push(i);
    else {
      const ng = { key, indexes: [i] };
      byKey.set(key, ng);
      out.push(ng);
    }
  });
  return out;
}

export function newRequestGroupId(): string {
  return `rg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** แก้ทุกเครื่องในรายการพร้อมกัน */
export function patchGroup(items: QueueItemInput[], key: string, patch: Partial<QueueItemInput>): QueueItemInput[] {
  return items.map((it, i) => (!isStockItem(it) && groupKeyOf(it, i) === key ? { ...it, ...patch } : it));
}

/** สำเนาเครื่องในรายการเดียวกัน (ไม่เอารหัสรายการเดิม/เครื่องจริง/SN/คู่หัว-ถัง) */
function cloneForQty(src: QueueItemInput, group: string): QueueItemInput {
  const { itemId: _i, equipmentId: _e, internalCode: _c, serial: _s, pairGroup: _p, ...rest } = src;
  return { ...rest, serial: "", requestGroup: group };
}

/**
 * เปลี่ยนจำนวนเครื่องของรายการ — เพิ่ม = สำเนาต่อท้ายรายการ · ลด = เอาเครื่องท้ายรายการออก (อย่างน้อย 1)
 * รวมทั้งคิวไม่เกิน MAX_QUEUE_ITEMS
 */
export function setGroupQty(items: QueueItemInput[], key: string, qty: number, newGroup: () => string = newRequestGroupId): QueueItemInput[] {
  const g = requirementGroups(items).find((x) => x.key === key);
  if (!g) return items;
  const want = Math.max(1, Math.floor(qty) || 1);
  const cur = g.indexes.length;
  if (want === cur) return items;
  if (want < cur) {
    const drop = new Set(g.indexes.slice(want));
    return items.filter((_, i) => !drop.has(i));
  }
  const room = MAX_QUEUE_ITEMS - items.length;
  const add = Math.min(want - cur, room);
  if (add <= 0) return items;
  const first = items[g.indexes[0]];
  const group = (first.requestGroup ?? "").trim() || newGroup();
  const next = items.map((it, i) => (g.indexes.includes(i) ? { ...it, requestGroup: group } : it));
  const at = g.indexes[g.indexes.length - 1] + 1;
  const extra = Array.from({ length: add }, () => cloneForQty(first, group));
  return [...next.slice(0, at), ...extra, ...next.slice(at)];
}

/** ลบทั้งรายการ */
export function removeGroup(items: QueueItemInput[], key: string): QueueItemInput[] {
  return items.filter((it, i) => isStockItem(it) || groupKeyOf(it, i) !== key);
}

/** รายการใหม่ (ว่าง) */
export function newRequirement(group: string = newRequestGroupId()): QueueItemInput {
  return { machineType: "", model: "", serial: "", note: "", condition: "", requestGroup: group };
}

/** ไม่ทราบรุ่น = มีประเภทแต่ไม่มีรุ่น */
export const isModelPending = (it: QueueItemInput) => !(it.model ?? "").trim() && !!(it.machineType ?? "").trim();

/**
 * ตรวจก่อนส่งคิว: ทุกรายการต้องเลือกรุ่น หรือ (ไม่ทราบรุ่น) เลือกประเภทเครื่อง
 * unknown = key ของรายการที่ติ๊ก "ยังไม่ทราบรุ่น"
 */
export function requirementIssues(items: QueueItemInput[], unknown: ReadonlySet<string>): string[] {
  const out: string[] = [];
  requirementGroups(items).forEach((g, n) => {
    const it = items[g.indexes[0]];
    if (unknown.has(g.key)) {
      if (!(it.machineType ?? "").trim()) out.push(`รายการที่ ${n + 1}: เลือกประเภทเครื่อง (ยังไม่ทราบรุ่น)`);
    } else if (!(it.model ?? "").trim()) {
      out.push(`รายการที่ ${n + 1}: เลือกรุ่นที่ต้องการ หรือติ๊ก “ยังไม่ทราบรุ่น”`);
    }
  });
  return out;
}

/** สรุป "รวม N รายการ • M เครื่อง" (นับเฉพาะรายการความต้องการ) */
export function requirementSummary(items: QueueItemInput[]): { lines: number; machines: number } {
  const g = requirementGroups(items);
  return { lines: g.length, machines: g.reduce((s, x) => s + x.indexes.length, 0) };
}
