// ---------------------------------------------------------------------------
// 16 ธ.ค. 2569 — ตัวเชื่อม ImportWizard กับ API นำเข้าที่ตอบรูปแบบ ImportReport
//   (เครื่อง · อะไหล่ · รุ่นเครื่อง · คู่ค้า · ข้อมูลพื้นฐาน)
// ตรวจ = POST { fileBase64, fileName, dryRun: true } · ยืนยัน = ส่งไฟล์เดิมซ้ำด้วย dryRun: false
// ทุกแถวไม่ผ่าน → API ตอบ 422 พร้อมรายงาน (FB-11) — แปลงเป็นผลตรวจ ไม่ใช่ error เฉย ๆ
// ---------------------------------------------------------------------------
import { ApiError, downloadFile, request } from "@/lib/api";
import { checkFromServerReport, outcomeFromServerReport, type ImportCheck, type ImportOutcome, type ServerImportReport } from "@/lib/importWizard";
import type { ImportHistoryItem } from "./ImportWizard";

interface Token {
  fileBase64: string;
  fileName: string;
}

interface LogItem {
  id: string;
  at: string;
  byName: string;
  fileName: string;
  total: number;
  created: number;
  skipped: number;
  errors: Array<{ row: number; message: string; field?: string; key?: string }>;
}

function reportOf(err: unknown): ServerImportReport | null {
  if (!(err instanceof ApiError)) return null;
  const b = err.body as Partial<ServerImportReport> | undefined;
  return b && Array.isArray(b.errors) && typeof b.total === "number" ? ({ dryRun: true, created: 0, updated: 0, skipped: b.total, warnings: [], ...b } as ServerImportReport) : null;
}

export function serverImport(opts: {
  /** หน่วยข้อมูล เช่น "เครื่อง" */
  unit: string;
  /** POST endpoint เช่น /api/equipment/import */
  path: string;
  /** ช่องเพิ่มเติมที่ส่งไปทุกครั้ง เช่น { type: "SUPPLIER" } */
  extraBody?: Record<string, unknown>;
  templatePath: string;
  templateName: string;
  /** GET ประวัติการนำเข้า (ไม่ส่ง = ไม่แสดง) */
  logsPath?: string;
}): {
  check: (file: File, fileBase64: string) => Promise<ImportCheck>;
  commit: (c: ImportCheck) => Promise<ImportOutcome>;
  downloadTemplate: () => Promise<void>;
  history?: () => Promise<ImportHistoryItem[]>;
} {
  const run = (t: Token, dryRun: boolean) =>
    request<ServerImportReport>(opts.path, { method: "POST", body: JSON.stringify({ ...(opts.extraBody ?? {}), fileBase64: t.fileBase64, fileName: t.fileName, dryRun }) });
  return {
    async check(file, fileBase64) {
      const token: Token = { fileBase64, fileName: file.name };
      try {
        return checkFromServerReport(await run(token, true), file.name, token);
      } catch (e) {
        const rep = reportOf(e);
        if (rep) return checkFromServerReport({ ...rep, created: 0, skipped: rep.total }, file.name, token);
        throw e;
      }
    },
    async commit(c) {
      try {
        return outcomeFromServerReport(await run(c.token as Token, false), opts.unit);
      } catch (e) {
        const rep = reportOf(e);
        if (rep) return outcomeFromServerReport({ ...rep, dryRun: false, created: 0 }, opts.unit);
        throw e;
      }
    },
    downloadTemplate: () => downloadFile(opts.templatePath, opts.templateName),
    history: opts.logsPath
      ? async () =>
          ((await request<{ items: LogItem[] }>(opts.logsPath!)).items ?? []).map((h) => ({
            id: h.id,
            at: h.at,
            byName: h.byName,
            fileName: h.fileName,
            summary: `ทั้งหมด ${h.total} แถว · บันทึก ${h.created} · ไม่ผ่าน/ซ้ำ ${h.skipped}`,
            ok: h.created > 0,
            issues: h.errors,
          }))
      : undefined,
  };
}
