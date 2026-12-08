"use client";
import { useEffect, useState } from "react";

/** FB-14: ค่าที่เปลี่ยนหลังผู้ใช้หยุดพิมพ์ ms มิลลิวินาที — ช่องค้นหาค้นให้เองโดยไม่ต้องกด Enter */
export function useDebounced<T>(value: T, ms = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
