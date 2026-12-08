"use client";

import FilterUnitField from "@/components/FilterUnitField";
import { fmtDate } from "@/lib/date";
import { useEffect, useState } from "react";
import DateField from "@/components/DateField";
import EquipmentModelFields, { LEGACY_MACHINE_TYPES, loadEquipmentModelRows } from "@/components/EquipmentModelFields";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import type {
  JobEquipmentInput,
  JobEquipmentLine,
  JobEquipmentLineFields,
  LinePmMode,
  MachinePickItem,
  MachineType,
  Options,
} from "@/lib/types";
import MachinePicker from "@/components/MachinePicker";
import { machinePickRule } from "@/lib/machinePickRule";
import LineContractSelect from "@/components/LineContractSelect";
import Grid from "@mui/material/Grid2";
import MenuItem from "@mui/material/MenuItem";
import EditNoteIcon from "@mui/icons-material/EditNote";
import { NeedsSerialBadge } from "@/components/EquipmentBadges";
import { useAuth } from "@/lib/AuthContext";
import { costSnapshotNeedsValue, costSnapshotText, installChargeNeedsCapture, installChargeText } from "@/lib/installPrice";
import { legacyMachineShown } from "@/lib/jobView";
import { useDialog } from "@/components/Dialog";
import { useToast } from "@/components/Toast";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import { WomsFormSection } from "@/components/woms";
import { lineFieldIssues, rentalTermText, warrantyAllowed } from "@/lib/jobLineRules";
import { matchesQuery, typeOptionsForModel, type CascadeValue, type MasterRow, type TextOption } from "@/lib/equipmentModelCascade";
import NumberInput from "@/components/NumberInput";

/**
 * "อุปกรณ์ในใบงาน" — ใช้ได้ทั้งตอนเปิดงานใหม่และตอนแก้ใบงานเดิม
 *
 * โหมด create : เก็บรายการไว้ในหน้าเว็บก่อน แล้วส่งไปพร้อมตอนกดบันทึกเปิดงาน
 * โหมด edit   : เรียก API ทันทีทีละรายการ แล้วให้หน้าแม่โหลดข้อมูลใหม่จาก backend
 *
 * กติกาที่ backend เป็นเจ้าของ (หน้าเว็บไม่ทำซ้ำ):
 *   filterUnit · model · equipmentCount · การออกเลข TMP · การปฏิเสธ serial ที่ไม่มีในคลัง
 */

export interface PendingItem extends JobEquipmentInput {
  /** key ชั่วคราวสำหรับ React เท่านั้น */
  key: string;
  /** ข้อความที่ใช้แสดงในรายการก่อนบันทึก */
  displaySerial: string;
  displayModel: string;
  hasRealSerial: boolean;
}

export interface JobEquipmentSectionProps {
  mode: "create" | "edit";
  /** ประเภทงานปัจจุบัน — ใช้แสดงเฉพาะช่องที่เกี่ยวข้อง (ประกันบริษัทเฉพาะติดตั้งขาย · AT-04) */
  jobType?: string;
  options: Options;
  canEdit: boolean;
  /** เหตุผลที่แก้ไม่ได้ (เช่น ใบงานปิดแล้ว) — แสดงให้ผู้ใช้เข้าใจว่าทำไมไม่มีปุ่ม */
  readOnlyReason?: string;
  /** โหมด edit */
  jobId?: string;
  lines?: JobEquipmentLine[];
  /** ข้อมูลเดิมของใบงานเก่าที่ยังไม่มีแถวเชื่อม */
  legacy?: { filterUnit: string; model: string };
  /** โหมด create */
  pending?: PendingItem[];
  onPendingChange?: (items: PendingItem[]) => void;
  /** หัวการ์ด (ค่าเริ่มต้น "อุปกรณ์ในใบงาน") — หน้าใบงานใช้ "รายละเอียดเครื่อง" ตาม JOB-02 */
  title?: string;
  /** ป้ายนำหน้าหัวการ์ด (หน้าเปิดงาน: ป้ายเลขขั้น 4 ตาม design) */
  titlePrefix?: React.ReactNode;
  /** เนื้อหาเพิ่มท้ายการ์ด (เช่น ช่องข้อความรุ่น/เครื่องกรองของฟอร์มเปิดงาน) */
  footer?: React.ReactNode;
  /** โหมด edit — ให้หน้าแม่โหลดข้อมูลใหม่ทั้งใบ */
  onChanged?: () => void | Promise<void>;
  /** FB-11: ลูกค้า/สาขาของใบงาน — ใช้กรองเครื่องที่เลือกได้ตามประเภทงาน (ไม่ส่ง = ใบงานยังไม่ผูกลูกค้า) */
  customerId?: string;
  siteId?: string;
}

let seq = 0;
const nextKey = () => `p${++seq}`;

/** P14: ผลจัดเครื่องอัตโนมัติที่ backend แนบมากับการเพิ่มเครื่องเข้าใบงาน */
type JobEquipmentAutoAllocation =
  | { status: "NO_LINES" }
  | { status: "ALLOCATED"; lineId: string; label: string }
  | { status: "NO_MATCH"; pending: string[] }
  | { status: "FAILED"; label: string; message: string };

// ---------------------------------------------------------------------------
// ข้อมูลรายเครื่อง (JOB-01 / BR-01.3): ประเภทเครื่อง เครื่องกรอง ประกันบริษัท PM ส่วนลดค่าติดตั้ง
// ---------------------------------------------------------------------------
// D-18: ป้ายตาม mockup SCR-JOB-001 ("แถม", "PM แถมกี่รอบ", "วันเริ่มนับประกัน")
const PM_MODE_LABEL: Record<Exclude<LinePmMode, "">, string> = { PACKAGE: "แถม", RENTAL: "แบบเช่า" };

function fieldsOf(l: Partial<JobEquipmentLineFields>): JobEquipmentLineFields {
  return {
    machineType: (l.machineType ?? "") as MachineType,
    filterUnit: l.filterUnit ?? "",
    warrantyMonths: Number(l.warrantyMonths ?? 0) || 0,
    warrantyStart: l.warrantyStart ?? "",
    pmMode: (l.pmMode ?? "") as LinePmMode,
    pmRounds: Number(l.pmRounds ?? 0) || 0,
    pmEveryMonths: Number(l.pmEveryMonths ?? 0) || 0,
    pmYears: Number(l.pmYears ?? 0) || 0,
    pmMonths: Number(l.pmMonths ?? 0) || 0,
    installDiscount: Number(l.installDiscount ?? 0) || 0,
    note: l.note ?? "",
  };
}

/** FB-04: ข้อมูลเครื่องจากคลังที่ส่งต่อมาใบงาน (อ่านอย่างเดียว) */
function stockInfoText(i: JobEquipmentLine["equipmentInfo"]): string {
  if (!i) return "";
  const parts: string[] = [];
  if (i.filterUnit) parts.push(`เครื่องกรอง ${i.filterUnit}`);
  if (i.pmMode === "PACKAGE") parts.push(`PM แถม ${i.pmPackageRoundsTotal} รอบ (เหลือ ${i.pmPackageRemaining})${i.pmEveryMonths ? ` ทุก ${i.pmEveryMonths} เดือน` : ""}`);
  else if (i.pmMode === "RENTAL") parts.push(`PM เช่า ${rentalTermText(i.pmRentalMonths, i.pmRentalYears)}${i.pmEveryMonths ? ` ทุก ${i.pmEveryMonths} เดือน` : ""}`);
  else if (i.pmEveryMonths) parts.push(`PM ทุก ${i.pmEveryMonths} เดือน`);
  if (i.companyWarrantyMonths) parts.push(`ประกันบริษัท ${i.companyWarrantyMonths} เดือน${i.companyWarrantyStart ? ` เริ่ม ${fmtDate(i.companyWarrantyStart)}` : ""}${i.companyWarrantyEnd ? ` ถึง ${fmtDate(i.companyWarrantyEnd)}` : ""}`);
  return parts.join(" · ");
}

/** สรุปข้อมูลรายเครื่องเป็นข้อความสั้น (แสดงใต้แถว) */
function fieldsSummary(f: JobEquipmentLineFields): string {
  const parts: string[] = [];
  if (f.machineType) parts.push(f.machineType);
  if (f.filterUnit) parts.push(`เครื่องกรอง ${f.filterUnit}`);
  if (f.warrantyMonths) parts.push(`ประกัน ${f.warrantyMonths} เดือน${f.warrantyStart ? ` เริ่ม ${fmtDate(f.warrantyStart)}` : ""}`);
  if (f.pmMode === "PACKAGE") parts.push(`PM Package ${f.pmRounds} รอบ ทุก ${f.pmEveryMonths} เดือน`);
  if (f.pmMode === "RENTAL") parts.push(`PM เช่า ${rentalTermText(f.pmMonths, f.pmYears)} ทุก ${f.pmEveryMonths} เดือน`);
  if (f.installDiscount) parts.push(`ส่วนลดติดตั้ง ${f.installDiscount.toLocaleString("th-TH")} บาท`);
  return parts.join(" · ");
}

function LineFieldsEditor({
  value,
  busy,
  onSave,
  onCancel,
  saveLabel,
  jobType = "",
  model = "",
}: {
  jobType?: string;
  /** EQ-02: รุ่นของรายการ (มาจากเครื่องในคลัง · แก้ที่ใบงานไม่ได้) — ใช้จำกัดประเภทให้ตรงกับ master */
  model?: string;
  value: JobEquipmentLineFields;
  busy?: boolean;
  onSave: (v: JobEquipmentLineFields) => void;
  onCancel: () => void;
  saveLabel: string;
}) {
  const [f, setF] = useState<JobEquipmentLineFields>(value);
  // ช่องตัวเลขเก็บเป็นข้อความระหว่างพิมพ์ แปลงตอนบันทึก (backend ตรวจซ้ำเสมอ)
  const [nums, setNums] = useState({
    warrantyMonths: String(value.warrantyMonths || ""),
    pmRounds: String(value.pmRounds || ""),
    pmEveryMonths: String(value.pmEveryMonths || ""),
    pmMonths: String(value.pmMonths || (value.pmYears ? value.pmYears * 12 : "") || ""),
    installDiscount: String(value.installDiscount || ""),
  });
  const num = (k: keyof typeof nums, label: string, extra?: object) => (
    <NumberInput
      label={label}
      value={nums[k]}
      onValueChange={(t) => setNums((n) => ({ ...n, [k]: t }))}
      {...extra}
    />
  );
  // ยังไม่เลือกประเภทงาน (หน้าเปิดงานใหม่) → แสดงช่องประกันไว้ก่อนและไม่ล้างค่า — ตรวจอีกครั้งตอนส่ง
  const showWarranty = !jobType || warrantyAllowed(jobType);
  const [issue, setIssue] = useState<string | null>(null);
  // D-07A / EQ-02: ประเภทเครื่อง = ประเภทระบบเดิม + ประเภทใน Equipment Model Master (เช่น ตู้ฟรีส)
  //   รุ่นของรายการอยู่ใน master → เฉพาะประเภทของรุ่นนั้น (backend ปฏิเสธประเภทที่ขัด) · ค่าเดิมนอกรายการ = ข้อมูลเดิม
  const [masterRows, setMasterRows] = useState<MasterRow[]>([]);
  useEffect(() => {
    let alive = true;
    void loadEquipmentModelRows().then((rows) => alive && setMasterRows(rows));
    return () => {
      alive = false;
    };
  }, []);
  const typeOpts: TextOption[] = typeOptionsForModel(model, masterRows, f.machineType, LEGACY_MACHINE_TYPES);
  const save = () => {
    const next: JobEquipmentLineFields = {
      ...f,
      // งานที่ไม่ใช่ติดตั้งขายไม่มีช่องประกัน — ค่าที่ค้างจากการเปลี่ยนประเภทงานถูกล้าง
      warrantyMonths: showWarranty ? Math.floor(Number(nums.warrantyMonths || 0)) : 0,
      warrantyStart: showWarranty ? f.warrantyStart : "",
      pmRounds: f.pmMode === "PACKAGE" ? Math.floor(Number(nums.pmRounds || 0)) : 0,
      pmEveryMonths: f.pmMode ? Math.floor(Number(nums.pmEveryMonths || 0)) : 0,
      pmMonths: f.pmMode === "RENTAL" ? Math.floor(Number(nums.pmMonths || 0)) : 0,
      pmYears: 0,
      installDiscount: Number(nums.installDiscount || 0),
    };
    const issues = jobType ? lineFieldIssues(jobType, next) : lineFieldIssues("INSTALL_SALE", next);
    if (issues.length) {
      setIssue(issues.map((i) => i.message).join(" · "));
      return;
    }
    setIssue(null);
    onSave(next);
  };
  return (
    <Box sx={{ mt: 1, p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 12, sm: 4 }}>
          {/* EQ-02: Searchable Dropdown — เลือกได้เฉพาะประเภทระบบ + ประเภทใน master · ค่าเดิมนอกรายการแสดงเป็นข้อมูลเดิม */}
          <Autocomplete<TextOption>
            id="job-line-machineType"
            options={typeOpts}
            value={typeOpts.find((o) => o.value === f.machineType) ?? null}
            openOnFocus
            autoHighlight
            getOptionLabel={(o) => o.value}
            isOptionEqualToValue={(a, b) => a.value === b.value}
            filterOptions={(opts, st) => opts.filter((o) => matchesQuery(o.value, st.inputValue))}
            noOptionsText="ไม่พบรายการในข้อมูลหลัก"
            renderOption={(props, o) => (
              <li {...props} key={o.value}>
                {o.value}
                {o.legacy ? <span style={{ marginLeft: 8, opacity: 0.6, fontSize: "0.85em" }}> (ข้อมูลเดิม · ไม่อยู่ในรายการ)</span> : null}
              </li>
            )}
            onChange={(_, o) => setF((x) => ({ ...x, machineType: (o?.value ?? "") as MachineType }))}
            renderInput={(params) => (
              <TextField
                {...params}
                label="ประเภทเครื่อง"
                placeholder="พิมพ์ค้นหาหรือเลือก"
                helperText={
                  f.machineType === "อื่น ๆ"
                    ? "ระบุรายละเอียดในหมายเหตุ"
                    : typeOpts.some((o) => o.legacy && o.value === f.machineType)
                      ? "ประเภทเดิมของเครื่องนี้ ไม่อยู่ในรายการ"
                      : model && masterRows.length && typeOpts.length < 3
                        ? `ประเภทตามรุ่น ${model} ในข้อมูลหลัก`
                        : " "
                }
                inputProps={{ ...params.inputProps, "data-testid": "job-line-machine-type" }}
              />
            )}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <FilterUnitField value={f.filterUnit} onChange={(v) => setF((x) => ({ ...x, filterUnit: v }))} />
        </Grid>
        {showWarranty ? (
          <>
            <Grid size={{ xs: 6, sm: 3 }}>{num("warrantyMonths", "ประกันบริษัท (เดือน)")}</Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <DateField
                label="วันเริ่มนับประกัน"
                
                value={f.warrantyStart}
                onChange={(e) => setF((x) => ({ ...x, warrantyStart: e.target.value }))}
                InputLabelProps={{ shrink: true }}
                helperText="เว้นว่าง = ระบบเริ่มนับประกัน ETE จากวันติดตั้งจริงตอนปิดงาน"
              />
            </Grid>
          </>
        ) : null}
        <Grid size={{ xs: 12, sm: 6 }}>{num("installDiscount", "ส่วนลดค่าติดตั้ง (บาท)")}</Grid>
        <Grid size={{ xs: 12, sm: 3 }}>
          <TextField
            select
            label="PM ของเครื่อง"
            value={f.pmMode}
            onChange={(e) => setF((x) => ({ ...x, pmMode: e.target.value as LinePmMode }))}
          >
            <MenuItem value="">— ไม่มี —</MenuItem>
            <MenuItem value="PACKAGE">{PM_MODE_LABEL.PACKAGE}</MenuItem>
            <MenuItem value="RENTAL">{PM_MODE_LABEL.RENTAL}</MenuItem>
          </TextField>
        </Grid>
        {f.pmMode === "PACKAGE" ? <Grid size={{ xs: 6, sm: 3 }}>{num("pmRounds", "PM แถมกี่รอบ")}</Grid> : null}
        {f.pmMode === "RENTAL" ? <Grid size={{ xs: 6, sm: 3 }}>{num("pmMonths", "ระยะสัญญา (เดือน)")}</Grid> : null}
        {f.pmMode ? <Grid size={{ xs: 6, sm: 3 }}>{num("pmEveryMonths", "ทุกกี่เดือน")}</Grid> : null}
        <Grid size={12}>
          <TextField label="หมายเหตุเครื่องนี้" value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} />
        </Grid>
      </Grid>
      {issue ? (
        <Alert severity="error" role="alert" sx={{ mt: 1.5 }}>
          {issue}
        </Alert>
      ) : null}
      <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
        <Button variant="contained" onClick={save} disabled={busy}>
          {busy ? "กำลังบันทึก…" : saveLabel}
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          ยกเลิก
        </Button>
      </Stack>
    </Box>
  );
}

export default function JobEquipmentSection({
  mode,
  jobType = "",
  options,
  canEdit,
  readOnlyReason,
  jobId,
  lines = [],
  legacy,
  pending = [],
  onPendingChange,
  onChanged,
  title = "อุปกรณ์ในใบงาน",
  titlePrefix,
  footer,
  customerId = "",
  siteId = "",
}: JobEquipmentSectionProps) {
  const dialog = useDialog();
  const toast = useToast();
  const { has } = useAuth();
  // SCR-JOB-001 "+ เพิ่มเครื่องใหม่" มีช่อง SN (ระบุภายหลังได้) — ใส่ SN = สร้างเครื่องในคลังด้วย SN จริง (ต้องมีสิทธิ์สร้างเครื่อง)
  const canCreateMachine = has("equipment:create");
  const [newSerial, setNewSerial] = useState("");
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"pick" | "noserial">("pick");
  // EQ-02: แท็บ "เพิ่มเครื่องใหม่" — ประเภท → หมวดหมู่ (กรอง) → รุ่น จาก Equipment Model Master (ไม่รับข้อความพิมพ์เอง)
  //   รายการใบงาน/เครื่องที่สร้างจากใบงานไม่บันทึกหมวดหมู่ (backend ไม่มีฟิลด์) — หมวดหมู่ใช้กรองรุ่นเท่านั้น
  const [newMachine, setNewMachine] = useState<CascadeValue>({ machineType: "", category: "", model: "" });
  const [newMasterId, setNewMasterId] = useState("");
  const model = newMachine.model;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // แถวที่กำลังแก้ข้อมูลรายเครื่อง (key ของ pending หรือ id ของแถว)
  const [editing, setEditing] = useState<string | null>(null);
  // FB-05: เครื่องรุ่นเดียวกันที่ยังไม่มี SN ในคลัง — เตือนก่อนสร้างเครื่องชั่วคราวใหม่
  const [pendingSameModel, setPendingSameModel] = useState<MachinePickItem[]>([]);
  // dependency ต้องเป็นค่าคงที่ (string) — `lines = []` / `pending = []` เป็น array ใหม่ทุกครั้งที่ render
  // ถ้าใส่ array ตรง ๆ effect จะวนไม่จบ (setState → render → effect) และ router ของ Next ค้าง กดเมนูอื่นไม่ไป
  const takenKey = (mode === "create" ? pending.map((p) => p.equipmentId ?? "") : lines.map((l) => l.equipmentId)).filter(Boolean).join(",");
  useEffect(() => {
    const m = model.trim();
    if (!open || tab !== "noserial" || !m) {
      setPendingSameModel((prev) => (prev.length ? [] : prev));
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      api
        .equipmentPicker({ model: m, serialState: "TEMP", limit: 20 })
        .then((r) => {
          if (!alive) return;
          const taken = new Set(takenKey.split(",").filter(Boolean));
          setPendingSameModel(r.items.filter((e) => !taken.has(e.id)));
        })
        .catch(() => alive && setPendingSameModel((prev) => (prev.length ? [] : prev)));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [model, open, tab, takenKey]);

  const pickRule = machinePickRule(jobType, customerId, siteId, mode === "create");
  const count = mode === "create" ? pending.length : lines.length;
  // ใบงานเก่าที่ยังไม่มีแถวเชื่อม แต่มีข้อความเครื่องเดิมอยู่ — D-01: รุ่นอย่างเดียว (ไม่มี serial) ก็ต้องแสดง
  const legacyOnly = mode === "edit" && legacyMachineShown(lines.length, legacy);
  // D-01: ข้อความรุ่น/เครื่องกรองระดับใบงานที่ผู้เปิดงานกรอกเอง (ไม่ใช่ serial ของแถวเครื่อง) — แสดงไว้ ไม่หายจากหน้าใบงาน
  const jobLevelText =
    mode === "edit" && lines.length > 0
      ? [legacy?.model ?? "", legacy?.filterUnit && !lines.some((l) => l.serial === legacy.filterUnit) ? legacy.filterUnit : ""].filter(Boolean)
      : [];

  const reset = () => {
    setNewMachine({ machineType: "", category: "", model: "" });
    setNewMasterId("");
    setNote("");
    setError(null);
  };
  // EQ-02: payload เครื่องใหม่ — ส่งเฉพาะฟิลด์ที่ API รองรับ (model · machineType · modelMasterId · note) ไม่ส่งหมวดหมู่
  const newMachinePayload = (): JobEquipmentInput => ({
    model: newMachine.model.trim(),
    note: note.trim(),
    ...(newMachine.machineType ? { machineType: newMachine.machineType as MachineType } : {}),
    ...(newMasterId ? { modelMasterId: newMasterId } : {}),
  });

  // เพิ่มรายการ — โหมด create เก็บไว้ในหน้าเว็บ, โหมด edit ยิง API ทันที
  const add = async (input: JobEquipmentInput, display: { serial: string; model: string; real: boolean }) => {
    setError(null);
    if (mode === "create") {
      const dupe = pending.some(
        (p) =>
          (input.equipmentId && p.equipmentId === input.equipmentId) ||
          (input.serial && p.serial?.toLowerCase() === input.serial.toLowerCase())
      );
      if (dupe) {
        setError("เครื่องนี้อยู่ในรายการแล้ว");
        return;
      }
      onPendingChange?.([
        ...pending,
        {
          key: nextKey(),
          ...input,
          displaySerial: display.serial,
          displayModel: display.model,
          hasRealSerial: display.real,
        },
      ]);
      setOpen(false);
      reset();
      return;
    }

    if (!jobId) return;
    setBusy(true);
    try {
      const added = (await api.addJobEquipment(jobId, input)) as unknown as { allocation?: JobEquipmentAutoAllocation };
      await onChanged?.();
      setOpen(false);
      reset();
      // P14: ใบงานจากคิวที่มีรายการเครื่องที่ต้องการ — แจ้งผลการจัดเครื่องอัตโนมัติ (ไม่ตรงรายการ = ปิดงานติดตั้งยังไม่ได้)
      const a = added?.allocation;
      if (a?.status === "ALLOCATED") toast.success(`จัดเครื่องเข้ารายการ "${a.label}" แล้ว`);
      else if (a?.status === "NO_MATCH" || a?.status === "FAILED") {
        // ข้อความค้างไว้ในการ์ด (toast หายเร็วเกินไปสำหรับข้อความนี้)
        setError(
          a.status === "NO_MATCH"
            ? `เพิ่มเครื่องแล้ว แต่รุ่นไม่ตรงกับรายการเครื่องที่ต้องการ (${a.pending.join(", ")}) จึงยังไม่นับว่าจัดเครื่องแล้ว — ปิดงานติดตั้งไม่ได้จนกว่าผู้จัดคิว/แอดมินจะกด "จัดเครื่อง" ในกล่อง "เครื่องที่ต้องการ"`
            : `เพิ่มเครื่องแล้ว แต่จัดเข้ารายการ${a.label ? ` ${a.label}` : ""} ไม่ได้: ${a.message} — ปิดงานติดตั้งไม่ได้จนกว่าจะจัดเครื่องให้ครบ`
        );
        toast.warning("เพิ่มเครื่องแล้ว แต่ยังไม่ได้จัดเข้ารายการเครื่องที่ต้องการ");
      }
    } catch (e) {
      // ข้อความจาก backend เช่น "ไม่พบเครื่อง serial ... ในคลัง" ต้องแสดงให้ผู้ใช้เห็นตรง ๆ
      setError(e instanceof ApiError ? e.message : "เพิ่มเครื่องไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const removePending = (key: string) => {
    onPendingChange?.(pending.filter((p) => p.key !== key));
  };

  const savePendingFields = (key: string, f: JobEquipmentLineFields) => {
    onPendingChange?.(pending.map((p) => (p.key === key ? { ...p, ...f } : p)));
    setEditing(null);
  };

  const saveLineFields = async (line: JobEquipmentLine, f: JobEquipmentLineFields) => {
    if (!jobId) return;
    // ส่งเฉพาะฟิลด์ที่เปลี่ยน — backend บันทึก Audit Log รายฟิลด์
    const before = fieldsOf(line);
    const diff: Partial<JobEquipmentLineFields> = {};
    (Object.keys(f) as (keyof JobEquipmentLineFields)[]).forEach((k) => {
      if (String(before[k]) !== String(f[k])) (diff as Record<string, unknown>)[k] = f[k];
    });
    if (!Object.keys(diff).length) {
      setEditing(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.patchJobEquipmentLine(jobId, line.id, diff);
      setEditing(null);
      await onChanged?.();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "บันทึกข้อมูลเครื่องไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const removeLine = async (line: JobEquipmentLine) => {
    if (!jobId) return;
    if (
      !(await dialog.confirm({
        title: `เอาเครื่อง ${line.serial} ออกจากใบงานนี้?`,
        message: "เครื่องยังอยู่ในคลังเหมือนเดิม ไม่ถูกลบ",
        confirmLabel: "เอาออกจากใบงาน",
        danger: true,
      }))
    )
      return;
    setBusy(true);
    setError(null);
    try {
      await api.removeJobEquipment(jobId, line.id);
      await onChanged?.();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "เอาเครื่องออกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  // แถวหนึ่งรายการ — ซ้อนบรรทัดได้บนจอแคบ ไม่ใช้ตารางกว้าง
  const row = (
    key: string,
    serial: string,
    modelText: string,
    real: boolean,
    noteText: string,
    action?: React.ReactNode,
    tag?: string,
    extra?: string,
    equipmentId?: string,
    below?: React.ReactNode,
    no?: number
  ) => (
    // MOM-13: เครื่องละการ์ด หัว "เครื่องที่ N" แยกกันชัด
    <Box key={key} id={no ? `job-machine-${no}` : undefined} sx={{ p: 1.5, mt: 1.25, border: 1, borderColor: "divider", borderRadius: "12px" }} data-testid="job-machine-card">
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        {no ? (
          <Box component="span" sx={{ bgcolor: "text.primary", color: "#fff", borderRadius: "6px", px: 1.25, py: 0.25, fontSize: 13, fontWeight: 700 }}>
            เครื่องที่ {no}
          </Box>
        ) : null}
        {/* BR-01.1 "กดเครื่องในใบงานไปข้อมูลเครื่องได้" */}
        {equipmentId ? (
          <Link href={`/equipment/${equipmentId}`} className="code" style={{ fontWeight: 600 }}>
            {serial || "—"}
          </Link>
        ) : (
          <Typography component="span" className="code" sx={{ fontWeight: 600 }}>
            {serial || "—"}
          </Typography>
        )}
        {!real ? <NeedsSerialBadge /> : null}
        {tag ? <Chip size="small" variant="outlined" label={tag} /> : null}
        <Typography component="span" variant="body2">
          {modelText || "—"}
          {extra ? ` · ${extra}` : ""}
        </Typography>
        {action ? <Box sx={{ ml: "auto !important" }}>{action}</Box> : null}
      </Stack>
      {noteText ? (
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {noteText}
        </Typography>
      ) : null}
      {below}
    </Box>
  );
  const editBtn = (key: string) => (
    <Button size="small" startIcon={<EditNoteIcon />} onClick={() => setEditing(editing === key ? null : key)} disabled={busy}>
      ข้อมูลเครื่อง
    </Button>
  );
  const removeBtn = (onClick: () => void) => (
    <Button size="small" color="error" onClick={onClick} disabled={busy}>
      เอาออก
    </Button>
  );

  return (
    <WomsFormSection
      title={
        titlePrefix ? (
          <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
            {titlePrefix}
            {`${title}${count ? ` (${count})` : ""}`}
          </Box>
        ) : (
          `${title}${count ? ` (${count})` : ""}`
        )
      }
      actions={
        canEdit ? (
          <Button
            variant={open ? "text" : "outlined"}
            startIcon={open ? undefined : <AddIcon />}
            onClick={() => {
              setOpen((o) => !o);
              reset();
            }}
            disabled={busy}
            aria-expanded={open}
          >
            {open ? "ปิด" : "เพิ่มเครื่อง"}
          </Button>
        ) : undefined
      }
    >
      {error ? (
        <Alert severity="error" sx={{ mb: 1.5 }} role="alert">
          {error}
        </Alert>
      ) : null}

      {!canEdit && readOnlyReason ? (
        <Typography variant="body2" sx={{ mb: 1 }}>
          {readOnlyReason}
        </Typography>
      ) : null}

      {/* ---- รายการเครื่อง ---- */}
      {count === 0 && !legacyOnly ? (
        <Typography variant="body2" sx={{ py: 1.5 }}>
          ยังไม่มีเครื่องในใบงานนี้
          {canEdit ? " — กด “เพิ่มเครื่อง” เพื่อเลือกจากคลัง หรือเปิดงานโดยยังไม่ระบุ Serial ก็ได้" : ""}
        </Typography>
      ) : null}

      {mode === "create"
        ? pending.map((p, idx) => {
            const f = fieldsOf(p);
            return row(
              p.key,
              p.displaySerial,
              p.displayModel,
              p.hasRealSerial,
              p.note ?? "",
              <Stack direction="row" spacing={0.5}>
                {editBtn(p.key)}
                {removeBtn(() => removePending(p.key))}
              </Stack>,
              undefined,
              fieldsSummary(f) || undefined,
              p.equipmentId,
              <>
                {p.equipmentId ? (
                  <LineContractSelect
                    equipmentId={p.equipmentId}
                    value={p.contractId ?? ""}
                    onChange={(id) => onPendingChange?.(pending.map((x) => (x.key === p.key ? { ...x, contractId: id } : x)))}
                  />
                ) : null}
                {editing === p.key ? (
                  <LineFieldsEditor jobType={jobType} model={p.displayModel || p.model || ""} value={f} saveLabel="ใช้ข้อมูลนี้" onSave={(v) => savePendingFields(p.key, v)} onCancel={() => setEditing(null)} />
                ) : null}
              </>,
              idx + 1
            );
          })
        : lines.map((l, idx) => {
            const f = fieldsOf(l);
            return row(
              l.id,
              l.serial,
              l.model,
              l.hasRealSerial,
              l.note,
              canEdit ? (
                <Stack direction="row" spacing={0.5}>
                  {editBtn(l.id)}
                  {removeBtn(() => removeLine(l))}
                </Stack>
              ) : undefined,
              l.linked ? undefined : "ข้อมูลเดิม (ยังไม่ผูกกับคลัง)",
              fieldsSummary(f) || undefined,
              l.linked ? l.equipmentId : undefined,
              <>
                {l.equipmentId ? (
                  <LineContractSelect
                    equipmentId={l.equipmentId}
                    value={l.contractId ?? ""}
                    valueNo={l.contractNo}
                    disabled={!canEdit}
                    onChange={async (id) => {
                      if (!jobId) return;
                      setBusy(true);
                      setError(null);
                      try {
                        await api.setJobLineContract(jobId, l.id, id);
                        await onChanged?.();
                      } catch (e) {
                        setError(e instanceof ApiError ? e.message : "บันทึกสัญญาไม่สำเร็จ");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                ) : null}
                {l.standardCostSnapshot && has("parts:cost_view") ? (
                  // owner decision 30 ต.ค. 69: ต้นทุนมาตรฐาน ณ ตอนเพิ่มเครื่อง — ข้อมูลต้นทุน แสดงเฉพาะผู้มีสิทธิ์ดูต้นทุน
                  //   ค่าอ้างอิงเปรียบเทียบ ไม่ใช่รายรับ ไม่รวมกำไร
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
                    <Typography
                      variant="caption"
                      component="div"
                      data-testid="line-standard-cost"
                      sx={{ color: costSnapshotNeedsValue(l.standardCostSnapshot) ? "warning.main" : "text.secondary" }}
                    >
                      {costSnapshotText(l.standardCostSnapshot)}
                    </Typography>
                    {costSnapshotNeedsValue(l.standardCostSnapshot) && jobId && has("changes:approve") && has("jobs:edit") ? (
                      <Button
                        size="small"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setError(null);
                          try {
                            await api.applyJobLineStandardCost(jobId, l.id);
                            await onChanged?.();
                          } catch (e) {
                            setError(e instanceof ApiError ? e.message : "เติมต้นทุนมาตรฐานไม่สำเร็จ");
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        เติมต้นทุนมาตรฐานที่อนุมัติ
                      </Button>
                    ) : null}
                  </Stack>
                ) : null}
                {installChargeNeedsCapture(l.installChargeSnapshot) && jobId && has("changes:approve") && has("jobs:edit") ? (
                  // ADV11A-02: ตอนเพิ่มเครื่องยังไม่มีราคาค่าติดตั้ง — Manager บันทึกจาก Model Index ปัจจุบัน (ยังไม่ยืนยัน ADV3-01)
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
                    <Typography variant="caption" component="div" data-testid="line-install-charge" sx={{ color: "warning.main" }}>
                      {installChargeText(l.installChargeSnapshot)}
                    </Typography>
                    <Button
                      size="small"
                      disabled={busy}
                      data-testid="capture-install-charge"
                      onClick={async () => {
                        setBusy(true);
                        setError(null);
                        try {
                          await api.captureJobLineInstallCharge(jobId, l.id);
                          await onChanged?.();
                        } catch (e) {
                          setError(e instanceof ApiError ? e.message : "บันทึกราคาค่าติดตั้งไม่สำเร็จ");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      บันทึกราคาค่าติดตั้งจาก Model Index ปัจจุบัน
                    </Button>
                  </Stack>
                ) : null}
                {stockInfoText(l.equipmentInfo) ? (
                  <Typography variant="caption" component="div" sx={{ mt: 0.5 }} data-testid="stock-info">
                    ข้อมูลจากคลัง: {stockInfoText(l.equipmentInfo)}
                  </Typography>
                ) : null}
                {canEdit && editing === l.id ? (
                  <LineFieldsEditor
                    jobType={jobType}
                    model={l.model}
                    value={f}
                    busy={busy}
                    saveLabel="บันทึกข้อมูลเครื่อง"
                    onSave={(v) => saveLineFields(l, v)}
                    onCancel={() => setEditing(null)}
                  />
                ) : null}
              </>,
              idx + 1
            );
          })}

      {/* ---- ใบงานเก่าที่ยังไม่มีแถวเชื่อมเลย ---- */}
      {legacyOnly ? (
        <Box sx={{ borderTop: 1, borderColor: "divider", pt: 1.25 }}>
          <Typography variant="body2" sx={{ mb: 0.75 }}>
            ใบงานนี้บันทึกไว้ก่อนระบบผูกเครื่อง — ข้อมูลเดิมที่มีคือ
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {legacy?.filterUnit ? <span className="code">{legacy.filterUnit}</span> : null}
            {legacy?.model ? <Typography variant="body2">รุ่น {legacy.model}</Typography> : null}
            <Chip size="small" variant="outlined" label="ข้อความเดิม ยังไม่ผูกกับคลัง" />
          </Stack>
          {canEdit ? (
            <Typography variant="body2" sx={{ mt: 0.75 }}>
              ผูกกับเครื่องจริงได้โดยกด “เพิ่มเครื่อง” — ข้อความเดิมจะไม่ถูกลบ
            </Typography>
          ) : null}
        </Box>
      ) : null}

      {jobLevelText.length ? (
        <Typography variant="body2" sx={{ borderTop: 1, borderColor: "divider", pt: 1.25 }}>
          ข้อมูลเครื่องที่กรอกตอนเปิดงาน: {jobLevelText.join(" · ")}
        </Typography>
      ) : null}

      {/* ---- ฟอร์มเพิ่มเครื่อง ---- */}
      <Collapse in={open && canEdit} unmountOnExit>
        <Box sx={{ borderTop: 1, borderColor: "divider", mt: 1, pt: 1 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" aria-label="วิธีเพิ่มเครื่อง">
            <Tab value="pick" label="เลือกจากคลัง" />
            <Tab value="noserial" label={canCreateMachine ? "เพิ่มเครื่องใหม่" : "ยังไม่มี Serial จริง"} />
          </Tabs>

          {tab === "pick" ? (
            <Box sx={{ mt: 2 }}>
              {/* FB-03: ประเภท → รุ่น → ใหม่/เก่า → SN/รุ่น · ค้น SN ได้ตรง ๆ · เครื่องไม่มี SN อ้าง Machine Record เดิม */}
              {/* FB-11: เครื่องที่เลือกได้ตามประเภทงาน — ติดตั้ง/ส่งเครื่อง = เครื่องว่างในคลัง ·
                  ซ่อม/PM/ย้าย/เก็บคืน = เครื่องของลูกค้า/สาขาในใบงาน · backend ตรวจซ้ำตอนบันทึกเสมอ */}
              <MachinePicker
                busy={busy}
                availableOnly={pickRule.availableOnly}
                atCustomer={pickRule.atCustomer}
                selectedIds={(mode === "create" ? pending.map((p) => p.equipmentId ?? "") : lines.map((l) => l.equipmentId)).filter(Boolean)}
                onPick={(e) =>
                  add(
                    { equipmentId: e.id, note: note.trim(), ...(e.machineType ? { machineType: e.machineType as MachineType } : {}) },
                    { serial: e.hasRealSerial ? e.serial : `Pending Serial · ${e.internalCode}`, model: e.model, real: e.hasRealSerial }
                  )
                }
              />
            </Box>
          ) : (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" sx={{ mb: 2 }}>
                {canCreateMachine
                  ? "ใส่ Serial Number ถ้ามี — ระบบสร้างเครื่องใหม่ในคลังด้วย SN นี้ · เว้นว่าง = ระบบออกเลขชั่วคราวให้ และขึ้นป้าย “ยังไม่มี SN” เพื่อตามลง Serial จริงภายหลัง"
                  : "ระบบจะสร้างเครื่องใหม่ในคลังพร้อมออกเลขชั่วคราวให้ และขึ้นป้าย “ยังไม่มี SN” เพื่อให้ตามลง Serial จริงภายหลัง"}
              </Typography>
              {/* EQ-02: ประเภท → หมวดหมู่ (กรอง) → รุ่น จาก Equipment Model Master — component เดียวกับหน้าคลัง/คิว
                  ไม่มีรุ่นในรายการ = ให้ผู้ดูแลเพิ่มที่ "รุ่นเครื่อง (ข้อมูลหลัก)" ก่อน (ไม่รับข้อความพิมพ์เอง) */}
              <Grid container spacing={2} data-testid="job-new-machine">
                {/* MOM-14: รุ่นอยู่หน้าสุดและกว้าง ค้นได้ทุกรุ่น — เลือกแล้วเติมประเภทให้ */}
                <EquipmentModelFields
                  hasCategory={false}
                  categoryFilterOnly
                  modelFirst
                  modelCol={{ xs: 12, sm: 6 }}
                  idPrefix="job-new"
                  col={{ xs: 12, sm: 3 }}
                  showPrice={false}
                  labels={{ model: "รุ่น" }}
                  value={newMachine}
                  onChange={(next, master) => {
                    setNewMachine(next);
                    setNewMasterId(master?.id ?? "");
                  }}
                />
                {canCreateMachine ? (
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      label="Serial Number (SN)"
                      helperText="ระบุภายหลังได้"
                      value={newSerial}
                      onChange={(e) => setNewSerial(e.target.value)}
                      inputProps={{ maxLength: 80 }}
                    />
                  </Grid>
                ) : null}
                <Grid size={{ xs: 12, sm: canCreateMachine ? 8 : 12 }}>
                  <TextField fullWidth label="หมายเหตุ" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น เครื่องลูกค้าเอง" />
                </Grid>
              </Grid>
              <Typography variant="caption" component="div" color="text.secondary" sx={{ mt: 1 }} data-testid="job-new-master-hint">
                ไม่พบรุ่นในรายการ — ให้ Manager/Admin เพิ่มรุ่นที่หน้า “รุ่นเครื่อง (ข้อมูลหลัก)” ก่อน · หมวดหมู่ใช้กรองรุ่นเท่านั้น (ใบงานไม่บันทึกหมวดหมู่)
              </Typography>
              {pendingSameModel.length && !newSerial.trim() ? (
                <Alert severity="warning" sx={{ mt: 2 }} data-testid="pending-same-model">
                  มีเครื่องรุ่น {model.trim()} ที่ยังไม่มี SN อยู่ในคลัง {pendingSameModel.length} เครื่อง — ถ้าเป็นเครื่องเดียวกัน ให้เลือกเครื่องเดิมแทนการสร้างใหม่ (กันเครื่องซ้ำ)
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                    {pendingSameModel.slice(0, 6).map((e) => (
                      <Button
                        key={e.id}
                        size="small"
                        variant="outlined"
                        disabled={busy}
                        onClick={() => add({ equipmentId: e.id, note: note.trim() }, { serial: `Pending Serial · ${e.internalCode}`, model: e.model, real: false })}
                      >
                        เลือก {e.internalCode}
                      </Button>
                    ))}
                  </Stack>
                </Alert>
              ) : null}
              <Button
                variant="contained"
                sx={{ mt: 2 }}
                disabled={busy}
                onClick={() => {
                  const sn = newSerial.trim();
                  if (sn) {
                    if (!model.trim()) {
                      setError("เครื่องใหม่ที่มี SN ต้องระบุรุ่น");
                      return;
                    }
                    add({ serial: sn, createNew: true, ...newMachinePayload() }, { serial: sn, model: model.trim(), real: true });
                    setNewSerial("");
                    return;
                  }
                  add(newMachinePayload(), { serial: "(ระบบออกเลขให้ตอนบันทึก)", model: model.trim(), real: false });
                }}
              >
                {newSerial.trim() ? "เพิ่มเครื่องใหม่ (SN จริง)" : "เพิ่มเครื่องที่ยังไม่มี Serial"}
              </Button>
            </Box>
          )}
        </Box>
      </Collapse>
      {footer}
    </WomsFormSection>
  );
}
