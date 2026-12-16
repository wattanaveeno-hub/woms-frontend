"use client";

// ---------------------------------------------------------------------------
// FB-09 · นำเข้าลูกค้าและเครื่องเดิม (Unified Import) — 5 ขั้นตอน
// ---------------------------------------------------------------------------
// ออกแบบสำหรับผู้ใช้สูงอายุ/ไม่ถนัดคอมพิวเตอร์: รู้เสมอว่าอยู่ขั้นไหน ต้องทำอะไรต่อ และข้อมูลบันทึกแล้วหรือยัง
//   * ตัวอักษรเนื้อหา ~17px · ปุ่มหลักสูง 48px · ข้อความไทยล้วน ไม่มี error เทคนิค
//   * ชุดนำเข้าอยู่ใน URL (?batch=) — รีเฟรช/กดย้อนกลับ/ปิดหน้าแล้วกลับมาได้ ไม่สูญเสียสิ่งที่แก้
//   * ปุ่มยืนยันกดได้ครั้งเดียว · idempotencyKey ต่อชุด+รุ่นผลตรวจ (กดซ้ำ/เน็ตหลุดแล้วส่งซ้ำไม่บันทึกซ้ำ)
//   * สิทธิ์จริงตรวจที่ backend (customers:import_equipment) — หน้านี้เป็นเพียงการแสดงผล
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Stack from "@mui/material/Stack";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import DownloadIcon from "@mui/icons-material/Download";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { request, ApiError, downloadFile, fileToBase64 } from "@/lib/api";
import { WomsPageHeader, WomsPermissionGate } from "@/components/woms";
import {
  ACTION_TH,
  BATCH_STEP_LABELS,
  FIELD_LABELS,
  issueFixKind,
  newIdempotencyKey,
  stepOfBatch,
  summarySentences,
  type UiBatch,
  type UiIssue,
  type UiDecisions,
} from "@/lib/unifiedImport";

const uiGet = <T,>(path: string) => request<T>(path);
const uiSend = <T,>(method: "POST" | "PUT", path: string, body: unknown) => request<T>(path, { method, body: JSON.stringify(body) });

const BIG = { minHeight: 48, fontSize: "1.0625rem", px: 3 } as const;
const PAGE_SX = { fontSize: "1.0625rem", "& .MuiTypography-body1": { fontSize: "1.0625rem" }, "& .MuiTypography-body2": { fontSize: "1rem" } } as const;
const PERM = "customers:import_equipment";
/** DEF-UI-03: ชิปคำเตือนสีเหลืองของ theme มี contrast ต่ำกว่า WCAG AA — ใช้พื้นอ่อน + ตัวอักษรเข้ม (≥ 4.5:1) */
const WARN_CHIP = { bgcolor: "#FFF4E5", color: "#663C00", border: "1px solid #B76E00" } as const;

export default function UnifiedImportPage() {
  return (
    <WomsPermissionGate perm={PERM} backHref="/customers">
      <Suspense fallback={<CircularProgress />}>
        <ImportFlow />
      </Suspense>
    </WomsPermissionGate>
  );
}

function errText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return "เชื่อมต่อระบบไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองใหม่ (ข้อมูลที่แก้ไว้ยังอยู่)";
    if (e.status === 401) return "หมดเวลาเข้าสู่ระบบ — กรุณาเข้าสู่ระบบใหม่ แล้วกลับมาที่หน้านี้ ข้อมูลที่ตรวจไว้ยังอยู่";
    if (e.status >= 500) return "ระบบขัดข้องชั่วคราว — ลองอีกครั้งในอีกสักครู่ ถ้ายังไม่ได้ให้แจ้งผู้ดูแลระบบ";
    return e.message;
  }
  return "เกิดปัญหาที่ไม่คาดคิด — ลองอีกครั้ง";
}

function ImportFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const batchId = params.get("batch") ?? "";
  const [batch, setBatch] = useState<UiBatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"check" | "fix" | "confirm">("check");

  const load = useCallback(async () => {
    if (!batchId) {
      setBatch(null);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setBatch(await uiGet<UiBatch>(`/api/unified-import/batches/${batchId}`));
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [batchId]);
  useEffect(() => {
    void load();
  }, [load]);

  const step = stepOfBatch(batch, view);
  const goto = (id: string) => router.push(`/customers/import?batch=${id}`);

  return (
    <Box sx={PAGE_SX} data-testid="unified-import">
      <WomsPageHeader
        title="นำเข้าลูกค้าและเครื่องเดิม"
        subtitle="นำเข้าลูกค้า สาขา และเครื่องจากไฟล์ Excel เดียว ระบบจะให้ตรวจทุกรายการก่อนบันทึก"
        actions={
          <Button component={Link} href="/customers" variant="outlined" startIcon={<ArrowBackIcon />} sx={BIG}>
            กลับหน้าลูกค้า
          </Button>
        }
      />
      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Typography sx={{ display: { xs: "block", sm: "none" }, textAlign: "center", fontWeight: 700, mb: 1 }}>
            ขั้นที่ {step + 1} จาก {BATCH_STEP_LABELS.length}: {BATCH_STEP_LABELS[step]}
          </Typography>
          {/* Full QA รอบ 2 (QA-006 · axe aria-prohibited-attr): aria-label ใช้บน div ทั่วไปไม่ได้ → role="group" */}
          <Stepper activeStep={step} alternativeLabel role="group" aria-label="ขั้นตอนการนำเข้า">
            {BATCH_STEP_LABELS.map((l, i) => (
              <Step key={l} completed={i < step}>
                <StepLabel>
                  {/* DEF-UI-06: จอเล็กแสดงเฉพาะเลขขั้น (ชื่อขั้นปัจจุบันอยู่ด้านบน) — ไม่ให้ข้อความตัดคำทีละคำ */}
                  <Typography sx={{ fontSize: "1rem", fontWeight: i === step ? 700 : 400, display: { xs: "none", sm: "block" } }}>{`${i + 1}. ${l}`}</Typography>
                </StepLabel>
              </Step>
            ))}
          </Stepper>
          <Typography role="status" sx={{ mt: 2, textAlign: "center", fontWeight: 600 }}>
            {saveStateText(batch)}
          </Typography>
        </CardContent>
      </Card>
      {error && (
        <Alert severity="error" sx={{ mb: 2, fontSize: "1rem" }} action={<Button onClick={() => void load()}>ลองอีกครั้ง</Button>}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert severity="info" sx={{ mb: 2, fontSize: "1rem" }} onClose={() => setNotice("")}>
          {notice}
        </Alert>
      )}
      {loading && !batch && <LoadingBox text="กำลังโหลดข้อมูลที่ตรวจไว้…" />}
      {!batchId && <UploadStep onCreated={(b) => { setBatch(b); setView("check"); goto(b.id); }} />}
      {batch && (batch.status === "COMPLETED" ? (
        <ResultStep batch={batch} onChange={setBatch} />
      ) : batch.status === "CANCELLED" ? (
        <Alert severity="info" action={<Button onClick={() => router.push("/customers/import")}>เริ่มชุดใหม่</Button>}>ชุดนี้ถูกยกเลิกแล้ว ไม่มีข้อมูลถูกบันทึก</Alert>
      ) : batch.status === "COMMITTING" ? (
        <Card variant="outlined"><CardContent><LoadingBox text="ระบบกำลังบันทึกชุดนี้อยู่ — ไม่ต้องกดซ้ำ รอสักครู่แล้วกด &quot;ดูสถานะล่าสุด&quot;" /><Button sx={BIG} variant="outlined" onClick={() => void load()}>ดูสถานะล่าสุด</Button></CardContent></Card>
      ) : view === "check" ? (
        <CheckStep batch={batch} onFix={() => setView("fix")} onConfirm={() => setView("confirm")} onRestart={() => router.push("/customers/import")} onChange={setBatch} />
      ) : view === "fix" ? (
        <FixStep batch={batch} onChange={setBatch} onBack={() => setView("check")} onConfirm={() => setView("confirm")} />
      ) : (
        <ConfirmStep
          batch={batch}
          onBack={() => setView(batch.plan?.summary.blocking ? "fix" : "check")}
          onDone={(b) => setBatch(b)}
          onStale={(b, msg) => { setBatch(b); setNotice(msg); setView("check"); }}
        />
      ))}
    </Box>
  );
}

function saveStateText(b: UiBatch | null): string {
  if (!b) return "ยังไม่มีการบันทึกข้อมูล — เลือกไฟล์เพื่อเริ่มตรวจ";
  if (b.status === "COMPLETED") return "✔ บันทึกข้อมูลเรียบร้อยแล้ว";
  if (b.status === "COMMITTING") return "⏳ กำลังบันทึก… อย่าปิดหน้านี้";
  if (b.status === "FAILED") return "✖ ครั้งก่อนบันทึกไม่สำเร็จ — ระบบย้อนข้อมูลกลับแล้ว ยังไม่มีข้อมูลถูกบันทึก";
  if (b.status === "CANCELLED") return "ยกเลิกแล้ว — ไม่มีข้อมูลถูกบันทึก";
  return "ข้อมูลยังไม่ถูกบันทึก — ระบบแค่ตรวจให้ดูก่อน";
}

function LoadingBox({ text }: { text: string }) {
  return (
    <Stack direction="row" spacing={2} alignItems="center" sx={{ py: 3 }} role="status" aria-live="polite">
      <CircularProgress size={28} />
      <Typography>{text}</Typography>
    </Stack>
  );
}

// ===========================================================================
// ขั้นที่ 1 — เลือกไฟล์
// ===========================================================================
function UploadStep({ onCreated }: { onCreated: (b: UiBatch) => void }) {
  const [source, setSource] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<UiBatch[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    uiGet<{ used: string[]; suggested: string[] }>("/api/unified-import/sources").then((r) => {
      setSources(r.suggested);
      setSource((s) => s || r.suggested[0] || "LEGACY_ENTECH");
    }, () => setSource((s) => s || "LEGACY_ENTECH"));
    uiGet<{ items: UiBatch[] }>("/api/unified-import/batches?limit=10").then((r) => setHistory(r.items), () => undefined);
  }, []);
  const pick = (f: File | null) => {
    setError("");
    if (!f) return setFile(null);
    if (!/\.xlsx$/i.test(f.name)) {
      setFile(null);
      return setError(/\.(xls|csv)$/i.test(f.name) ? "ไฟล์นี้เป็น .xls หรือ .csv — เปิดใน Excel แล้วบันทึกเป็น .xlsx ก่อน" : "เลือกได้เฉพาะไฟล์ Excel (.xlsx)");
    }
    if (f.size > 8 * 1024 * 1024) {
      setFile(null);
      return setError("ไฟล์ใหญ่เกิน 8 MB — กรุณาแบ่งเป็นหลายไฟล์");
    }
    setFile(f);
  };
  const submit = async () => {
    // DEF-UI-04: ห้ามส่งก่อนรายการชุดข้อมูลเดิมโหลดเสร็จ (เดิมส่ง migrationSource ว่าง → ผู้ใช้เห็น error)
    if (!file || busy || !source) return;
    setBusy(true);
    setError("");
    try {
      const fileBase64 = await fileToBase64(file);
      const b = await uiSend<UiBatch>("POST", "/api/unified-import/batches", { fileBase64, fileName: file.name, migrationSource: source });
      onCreated(b);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 1: เลือกไฟล์</Typography>
          <Typography sx={{ mb: 2 }}>
            ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่อเครื่องหนึ่งเครื่อง ลูกค้า/สาขาเดียวกันใช้รหัสหรือกลุ่มเดียวกันทุกแถว สูงสุด 1,000 แถวต่อไฟล์ (ไฟล์ใหญ่กว่านี้ให้แบ่งเป็นหลายไฟล์)
          </Typography>
          <Button variant="outlined" startIcon={<DownloadIcon />} sx={{ ...BIG, mb: 3 }} onClick={() => void downloadFile("/api/unified-import/template.xlsx", "WOMS_Unified_Import_Template_v1.xlsx")}>
            ดาวน์โหลดเทมเพลต
          </Button>
          <Stack spacing={2.5} sx={{ maxWidth: 560 }}>
            <TextField
              select
              label="ชุดข้อมูลเดิม (เลือกชุดเดิมทุกครั้งที่นำเข้าซ้ำ)"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              helperText="ระบบใช้ชื่อชุดนี้จำว่ารายการไหนเคยนำเข้าแล้ว — ถ้านำเข้าไฟล์จากระบบเดิมชุดเดียวกัน ให้เลือกชื่อเดิม"
              inputProps={{ "aria-label": "ชุดข้อมูลเดิม" }}
              FormHelperTextProps={{ sx: { fontSize: "0.9375rem", lineHeight: 1.5 } }}
            >
              {!source && <MenuItem value="" disabled>กำลังโหลดรายการ…</MenuItem>}
              {[...new Set([...sources, "LEGACY_ENTECH"])].map((s) => (
                <MenuItem key={s} value={s} sx={{ fontSize: "1.0625rem", minHeight: 48 }}>{s}</MenuItem>
              ))}
            </TextField>
            <input ref={inputRef} type="file" accept=".xlsx" hidden onChange={(e) => pick(e.target.files?.[0] ?? null)} aria-label="เลือกไฟล์ Excel" />
            <Button variant={file ? "outlined" : "contained"} startIcon={<UploadFileIcon />} sx={BIG} onClick={() => inputRef.current?.click()}>
              {file ? `ไฟล์ที่เลือก: ${file.name} (กดเพื่อเปลี่ยน)` : "เลือกไฟล์ Excel (.xlsx)"}
            </Button>
            {error && <Alert severity="error" sx={{ fontSize: "1rem" }}>{error}</Alert>}
            <Button variant="contained" size="large" disabled={!file || busy || !source} onClick={() => void submit()} sx={BIG} endIcon={busy ? undefined : <ArrowForwardIcon />}>
              {busy ? "กำลังตรวจข้อมูล… (ยังไม่บันทึก)" : "ตรวจข้อมูลในไฟล์"}
            </Button>
            {busy && <LoadingBox text="ระบบกำลังอ่านไฟล์และจับคู่กับข้อมูลเดิม ไฟล์ใหญ่อาจใช้เวลาสักครู่" />}
          </Stack>
        </CardContent>
      </Card>
      {history.length > 0 && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h3" component="h2" sx={{ mb: 1 }}>ชุดที่นำเข้าก่อนหน้า</Typography>
            <Stack spacing={1}>
              {history.map((h) => (
                <Stack key={h.id} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ borderBottom: "1px solid", borderColor: "divider", pb: 1 }}>
                  <Typography sx={{ flex: 1 }}>{h.fileName || "(ไม่มีชื่อไฟล์)"} · {h.migrationSource} · {new Date(h.createdAt).toLocaleString("th-TH")} · โดย {h.createdByName}</Typography>
                  <Chip label={h.statusLabel} color={h.status === "COMPLETED" ? "success" : h.status === "FAILED" ? "error" : "default"} />
                  <Button component={Link} href={`/customers/import?batch=${h.id}`} sx={{ minHeight: 44 }}>เปิดดู</Button>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}

// ===========================================================================
// ขั้นที่ 2 — ตรวจสอบข้อมูล (สรุป)
// ===========================================================================
function CountCard({ title, c }: { title: string; c: { total: number; create: number; fill: number; change: number; unchanged: number; review: number } }) {
  return (
    <Card variant="outlined" sx={{ flex: 1, minWidth: 220 }}>
      <CardContent>
        <Typography sx={{ fontWeight: 700, fontSize: "1.125rem" }}>{title} {c.total.toLocaleString("th-TH")}</Typography>
        <Box component="ul" sx={{ pl: 2.5, my: 1, "& li": { py: 0.25 } }}>
          <li>สร้างใหม่ {c.create}</li>
          <li>เติมข้อมูล {c.fill}</li>
          <li>เปลี่ยนข้อมูล {c.change}</li>
          <li>ไม่เปลี่ยน {c.unchanged}</li>
          <li>
            <Box component="span" sx={{ color: c.review ? "error.main" : undefined, fontWeight: c.review ? 700 : 400 }}>ต้องตรวจสอบ {c.review}</Box>
          </li>
        </Box>
      </CardContent>
    </Card>
  );
}

function CheckStep({ batch, onFix, onConfirm, onRestart, onChange }: { batch: UiBatch; onFix: () => void; onConfirm: () => void; onRestart: () => void; onChange: (b: UiBatch) => void }) {
  const p = batch.plan;
  const [busy, setBusy] = useState(false);
  if (!p) return null;
  const s = p.summary;
  const cancel = async () => {
    if (!window.confirm("ยกเลิกชุดนี้? ข้อมูลยังไม่ถูกบันทึก และต้องอัปโหลดไฟล์ใหม่ถ้าจะนำเข้า")) return;
    setBusy(true);
    try {
      onChange(await uiSend<UiBatch>("POST", `/api/unified-import/batches/${batch.id}/cancel`, {}));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 2: ตรวจสอบข้อมูล</Typography>
          <Typography>
            ไฟล์ <b>{batch.fileName || "-"}</b> · ชุดข้อมูลเดิม <b>{batch.migrationSource}</b> · อ่านได้ <b>{s.rowsRead.toLocaleString("th-TH")}</b> แถว
            {batch.blankRowsSkipped ? ` (ข้ามแถวว่าง ${batch.blankRowsSkipped} แถว)` : ""}
            {s.rowsExcluded ? ` · ตัดออก ${s.rowsExcluded} แถว` : ""}
          </Typography>
          {batch.unknownHeaders.length > 0 && (
            <Alert severity="warning" sx={{ mt: 1 }}>คอลัมน์ที่ระบบไม่รู้จัก ข้อมูลในคอลัมน์นี้จะไม่ถูกนำเข้า: {batch.unknownHeaders.join(", ")}</Alert>
          )}
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mt: 2 }}>
            <CountCard title="ลูกค้า" c={s.customers} />
            <CountCard title="สาขา" c={s.branches} />
            <CountCard title="เครื่อง" c={s.equipment} />
          </Stack>
          <Box sx={{ mt: 2 }}>
            {s.blocking > 0 ? (
              <Alert severity="error" icon={<ErrorIcon />} sx={{ fontSize: "1.0625rem" }}>
                มี <b>{s.blocking}</b> รายการที่ต้องแก้ก่อนนำเข้า — กด &quot;แก้ไขรายการที่มีปัญหา&quot; ระบบจะบอกว่าแถวไหน และต้องแก้อย่างไร
              </Alert>
            ) : (
              <Alert severity="success" icon={<CheckCircleIcon />} sx={{ fontSize: "1.0625rem" }}>ไม่มีรายการที่ขวางการนำเข้า{s.warnings ? ` · มีคำเตือน ${s.warnings} รายการให้อ่านก่อนยืนยัน` : ""}</Alert>
            )}
            {s.pmWaiting > 0 && <Alert severity="info" sx={{ mt: 1 }}>เครื่อง {s.pmWaiting} เครื่องยังไม่มีฐานวันที่ PM — ระบบจะบันทึกเครื่องและแสดง &quot;รอกำหนดรอบ PM&quot; ไม่เดาวัน</Alert>}
            {s.moves > 0 && <Alert severity="warning" sx={{ mt: 1 }}>มีเครื่อง {s.moves} เครื่องที่จะย้ายหรือผูกกับลูกค้า/สาขาใหม่ — ดูรายละเอียดในหน้าแก้ไข</Alert>}
          </Box>
        </CardContent>
      </Card>
      <PreviewTable batch={batch} />
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <Button variant="outlined" color="error" sx={BIG} onClick={() => void cancel()} disabled={busy}>ยกเลิกชุดนี้</Button>
          <Button variant="outlined" sx={BIG} onClick={onRestart}>เลือกไฟล์ใหม่</Button>
        </Stack>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <Button variant={s.blocking ? "contained" : "outlined"} sx={BIG} onClick={onFix}>
            {s.blocking ? `แก้ไขรายการที่มีปัญหา (${s.blocking})` : "ดูคำเตือน / แก้ไขเพิ่มเติม"}
          </Button>
          <Button variant="contained" sx={BIG} disabled={!p.canCommit} onClick={onConfirm} endIcon={<ArrowForwardIcon />}>
            ไปยืนยันนำเข้า
          </Button>
        </Stack>
      </Stack>
    </Stack>
  );
}

/** ตารางรายแถว — ค้นหาชื่อ/รหัสลูกค้า/SN · กรองสาขา · ดูเฉพาะที่มีปัญหา (แบ่งหน้า ไม่ให้แน่นเกิน) */
function PreviewTable({ batch }: { batch: UiBatch }) {
  const p = batch.plan!;
  const [q, setQ] = useState("");
  const [onlyProblem, setOnlyProblem] = useState(false);
  const [branch, setBranch] = useState("");
  const [page, setPage] = useState(0);
  const PER = 25;
  const custByRef = useMemo(() => new Map(p.customers.map((c) => [c.ref, c])), [p]);
  const brByRef = useMemo(() => new Map(p.branches.map((c) => [c.ref, c])), [p]);
  const eqByRef = useMemo(() => new Map(p.equipment.map((c) => [c.ref, c])), [p]);
  const rows = useMemo(() => {
    const k = q.trim().toLowerCase();
    return p.rows.filter((r) => {
      if (onlyProblem && !r.blocking && !r.warnings) return false;
      if (branch && r.branchRef !== branch) return false;
      if (!k) return true;
      const v = r.values;
      return [v.customerName, v.customerCode, v.customerImportKey, v.equipmentSerial, v.equipmentImportKey, v.branchName].some((x) => String(x ?? "").toLowerCase().includes(k));
    });
  }, [p, q, onlyProblem, branch]);
  useEffect(() => setPage(0), [q, onlyProblem, branch]);
  const shown = rows.slice(page * PER, page * PER + PER);
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h3" component="h2" sx={{ mb: 1.5 }}>รายการในไฟล์</Typography>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mb: 2 }}>
          <TextField label="ค้นหาชื่อลูกค้า รหัสลูกค้า หรือ SN" value={q} onChange={(e) => setQ(e.target.value)} sx={{ flex: 2 }} inputProps={{ style: { fontSize: "1.0625rem" } }} />
          <TextField select label="สาขา" value={branch} onChange={(e) => setBranch(e.target.value)} sx={{ flex: 1, minWidth: 200 }}>
            <MenuItem value="" sx={{ minHeight: 44 }}>ทุกสาขา</MenuItem>
            {p.branches.map((b) => (
              <MenuItem key={b.ref} value={b.ref} sx={{ minHeight: 44 }}>{b.name || b.ref}</MenuItem>
            ))}
          </TextField>
          <FormControlLabel control={<Checkbox checked={onlyProblem} onChange={(e) => setOnlyProblem(e.target.checked)} sx={{ "& .MuiSvgIcon-root": { fontSize: 28 } }} />} label="ดูเฉพาะรายการที่มีปัญหา" />
        </Stack>
        <Box sx={{ overflowX: "auto" }} tabIndex={0} aria-label="ตารางรายการในไฟล์ เลื่อนซ้ายขวาได้">
          <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", minWidth: 760, "& th, & td": { textAlign: "left", p: 1, borderBottom: "1px solid", borderColor: "divider", verticalAlign: "top" }, "& th": { fontWeight: 700, bgcolor: "action.hover" } }}>
            <thead>
              <tr>
                <th scope="col">แถว</th>
                <th scope="col">ลูกค้า</th>
                <th scope="col">สาขา</th>
                <th scope="col">เครื่อง</th>
                <th scope="col">สิ่งที่จะเกิด</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const c = custByRef.get(r.customerRef);
                const b = brByRef.get(r.branchRef);
                const e = eqByRef.get(r.equipmentRef);
                return (
                  <tr key={r.rowNo} style={r.excluded ? { opacity: 0.5 } : undefined}>
                    <td>{r.rowNo}{r.excluded ? " (ตัดออก)" : ""}</td>
                    <td>{c ? <>{c.name || "-"}<br /><Typography component="span" variant="body2" color="text.secondary">{c.code ? `รหัส ${c.code}` : c.generateCode ? "ระบบออกรหัสให้" : ""}</Typography></> : "-"}</td>
                    <td>{b ? <>{b.name || "-"}{b.code ? ` (สาขา ${b.code})` : ""}</> : "-"}</td>
                    <td>{e ? <>{e.serial || (e.useTmp ? "ยังไม่มี SN (ออกเลข TMP)" : e.importKey)}<br /><Typography component="span" variant="body2" color="text.secondary">{e.values.model ?? ""} {e.values.status ? `· ${e.values.status}` : ""}</Typography></> : "ไม่มีเครื่อง"}</td>
                    <td>
                      <Stack spacing={0.5}>
                        {c && <span>ลูกค้า: {ACTION_TH[c.action]}</span>}
                        {b && <span>สาขา: {ACTION_TH[b.action]}</span>}
                        {e && <span>เครื่อง: {ACTION_TH[e.action]}</span>}
                        {r.blocking > 0 && <Chip size="small" color="error" icon={<ErrorIcon />} label={`ต้องแก้ ${r.blocking}`} />}
                        {r.warnings > 0 && <Chip size="small" icon={<WarningAmberIcon sx={{ color: "#663C00 !important" }} />} label={`คำเตือน ${r.warnings}`} sx={WARN_CHIP} />}
                      </Stack>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Box>
        </Box>
        {rows.length === 0 && <Typography sx={{ py: 2 }}>ไม่พบรายการตามที่ค้นหา</Typography>}
        {rows.length > PER && (
          <Stack direction="row" spacing={2} alignItems="center" justifyContent="flex-end" sx={{ mt: 1.5 }}>
            <Button sx={{ minHeight: 44 }} disabled={page === 0} onClick={() => setPage(page - 1)}>หน้าก่อน</Button>
            <Typography>หน้า {page + 1} จาก {Math.ceil(rows.length / PER)}</Typography>
            <Button sx={{ minHeight: 44 }} disabled={(page + 1) * PER >= rows.length} onClick={() => setPage(page + 1)}>หน้าถัดไป</Button>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

// ===========================================================================
// ขั้นที่ 3 — แก้ไขรายการที่มีปัญหา
// ===========================================================================
function FixStep({ batch, onChange, onBack, onConfirm }: { batch: UiBatch; onChange: (b: UiBatch) => void; onBack: () => void; onConfirm: () => void }) {
  const p = batch.plan!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showWarn, setShowWarn] = useState(false);
  const save = async (next: UiDecisions, okText?: string) => {
    setBusy(true);
    setError("");
    try {
      const b = await uiSend<UiBatch>("PUT", `/api/unified-import/batches/${batch.id}/decisions`, { decisions: next, revision: batch.revision });
      onChange(b);
      if (okText) setError("");
    } catch (e) {
      setError(errText(e));
      if (e instanceof ApiError && e.code === "REVISION_CHANGED") onChange(await uiGet<UiBatch>(`/api/unified-import/batches/${batch.id}`));
    } finally {
      setBusy(false);
    }
  };
  const d = batch.decisions;
  const blocks = p.issues.filter((i) => i.level === "BLOCK");
  const warns = p.issues.filter((i) => i.level === "WARN");
  const needsKeys = blocks.some((i) => ["NO_CUSTOMER_KEY", "NO_BRANCH_KEY", "NO_EQUIPMENT_KEY"].includes(i.code));
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 3: แก้ไขรายการที่มีปัญหา</Typography>
          <Typography>แก้ทีละรายการได้ ระบบตรวจใหม่ทุกครั้งที่แก้ สิ่งที่แก้จะถูกเก็บไว้ ปิดหน้าแล้วกลับมาต่อได้</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }}>
            <Button variant="outlined" startIcon={<DownloadIcon />} sx={BIG} onClick={() => void downloadFile(`/api/unified-import/batches/${batch.id}/issues.xlsx`, "import-issues.xlsx")}>ดาวน์โหลดรายการที่ต้องแก้</Button>
            <Button variant="outlined" startIcon={<DownloadIcon />} sx={BIG} onClick={() => void downloadFile(`/api/unified-import/batches/${batch.id}/keyed-file.xlsx`, "import-keyed.xlsx")}>ดาวน์โหลดไฟล์ที่เติมกลุ่มแล้ว</Button>
          </Stack>
          {needsKeys && !d.acceptSuggestedKeys && (
            <Alert severity="warning" sx={{ mt: 2, fontSize: "1.0625rem" }} action={<Button sx={{ minHeight: 44 }} variant="contained" disabled={busy} onClick={() => void save({ ...d, acceptSuggestedKeys: true })}>ใช้กลุ่มที่ระบบเสนอ</Button>}>
              บางแถวไม่มีรหัสหรือกลุ่ม ระบบจัดกลุ่มให้ตามชื่อลูกค้า/ชื่อสาขาได้ (ชื่อเหมือนกัน = กลุ่มเดียวกัน) — ตรวจผลหลังกด แล้วดาวน์โหลดไฟล์ที่เติมกลุ่มเก็บไว้ใช้รอบหน้า
            </Alert>
          )}
          {d.acceptSuggestedKeys && (
            <Alert severity="info" sx={{ mt: 2 }} action={<Button sx={{ minHeight: 44 }} disabled={busy} onClick={() => void save({ ...d, acceptSuggestedKeys: false })}>ไม่ใช้กลุ่มที่ระบบเสนอ</Button>}>
              ใช้กลุ่มที่ระบบเสนออยู่ (AUTO-…)
            </Alert>
          )}
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          {busy && <LoadingBox text="กำลังตรวจข้อมูลใหม่…" />}
        </CardContent>
      </Card>
      {blocks.length === 0 ? (
        <Alert severity="success" icon={<CheckCircleIcon />} sx={{ fontSize: "1.0625rem" }}>แก้ครบแล้ว ไม่มีรายการที่ขวางการนำเข้า</Alert>
      ) : (
        <Typography sx={{ fontWeight: 700 }}>ต้องแก้ {blocks.length} รายการ</Typography>
      )}
      {blocks.slice(0, 100).map((i, idx) => (
        <IssueCard key={`${i.code}-${i.ref}-${i.field}-${i.rowNos.join(",")}-${idx}`} issue={i} batch={batch} busy={busy} save={save} />
      ))}
      {blocks.length > 100 && <Alert severity="info">แสดง 100 รายการแรก — ดาวน์โหลด &quot;รายการที่ต้องแก้&quot; เพื่อดูทั้งหมด แก้ในไฟล์แล้วอัปโหลดใหม่</Alert>}
      {warns.length > 0 && (
        <Card variant="outlined">
          <CardContent>
            <Button sx={{ minHeight: 44 }} onClick={() => setShowWarn(!showWarn)}>{showWarn ? "ซ่อนคำเตือน" : `ดูคำเตือน ${warns.length} รายการ`}</Button>
            {showWarn && warns.slice(0, 200).map((i, idx) => <IssueCard key={`w${idx}`} issue={i} batch={batch} busy={busy} save={save} />)}
          </CardContent>
        </Card>
      )}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
        <Button variant="outlined" sx={BIG} startIcon={<ArrowBackIcon />} onClick={onBack}>กลับไปหน้าสรุป</Button>
        <Button variant="contained" sx={BIG} disabled={!p.canCommit || busy} onClick={onConfirm} endIcon={<ArrowForwardIcon />}>ไปยืนยันนำเข้า</Button>
      </Stack>
    </Stack>
  );
}

function IssueCard({ issue, batch, busy, save }: { issue: UiIssue; batch: UiBatch; busy: boolean; save: (d: UiDecisions) => Promise<void> }) {
  const p = batch.plan!;
  const d = batch.decisions;
  const kind = issueFixKind(issue);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const cust = issue.entity === "CUSTOMER" ? p.customers.find((c) => c.ref === issue.ref) : undefined;
  const br = issue.entity === "BRANCH" ? p.branches.find((c) => c.ref === issue.ref) : undefined;
  const row = issue.rowNos[0];
  const rowVals = p.rows.find((r) => r.rowNo === row)?.values ?? {};
  const field = issue.field && issue.field in rowVals ? issue.field : issue.field;
  const choices: string[] = useMemo(() => {
    if (kind !== "CHOOSE_VALUE") return [];
    const m = issue.message.match(/"([^"]+)" แถว/g) ?? [];
    return m.map((x) => x.replace(/^"/, "").replace(/" แถว$/, ""));
  }, [issue, kind]);
  const isWarn = issue.level === "WARN";
  return (
    <Card variant="outlined" sx={{ borderLeft: 6, borderLeftColor: isWarn ? "warning.main" : "error.main", my: 1 }}>
      <CardContent>
        <Stack direction="row" spacing={1} alignItems="flex-start">
          {isWarn ? <WarningAmberIcon color="warning" aria-hidden /> : <ErrorIcon color="error" aria-hidden />}
          <Typography sx={{ fontSize: "1.0625rem" }}>
            <Box component="span" sx={{ fontWeight: 700 }}>{isWarn ? "คำเตือน: " : "ต้องแก้: "}</Box>
            {issue.message}
          </Typography>
        </Stack>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 1.5, flexWrap: "wrap" }} useFlexGap>
          {kind === "MATCH" && (cust || br) && (
            <>
              {(cust?.candidates ?? br?.candidates ?? []).map((c) => (
                <Button key={c.id} variant="contained" sx={{ minHeight: 48 }} disabled={busy} onClick={() => void save(cust ? { ...d, customerMatch: { ...(d.customerMatch ?? {}), [cust.ref]: c.id } } : { ...d, branchMatch: { ...(d.branchMatch ?? {}), [br!.ref]: c.id } })}>
                  ใช้{cust ? "ลูกค้า" : "สาขา"}เดิม: {c.label} ({c.why})
                </Button>
              ))}
              {issue.code === "CODE_NOT_FOUND" || (br && issue.code === "NAME_MATCHES_EXISTING") ? (
                <Button variant="outlined" sx={{ minHeight: 48 }} disabled={busy} onClick={() => void save(cust ? { ...d, customerMatch: { ...(d.customerMatch ?? {}), [cust.ref]: "NEW" } } : { ...d, branchMatch: { ...(d.branchMatch ?? {}), [br!.ref]: "NEW" } })}>
                  สร้าง{cust ? "ลูกค้า" : "สาขา"}ใหม่{issue.code === "CODE_NOT_FOUND" ? "ด้วยรหัสนี้" : ""}
                </Button>
              ) : null}
            </>
          )}
          {kind === "CHOOSE_VALUE" && issue.ref && issue.field && (
            <RadioGroup row value={d.fieldChoice?.[issue.ref]?.[issue.field] ?? ""} onChange={(e) => void save({ ...d, fieldChoice: { ...(d.fieldChoice ?? {}), [issue.ref!]: { ...(d.fieldChoice?.[issue.ref!] ?? {}), [issue.field!]: e.target.value } } })}>
              {choices.map((c) => (
                <FormControlLabel key={c} value={c} disabled={busy} control={<Radio sx={{ "& .MuiSvgIcon-root": { fontSize: 28 } }} />} label={`ใช้ "${c}"`} />
              ))}
            </RadioGroup>
          )}
          {kind === "MOVE" && issue.ref && (
            <>
              <TextField label="เหตุผลที่ย้ายเครื่อง (จำเป็น)" value={reason} onChange={(e) => setReason(e.target.value)} sx={{ minWidth: 320 }} />
              <Button variant="contained" color="warning" sx={{ minHeight: 48 }} disabled={busy || !reason.trim()} onClick={() => void save({ ...d, moveConfirm: { ...(d.moveConfirm ?? {}), [issue.ref!]: { reason: reason.trim() } } })}>
                ยืนยันย้ายเครื่อง
              </Button>
            </>
          )}
          {kind === "SKIP_CHANGE" && issue.ref && issue.field && (
            <Button variant="outlined" sx={{ minHeight: 48 }} disabled={busy} onClick={() => void save({ ...d, skipChange: { ...(d.skipChange ?? {}), [issue.ref!]: [...(d.skipChange?.[issue.ref!] ?? []), changeFieldOf(issue)] } })}>
              ไม่เปลี่ยน — ใช้ค่าเดิมในระบบ
            </Button>
          )}
          {kind === "EDIT_ROW" && row && field && (
            <>
              <TextField
                label={`${FIELD_LABELS[field] ?? "ค่า"} (แถวที่ ${row})`}
                placeholder={String((rowVals as any)[field] ?? "")}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                sx={{ minWidth: 280 }}
                inputProps={{ "aria-label": `ค่าใหม่ของช่อง ${FIELD_LABELS[field] ?? field} แถวที่ ${row}` }}
              />
              <Button variant="contained" sx={{ minHeight: 48 }} disabled={busy || !value.trim()} onClick={() => void save({ ...d, rowEdits: { ...(d.rowEdits ?? {}), [String(row)]: { ...(d.rowEdits?.[String(row)] ?? {}), [field]: value.trim() } } })}>
                บันทึกค่าที่แก้
              </Button>
            </>
          )}
          {!isWarn && row && (
            <Button
              color="error"
              sx={{ minHeight: 48 }}
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`ตัด${issue.rowNos.length > 1 ? `แถวที่ ${issue.rowNos.join(", ")}` : `แถวที่ ${row}`} ออกจากการนำเข้าครั้งนี้? ข้อมูลในแถวนั้นจะไม่ถูกบันทึก (นำเข้าภายหลังได้)`)) return;
                void save({ ...d, excludeRows: [...new Set([...(d.excludeRows ?? []), ...issue.rowNos])] });
              }}
            >
              ตัดแถวนี้ออกจากชุดนี้
            </Button>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

function changeFieldOf(i: UiIssue): string {
  // field ของ issue การเปลี่ยนค่าเป็นชื่อฟิลด์ในระบบอยู่แล้ว (เช่น address) · PM ใช้ชื่อช่องเดียวกัน
  return String(i.field ?? "");
}

// ===========================================================================
// ขั้นที่ 4 — ยืนยันนำเข้า
// ===========================================================================
function ConfirmStep({ batch, onBack, onDone, onStale }: { batch: UiBatch; onBack: () => void; onDone: (b: UiBatch) => void; onStale: (b: UiBatch, msg: string) => void }) {
  const p = batch.plan!;
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clicked = useRef(false);
  const warns = p.issues.filter((i) => i.level === "WARN").length;
  const submit = async () => {
    if (clicked.current) return; // กันกดซ้ำ (ก่อน state จะอัปเดต)
    clicked.current = true;
    setBusy(true);
    setError("");
    const idempotencyKey = newIdempotencyKey(batch.id, batch.previewToken);
    try {
      const done = await uiSend<UiBatch>("POST", `/api/unified-import/batches/${batch.id}/commit`, { previewToken: batch.previewToken, idempotencyKey });
      onDone(done);
    } catch (e) {
      if (e instanceof ApiError && ["PREVIEW_STALE", "PREVIEW_EXPIRED", "NEEDS_REVIEW"].includes(e.code)) {
        const fresh = await uiGet<UiBatch>(`/api/unified-import/batches/${batch.id}`).catch(() => batch);
        onStale(fresh, `${e.message} — ระบบตรวจใหม่ให้แล้ว ยังไม่มีข้อมูลถูกบันทึก`);
      } else if (e instanceof ApiError && (e.code === "COMMIT_IN_PROGRESS" || e.code === "ALREADY_COMMITTED")) {
        onDone(await uiGet<UiBatch>(`/api/unified-import/batches/${batch.id}`).catch(() => batch));
      } else {
        setError(errText(e));
        clicked.current = false; // ล้มแล้ว (ระบบย้อนข้อมูลแล้ว) ให้กดลองใหม่ได้ — key เดิม = ไม่บันทึกซ้ำ
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 4: ยืนยันนำเข้า</Typography>
        <Typography sx={{ mb: 1 }}>เมื่อกดยืนยัน ระบบจะบันทึกตามรายการนี้ทั้งชุด ถ้ามีปัญหาระหว่างบันทึก ระบบจะย้อนกลับทั้งชุด ไม่บันทึกครึ่ง ๆ กลาง ๆ</Typography>
        <Box component="ul" sx={{ fontSize: "1.125rem", "& li": { py: 0.5 } }}>
          {summarySentences(p.summary).map((t) => <li key={t}>{t}</li>)}
        </Box>
        {p.summary.moves > 0 && <Alert severity="warning" sx={{ my: 1 }}>มีการย้ายเครื่อง {p.summary.moves} เครื่อง — ระบบจะบันทึกตำแหน่งเดิม ตำแหน่งใหม่ เหตุผล และชื่อผู้ยืนยัน</Alert>}
        {warns > 0 && (
          <FormControlLabel
            sx={{ my: 1 }}
            control={<Checkbox checked={ack} onChange={(e) => setAck(e.target.checked)} sx={{ "& .MuiSvgIcon-root": { fontSize: 32 } }} />}
            label={<Typography sx={{ fontSize: "1.0625rem" }}>ฉันอ่านคำเตือน {warns} รายการแล้ว และต้องการนำเข้าตามนี้</Typography>}
          />
        )}
        {error && <Alert severity="error" sx={{ my: 1, fontSize: "1rem" }}>{error}</Alert>}
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between" sx={{ mt: 2 }}>
          <Button variant="outlined" sx={BIG} startIcon={<ArrowBackIcon />} onClick={onBack} disabled={busy}>กลับไปแก้ไข</Button>
          <Button variant="contained" color="primary" sx={{ ...BIG, minHeight: 56, fontSize: "1.1875rem" }} disabled={busy || !p.canCommit || (warns > 0 && !ack)} onClick={() => void submit()}>
            {busy ? "กำลังบันทึก… อย่าปิดหน้านี้" : "ยืนยันนำเข้าข้อมูล"}
          </Button>
        </Stack>
        {busy && <LoadingBox text="กำลังบันทึกข้อมูล ไฟล์ใหญ่อาจใช้เวลาสักครู่" />}
      </CardContent>
    </Card>
  );
}

// ===========================================================================
// ขั้นที่ 5 — ดูผลการนำเข้า
// ===========================================================================
function ResultStep({ batch, onChange }: { batch: UiBatch; onChange: (b: UiBatch) => void }) {
  const r = batch.result;
  const [busy, setBusy] = useState(false);
  const retryPm = async () => {
    setBusy(true);
    try {
      onChange(await uiSend<UiBatch>("POST", `/api/unified-import/batches/${batch.id}/pm/retry`, {}));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
          <CheckCircleIcon color="success" sx={{ fontSize: 36 }} aria-hidden />
          <Typography variant="h2" component="h2" sx={{ fontSize: "1.25rem" }}>ขั้นที่ 5: นำเข้าสำเร็จ</Typography>
        </Stack>
        <Typography sx={{ mb: 1 }}>บันทึกโดย {batch.commit?.byName ?? "-"} เมื่อ {batch.commit?.finishedAt ? new Date(batch.commit.finishedAt).toLocaleString("th-TH") : "-"}</Typography>
        {r && (
          <Box component="ul" sx={{ fontSize: "1.125rem", "& li": { py: 0.5 } }}>
            <li>ลูกค้าใหม่ {r.created.customers} ราย · แก้ไข {r.updated.customers} ราย</li>
            <li>สาขาใหม่ {r.created.branches} สาขา · แก้ไข {r.updated.branches} สาขา</li>
            <li>เครื่องใหม่ {r.created.equipment} เครื่อง · แก้ไข {r.updated.equipment} เครื่อง</li>
          </Box>
        )}
        {batch.pm?.status === "DONE" && <Alert severity="success" sx={{ my: 1 }}>ตั้งค่ารอบ PM เรียบร้อย</Alert>}
        {batch.pm?.status === "PENDING" && <Alert severity="info" sx={{ my: 1 }} action={<Button disabled={busy} onClick={() => void retryPm()}>ตั้งค่า PM ตอนนี้</Button>}>นำเข้าข้อมูลสำเร็จ แต่รอตั้งค่ารอบ PM</Alert>}
        {batch.pm?.status === "FAILED" && (
          <Alert severity="warning" sx={{ my: 1, fontSize: "1.0625rem" }} action={<Button variant="contained" sx={{ minHeight: 44 }} disabled={busy} onClick={() => void retryPm()}>{busy ? "กำลังตั้งค่า…" : "ลองตั้งค่า PM อีกครั้ง"}</Button>}>
            นำเข้าข้อมูลสำเร็จ แต่รอสร้างแผน PM ({batch.pm.pendingCount} เครื่อง) — ข้อมูลลูกค้า สาขา และเครื่องบันทึกครบแล้ว
          </Alert>
        )}
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }} useFlexGap flexWrap="wrap">
          <Button variant="contained" startIcon={<DownloadIcon />} sx={BIG} onClick={() => void downloadFile(`/api/unified-import/batches/${batch.id}/report.xlsx`, "import-result.xlsx")}>ดาวน์โหลดรายงานผล (มีรหัสจริง)</Button>
          <Button variant="outlined" startIcon={<DownloadIcon />} sx={BIG} onClick={() => void downloadFile(`/api/unified-import/batches/${batch.id}/keyed-file.xlsx`, "import-keyed.xlsx")}>ดาวน์โหลดไฟล์สำหรับนำเข้ารอบถัดไป</Button>
          <Button component={Link} href="/customers" variant="outlined" sx={BIG}>ไปหน้าลูกค้า</Button>
          <Button component={Link} href="/customers/import" variant="outlined" sx={BIG}>นำเข้าไฟล์ใหม่</Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
