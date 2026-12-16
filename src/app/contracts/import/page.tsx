"use client";

// ---------------------------------------------------------------------------
// 16 ธ.ค. 2569: นำเข้าสัญญาจาก Excel — ขั้นตอนเดียวกับหน้านำเข้าลูกค้า (เดิมเป็นหน้าต่าง popup ในหน้าสัญญา)
// กติกาเดิมของ BR-05 คงไว้:
//   - เซิร์ฟเวอร์ตรวจทั้งไฟล์ (dry-run) · มีแถวผิดแม้แถวเดียว = ยืนยันไม่ได้ (ทั้งไฟล์หรือไม่เลย)
//   - ยืนยันด้วย fileHash ของไฟล์ที่ตรวจ · ส่งซ้ำ/เน็ตหลุดแล้วกดใหม่ = ได้ผลเดิม ไม่สร้างซ้ำ
// ---------------------------------------------------------------------------
import ImportWizard, { type ImportHistoryItem } from "@/components/import/ImportWizard";
import { downloadFile, request } from "@/lib/api";
import { fmtDate } from "@/lib/date";
import { contractImportStatusLabel } from "@/lib/contractRules";
import type { ImportCheck, ImportOutcome, ImportRowIssue } from "@/lib/importWizard";

interface PreviewRow {
  row: number;
  contractNo: string;
  type: string;
  status: "DRAFT" | "ACTIVE";
  customerName: string;
  serial: string;
  startDate: string;
}
interface Report {
  fileHash: string;
  total: number;
  valid: number;
  errors: ImportRowIssue[];
  preview: PreviewRow[];
}
interface Result {
  batchId: string;
  status: string;
  total: number;
  created: Array<{ row: number; id: string; contractNo: string }>;
  activated: number;
  activationErrors: ImportRowIssue[];
  replayed: boolean;
}
interface History extends Result {
  fileName: string;
  actorName: string;
  startedAt: string;
  failure: string;
}
interface Token {
  fileBase64: string;
  fileName: string;
  fileHash: string;
}

const TYPE_LABEL: Record<string, string> = { RENTAL: "เช่า", HIRE_PURCHASE: "เช่าซื้อ", SALE: "ขาย" };

async function check(file: File, fileBase64: string): Promise<ImportCheck> {
  const r = await request<Report>("/api/contracts/import", { method: "POST", body: JSON.stringify({ fileBase64, fileName: file.name, dryRun: true }) });
  return {
    fileName: file.name,
    total: r.total,
    ok: r.valid,
    problems: r.total - r.valid,
    issues: r.errors,
    warnings: [],
    mode: "ALL_OR_NOTHING",
    token: { fileBase64, fileName: file.name, fileHash: r.fileHash } satisfies Token,
    preview: {
      columns: [
        { key: "contractNo", label: "เลขที่" },
        { key: "type", label: "ประเภท" },
        { key: "customerName", label: "ลูกค้า" },
        { key: "serial", label: "เครื่อง" },
        { key: "startDate", label: "วันเริ่ม" },
        { key: "status", label: "สถานะ" },
      ],
      rows: r.preview.map((p) => ({
        row: p.row,
        cells: {
          contractNo: p.contractNo,
          type: TYPE_LABEL[p.type] ?? p.type,
          customerName: p.customerName,
          serial: p.serial,
          startDate: fmtDate(p.startDate),
          status: p.status === "ACTIVE" ? "ใช้งาน" : "ร่าง",
        },
      })),
    },
  };
}

async function commit(c: ImportCheck): Promise<ImportOutcome> {
  const t = c.token as Token;
  const r = await request<Result>("/api/contracts/import", {
    method: "POST",
    body: JSON.stringify({ fileBase64: t.fileBase64, fileName: t.fileName, confirmHash: t.fileHash }),
  });
  const lines = [`สร้างสัญญา ${r.created.length.toLocaleString("th-TH")} ฉบับ · เปิดใช้งาน ${r.activated.toLocaleString("th-TH")} ฉบับ`];
  if (r.created.length) lines.push(`เลขที่สัญญา: ${r.created.map((x) => x.contractNo).join(", ")}`);
  if (r.activationErrors.length) lines.push(`เปิดใช้งานไม่สำเร็จ ${r.activationErrors.length} ฉบับ (ยังเป็นร่าง) — ดูรายการด้านล่าง`);
  return {
    ok: r.created.length > 0,
    lines,
    issues: r.activationErrors,
    note: r.replayed ? "ไฟล์นี้นำเข้าไปแล้ว — ระบบแสดงผลเดิม ไม่สร้างสัญญาซ้ำ" : undefined,
  };
}

async function history(): Promise<ImportHistoryItem[]> {
  const r = await request<{ items: History[] }>("/api/contracts/imports");
  return (r.items ?? []).map((h) => ({
    id: h.batchId,
    at: h.startedAt,
    byName: h.actorName,
    fileName: h.fileName,
    summary: `${contractImportStatusLabel(h.status)} · สร้าง ${h.created.length}/${h.total}${h.failure ? ` · ${h.failure}` : ""}`,
    ok: h.created.length > 0,
    issues: h.activationErrors,
  }));
}

const downloadTemplate = () => downloadFile("/api/contracts/import/template.xlsx", "woms-contract-import-template.xlsx");

export default function ContractsImportPage() {
  return (
    <ImportWizard
      testId="contracts-import"
      title="นำเข้าสัญญา"
      subtitle="นำเข้าสัญญาเช่า เช่าซื้อ และขาย จากไฟล์ Excel ระบบจะให้ตรวจทุกรายการก่อนบันทึก"
      perm="contracts:create"
      back={{ href: "/contracts", label: "สัญญา" }}
      unit="สัญญา"
      instructions={
        <>ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่อสัญญาหนึ่งฉบับ · ทุกแถวต้องผ่านการตรวจจึงจะนำเข้าได้ (บันทึกทั้งไฟล์พร้อมกัน) · นำเข้าไฟล์เดิมซ้ำจะไม่สร้างสัญญาซ้ำ · สูงสุด 500 แถวต่อไฟล์</>
      }
      downloadTemplate={downloadTemplate}
      check={check}
      commit={commit}
      history={history}
    />
  );
}
