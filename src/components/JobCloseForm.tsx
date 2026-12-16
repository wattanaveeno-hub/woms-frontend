"use client";

import { useState } from "react";
import DateField from "@/components/DateField";
import type { JobEquipmentLine } from "@/lib/types";
import { api, ApiError } from "@/lib/api";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import FormHelperText from "@mui/material/FormHelperText";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import TaskAltIcon from "@mui/icons-material/TaskAlt";
import SignaturePad from "@/components/SignaturePad";
import OwnSignatureInput from "@/components/OwnSignatureInput";
import MenuItem from "@mui/material/MenuItem";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useAuth } from "@/lib/AuthContext";
import { useDialog } from "@/components/Dialog";
import { closeReasons, lineCannotService, lineHasSnEvidence, lineIsDone, linesMissingInstallDate } from "@/lib/closeRules";
import { isInstallType } from "@/lib/installType";
import { bangkokToday, fmtDate } from "@/lib/date";

// ต้องตรงกับเพดานฝั่งเซิร์ฟเวอร์ใน backend/src/domain/job.ts (คำนวณจากขีดจำกัด BSON 16 MB)
// เซิร์ฟเวอร์เป็นผู้บังคับจริง ตัวเลขชุดนี้มีไว้เพื่อเตือนผู้ใช้ตั้งแต่ก่อนกดส่ง
const MAX_PHOTOS = 20; // ตรง MAX_JOB_PHOTOS ฝั่ง backend (UAT 2026-11-16: เดิม 8)
const MAX_IMAGE_CHARS = 2_000_000; // ต่อรูป
const MAX_TOTAL_CHARS = 8_000_000; // รูปทั้งหมด + ลายเซ็น

// downscale + re-encode an image file to keep the data URL small (~100-200KB)
function compressImage(file: File, maxDim = 1024, quality = 0.6): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > height && width > maxDim) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else if (height >= width && height > maxDim) {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no canvas context"));
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("โหลดรูปไม่สำเร็จ"));
    };
    img.src = url;
  });
}

export interface JobCloseValues {
  signerName: string;
  closeNote: string;
  signature: string;
  /** FB-14 ลายเซ็นผู้ปิดงาน (ช่าง) — ผูกกับบัญชีที่เข้าสู่ระบบ */
  techSignature: string;
  photos: string[];
}

export interface JobCloseFormProps {
  busy?: boolean;
  onSubmit: (v: JobCloseValues) => void;
  onError?: (msg: string) => void;
  /** JOB-03 — เลขใบงานและเครื่องในใบงาน (ไม่ส่ง/ไม่มีเครื่อง = ปิดงานแบบรูประดับใบงานเหมือนเดิม) */
  jobId?: string;
  lines?: JobEquipmentLine[];
  /** D-10: ประเภทใบงาน — งานติดตั้งต้องระบุวันที่ติดตั้งเสร็จจริงรายเครื่อง */
  jobType?: string;
  /** CR-PM02 P2: ช่างผู้รับผิดชอบใบงาน — ให้ผู้ที่ไม่ใช่ช่างเลือกช่างผู้ทำงานจริงเมื่อบันทึกแทน */
  technicians?: Array<{ id: string; name: string }>;
  /** CR-PH01: จำนวนรูปที่บันทึกสำเร็จในคลังรูปปิดงานต่อเครื่อง */
  storeCounts?: Record<string, { SN: number; WORK: number }>;
}

type LineEvidence = { sn: string[]; work: string[] };

/** อ่านไฟล์รูปหลายไฟล์ → data URL ที่ย่อแล้ว (กันรูปใหญ่เกินและกันขนาดรวมเกิน) */
async function encodeFiles(
  files: FileList,
  room: number,
  usedChars: number,
  onError?: (msg: string) => void
): Promise<string[]> {
  const out: string[] = [];
  let used = usedChars;
  for (const f of Array.from(files).slice(0, Math.max(0, room))) {
    try {
      const data = await compressImage(f);
      if (data.length > MAX_IMAGE_CHARS) {
        onError?.("รูปนี้ใหญ่เกินไป ถ่ายใหม่หรือย่อรูปก่อน");
        continue;
      }
      if (used + data.length > MAX_TOTAL_CHARS) {
        onError?.("รูปรวมกันใหญ่เกินที่ระบบรับได้ — ลบรูปบางรูปออกก่อนเพิ่มรูปใหม่");
        break;
      }
      used += data.length;
      out.push(data);
    } catch {
      onError?.("บางรูปอ่านไม่ได้ ข้ามไป");
    }
  }
  return out;
}

/**
 * ปุ่มเพิ่มรูป 2 แบบ (TECH-02 "ถ่ายรูปหรือเลือกรูปจากอุปกรณ์"):
 *   ถ่ายรูป  = input capture="environment" เปิดกล้องหลังทันทีบนมือถือ (เดสก์ท็อปจะเปิดเลือกไฟล์ตามปกติ)
 *   คลังรูป = เลือกหลายรูปจากเครื่อง
 */
function PhotoAddTiles({
  inputId,
  working,
  workingLabel = "กำลังบันทึก…",
  onAdd,
}: {
  inputId: string;
  working: boolean;
  workingLabel?: string;
  onAdd: (files: FileList | null) => void;
}) {
  const tile = { aspectRatio: "1", flexDirection: "column", gap: 0.5, borderStyle: "dashed", minHeight: 88 } as const;
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    onAdd(e.target.files);
    e.target.value = "";
  };
  return (
    <>
      <Button component="label" variant="outlined" disabled={working} htmlFor={`${inputId}-camera`} sx={tile}>
        {working ? <CircularProgress size={22} /> : <PhotoCameraIcon />}
        <Typography component="span" variant="body2" sx={{ fontSize: 12.5, color: "inherit" }}>
          {working ? workingLabel : "ถ่ายรูป"}
        </Typography>
        <input id={`${inputId}-camera`} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      </Button>
      <Button component="label" variant="outlined" disabled={working} htmlFor={inputId} sx={tile}>
        <PhotoLibraryIcon />
        <Typography component="span" variant="body2" sx={{ fontSize: 12.5, color: "inherit" }}>
          คลังรูป
        </Typography>
        <input id={inputId} type="file" accept="image/*" multiple hidden onChange={pick} />
      </Button>
    </>
  );
}

/** กลุ่มรูปหนึ่งส่วน (รูป SN หรือรูปงาน) — "ถ่ายรูปหรือเลือกรูปจากอุปกรณ์" (TECH-02) จึงไม่บังคับกล้อง */
function PhotoGroup({
  title,
  photos,
  working,
  missing,
  inputId,
  onAdd,
  onRemove,
}: {
  title: string;
  photos: string[];
  working: boolean;
  missing: boolean;
  inputId: string;
  onAdd: (files: FileList | null) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }}>
        <Typography component="div" variant="body2" sx={{ fontWeight: 600, color: "text.primary" }}>
          {title} ({photos.length}/{MAX_PHOTOS})
        </Typography>
        {missing ? <Chip size="small" color="error" variant="outlined" label="ยังไม่มีรูป" /> : <Chip size="small" color="success" variant="outlined" label="ครบ" />}
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, 1fr)", sm: "repeat(4, 1fr)" }, gap: 1 }}>
        {photos.map((src, i) => (
          <Box key={i} sx={{ position: "relative", aspectRatio: "1", borderRadius: 1, overflow: "hidden", border: 1, borderColor: "divider" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${title} ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <IconButton
              size="small"
              aria-label={`ลบ${title}ที่ ${i + 1}`}
              onClick={() => onRemove(i)}
              disabled={working}
              sx={{ position: "absolute", top: 2, right: 2, bgcolor: "rgba(0,0,0,0.55)", color: "#fff", "&:hover": { bgcolor: "rgba(0,0,0,0.75)" } }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        ))}
        {photos.length < MAX_PHOTOS ? <PhotoAddTiles inputId={inputId} working={working} onAdd={onAdd} /> : null}
      </Box>
    </Box>
  );
}

/** VFB แถว 7 — เครื่องที่ยังไม่มี SN: อ้างอิงใบส่งสินค้าหรือ IV แทนรูป SN (ไม่บังคับจำนวนรูป) */
function NoSnRefEditor({
  lineId,
  current,
  busy,
  onSave,
  onError,
}: {
  lineId: string;
  current: JobEquipmentLine["noSnRef"];
  busy: boolean;
  onSave: (v: { kind: "DELIVERY_NOTE" | "INVOICE"; docNo: string; photos: string[] }) => void;
  onError?: (m: string) => void;
}) {
  const [kind, setKind] = useState<"DELIVERY_NOTE" | "INVOICE">(current?.kind ?? "DELIVERY_NOTE");
  const [docNo, setDocNo] = useState(current?.docNo ?? "");
  const [photos, setPhotos] = useState<string[]>([]);
  return (
    <Box sx={{ mt: 1.5, p: 1.25, border: 1, borderColor: "divider", borderRadius: 1 }} aria-label="เอกสารอ้างอิงแทน SN">
      <Typography component="div" variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
        ไม่มี SN — อ้างอิงใบส่งสินค้าหรือ IV แทนรูป SN
      </Typography>
      {current ? (
        <Typography variant="body2" sx={{ mb: 1 }}>
          บันทึกแล้ว: {current.kind === "INVOICE" ? "IV" : "ใบส่งสินค้า"} <b>{current.docNo}</b>
          {current.photos?.length ? ` · รูปเอกสาร ${current.photos.length} รูป` : ""} · โดย {current.by}
        </Typography>
      ) : null}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <TextField select size="small" label="ชนิดเอกสาร" value={kind} onChange={(e) => setKind(e.target.value as any)} sx={{ minWidth: 150 }}>
          <MenuItem value="DELIVERY_NOTE">ใบส่งสินค้า</MenuItem>
          <MenuItem value="INVOICE">ใบแจ้งหนี้ (IV)</MenuItem>
        </TextField>
        <TextField
          size="small"
          label="เลขที่เอกสาร"
          value={docNo}
          onChange={(e) => setDocNo(e.target.value)}
          inputProps={{ "aria-label": `เลขที่เอกสารอ้างอิง ${lineId}` }}
        />
        {[
          { key: "camera", label: `ถ่ายรูปเอกสาร (${photos.length})`, capture: true },
          { key: "gallery", label: "เลือกจากคลัง", capture: false },
        ].map((b) => (
          <Button key={b.key} component="label" size="small" variant="outlined" disabled={busy}>
            {b.label}
            <input
              type="file"
              accept="image/*"
              multiple={!b.capture}
              {...(b.capture ? { capture: "environment" as const } : {})}
              hidden
              onChange={async (e) => {
                const files = e.target.files;
                e.target.value = "";
                if (!files) return;
                setPhotos([...(photos ?? []), ...(await encodeFiles(files, MAX_PHOTOS - photos.length, 0, onError))]);
              }}
            />
          </Button>
        ))}
        <Button size="small" variant="contained" disabled={busy || !docNo.trim()} onClick={() => onSave({ kind, docNo: docNo.trim(), photos })}>
          บันทึกเอกสารอ้างอิง
        </Button>
      </Stack>
    </Box>
  );
}

export default function JobCloseForm({ busy, onSubmit, onError, jobId, lines = [], jobType = "", technicians = [], storeCounts = {} }: JobCloseFormProps) {
  const installJob = isInstallType(jobType);
  // CR-PM01 P1.1: ใบงาน PM — ช่างยืนยันวันที่ทำ PM จริงรายเครื่อง (ใช้เป็น PM ล่าสุด ไม่ใช้วันนัด)
  const pmJob = jobType === "PM" || jobType === "PM_CM";
  const today = bangkokToday();
  const { has, user } = useAuth();
  const dialog = useDialog();
  // VFB แถว 9: ผลรายเครื่องเปลี่ยนได้ระหว่างอยู่ในฟอร์ม (บันทึกเสร็จทีละเครื่อง) — เก็บสำเนาไว้ในฟอร์ม
  const [rows, setRows] = useState<JobEquipmentLine[]>(() => (jobId ? lines : []));
  const rowOf = (id: string) => rows.find((r) => r.id === id) ?? lines.find((r) => r.id === id);
  const patchRow = (next: JobEquipmentLine) => setRows((rs) => (rs.some((r) => r.id === next.id) ? rs.map((r) => (r.id === next.id ? next : r)) : [...rs, next]));
  // ---- JOB-03: หลักฐานรายเครื่อง (เฉพาะเครื่องที่ผูกกับคลังจริง — ตรงกับกติกาฝั่งเซิร์ฟเวอร์) ----
  const allLines = jobId ? (rows.length ? rows : lines) : [];
  const machines = allLines.filter((l) => l.equipmentId);
  const legacyRows = allLines.filter((l) => !l.equipmentId);
  const perMachine = allLines.length > 0;
  const [ev, setEv] = useState<Record<string, LineEvidence>>(() =>
    Object.fromEntries(machines.map((l) => [l.id, { sn: l.snPhotos ?? [], work: l.workPhotos ?? [] }]))
  );
  const [savingLine, setSavingLine] = useState<string | null>(null);
  // รายการเครื่องอาจมาถึงหลังฟอร์มถูกสร้าง — ถ้ายังไม่มีในสถานะของฟอร์ม ใช้รูปที่บันทึกไว้แล้วจากเซิร์ฟเวอร์
  const evOf = (id: string): LineEvidence => {
    if (ev[id]) return ev[id];
    const l = machines.find((x) => x.id === id);
    return { sn: l?.snPhotos ?? [], work: l?.workPhotos ?? [] };
  };
  const missingOf = (id: string) => {
    const e = evOf(id);
    const l = rowOf(id);
    // VFB แถว 7: เครื่องที่ยังไม่มี SN ใช้เลขใบส่งสินค้า/IV แทนรูป SN ได้
    // CR-PH01: รูปที่บันทึกสำเร็จในคลังรูปปิดงานนับเป็นหลักฐานด้วย (ไม่จำกัดจำนวนสะสม)
    const st = storeCounts[id] ?? { SN: 0, WORK: 0 };
    return { sn: !lineHasSnEvidence({ snPhotos: e.sn, noSnRef: l?.noSnRef }) && st.SN < 1, work: e.work.length + st.WORK < 1 };
  };
  // FB-23: เครื่องที่แจ้งว่าดำเนินงานไม่ได้ ไม่ต้องมีหลักฐาน และไม่ขวางการปิดใบงาน
  const skipped = (id: string) => lineCannotService((rowOf(id) ?? {}) as any);
  const incomplete = machines.filter((l) => !skipped(l.id) && (missingOf(l.id).sn || missingOf(l.id).work));
  const pending = allLines.filter((l) => !lineIsDone(rowOf(l.id) ?? l) && !skipped(l.id));
  const cannotService = async (lineId: string, serial: string) => {
    if (!jobId) return;
    const reason = await dialog.prompt({
      title: `เครื่อง ${serial || ""} ดำเนินงานไม่ได้`,
      label: "เหตุผล (บันทึกใน log และส่งต่อคิวใหม่)",
      type: "textarea",
      required: true,
      confirmLabel: "ยืนยัน — ย้ายไปเปิดคิวใหม่",
    });
    if (!reason?.trim()) return;
    setSavingLine(lineId);
    try {
      const r = await api.cannotServiceJobLine(jobId, lineId, reason.trim());
      patchRow(r);
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };

  // รายละเอียดงานที่ทำรายเครื่อง — ต้องกรอกก่อนกด "บันทึกเครื่องนี้เสร็จ" (เก็บเป็น resultNote ของเครื่อง)
  const [lineNotes, setLineNotes] = useState<Record<string, string>>({});
  // D-10: วันที่ติดตั้งเสร็จจริงรายเครื่อง — ไม่เติมค่าให้เอง ช่างต้องเลือก/ยืนยันวันที่เอง
  const [installDates, setInstallDates] = useState<Record<string, string>>({});
  // CR-PM01 P1.1: ค่าเริ่มต้น = วันนี้ (เวลาไทย) · แก้เป็นวันที่ทำจริงได้ (ไม่เกินวันนี้)
  const [serviceDates, setServiceDates] = useState<Record<string, string>>({});
  const serviceDateOf = (id: string) => serviceDates[id] ?? today;
  // CR-PM02 P2: ผู้กดไม่ใช่ช่าง (Admin บันทึกแทน) ต้องเลือกช่างผู้ทำงานจริงของใบงาน PM
  const actingForTech = pmJob && user?.role !== "tech";
  const [performers, setPerformers] = useState<Record<string, string>>({});
  const performerOf = (id: string) => performers[id] ?? (technicians.length === 1 ? technicians[0].id : "");
  // FB-10: เครื่องที่ตั้งรอบเปลี่ยนไส้กรอง — รอบที่ถึงกำหนดช่างต้องเลือกเอง (ไม่มีค่าเริ่มต้น · ระบบไม่บันทึกว่าเปลี่ยนแทนช่าง)
  const [filterPick, setFilterPick] = useState<Record<string, "yes" | "no" | "">>({});
  const filterInfoOf = (id: string) => {
    const info = (rowOf(id) ?? allLines.find((x) => x.id === id))?.equipmentInfo;
    return info && Number(info.filterChangeEveryRounds ?? 0) > 0 ? info : null;
  };
  const filterPickOf = (id: string): "yes" | "no" | "" => filterPick[id] ?? (filterInfoOf(id)?.filterChangeDue ? "" : "no");
  const filterMissing = (id: string) => pmJob && !!filterInfoOf(id) && filterPickOf(id) === "";
  const completeLine = async (lineId: string) => {
    if (!jobId) return;
    setSavingLine(lineId);
    try {
      patchRow(
        await api.completeJobLine(
          jobId,
          lineId,
          (lineNotes[lineId] ?? "").trim(),
          installJob ? (installDates[lineId] ?? "") : "",
          pmJob ? serviceDateOf(lineId) : "",
          actingForTech ? performerOf(lineId) : "",
          pmJob && filterInfoOf(lineId) && filterPickOf(lineId) !== "" ? filterPickOf(lineId) === "yes" : undefined
        )
      );
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "บันทึกเครื่องเสร็จไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };

  // D-10 / D-16: แก้วันที่ติดตั้งจริงหรือรายละเอียดงานของเครื่องที่บันทึกเสร็จแล้ว (ก่อนปิดงาน)
  const editInstallDate = async (lineId: string, serial: string, current: string) => {
    if (!jobId) return;
    const v = await dialog.prompt({
      title: `วันที่ติดตั้งเสร็จจริง · เครื่อง ${serial || ""}`,
      label: "วันที่ (YYYY-MM-DD)",
      required: true,
      defaultValue: current,
      confirmLabel: "บันทึกวันที่",
    });
    if (!v) return;
    setSavingLine(lineId);
    try {
      patchRow(await api.setJobLineInstalledOn(jobId, lineId, v.trim()));
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "บันทึกวันที่ติดตั้งไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };
  const editServiceDate = async (lineId: string, serial: string, current: string) => {
    if (!jobId) return;
    const v = await dialog.prompt({
      title: `วันที่ทำ PM จริง · เครื่อง ${serial || ""}`,
      label: "วันที่ (YYYY-MM-DD)",
      required: true,
      defaultValue: current,
      confirmLabel: "ถัดไป",
    });
    if (!v) return;
    const reason = await dialog.prompt({ title: "เหตุผลที่แก้วันที่ทำ PM", label: "เหตุผล", required: true, confirmLabel: "บันทึกวันที่" });
    if (!reason) return;
    setSavingLine(lineId);
    try {
      patchRow(await api.setJobLineServicedOn(jobId, lineId, v.trim(), reason.trim()));
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "บันทึกวันที่ทำ PM ไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };
  const editResultNote = async (lineId: string, serial: string, current: string) => {
    if (!jobId) return;
    const v = await dialog.prompt({
      title: `แก้รายละเอียดงานที่ทำ · เครื่อง ${serial || ""}`,
      label: "รายละเอียดงานที่ทำ",
      required: true,
      type: "textarea",
      defaultValue: current,
      confirmLabel: "บันทึก",
    });
    if (!v) return;
    setSavingLine(lineId);
    try {
      patchRow(await api.setJobLineResultNote(jobId, lineId, v.trim()));
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "แก้รายละเอียดไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };

  const reopenLine = async (lineId: string, serial: string) => {
    if (!jobId) return;
    const reason = await dialog.prompt({
      title: `ยกเลิกผล "เสร็จ" ของเครื่อง ${serial || ""}`,
      label: "เหตุผล",
      required: true,
      type: "textarea",
      confirmLabel: "ยกเลิกผลรายเครื่อง",
      danger: true,
    });
    if (!reason) return;
    setSavingLine(lineId);
    try {
      patchRow(await api.reopenJobLine(jobId, lineId, reason));
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "ยกเลิกผลไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };

  const saveNoSnRef = async (lineId: string, v: { kind: "DELIVERY_NOTE" | "INVOICE"; docNo: string; photos: string[] }) => {
    if (!jobId) return;
    setSavingLine(lineId);
    try {
      patchRow(await api.setJobLineNoSnRef(jobId, lineId, v));
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "บันทึกเอกสารอ้างอิงไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };

  // บันทึกทันทีที่เพิ่ม/ลบรูป — ความคืบหน้าไม่หายถ้าสัญญาณหลุดหรือปิดหน้าไปก่อน
  const saveLine = async (lineId: string, next: LineEvidence) => {
    if (!jobId) return;
    setSavingLine(lineId);
    try {
      const saved = await api.setJobLineEvidence(jobId, lineId, { snPhotos: next.sn, workPhotos: next.work });
      setEv((m) => ({ ...m, [lineId]: { sn: saved.snPhotos ?? next.sn, work: saved.workPhotos ?? next.work } }));
    } catch (e) {
      onError?.(e instanceof ApiError ? e.message : "บันทึกรูปไม่สำเร็จ");
    } finally {
      setSavingLine(null);
    }
  };

  const addLinePhotos = async (lineId: string, part: "sn" | "work", files: FileList | null) => {
    if (!files || files.length === 0) return;
    const cur = evOf(lineId);
    setSavingLine(lineId);
    const used = [...cur.sn, ...cur.work].reduce((n, p) => n + p.length, 0);
    const encoded = await encodeFiles(files, MAX_PHOTOS - cur[part].length, used, onError);
    if (!encoded.length) {
      setSavingLine(null);
      return;
    }
    await saveLine(lineId, { ...cur, [part]: [...cur[part], ...encoded].slice(0, MAX_PHOTOS) });
  };

  const removeLinePhoto = (lineId: string, part: "sn" | "work", i: number) => {
    const cur = evOf(lineId);
    void saveLine(lineId, { ...cur, [part]: cur[part].filter((_, idx) => idx !== i) });
  };

  const [photos, setPhotos] = useState<string[]>([]);
  const [signature, setSignature] = useState("");
  const [techSignature, setTechSignature] = useState("");
  const [signerName, setSignerName] = useState("");
  const [closeNote, setCloseNote] = useState("");
  const [working, setWorking] = useState(false);

  const addPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setWorking(true);
    try {
      const room = MAX_PHOTOS - photos.length;
      const list = Array.from(files).slice(0, Math.max(0, room));
      const encoded: string[] = [];
      let used = photos.reduce((n, p) => n + p.length, 0) + signature.length;
      for (const f of list) {
        try {
          const data = await compressImage(f);
          // กันรูปเดียวใหญ่เกิน และกันขนาดรวมทะลุเพดาน — บอกผู้ใช้ตรง ๆ ไม่ตัดทิ้งเงียบ ๆ
          if (data.length > MAX_IMAGE_CHARS) {
            onError?.("รูปนี้ใหญ่เกินไป ถ่ายใหม่หรือย่อรูปก่อน");
            continue;
          }
          if (used + data.length > MAX_TOTAL_CHARS) {
            onError?.("รูปรวมกันใหญ่เกินที่ระบบรับได้ — ลบรูปบางรูปออกก่อนเพิ่มรูปใหม่");
            break;
          }
          used += data.length;
          encoded.push(data);
        } catch {
          onError?.("บางรูปอ่านไม่ได้ ข้ามไป");
        }
      }
      setPhotos((p) => [...p, ...encoded].slice(0, MAX_PHOTOS));
    } finally {
      setWorking(false);
    }
  };

  const removePhoto = (i: number) => setPhotos((p) => p.filter((_, idx) => idx !== i));

  // VFB แถว 8: ลายเซ็นตรวจรับบังคับทุกครั้ง · แถว 9: ทุกเครื่องต้องบันทึกว่าเสร็จก่อน (เซิร์ฟเวอร์ตรวจซ้ำเสมอ)
  const reasons = [
    ...closeReasons({
      pending: pending.map((l) => l.serial || "—"),
      missingInstallDate: installJob ? linesMissingInstallDate(machines.map((l) => rowOf(l.id) ?? l)).map((l) => l.serial || "—") : [],
      missingEvidence: incomplete.length,
      hasSignature: signature !== "",
    }),
    ...(techSignature ? [] : ["ยังไม่มีลายเซ็นผู้ปิดงาน (ช่าง)"]),
  ];
  const canSubmit = !busy && !working && savingLine === null && reasons.length === 0;

  const totalChars = photos.reduce((n, p) => n + p.length, 0) + signature.length + techSignature.length;

  const submit = () => {
    if (pending.length) {
      onError?.(`ยังปิดใบงานไม่ได้ — มีเครื่องที่ยังไม่บันทึกว่าเสร็จ ${pending.length} เครื่อง`);
      return;
    }
    if (incomplete.length) {
      onError?.(`ยังแนบรูปไม่ครบ ${incomplete.length} เครื่อง — ต้องมีทั้งรูป SN และรูปงานที่ทำทุกเครื่อง`);
      return;
    }
    if (!signature) {
      onError?.("ต้องมีลายเซ็นตรวจรับก่อนปิดงาน");
      return;
    }
    if (!techSignature) {
      onError?.("ช่างต้องลงนามก่อนยืนยันปิดงาน");
      return;
    }
    if (totalChars > MAX_TOTAL_CHARS) {
      onError?.("รูปและลายเซ็นรวมกันใหญ่เกินที่ระบบรับได้ — ลบรูปบางรูปออกแล้วลองใหม่");
      return;
    }
    onSubmit({ signerName: signerName.trim(), closeNote: closeNote.trim(), signature, techSignature, photos });
  };

  // Redesign มือถือช่าง: รายการสิ่งที่ต้องมีก่อนปิดงาน + ความคืบหน้า (เงื่อนไขเดียวกับ reasons ด้านบน · backend ตรวจซ้ำ)
  const missingDates = installJob ? linesMissingInstallDate(machines.map((l) => rowOf(l.id) ?? l)).length : 0;
  const checklist: { label: string; ok: boolean }[] = [
    ...(allLines.length ? [{ label: `บันทึกเสร็จทุกเครื่อง (${allLines.length - pending.length}/${allLines.length})`, ok: pending.length === 0 }] : []),
    ...(machines.length ? [{ label: "รูปป้าย SN และรูปงานครบทุกเครื่อง", ok: incomplete.length === 0 }] : []),
    ...(installJob ? [{ label: "วันที่ติดตั้งครบทุกเครื่อง", ok: missingDates === 0 }] : []),
    { label: "ลายเซ็นลูกค้า", ok: signature !== "" },
    { label: "ลายเซ็นช่าง", ok: techSignature !== "" },
  ];
  const okCount = checklist.filter((c) => c.ok).length;

  return (
    <Stack spacing={2}>
      <Box data-testid="close-checklist" sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 1.5, bgcolor: "#fff" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="baseline">
          <Typography sx={{ fontWeight: 700, color: "text.primary" }}>ก่อนปิดงานต้องมี {checklist.length} อย่าง</Typography>
          <Typography variant="body2">
            ครบ {okCount} / {checklist.length}
          </Typography>
        </Stack>
        <Box sx={{ my: 1, height: 8, borderRadius: 99, bgcolor: "#e2e7ec" }} aria-hidden="true">
          <Box sx={{ width: `${(okCount / checklist.length) * 100}%`, height: 8, borderRadius: 99, bgcolor: "primary.main" }} />
        </Box>
        <Stack component="ul" spacing={0.5} sx={{ listStyle: "none", p: 0, m: 0 }}>
          {checklist.map((c) => (
            <Typography
              key={c.label}
              component="li"
              variant="body2"
              sx={{ display: "flex", gap: 1, color: c.ok ? "#14432a" : "#8a5606", fontWeight: c.ok ? 400 : 600 }}
            >
              <span aria-hidden="true">{c.ok ? "✓" : "○"}</span>
              {c.label}
            </Typography>
          ))}
        </Stack>
      </Box>
      {perMachine ? (
        <Box>
          <Typography component="div" sx={{ fontWeight: 600, color: "text.primary", mb: 1 }}>
            เครื่องในใบงาน — บันทึกเสร็จแล้ว {allLines.length - pending.length}/{allLines.length} เครื่อง
          </Typography>
          {incomplete.length ? (
            <Alert severity="warning" sx={{ mb: 1.5 }} id="job-close-missing">
              หลักฐานยังไม่ครบ — ต้องมีรูป SN (หรือเลขใบส่งสินค้า/IV กรณีไม่มี SN) และรูปงานที่ทำ:{" "}
              {incomplete
                .map((l) => {
                  const m = missingOf(l.id);
                  return `${l.serial || "—"} ขาด${[m.sn ? "รูป SN" : "", m.work ? "รูปงาน" : ""].filter(Boolean).join(" และ ")}`;
                })
                .join(" · ")}
            </Alert>
          ) : null}
          <Stack spacing={1.5}>
            {machines.map((l, idx) => {
              const row = rowOf(l.id) ?? l;
              const done = lineIsDone(row);
              const e = evOf(l.id);
              const m = missingOf(l.id);
              const saving = savingLine === l.id;
              return (
                <Paper key={l.id} variant="outlined" sx={{ p: 1.5, borderColor: done ? "success.main" : undefined }} aria-label={`หลักฐานเครื่อง ${l.serial}`}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                    <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>
                      เครื่องที่ {idx + 1}
                    </Typography>
                    <span className="code">{l.serial || "—"}</span>
                    {l.model ? <Typography component="span" variant="body2">{l.model}</Typography> : null}
                    {l.machineType ? <Chip size="small" variant="outlined" label={l.machineType} /> : null}
                    {l.needsSerial ? <Chip size="small" color="warning" variant="outlined" label="ยังไม่มี SN จริง" /> : null}
                    {done ? (
                      <Chip size="small" color="success" icon={<CheckCircleIcon />} label={`เสร็จแล้ว${row.completedBy ? ` · ${row.completedBy}` : ""}`} />
                    ) : lineCannotService(row as any) ? (
                      // FB-23: สัญลักษณ์พิเศษ — ย้ายไปคิวใหม่
                      <Chip size="small" color="error" label={`ดำเนินงานไม่ได้${(row as any).carryOverQueueNo ? ` → คิว ${(row as any).carryOverQueueNo}` : ""}`} data-testid={`line-cannot-${l.id}`} />
                    ) : (
                      <Chip size="small" variant="outlined" label="ยังไม่เสร็จ" />
                    )}
                  </Stack>
                  {lineCannotService(row as any) ? (
                    <Alert severity="warning" sx={{ mb: 1 }}>
                      เหตุผล: {(row as any).resultNote || "—"} · แจ้งโดย {(row as any).cannotServiceBy || "—"} — เครื่องนี้ไม่ต้องแนบรูปและไม่ขวางการปิดใบงาน
                      {(row as any).carryOverQueueId ? (
                        <>
                          {" · "}
                          <a href={`/service-queue/${(row as any).carryOverQueueId}`}>ดูคิวใหม่ {(row as any).carryOverQueueNo}</a>
                        </>
                      ) : " · เปิดคิวใหม่ไม่สำเร็จ — แจ้ง Admin เปิดคิวเอง"}
                    </Alert>
                  ) : null}
                  {/* D-16: เครื่องที่บันทึกเสร็จแล้วยังแก้รูปได้จนกว่าจะปิดงาน (หลักฐานต้องครบ — เซิร์ฟเวอร์ตรวจ) */}
                  {(
                    <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <PhotoGroup
                          title="รูป SN"
                          inputId={`job-close-sn-${l.id}`}
                          photos={e.sn}
                          working={saving}
                          missing={m.sn}
                          onAdd={(files) => addLinePhotos(l.id, "sn", files)}
                          onRemove={(i) => removeLinePhoto(l.id, "sn", i)}
                        />
                        {l.needsSerial ? (
                          <NoSnRefEditor
                            lineId={l.id}
                            current={row.noSnRef}
                            busy={saving}
                            onSave={(v) => saveNoSnRef(l.id, v)}
                            onError={onError}
                          />
                        ) : null}
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <PhotoGroup
                          title="รูปงานที่ทำ"
                          inputId={`job-close-work-${l.id}`}
                          photos={e.work}
                          working={saving}
                          missing={m.work}
                          onAdd={(files) => addLinePhotos(l.id, "work", files)}
                          onRemove={(i) => removeLinePhoto(l.id, "work", i)}
                        />
                      </Box>
                    </Stack>
                  )}
                  {done ? (
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                      <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                        งานที่ทำ: {row.resultNote || "—"}
                      </Typography>
                      <Button size="small" disabled={saving} onClick={() => editResultNote(l.id, l.serial, row.resultNote ?? "")}>
                        แก้รายละเอียด
                      </Button>
                    </Stack>
                  ) : (
                    <TextField
                      size="small"
                      required
                      multiline
                      minRows={2}
                      label="รายละเอียดงานที่ทำ (เครื่องนี้)"
                      placeholder="เช่น ล้างคอยล์ เปลี่ยนไส้กรอง ตรวจเช็คระบบน้ำ"
                      value={lineNotes[l.id] ?? ""}
                      onChange={(ev2) => setLineNotes((n) => ({ ...n, [l.id]: ev2.target.value }))}
                      inputProps={{ maxLength: 500, "aria-label": `รายละเอียดงานที่ทำ ${l.serial}` }}
                      sx={{ mt: 1.5 }}
                      fullWidth
                    />
                  )}
                  {installJob ? (
                    done ? (
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                        {row.installedOn ? (
                          <Typography variant="body2">ติดตั้งเสร็จจริง: <span className="mono">{fmtDate(row.installedOn)}</span></Typography>
                        ) : (
                          <Alert severity="warning" sx={{ py: 0 }}>ยังไม่ระบุวันที่ติดตั้งเสร็จจริง — ปิดงานไม่ได้จนกว่าจะระบุ</Alert>
                        )}
                        <Button size="small" disabled={saving} onClick={() => editInstallDate(l.id, l.serial, row.installedOn ?? "")}>
                          {row.installedOn ? "แก้วันที่ติดตั้ง" : "ระบุวันที่ติดตั้ง"}
                        </Button>
                      </Stack>
                    ) : (
                      <DateField
                        size="small"
                        required
                        
                        label="วันที่ติดตั้งเสร็จจริง"
                        value={installDates[l.id] ?? ""}
                        onChange={(ev2) => setInstallDates((d) => ({ ...d, [l.id]: ev2.target.value }))}
                        InputLabelProps={{ shrink: true }}
                        inputProps={{ max: today, "aria-label": `วันที่ติดตั้งเสร็จจริง ${l.serial}` }}
                        helperText="วันที่ติดตั้งจริง (ใช้เป็นฐานรอบ PM) — ไม่ใช่วันที่ส่งข้อมูล"
                        sx={{ mt: 1.5 }}
                      />
                    )
                  ) : null}
                  {pmJob ? (
                    done ? (
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                        {row.servicedOn ? (
                          <Typography variant="body2" data-testid={`serviced-on-${l.id}`}>
                            ทำ PM จริง: <span className="mono">{fmtDate(row.servicedOn)}</span>
                          </Typography>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            ไม่มีวันที่ทำ PM จริง (บันทึกก่อนมีช่องนี้) — ระบบใช้วันที่บันทึกเครื่องเสร็จ
                          </Typography>
                        )}
                        <Button size="small" disabled={saving} onClick={() => editServiceDate(l.id, l.serial, row.servicedOn ?? today)}>
                          แก้วันที่ทำ PM
                        </Button>
                      </Stack>
                    ) : (
                      <DateField
                        size="small"
                        required
                        
                        label="วันที่ทำ PM จริง"
                        value={serviceDateOf(l.id)}
                        onChange={(ev2) => setServiceDates((d) => ({ ...d, [l.id]: ev2.target.value }))}
                        InputLabelProps={{ shrink: true }}
                        inputProps={{ max: today, "aria-label": `วันที่ทำ PM จริง ${l.serial}`, "data-testid": `service-date-${l.id}` }}
                        helperText="ใช้เป็น PM ล่าสุดของเครื่อง — ไม่ใช่วันนัด"
                        sx={{ mt: 1.5 }}
                      />
                    )
                  ) : null}
                  {pmJob && !done && filterInfoOf(l.id) ? (
                    <TextField
                      select
                      size="small"
                      label="ไส้กรอง"
                      value={filterPickOf(l.id)}
                      onChange={(ev2) => setFilterPick((p) => ({ ...p, [l.id]: ev2.target.value as "yes" | "no" | "" }))}
                      required={!!filterInfoOf(l.id)?.filterChangeDue}
                      error={filterMissing(l.id)}
                      SelectProps={{ native: true }}
                      InputLabelProps={{ shrink: true }}
                      inputProps={{ "data-testid": `filter-changed-${l.id}` }}
                      helperText={filterInfoOf(l.id)?.filterNote ?? ""}
                      sx={{ mt: 1.5, mr: 1.5, minWidth: 220 }}
                    >
                      {filterInfoOf(l.id)?.filterChangeDue ? <option value="">— ถึงรอบเปลี่ยน: เลือกว่าทำจริงหรือไม่ —</option> : null}
                      <option value="yes">เปลี่ยนไส้กรองแล้ว</option>
                      <option value="no">ยังไม่ได้เปลี่ยนไส้กรอง</option>
                    </TextField>
                  ) : null}
                  {pmJob && done && typeof row.filterChanged === "boolean" ? (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      ไส้กรอง: {row.filterChanged ? "เปลี่ยนแล้ว" : "ยังไม่ได้เปลี่ยน"}
                    </Typography>
                  ) : null}
                  {actingForTech && !done ? (
                    <TextField
                      select
                      size="small"
                      required
                      label="ช่างผู้ทำงานจริง"
                      value={performerOf(l.id)}
                      onChange={(ev2) => setPerformers((p) => ({ ...p, [l.id]: ev2.target.value }))}
                      SelectProps={{ native: true }}
                      InputLabelProps={{ shrink: true }}
                      inputProps={{ "data-testid": `performer-${l.id}` }}
                      helperText="คุณกำลังบันทึกแทนช่าง — เลือกช่างที่ทำงานจริง"
                      sx={{ mt: 1.5, minWidth: 220 }}
                    >
                      <option value="">— เลือกช่าง —</option>
                      {technicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </TextField>
                  ) : null}
                  {done && row.performedBy ? (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      ช่างผู้ทำงานจริง: {row.performedBy}
                      {row.completedBy && row.completedBy !== row.performedBy ? ` · บันทึกโดย ${row.completedBy}` : ""}
                    </Typography>
                  ) : null}
                  {done && row.noSnRef ? (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      อ้างอิงแทน SN: {row.noSnRef.kind === "INVOICE" ? "IV" : "ใบส่งสินค้า"} {row.noSnRef.docNo}
                    </Typography>
                  ) : null}
                  <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                    {done ? (
                      has("jobs:edit") ? (
                        <Button size="small" variant="outlined" color="warning" disabled={saving} onClick={() => reopenLine(l.id, l.serial)}>
                          ยกเลิกผลเครื่องนี้
                        </Button>
                      ) : null
                    ) : lineCannotService(row as any) ? null : (
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        disabled={saving || m.sn || m.work || !(lineNotes[l.id] ?? "").trim() || (installJob && !(installDates[l.id] ?? "")) || (pmJob && !serviceDateOf(l.id)) || (actingForTech && !performerOf(l.id)) || filterMissing(l.id)}
                        onClick={() => completeLine(l.id)}
                        aria-label={saving ? undefined : `บันทึกเครื่องนี้เสร็จ ${l.serial}`} // QA-006 (WCAG 2.5.3)
                      >
                        {saving ? "กำลังบันทึก…" : "บันทึกเครื่องนี้เสร็จ"}
                      </Button>
                    )}
                    {/* FB-23: งานหลายเครื่อง — แจ้งเครื่องที่ดำเนินงานไม่ได้ ระบบย้ายไปเปิดคิวใหม่ (ขั้นจัดช่าง) อ้างอิง JN นี้ */}
                    {!done && !lineCannotService(row as any) && allLines.length > 1 && has("jobs:record_result") ? (
                      <Button size="small" variant="outlined" color="error" disabled={saving} onClick={() => cannotService(l.id, l.serial)} data-testid={`line-cannot-btn-${l.id}`}>
                        ไม่สามารถดำเนินงานได้
                      </Button>
                    ) : null}
                  </Stack>
                </Paper>
              );
            })}
            {legacyRows.map((l) => {
              const row = rowOf(l.id) ?? l;
              const done = lineIsDone(row);
              return (
                <Paper key={l.id} variant="outlined" sx={{ p: 1.5 }} aria-label={`รายการเดิม ${l.serial}`}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography component="span" variant="body2">รายการเดิม (ยังไม่ผูกเครื่องในคลัง)</Typography>
                    <span className="code">{l.serial || "—"}</span>
                    {done ? <Chip size="small" color="success" label="เสร็จแล้ว" /> : <Chip size="small" variant="outlined" label="ยังไม่เสร็จ" />}
                    {done ? null : (
                      <Button size="small" variant="contained" color="success" disabled={savingLine === l.id} onClick={() => completeLine(l.id)}>
                        บันทึกเสร็จ
                      </Button>
                    )}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </Box>
      ) : null}

      <Box>
        <Typography component="div" sx={{ fontWeight: 600, color: "text.primary", mb: 1 }}>
          {perMachine ? "รูปหน้างานเพิ่มเติม (ไม่บังคับ)" : "รูปหน้างาน"} ({photos.length}/{MAX_PHOTOS})
          {totalChars > 0 ? (
            <Typography component="span" variant="body2" sx={{ ml: 1 }}>
              ~{(totalChars / 1_000_000).toFixed(1)} MB จากที่รับได้ {MAX_TOTAL_CHARS / 1_000_000} MB
            </Typography>
          ) : null}
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "repeat(3, 1fr)", sm: "repeat(4, 1fr)" },
            gap: 1,
          }}
        >
          {photos.map((src, i) => (
            <Box
              key={i}
              sx={{ position: "relative", aspectRatio: "1", borderRadius: 1, overflow: "hidden", border: 1, borderColor: "divider" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`รูปหน้างาน ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <IconButton
                size="small"
                aria-label={`ลบรูปที่ ${i + 1}`}
                onClick={() => removePhoto(i)}
                sx={{ position: "absolute", top: 2, right: 2, bgcolor: "rgba(0,0,0,0.55)", color: "#fff", "&:hover": { bgcolor: "rgba(0,0,0,0.75)" } }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <PhotoAddTiles inputId="job-close-photos" working={working} workingLabel="กำลังย่อรูป…" onAdd={addPhotos} />
          ) : null}
        </Box>
      </Box>

      <Box>
        <Typography component="div" sx={{ fontWeight: 600, color: "text.primary", mb: 1 }}>
          ลายเซ็นตรวจรับ{" "}
          <Box component="span" sx={{ color: "error.main" }} aria-hidden>
            *
          </Box>
        </Typography>
        <SignaturePad onChange={setSignature} />
        {!signature ? (
          <FormHelperText>ต้องมีลายเซ็นตรวจรับทุกครั้งก่อนปิดงาน</FormHelperText>
        ) : null}
      </Box>

      <TextField
        label="ชื่อผู้เซ็นรับงาน"
        value={signerName}
        onChange={(e) => setSignerName(e.target.value)}
        placeholder="ชื่อลูกค้า"
      />

      {/* FB-14: ลายเซ็นผู้ปิดงาน — ชื่อมาจากบัญชีที่เข้าสู่ระบบ เลือกเป็นชื่อช่างคนอื่นไม่ได้ */}
      <Box data-testid="tech-signature">
        <Typography component="div" sx={{ fontWeight: 600, color: "text.primary", mb: 0.5 }}>
          ลายเซ็นผู้ปิดงาน (ช่าง){" "}
          <Box component="span" sx={{ color: "error.main" }} aria-hidden>
            *
          </Box>
        </Typography>
        <Typography variant="body2" sx={{ mb: 1 }}>
          ลงนามในนาม <strong>{user?.name ?? "—"}</strong> (บัญชีที่เข้าสู่ระบบ) — ระบบบันทึก User ID เวลา และข้อมูลการปิดงานชุดนี้คู่กับลายเซ็น
        </Typography>
        {/* FB-01: ช่างใช้ลายเซ็นที่บันทึกไว้ของตนเองได้ (ลายเซ็นลูกค้ายังต้องเซ็นสดเสมอ) */}
        <OwnSignatureInput onChange={setTechSignature} hint="ช่างผู้ปิดงานเซ็นในกรอบด้านบน" />
        {!techSignature ? <FormHelperText>ต้องลงนามก่อนยืนยันปิดงาน</FormHelperText> : null}
      </Box>
      <TextField
        label="หมายเหตุการปิดงาน"
        value={closeNote}
        onChange={(e) => setCloseNote(e.target.value)}
        placeholder="สรุปงานที่ทำ / สภาพเครื่อง ฯลฯ"
        multiline
        minRows={3}
      />

      {reasons.length ? (
        <Alert severity="info" id="job-close-reasons">
          ยังปิดใบงานไม่ได้:
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </Box>
        </Alert>
      ) : null}
      <Button
        variant="contained"
        size="large"
        fullWidth
        onClick={submit}
        disabled={!canSubmit}
        startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <TaskAltIcon />}
      >
        {busy ? "กำลังปิดงาน…" : "ปิดงาน + บันทึกหลักฐาน"}
      </Button>
    </Stack>
  );
}
