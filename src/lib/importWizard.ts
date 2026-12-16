/**
 * 16 ธ.ค. 2569 — ตัวนำเข้า Excel แบบเดียวกันทุกหน้า (ต้นแบบ: หน้านำเข้าลูกค้า /customers/import)
 *   ขั้น 1 เลือกไฟล์ → 2 ตรวจสอบข้อมูล (ยังไม่บันทึก) → 3 ยืนยันนำเข้า → 4 ผลการนำเข้า
 * ไฟล์นี้เป็นตรรกะล้วน (ไม่มี React) — ทดสอบด้วย node --test ได้ตรง ๆ
 * ห้าม import React / alias "@/"
 */

export const IMPORT_STEP_LABELS = ["เลือกไฟล์", "ตรวจสอบข้อมูล", "ยืนยันนำเข้า", "ผลการนำเข้า"] as const;
export type ImportStep = 0 | 1 | 2 | 3;

/** ปัญหารายแถว — ตรงกับ ImportReport.errors ของ backend */
export interface ImportRowIssue {
  row: number;
  message: string;
  field?: string;
  key?: string;
}

/** ตัวอย่างรายการที่จะนำเข้า (ถ้า backend ส่งมา เช่น สัญญา) */
export interface ImportPreview {
  columns: Array<{ key: string; label: string }>;
  rows: Array<{ row: number; cells: Record<string, string> }>;
}

export interface ImportCheck {
  fileName: string;
  /** แถวข้อมูลที่อ่านได้ (ไม่นับหัวตาราง/แถวว่าง) */
  total: number;
  /** แถวที่นำเข้าได้ */
  ok: number;
  /** แถวที่มีปัญหา (ไม่ผ่าน/ซ้ำ) */
  problems: number;
  issues: ImportRowIssue[];
  warnings: string[];
  preview?: ImportPreview;
  /**
   * ALL_OR_NOTHING = ต้องไม่มีแถวที่มีปัญหาเลยจึงนำเข้าได้ (สัญญา)
   * SKIP_PROBLEMS  = บันทึกเฉพาะแถวที่ผ่าน แถวที่มีปัญหาถูกข้าม
   */
  mode: "ALL_OR_NOTHING" | "SKIP_PROBLEMS";
  /** ข้อมูลที่ต้องส่งต่อให้ขั้นยืนยัน (base64 ของไฟล์ · hash) */
  token: unknown;
}

export interface ImportOutcome {
  ok: boolean;
  /** ประโยคสรุปผล (แสดงเป็นรายการ) */
  lines: string[];
  /** แถวที่ไม่ถูกบันทึก */
  issues: ImportRowIssue[];
  /** ข้อความเพิ่มเติม เช่น "ไฟล์นี้นำเข้าไปแล้ว" */
  note?: string;
}

/** รูปแบบรายงานของ backend (เครื่อง · อะไหล่ · รุ่นเครื่อง · คู่ค้า · ข้อมูลพื้นฐาน) */
export interface ServerImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: ImportRowIssue[];
  warnings?: string[];
  columns?: { mapped: { header: string; field: string }[]; unmapped: string[] };
}

export function checkFromServerReport(r: ServerImportReport, fileName: string, token: unknown): ImportCheck {
  return {
    fileName,
    total: r.total,
    ok: r.created,
    problems: r.skipped,
    issues: r.errors ?? [],
    warnings: r.warnings ?? [],
    mode: "SKIP_PROBLEMS",
    token,
  };
}

export function outcomeFromServerReport(r: ServerImportReport, unit: string): ImportOutcome {
  const lines = [`บันทึก${unit}ใหม่ ${r.created.toLocaleString("th-TH")} รายการ จาก ${r.total.toLocaleString("th-TH")} แถว`];
  if (r.updated) lines.push(`แก้ไข${unit}เดิม ${r.updated.toLocaleString("th-TH")} รายการ`);
  if (r.skipped) lines.push(`ไม่ได้บันทึก ${r.skipped.toLocaleString("th-TH")} แถว (ไม่ผ่านหรือซ้ำ) — ดูรายการด้านล่าง`);
  return { ok: r.created > 0 || r.updated > 0, lines, issues: r.errors ?? [] };
}

/** ข้อความสถานะใต้ขั้นตอน (บอกผู้ใช้เสมอว่าบันทึกแล้วหรือยัง) */
export function saveStateText(step: ImportStep, outcome: ImportOutcome | null, busy: boolean): string {
  if (busy && step === 2) return "⏳ กำลังบันทึก… อย่าปิดหน้านี้";
  if (step === 3 && outcome) return outcome.ok ? "✔ บันทึกข้อมูลเรียบร้อยแล้ว" : "✖ ไม่มีข้อมูลถูกบันทึก — ดูเหตุผลด้านล่าง";
  if (step === 0) return "ยังไม่มีการบันทึกข้อมูล — เลือกไฟล์เพื่อเริ่มตรวจ";
  return "ข้อมูลยังไม่ถูกบันทึก — ระบบแค่ตรวจให้ดูก่อน";
}

/** ตรวจไฟล์ก่อนส่ง: นามสกุล / ขนาด — คืนข้อความผิด ("" = ใช้ได้) */
export function fileProblem(name: string, size: number, maxBytes: number): string {
  if (!/\.xlsx$/i.test(name)) {
    return /\.(xls|csv)$/i.test(name) ? "ไฟล์นี้เป็น .xls หรือ .csv — เปิดใน Excel แล้วบันทึกเป็น .xlsx ก่อน" : "เลือกได้เฉพาะไฟล์ Excel (.xlsx)";
  }
  if (size > maxBytes) return `ไฟล์ใหญ่เกิน ${Math.round(maxBytes / 1024 / 1024)} MB — กรุณาแบ่งเป็นหลายไฟล์`;
  if (size === 0) return "ไฟล์ว่าง — ตรวจไฟล์แล้วลองใหม่";
  return "";
}

/** ยืนยันได้หรือไม่ + เหตุผลถ้าไม่ได้ */
export function commitBlock(c: ImportCheck): string {
  if (c.ok <= 0) return "ไม่มีแถวที่นำเข้าได้ — แก้ไฟล์แล้วกด \"เลือกไฟล์ใหม่\"";
  if (c.mode === "ALL_OR_NOTHING" && c.problems > 0) return `ต้องแก้ให้ครบทุกแถวก่อน (มีปัญหา ${c.problems} แถว) — การนำเข้านี้บันทึกทั้งไฟล์พร้อมกัน`;
  return "";
}

/** ต้องติ๊กรับทราบก่อนยืนยันหรือไม่ (มีแถวที่จะถูกข้าม หรือมีคำเตือน) */
export function needsAck(c: ImportCheck): boolean {
  return (c.mode === "SKIP_PROBLEMS" && c.problems > 0) || c.warnings.length > 0;
}

export function ackText(c: ImportCheck): string {
  const parts: string[] = [];
  if (c.mode === "SKIP_PROBLEMS" && c.problems > 0) parts.push(`แถวที่มีปัญหา ${c.problems.toLocaleString("th-TH")} แถวจะไม่ถูกนำเข้า`);
  if (c.warnings.length) parts.push(`อ่านคำเตือน ${c.warnings.length} รายการแล้ว`);
  return `ฉันทราบว่า${parts.join(" และ")} และต้องการนำเข้าตามนี้`;
}

/** ประโยคสรุปในขั้นยืนยัน */
export function confirmSentences(c: ImportCheck, unit: string): string[] {
  const out = [`จะบันทึก${unit} ${c.ok.toLocaleString("th-TH")} รายการ จากไฟล์ ${c.fileName}`];
  if (c.problems > 0 && c.mode === "SKIP_PROBLEMS") out.push(`ไม่นำเข้า ${c.problems.toLocaleString("th-TH")} แถวที่มีปัญหาหรือซ้ำ`);
  return out;
}

/** ค้นหา/กรองรายการปัญหา (แถว · คอลัมน์ · ค่า · ข้อความ) */
export function filterIssues(issues: ImportRowIssue[], q: string): ImportRowIssue[] {
  const k = q.trim().toLowerCase();
  if (!k) return issues;
  return issues.filter((i) => [String(i.row), i.field ?? "", i.key ?? "", i.message].some((x) => x.toLowerCase().includes(k)));
}

export function pageOf<T>(items: T[], page: number, per: number): { items: T[]; pages: number; page: number } {
  const pages = Math.max(1, Math.ceil(items.length / per));
  const p = Math.min(Math.max(0, page), pages - 1);
  return { items: items.slice(p * per, p * per + per), pages, page: p };
}

/** ไฟล์ CSV รายการที่ต้องแก้ (มี BOM ให้ Excel อ่านภาษาไทยถูก) — ไม่ต้องใช้ library */
export function issuesCsv(issues: ImportRowIssue[]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    // กันสูตร Excel (CSV injection): ค่าที่ขึ้นต้นด้วย = + - @ ใส่ ' นำหน้า
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = [["แถว", "คอลัมน์", "ค่า", "ปัญหา"], ...issues.map((i) => [i.row, i.field ?? "", i.key ?? "", i.message])];
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}
