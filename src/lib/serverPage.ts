/**
 * review L-6 (หลัง Final Blocker): หน้าปัจจุบันของตารางแบ่งหน้าที่เซิร์ฟเวอร์ ผูกกับ "ชุดตัวกรอง"
 * เดิม: เปลี่ยนตัวกรองแล้วโหลดหน้าเดิมก่อน 1 ครั้ง จากนั้น effect ตั้งหน้า 1 แล้วโหลดซ้ำ (ยิง API 2 ครั้ง)
 * ใหม่: ถ้าชุดตัวกรองเปลี่ยน หน้าที่ใช้ = 1 ตั้งแต่ render นั้นเลย → โหลดครั้งเดียว
 */
export type PageState = { key: string; page: number };

export function pageForKey(state: PageState, key: string): number {
  return state.key === key ? state.page : 1;
}

/** state ถัดไปเมื่อ render ด้วย key นี้ (key เปลี่ยน = จำ key ใหม่ + หน้า 1) */
export function nextPageState(state: PageState, key: string): PageState {
  return state.key === key ? state : { key, page: 1 };
}
