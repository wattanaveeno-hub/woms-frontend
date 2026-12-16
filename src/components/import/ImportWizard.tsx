"use client";

// ---------------------------------------------------------------------------
// 16 ธ.ค. 2569 — หน้านำเข้า Excel แบบเดียวกันทุกข้อมูล (ต้นแบบ: หน้านำเข้าลูกค้า /customers/import)
// ---------------------------------------------------------------------------
// ออกแบบสำหรับผู้ใช้สูงอายุ/ไม่ถนัดคอมพิวเตอร์ เหมือนหน้านำเข้าลูกค้า:
//   * รู้เสมอว่าอยู่ขั้นไหน (1 เลือกไฟล์ → 2 ตรวจสอบ → 3 ยืนยัน → 4 ผล) และข้อมูลบันทึกแล้วหรือยัง
//   * ตัวอักษรเนื้อหา ~17px · ปุ่มหลักสูง 48px · ข้อความไทยล้วน ไม่มี error เทคนิค
//   * ตรวจที่เซิร์ฟเวอร์ก่อนเสมอ (ยังไม่บันทึก) · ปุ่มยืนยันกดได้ครั้งเดียว
//   * แก้ปัญหาโดยแก้ในไฟล์ Excel แล้วเลือกไฟล์ใหม่ (ดาวน์โหลดรายการที่ต้องแก้ได้)
//   * สิทธิ์จริงตรวจที่ backend — หน้านี้เป็นเพียงการแสดงผล
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import DownloadIcon from "@mui/icons-material/Download";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { ApiError, fileToBase64 } from "@/lib/api";
import { bangkokDateTime } from "@/lib/date";
import { WomsPageHeader, WomsPermissionGate } from "@/components/woms";
import {
  IMPORT_STEP_LABELS,
  ackText,
  commitBlock,
  confirmSentences,
  fileProblem,
  filterIssues,
  issuesCsv,
  needsAck,
  pageOf,
  saveStateText,
  type ImportCheck,
  type ImportOutcome,
  type ImportRowIssue,
  type ImportStep,
} from "@/lib/importWizard";

// ขนาด/สีเดียวกับหน้านำเข้าลูกค้า
export const IMPORT_BIG = { minHeight: 48, fontSize: "1.0625rem", px: 3 } as const;
const PAGE_SX = { fontSize: "1.0625rem", "& .MuiTypography-body1": { fontSize: "1.0625rem" }, "& .MuiTypography-body2": { fontSize: "1rem" } } as const;
/** DEF-UI-03: ชิปคำเตือนสีเหลืองของ theme contrast ต่ำ — พื้นอ่อน + ตัวอักษรเข้ม (≥ 4.5:1) */
const WARN_CHIP = { bgcolor: "#FFF4E5", color: "#663C00", border: "1px solid #B76E00" } as const;
const PER = 25;

export interface ImportHistoryItem {
  id: string;
  at: string;
  byName: string;
  fileName: string;
  summary: string;
  ok: boolean;
  issues?: ImportRowIssue[];
}

export interface ImportWizardProps {
  title: string;
  subtitle: string;
  perm: string;
  back: { href: string; label: string };
  /** หน่วยของข้อมูล เช่น "เครื่อง" "อะไหล่" */
  unit: string;
  /** คำอธิบายในขั้นที่ 1 (วิธีกรอกไฟล์) */
  instructions: React.ReactNode;
  downloadTemplate: () => Promise<void>;
  maxBytes?: number;
  /** ส่งไฟล์ให้เซิร์ฟเวอร์ตรวจ (ยังไม่บันทึก) */
  check: (file: File, fileBase64: string) => Promise<ImportCheck>;
  /** ยืนยันบันทึกตามผลตรวจ */
  commit: (check: ImportCheck) => Promise<ImportOutcome>;
  history?: () => Promise<ImportHistoryItem[]>;
  testId?: string;
}

export function importErrorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return "เชื่อมต่อระบบไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองใหม่";
    if (e.status === 401) return "หมดเวลาเข้าสู่ระบบ — กรุณาเข้าสู่ระบบใหม่ แล้วกลับมาเลือกไฟล์อีกครั้ง";
    if (e.status === 403) return "บัญชีนี้ไม่มีสิทธิ์นำเข้าข้อมูลนี้";
    if (e.status >= 500) return "ระบบขัดข้องชั่วคราว — ลองอีกครั้งในอีกสักครู่ ถ้ายังไม่ได้ให้แจ้งผู้ดูแลระบบ";
    return e.message;
  }
  return "เกิดปัญหาที่ไม่คาดคิด — ลองอีกครั้ง";
}

function downloadCsv(issues: ImportRowIssue[], name: string) {
  const blob = new Blob([issuesCsv(issues)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ImportWizard(props: ImportWizardProps) {
  return (
    <WomsPermissionGate perm={props.perm} backHref={props.back.href}>
      <Flow {...props} />
    </WomsPermissionGate>
  );
}

function Flow(p: ImportWizardProps) {
  const [step, setStep] = useState<ImportStep>(0);
  const [checked, setChecked] = useState<ImportCheck | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [committing, setCommitting] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);

  // ข้อมูลยังไม่บันทึกระหว่างขั้น 2–3 → เตือนก่อนปิด/รีเฟรช (ตรวจแล้วแต่ยังไม่ยืนยัน = ต้องเลือกไฟล์ใหม่)
  useEffect(() => {
    if (!(step === 1 || step === 2)) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [step]);

  const restart = () => {
    setChecked(null);
    setOutcome(null);
    setStep(0);
    setHistoryKey((k) => k + 1);
  };

  return (
    <Box sx={PAGE_SX} data-testid={p.testId ?? "import-wizard"}>
      <WomsPageHeader
        title={p.title}
        subtitle={p.subtitle}
        actions={
          <Button component={Link} href={p.back.href} variant="outlined" startIcon={<ArrowBackIcon />} sx={IMPORT_BIG}>
            กลับหน้า{p.back.label}
          </Button>
        }
      />
      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Typography sx={{ display: { xs: "block", sm: "none" }, textAlign: "center", fontWeight: 700, mb: 1 }}>
            ขั้นที่ {step + 1} จาก {IMPORT_STEP_LABELS.length}: {IMPORT_STEP_LABELS[step]}
          </Typography>
          <Stepper activeStep={step} alternativeLabel role="group" aria-label="ขั้นตอนการนำเข้า">
            {IMPORT_STEP_LABELS.map((l, i) => (
              <Step key={l} completed={i < step}>
                <StepLabel>
                  {/* จอเล็กแสดงเฉพาะเลขขั้น (ชื่อขั้นปัจจุบันอยู่ด้านบน) — ไม่ให้ข้อความตัดคำทีละคำ */}
                  <Typography sx={{ fontSize: "1rem", fontWeight: i === step ? 700 : 400, display: { xs: "none", sm: "block" } }}>{`${i + 1}. ${l}`}</Typography>
                </StepLabel>
              </Step>
            ))}
          </Stepper>
          <Typography role="status" sx={{ mt: 2, textAlign: "center", fontWeight: 600 }}>
            {saveStateText(step, outcome, committing)}
          </Typography>
        </CardContent>
      </Card>
      {step === 0 && (
        <UploadStep
          {...p}
          historyKey={historyKey}
          onChecked={(c) => {
            setChecked(c);
            setStep(1);
          }}
        />
      )}
      {step === 1 && checked && <CheckStep check={checked} unit={p.unit} onRestart={restart} onConfirm={() => setStep(2)} />}
      {step === 2 && checked && (
        <ConfirmStep
          check={checked}
          unit={p.unit}
          commit={p.commit}
          onBack={() => setStep(1)}
          onBusy={setCommitting}
          onDone={(o) => {
            setOutcome(o);
            setStep(3);
          }}
        />
      )}
      {step === 3 && outcome && <ResultStep outcome={outcome} unit={p.unit} back={p.back} onRestart={restart} />}
    </Box>
  );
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
function UploadStep(p: ImportWizardProps & { historyKey: number; onChecked: (c: ImportCheck) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tplBusy, setTplBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const maxBytes = p.maxBytes ?? 6 * 1024 * 1024;
  const pick = (f: File | null) => {
    setError("");
    if (!f) return setFile(null);
    const bad = fileProblem(f.name, f.size, maxBytes);
    if (bad) {
      setFile(null);
      return setError(bad);
    }
    setFile(f);
  };
  const submit = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const b64 = await fileToBase64(file);
      p.onChecked(await p.check(file, b64));
    } catch (e) {
      setError(importErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  const template = async () => {
    setTplBusy(true);
    setError("");
    try {
      await p.downloadTemplate();
    } catch (e) {
      setError(e instanceof ApiError ? importErrorText(e) : "ดาวน์โหลดแม่แบบไม่สำเร็จ — ลองอีกครั้ง");
    } finally {
      setTplBusy(false);
    }
  };
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 1: เลือกไฟล์</Typography>
          <Typography component="div" sx={{ mb: 2 }}>{p.instructions}</Typography>
          <Button variant="outlined" startIcon={<DownloadIcon />} sx={{ ...IMPORT_BIG, mb: 3 }} disabled={tplBusy} onClick={() => void template()}>
            {tplBusy ? "กำลังดาวน์โหลด…" : "ดาวน์โหลดเทมเพลต"}
          </Button>
          <Stack spacing={2.5} sx={{ maxWidth: 560 }}>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              hidden
              onChange={(e) => {
                pick(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
              aria-label="เลือกไฟล์ Excel"
            />
            <Button variant={file ? "outlined" : "contained"} startIcon={<UploadFileIcon />} sx={{ ...IMPORT_BIG, justifyContent: "flex-start", textAlign: "left" }} onClick={() => inputRef.current?.click()}>
              <Box component="span" className="woms-wrap-any">{file ? `ไฟล์ที่เลือก: ${file.name} (กดเพื่อเปลี่ยน)` : "เลือกไฟล์ Excel (.xlsx)"}</Box>
            </Button>
            {error && <Alert severity="error" sx={{ fontSize: "1rem" }}>{error}</Alert>}
            <Button variant="contained" size="large" disabled={!file || busy} onClick={() => void submit()} sx={IMPORT_BIG} endIcon={busy ? undefined : <ArrowForwardIcon />}>
              {busy ? "กำลังตรวจข้อมูล… (ยังไม่บันทึก)" : "ตรวจข้อมูลในไฟล์"}
            </Button>
            {busy && <LoadingBox text="ระบบกำลังอ่านไฟล์และตรวจทุกแถว ไฟล์ใหญ่อาจใช้เวลาสักครู่" />}
          </Stack>
        </CardContent>
      </Card>
      {p.history ? <HistoryCard load={p.history} refreshKey={p.historyKey} /> : null}
    </Stack>
  );
}

function HistoryCard({ load, refreshKey }: { load: () => Promise<ImportHistoryItem[]>; refreshKey: number }) {
  const [items, setItems] = useState<ImportHistoryItem[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    load().then((r) => setItems(r.slice(0, 10)), () => setItems([]));
  }, [load, refreshKey]);
  if (!items.length) return null;
  return (
    <Card variant="outlined" data-testid="import-history">
      <CardContent>
        <Typography variant="h3" component="h2" sx={{ mb: 1 }}>ชุดที่นำเข้าก่อนหน้า</Typography>
        <Stack spacing={1}>
          {items.map((h) => (
            <Box key={h.id} sx={{ borderBottom: "1px solid", borderColor: "divider", pb: 1 }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ xs: "flex-start", sm: "center" }}>
                <Typography sx={{ flex: 1 }} className="woms-wrap-any">
                  {h.fileName || "(ไม่มีชื่อไฟล์)"} · {bangkokDateTime(h.at)} · โดย {h.byName} · {h.summary}
                </Typography>
                <Chip label={h.ok ? "นำเข้าแล้ว" : "ไม่มีรายการถูกบันทึก"} color={h.ok ? "success" : "default"} />
                {h.issues?.length ? (
                  <Button sx={{ minHeight: 44 }} onClick={() => setOpenId(openId === h.id ? null : h.id)}>
                    {openId === h.id ? "ซ่อนแถวที่ไม่ผ่าน" : `ดูแถวที่ไม่ผ่าน (${h.issues.length})`}
                  </Button>
                ) : null}
              </Stack>
              {openId === h.id && h.issues ? <IssueTable issues={h.issues} title="แถวที่ไม่ได้บันทึก" /> : null}
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ===========================================================================
// ขั้นที่ 2 — ตรวจสอบข้อมูล
// ===========================================================================
function CheckStep({ check, unit, onRestart, onConfirm }: { check: ImportCheck; unit: string; onRestart: () => void; onConfirm: () => void }) {
  const block = commitBlock(check);
  const [view, setView] = useState<"problems" | "preview">(check.problems > 0 || !check.preview ? "problems" : "preview");
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 2: ตรวจสอบข้อมูล</Typography>
          <Typography className="woms-wrap-any">
            ไฟล์ <b>{check.fileName || "-"}</b> · อ่านได้ <b>{check.total.toLocaleString("th-TH")}</b> แถว
          </Typography>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mt: 2 }}>
            <CountCard label={`${unit}ที่นำเข้าได้`} value={check.ok} tone="ok" />
            <CountCard label="แถวที่มีปัญหาหรือซ้ำ" value={check.problems} tone={check.problems ? "bad" : "ok"} />
          </Stack>
          {check.warnings.map((w) => (
            <Alert key={w} severity="warning" sx={{ mt: 2, fontSize: "1rem" }} data-testid="import-warnings">{w}</Alert>
          ))}
          <Box sx={{ mt: 2 }}>
            {check.problems > 0 ? (
              <Alert severity={block ? "error" : "warning"} icon={block ? <ErrorIcon /> : <WarningAmberIcon />} sx={{ fontSize: "1.0625rem" }}>
                {block || `มี ${check.problems.toLocaleString("th-TH")} แถวที่นำเข้าไม่ได้ — ถ้ายืนยันตอนนี้ ระบบจะนำเข้าเฉพาะแถวที่ผ่าน`}
                <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                  วิธีแก้: ดาวน์โหลดรายการที่ต้องแก้ → แก้ในไฟล์ Excel → กด &quot;เลือกไฟล์ใหม่&quot;
                </Box>
              </Alert>
            ) : block ? (
              <Alert severity="error" icon={<ErrorIcon />} sx={{ fontSize: "1.0625rem" }}>{block}</Alert>
            ) : (
              <Alert severity="success" icon={<CheckCircleIcon />} sx={{ fontSize: "1.0625rem" }}>ทุกแถวผ่านการตรวจ พร้อมนำเข้า</Alert>
            )}
          </Box>
        </CardContent>
      </Card>
      {check.preview && check.problems > 0 ? (
        <ToggleButtonGroup exclusive value={view} onChange={(_e, v) => v && setView(v)} aria-label="เลือกรายการที่จะดู">
          <ToggleButton value="problems" sx={{ minHeight: 44 }}>แถวที่มีปัญหา ({check.problems})</ToggleButton>
          <ToggleButton value="preview" sx={{ minHeight: 44 }}>รายการที่จะนำเข้า ({check.ok})</ToggleButton>
        </ToggleButtonGroup>
      ) : null}
      {view === "preview" && check.preview ? (
        <PreviewTable preview={check.preview} />
      ) : check.issues.length ? (
        <IssueTable issues={check.issues} title="แถวที่มีปัญหา" downloadName="import-issues.csv" />
      ) : null}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between">
        <Button variant="outlined" sx={IMPORT_BIG} onClick={onRestart}>เลือกไฟล์ใหม่</Button>
        <Button variant="contained" sx={IMPORT_BIG} disabled={!!block} onClick={onConfirm} endIcon={<ArrowForwardIcon />}>
          ไปยืนยันนำเข้า
        </Button>
      </Stack>
    </Stack>
  );
}

function CountCard({ label, value, tone }: { label: string; value: number; tone: "ok" | "bad" }) {
  return (
    <Card variant="outlined" sx={{ flex: 1, minWidth: 200 }}>
      <CardContent>
        <Typography sx={{ fontWeight: 700, fontSize: "1.125rem" }}>{label}</Typography>
        {/* variant h3 (ไม่ใช่ body1) — ขนาดตัวอักษรระดับหน้า (PAGE_SX) จะไม่ทับขนาดตัวเลข */}
        <Typography variant="h3" component="p" sx={{ fontSize: "1.75rem", fontWeight: 700, color: tone === "bad" ? "error.main" : undefined }}>{value.toLocaleString("th-TH")}</Typography>
      </CardContent>
    </Card>
  );
}

const TABLE_SX = {
  width: "100%",
  borderCollapse: "collapse",
  minWidth: 640,
  "& th, & td": { textAlign: "left", p: 1, borderBottom: "1px solid", borderColor: "divider", verticalAlign: "top" },
  "& th": { fontWeight: 700, bgcolor: "action.hover" },
} as const;

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <Stack direction="row" spacing={2} alignItems="center" justifyContent="flex-end" sx={{ mt: 1.5 }}>
      <Button sx={{ minHeight: 44 }} disabled={page === 0} onClick={() => onPage(page - 1)}>หน้าก่อน</Button>
      <Typography>หน้า {page + 1} จาก {pages}</Typography>
      <Button sx={{ minHeight: 44 }} disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>หน้าถัดไป</Button>
    </Stack>
  );
}

/** ตารางแถวที่มีปัญหา — ค้นหา · แบ่งหน้า · ดาวน์โหลดเป็นไฟล์ (เปิดใน Excel ได้) */
function IssueTable({ issues, title, downloadName }: { issues: ImportRowIssue[]; title: string; downloadName?: string }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const rows = filterIssues(issues, q);
  useEffect(() => setPage(0), [q]);
  const pg = pageOf(rows, page, PER);
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }} sx={{ mb: 1.5 }}>
          <Typography variant="h3" component="h2" sx={{ flex: 1 }}>{title} ({issues.length.toLocaleString("th-TH")})</Typography>
          {downloadName ? (
            <Button variant="outlined" startIcon={<DownloadIcon />} sx={IMPORT_BIG} onClick={() => downloadCsv(issues, downloadName)}>
              ดาวน์โหลดรายการที่ต้องแก้
            </Button>
          ) : null}
        </Stack>
        {issues.length > 10 && (
          <TextField label="ค้นหาเลขแถว ค่า หรือปัญหา" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 2, width: "100%", maxWidth: 480 }} inputProps={{ style: { fontSize: "1.0625rem" } }} />
        )}
        <Box sx={{ overflowX: "auto" }} tabIndex={0} role="region" aria-label={`${title} — เลื่อนซ้ายขวาได้`}>
          <Box component="table" sx={TABLE_SX}>
            <thead>
              <tr>
                <th scope="col">แถว</th>
                <th scope="col">คอลัมน์</th>
                <th scope="col">ค่า</th>
                <th scope="col">ปัญหา</th>
              </tr>
            </thead>
            <tbody>
              {pg.items.map((i, idx) => {
                const dup = /^ข้าม \(ซ้ำ\)/.test(i.message);
                return (
                  <tr key={`${i.row}-${idx}`}>
                    <td className="mono">{i.row}</td>
                    <td>{i.field || "-"}</td>
                    <td className="mono woms-wrap-any">{i.key || "-"}</td>
                    <td>
                      <Stack direction="row" spacing={1} alignItems="flex-start">
                        {dup ? (
                          <Chip size="small" label="ซ้ำ" icon={<WarningAmberIcon sx={{ color: "#663C00 !important" }} />} sx={WARN_CHIP} />
                        ) : (
                          <Chip size="small" color="error" icon={<ErrorIcon />} label="ต้องแก้" />
                        )}
                        <span className="woms-wrap-any">{i.message.replace(/^(ข้าม \(ซ้ำ\)|ไม่ผ่าน): /, "")}</span>
                      </Stack>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Box>
        </Box>
        {rows.length === 0 && <Typography sx={{ py: 2 }}>ไม่พบรายการตามที่ค้นหา</Typography>}
        <Pager page={pg.page} pages={pg.pages} onPage={setPage} />
      </CardContent>
    </Card>
  );
}

function PreviewTable({ preview }: { preview: NonNullable<ImportCheck["preview"]> }) {
  const [page, setPage] = useState(0);
  const pg = pageOf(preview.rows, page, PER);
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h3" component="h2" sx={{ mb: 1.5 }}>รายการที่จะนำเข้า ({preview.rows.length.toLocaleString("th-TH")})</Typography>
        <Box sx={{ overflowX: "auto" }} tabIndex={0} role="region" aria-label="รายการที่จะนำเข้า — เลื่อนซ้ายขวาได้">
          <Box component="table" sx={TABLE_SX}>
            <thead>
              <tr>
                <th scope="col">แถว</th>
                {preview.columns.map((c) => (
                  <th key={c.key} scope="col">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pg.items.map((r) => (
                <tr key={r.row}>
                  <td className="mono">{r.row}</td>
                  {preview.columns.map((c) => (
                    <td key={c.key}>{r.cells[c.key] || "-"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Box>
        </Box>
        <Pager page={pg.page} pages={pg.pages} onPage={setPage} />
      </CardContent>
    </Card>
  );
}

// ===========================================================================
// ขั้นที่ 3 — ยืนยันนำเข้า
// ===========================================================================
function ConfirmStep({
  check,
  unit,
  commit,
  onBack,
  onBusy,
  onDone,
}: {
  check: ImportCheck;
  unit: string;
  commit: (c: ImportCheck) => Promise<ImportOutcome>;
  onBack: () => void;
  onBusy: (b: boolean) => void;
  onDone: (o: ImportOutcome) => void;
}) {
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clicked = useRef(false);
  const ackNeeded = needsAck(check);
  const submit = async () => {
    if (clicked.current) return; // กันกดซ้ำ (ก่อน state จะอัปเดต)
    clicked.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      onDone(await commit(check));
    } catch (e) {
      setError(importErrorText(e));
      clicked.current = false;
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h2" component="h2" sx={{ mb: 1, fontSize: "1.25rem" }}>ขั้นที่ 3: ยืนยันนำเข้า</Typography>
        <Typography sx={{ mb: 1 }}>
          {check.mode === "ALL_OR_NOTHING"
            ? "เมื่อกดยืนยัน ระบบจะบันทึกทั้งไฟล์พร้อมกัน ถ้ามีปัญหาระหว่างบันทึก ระบบจะไม่บันทึกเลยสักแถว"
            : "เมื่อกดยืนยัน ระบบจะบันทึกเฉพาะแถวที่ผ่านการตรวจ ถ้าบางแถวบันทึกไม่ได้ แถวอื่นยังถูกบันทึก และระบบจะแสดงแถวที่ไม่สำเร็จให้ดู"}
        </Typography>
        <Box component="ul" sx={{ fontSize: "1.125rem", "& li": { py: 0.5 } }}>
          {confirmSentences(check, unit).map((t) => (
            <li key={t} className="woms-wrap-any">{t}</li>
          ))}
        </Box>
        {ackNeeded && (
          <FormControlLabel
            sx={{ my: 1 }}
            control={<Checkbox checked={ack} onChange={(e) => setAck(e.target.checked)} sx={{ "& .MuiSvgIcon-root": { fontSize: 32 } }} />}
            label={<Typography sx={{ fontSize: "1.0625rem" }}>{ackText(check)}</Typography>}
          />
        )}
        {error && <Alert severity="error" sx={{ my: 1, fontSize: "1rem" }}>{error}</Alert>}
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} justifyContent="space-between" sx={{ mt: 2 }}>
          <Button variant="outlined" sx={IMPORT_BIG} startIcon={<ArrowBackIcon />} onClick={onBack} disabled={busy}>กลับไปตรวจสอบ</Button>
          <Button variant="contained" color="primary" sx={{ ...IMPORT_BIG, minHeight: 56, fontSize: "1.1875rem" }} disabled={busy || (ackNeeded && !ack)} onClick={() => void submit()}>
            {busy ? "กำลังบันทึก… อย่าปิดหน้านี้" : "ยืนยันนำเข้าข้อมูล"}
          </Button>
        </Stack>
        {busy && <LoadingBox text="กำลังบันทึกข้อมูล ไฟล์ใหญ่อาจใช้เวลาสักครู่" />}
      </CardContent>
    </Card>
  );
}

// ===========================================================================
// ขั้นที่ 4 — ผลการนำเข้า
// ===========================================================================
function ResultStep({ outcome, unit, back, onRestart }: { outcome: ImportOutcome; unit: string; back: { href: string; label: string }; onRestart: () => void }) {
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            {outcome.ok ? <CheckCircleIcon color="success" sx={{ fontSize: 36 }} aria-hidden /> : <ErrorIcon color="error" sx={{ fontSize: 36 }} aria-hidden />}
            <Typography variant="h2" component="h2" sx={{ fontSize: "1.25rem" }}>
              ขั้นที่ 4: {outcome.ok ? "นำเข้าสำเร็จ" : `ไม่มี${unit}ถูกบันทึก`}
            </Typography>
          </Stack>
          {outcome.note ? <Alert severity="info" sx={{ my: 1 }}>{outcome.note}</Alert> : null}
          <Box component="ul" sx={{ fontSize: "1.125rem", "& li": { py: 0.5 } }}>
            {outcome.lines.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </Box>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }} useFlexGap flexWrap="wrap">
            {outcome.issues.length ? (
              <Button variant="outlined" startIcon={<DownloadIcon />} sx={IMPORT_BIG} onClick={() => downloadCsv(outcome.issues, "import-not-saved.csv")}>
                ดาวน์โหลดรายการที่ไม่ได้บันทึก
              </Button>
            ) : null}
            <Button component={Link} href={back.href} variant="contained" sx={IMPORT_BIG}>ไปหน้า{back.label}</Button>
            <Button variant="outlined" sx={IMPORT_BIG} onClick={onRestart}>นำเข้าไฟล์ใหม่</Button>
          </Stack>
        </CardContent>
      </Card>
      {outcome.issues.length ? <IssueTable issues={outcome.issues} title="แถวที่ไม่ได้บันทึก" /> : null}
    </Stack>
  );
}
