"use client";
import { useCallback, useState } from "react";
import { nextPageState, pageForKey, type PageState } from "./serverPage";

/**
 * หน้าปัจจุบันที่กลับเป็น 1 ทันทีเมื่อ key (ชุดตัวกรอง) เปลี่ยน — ดู serverPage.ts
 * review M-1 (15 ธ.ค.): จำ key ใหม่ทันที (ตั้ง state ระหว่าง render ตามแบบของ React) — สลับตัวกรอง A→B→A ต้องอยู่หน้า 1 ไม่กลับไปหน้าเดิม
 */
export function useServerPage(key: string): [number, (page: number) => void] {
  const [state, setState] = useState<PageState>({ key, page: 1 });
  const next = nextPageState(state, key);
  if (next !== state) setState(next);
  const setPage = useCallback((page: number) => setState({ key, page }), [key]);
  return [pageForKey(state, key), setPage];
}
