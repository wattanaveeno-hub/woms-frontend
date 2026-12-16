"use client";

import { TEXT_LIMITS } from "@/lib/textLimit";
import { useEffect, useState } from "react";
import DateField from "@/components/DateField";
import type { CustomerSite, Part, Partner, QuotationFormValues, QuotationLine } from "@/lib/types";
import { billingNameOf } from "@/lib/types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { EquipmentPicker, LineKindSelect, PartPicker } from "@/components/QuotationLinePickers";
import MenuItem from "@mui/material/MenuItem";
import { fmtMoney } from "@/lib/options";
import { fieldErrorHelpers } from "@/lib/formErrors";
import { useMoneyInputs } from "@/components/FieldErrors";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid2";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import PartForm from "@/components/PartForm";
import NumberInput from "@/components/NumberInput";
import { CustomerSitePicker } from "@/components/JobForm";
import { bangkokToday } from "@/lib/date";
import type { EquipmentModelMaster } from "@/lib/types";

const EMPTY: QuotationFormValues = {
  partnerId: "",
  siteId: "",
  customerName: "",
  customerPhone: "",
  customerAddress: "",
  issueDate: "",
  validUntil: "",
  lines: [{ no: 1, description: "", qty: 1, unitPrice: 0, discount: 0 }],
  vatRate: 7,
  discount: 0,
  externalCustomer: false,
  note: "",
  warrantyTerms: "",
};

export interface QuotationFormProps {
  partners: Partner[];
  initial?: Partial<QuotationFormValues>;
  submitLabel: string;
  fieldError?: { field?: string; message: string } | null;
  busy?: boolean;
  onSubmit: (values: QuotationFormValues) => void;
  /** FB-06: แจ้งค่าที่กรอกทุกครั้งที่เปลี่ยน (หน้าสร้างใบใช้เก็บร่างชั่วคราว — กลับมาทำต่อได้ไม่หาย) */
  onChangeValues?: (values: QuotationFormValues) => void;
}

export default function QuotationForm({
  partners,
  initial,
  submitLabel,
  fieldError,
  busy,
  onSubmit,
  onChangeValues,
}: QuotationFormProps) {
  const [v, setV] = useState<QuotationFormValues>({
    ...EMPTY,
    // Final Acceptance 8 ธ.ค. 69 (UX): ใบใหม่ตั้งวันที่ออก = วันนี้ (เวลาไทย) — เดิมว่างทุกครั้ง ผู้ใช้ต้องเลือกเองก่อนบันทึกได้
    issueDate: bangkokToday(),
    ...initial,
    lines: initial?.lines && initial.lines.length ? initial.lines : EMPTY.lines,
  });

  const set = <K extends keyof QuotationFormValues>(k: K, val: QuotationFormValues[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  useEffect(() => {
    if (!onChangeValues) return;
    const t = setTimeout(() => onChangeValues(v), 400);
    return () => clearTimeout(t);
  }, [v, onChangeValues]);

  const money = useMoneyInputs();
  const { has } = useAuth();

  // Round 8 — สาขาของลูกค้า (QUO-02 เรียกข้อมูลจากฐานข้อมูลที่เกี่ยวข้อง)
  const [sites, setSites] = useState<CustomerSite[]>([]);
  useEffect(() => {
    if (!v.partnerId) {
      setSites([]);
      return;
    }
    let alive = true;
    api
      .listCustomerSites(v.partnerId)
      .then((r) => alive && setSites(r.items))
      .catch(() => alive && setSites([]));
    return () => {
      alive = false;
    };
  }, [v.partnerId]);

  // FB-07: รุ่นเครื่องจากข้อมูลหลัก สำหรับรายการ "ขายเครื่อง"
  const [models, setModels] = useState<EquipmentModelMaster[]>([]);
  const needModels = v.lines.some((l) => l.kind === "MACHINE_SALE");
  useEffect(() => {
    if (!needModels || models.length) return;
    api
      .listEquipmentModels()
      .then((r) => setModels(r.items))
      .catch(() => setModels([]));
  }, [needModels, models.length]);

  // Round 8 — อะไหล่สำหรับเลือกในรายการ (แสดงชื่อ)
  const [parts, setParts] = useState<Part[]>([]);
  const canParts = has("stock:view");
  // PART-03 — ไม่มีอะไหล่ในรายการ → เพิ่ม master ใหม่จากใบเสนอราคา (สิทธิ์เดียวกับหน้าอะไหล่)
  const canCreatePart = has("stock:manage");
  const [creatingPartFor, setCreatingPartFor] = useState<number | null>(null);
  useEffect(() => {
    if (!canParts) return;
    api
      .listParts({ activeOnly: true })
      .then((r) => setParts(r.items))
      .catch(() => setParts([]));
  }, [canParts]);

  // CR-QT01 P3: ข้อมูลเจ้าของ/สาขาของเครื่องที่เลือกในรายการ — ใช้ตรวจเมื่อเปลี่ยนลูกค้าหรือสาขา (backend ตรวจซ้ำตอนบันทึก)
  const [eqInfo, setEqInfo] = useState<Record<string, { customerId: string; siteId: string; serial: string }>>({});
  useEffect(() => {
    const missing = [...new Set(v.lines.map((l) => l.equipmentId).filter((id): id is string => !!id && !eqInfo[id]))];
    if (!missing.length) return;
    let alive = true;
    Promise.all(missing.map((id) => api.getEquipment(id).then((e: any) => [id, { customerId: e.customerId ?? "", siteId: e.siteId ?? "", serial: e.serial ?? "" }] as const).catch(() => null)))
      .then((rows) => alive && setEqInfo((m) => ({ ...m, ...Object.fromEntries(rows.filter(Boolean) as any) })));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.lines.map((l) => l.equipmentId ?? "").join(",")]);
  const lineMismatch = (l: QuotationLine): string => {
    if (!l.equipmentId || v.externalCustomer) return "";
    const info = eqInfo[l.equipmentId];
    if (!info || !info.customerId || !v.partnerId) return "";
    if (info.customerId !== v.partnerId) return `เครื่อง ${info.serial || l.serial || ""} ไม่ใช่ของลูกค้านี้ — เลือกเครื่องใหม่หรือนำออก`;
    if (v.siteId && info.siteId && info.siteId !== v.siteId) return `เครื่อง ${info.serial || l.serial || ""} อยู่คนละสาขา — เลือกเครื่องใหม่หรือนำออก`;
    return "";
  };
  const mismatches = v.lines.map((l, i) => ({ i, msg: lineMismatch(l) })).filter((x) => x.msg);
  const machinesInQuote = v.lines.filter((l) => l.equipmentId).map((l) => ({ id: l.equipmentId!, serial: l.serial || eqInfo[l.equipmentId!]?.serial || l.equipmentId! }));
  const serverLineError = (i: number) => (fieldError?.field && fieldError.field.startsWith(`lines.${i}.`) ? fieldError.message : "");

  const setLine = (i: number, patch: Partial<QuotationLine>) =>
    setV((prev) => ({
      ...prev,
      lines: prev.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }));

  const addLine = () =>
    setV((prev) => ({
      ...prev,
      lines: [...prev.lines, { no: prev.lines.length + 1, description: "", qty: 1, unitPrice: 0, discount: 0 }],
    }));

  const removeLine = (i: number) => {
    money.reset("line-");
    setV((prev) => ({
      ...prev,
      lines: prev.lines.filter((_, idx) => idx !== i).map((l, idx) => ({ ...l, no: idx + 1 })),
    }));
  };

  const onPartner = (partnerId: string) => {
    const p = partners.find((x) => x.id === partnerId);
    setV((prev) => ({
      ...prev,
      partnerId,
      siteId: partnerId === prev.partnerId ? prev.siteId : "",
      // MOM-08 — ใช้ชื่อเปิดบิลของลูกค้า (ถ้ามี) · แก้เองได้
      customerName: p ? billingNameOf(p) : prev.customerName,
      customerPhone: p ? p.phone : prev.customerPhone,
      customerAddress: p ? p.address : prev.customerAddress,
    }));
  };

  // กติกาเดียวกับฝั่งเซิร์ฟเวอร์ (domain/quotation.ts): หักส่วนลดรายบรรทัด → หักส่วนลดท้ายบิล → คิด VAT
  const grossTotal = v.lines.reduce(
    (s, l) => s + Math.max(0, (Number(l.qty) || 0) * (Number(l.unitPrice) || 0) - (Number(l.discount) || 0)),
    0
  );
  const subtotal = Math.max(0, grossTotal - (Number(v.discount) || 0));
  const vatAmount = Math.round((subtotal * (Number(v.vatRate) || 0)) / 100 * 100) / 100;
  const total = Math.round((subtotal + vatAmount) * 100) / 100;

  const { fe } = fieldErrorHelpers(fieldError, "quo");
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("md"));
  const lineTotal = (l: QuotationLine) => Math.max(0, (Number(l.qty) || 0) * (Number(l.unitPrice) || 0) - (Number(l.discount) || 0));
  const numInput = (key: string, label: string, value: number, onChange: (n: number) => void) => (
    <TextField
      size="small"
      label={narrow ? label : undefined}
      // Final Acceptance 8 ธ.ค. 69 (UX): จอ 1280px ช่องราคาถูกบีบจนเห็นแค่ 4 หลัก (45000 แสดงเป็น 4500) — กำหนดความกว้างขั้นต่ำ
      sx={narrow ? undefined : { minWidth: 112 }}
      {...money.props(key, value, onChange, { style: { textAlign: "right" }, "aria-label": label })}
    />
  );
  const removeBtn = (i: number) => (
    <IconButton color="error" onClick={() => removeLine(i)} disabled={v.lines.length <= 1} aria-label={`ลบรายการที่ ${i + 1}`}>
      <DeleteOutlineIcon />
    </IconButton>
  );
  const pickedPartner = partners.find((p) => p.id === v.partnerId) ?? null;
  // ชนิด / เครื่อง / อะไหล่ ของรายการ (QUO-02) — ผูกรายรับรายเครื่องเมื่อใบถูกตอบรับ (QUO-03)
  const pickPart = (i: number, l: QuotationLine, p: Part | null) => {
    if (!l.unitPrice && p?.sellPrice) money.reset(`line-${i}-unitPrice`);
    setLine(i, {
      partId: p?.id || undefined,
      partName: p?.name || undefined,
      description: l.description || p?.name || "",
      unitPrice: l.unitPrice || p?.sellPrice || 0,
    });
  };
  const lineExtras = (l: QuotationLine, i: number) => (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
      <LineKindSelect value={l.kind ?? ""} label={`ชนิดรายการที่ ${i + 1}`} onChange={(k) => setLine(i, { kind: k || undefined })} />
      <EquipmentPicker
        equipmentId={l.equipmentId}
        serial={l.serial}
        label={`เครื่องของรายการที่ ${i + 1}`}
        customerId={v.externalCustomer ? undefined : v.partnerId || undefined}
        siteId={v.siteId || undefined}
        error={lineMismatch(l) || serverLineError(i) || undefined}
        onChange={(equipmentId, serial, info) => {
          if (info) setEqInfo((m) => ({ ...m, [info.id]: { customerId: info.customerId ?? "", siteId: info.siteId ?? "", serial: info.serial } }));
          setLine(i, { equipmentId: equipmentId || undefined, serial: serial || undefined, ...(equipmentId ? { sharedEquipmentIds: undefined, sharedSerials: undefined } : {}) });
        }}
      />
      {!l.equipmentId && machinesInQuote.length >= 2 ? (
        <Autocomplete
          multiple
          size="small"
          options={machinesInQuote}
          value={machinesInQuote.filter((m) => (l.sharedEquipmentIds ?? []).includes(m.id))}
          getOptionLabel={(m) => m.serial}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_, ms) => setLine(i, { sharedEquipmentIds: ms.length ? ms.map((m) => m.id) : undefined })}
          renderInput={(params) => (
            <TextField
              {...params}
              label="รายการร่วม — ใช้กับเครื่อง"
              helperText="เช่น ค่าเดินทาง/ค่าตรวจร่วม · ระบุขอบเขตเท่านั้น ไม่กระจายยอดลงรายเครื่อง"
              inputProps={{ ...params.inputProps, "data-testid": `shared-scope-${i}` }}
            />
          )}
          sx={{ minWidth: 240 }}
        />
      ) : null}
      {l.kind === "PM_PACKAGE" ? (
        <Stack direction="row" spacing={1} data-testid={`pkg-spec-${i}`}>
          {(
            [
              ["pmRounds", "จำนวนครั้ง"],
              ["pmIntervalMonths", "ทุกกี่เดือน"],
              ["pmTermMonths", "อายุสิทธิ์ (เดือน)"],
            ] as const
          ).map(([k, lab]) => (
            <NumberInput
              key={k}
              size="small"
              integer
              required
              label={lab}
              value={l[k] ?? ""}
              onValueChange={(_t, n) => setLine(i, { [k]: n === null ? undefined : Math.trunc(n) } as Partial<QuotationLine>)}
              inputProps={{ "aria-label": `${lab} รายการที่ ${i + 1}` }}
              sx={{ width: 120 }}
            />
          ))}
        </Stack>
      ) : null}
      {/* FB-07: ขายเครื่อง — เลือกรุ่นจากข้อมูลหลัก (หรือพิมพ์รุ่นเอง) · ส่งต่อเป็นรายการเครื่องตอนเปิดคิว */}
      {l.kind === "MACHINE_SALE" ? (
        <Autocomplete
          freeSolo
          size="small"
          options={models}
          value={l.modelMasterId ? models.find((m) => m.id === l.modelMasterId) ?? l.model ?? "" : l.model ?? ""}
          getOptionLabel={(m) => (typeof m === "string" ? m : [m.type, m.model].filter(Boolean).join(" · "))}
          isOptionEqualToValue={(a, b) => (typeof a === "string" || typeof b === "string" ? a === b : a.id === b.id)}
          onChange={(_, m) => {
            if (!m) return setLine(i, { modelMasterId: undefined, model: undefined, machineType: undefined });
            if (typeof m === "string") return setLine(i, { modelMasterId: undefined, model: m, machineType: undefined });
            setLine(i, { modelMasterId: m.id, model: m.model, machineType: m.type, description: l.description || `${m.type} ${m.model}`.trim() });
          }}
          onInputChange={(_, text, reason) => {
            if (reason === "input") setLine(i, { modelMasterId: undefined, model: text });
          }}
          renderInput={(params) => (
            <TextField {...params} required label="รุ่นเครื่องที่ขาย" error={!!serverLineError(i) && !l.model} inputProps={{ ...params.inputProps, "data-testid": `sale-model-${i}` }} />
          )}
          sx={{ minWidth: 240 }}
        />
      ) : null}
      {/* FB-08: Package เช่า — ราคา/หน่วย = ค่าเช่าต่อเดือน · ระยะสัญญา (เดือน) · ไม่สร้างสัญญาเช่าอัตโนมัติ */}
      {l.kind === "RENTAL_PACKAGE" ? (
        <NumberInput
          size="small"
          integer
          required
          label="ระยะสัญญาเช่า (เดือน)"
          value={l.rentTermMonths ?? ""}
          onValueChange={(_t, n) => setLine(i, { rentTermMonths: n === null ? undefined : Math.trunc(n) })}
          inputProps={{ "aria-label": `ระยะสัญญาเช่า รายการที่ ${i + 1}`, "data-testid": `rent-term-${i}` }}
          helperText="ราคา/หน่วย = ค่าเช่าต่อเดือน"
          sx={{ width: 190 }}
        />
      ) : null}
      {l.kind === "PART" || l.partId ? (
        canParts ? (
          <PartPicker
            parts={parts}
            partId={l.partId}
            partName={l.partName}
            label={`อะไหล่ของรายการที่ ${i + 1}`}
            onChange={(p) => pickPart(i, l, p)}
            onCreateNew={canCreatePart ? () => setCreatingPartFor(i) : undefined}
          />
        ) : (
          <Typography variant="body2">ไม่มีสิทธิ์ดูรายการอะไหล่ — พิมพ์ชื่ออะไหล่ในรายละเอียด</Typography>
        )
      ) : null}
    </Stack>
  );

  return (
    <Box component="form" noValidate onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (mismatches.length) return; if (money.check()) onSubmit(v); }}>
      {mismatches.length ? (
        <Alert severity="warning" sx={{ mb: 2 }} role="alert" data-testid="quo-machine-mismatch">
          เปลี่ยนลูกค้าหรือสาขาแล้ว เครื่องในรายการไม่ตรง — แก้ก่อนบันทึก (ระบบไม่ย้ายเจ้าของเครื่องให้):
          {mismatches.map((m) => (
            <div key={m.i}>รายการที่ {m.i + 1}: {m.msg}</div>
          ))}
        </Alert>
      ) : null}
      {fieldError && !fieldError.field ? (
        <Alert severity="error" sx={{ mb: 2 }} role="alert">
          {fieldError.message}
        </Alert>
      ) : null}

      <Grid container spacing={2}>
        {/* FB-06 (07/12/69): ค้นลูกค้าเดิม · เลือกสาขา · เพิ่มลูกค้าใหม่/สาขาใหม่ได้ทันที (กติกาเดียวกับหน้าเปิดคิว — ไม่สร้างลูกค้าซ้ำ) ข้อมูลที่กรอกไว้ไม่หาย */}
        <Grid size={12}>
          {v.externalCustomer ? (
            <Typography variant="body2" color="text.secondary">ลูกค้าภายนอก — กรอกชื่อ/เบอร์/ที่อยู่ด้านล่างเอง (ไม่ผูกฐานข้อมูลลูกค้า)</Typography>
          ) : (
            <CustomerSitePicker
              customerId={v.partnerId}
              siteId={v.siteId ?? ""}
              quickInitial={{ storeName: v.customerName, phone: v.customerPhone, address: v.customerAddress }}
              onPick={(p, st) =>
                setV((prev) => ({
                  ...prev,
                  partnerId: p?.id ?? "",
                  siteId: st?.id ?? "",
                  customerName: p ? billingNameOf(p) : prev.customerName,
                  customerPhone: p ? st?.phone || p.phone || prev.customerPhone : prev.customerPhone,
                  customerAddress: p ? st?.addressFull || p.address || prev.customerAddress : prev.customerAddress,
                }))
              }
            />
          )}
          {fe("siteId").error ? <Typography color="error" variant="body2">{fe("siteId").helperText}</Typography> : null}
        </Grid>
        {/* Full QA 16 ธ.ค. 69 (QA-018): จอ ≤ 600 px ครึ่งแถวแคบเกิน — ปี "2026" ถูกตัด → เต็มแถวบนมือถือ */}
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DateField required {...fe("issueDate")} label="วันที่ออก" value={v.issueDate} onChange={(e) => set("issueDate", e.target.value)} InputLabelProps={{ shrink: true }} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DateField {...fe("validUntil")} label="ใช้ได้ถึง" value={v.validUntil} onChange={(e) => set("validUntil", e.target.value)} InputLabelProps={{ shrink: true }} />
        </Grid>
        <Grid size={12}>
          <TextField required {...fe("customerName")} label="ชื่อลูกค้า" value={v.customerName} onChange={(e) => set("customerName", e.target.value)} inputProps={{ maxLength: TEXT_LIMITS.quotationCustomerName }} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField {...fe("customerPhone")} label="เบอร์โทร" type="tel" value={v.customerPhone} onChange={(e) => set("customerPhone", e.target.value)} />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField {...fe("customerAddress")} label="ที่อยู่" value={v.customerAddress} onChange={(e) => set("customerAddress", e.target.value)} />
        </Grid>
      </Grid>

      <Typography variant="h3" component="h3" sx={{ mt: 3, mb: 1 }}>
        รายการ
      </Typography>
      {fe("lines").error ? (
        <Alert severity="error" sx={{ mb: 1 }} role="alert">
          {fe("lines").helperText}
        </Alert>
      ) : null}
      {narrow ? (
        <Stack spacing={1.5}>
          {v.lines.map((l, i) => (
            <Paper key={i} variant="outlined" sx={{ p: 1.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography sx={{ fontWeight: 600, color: "text.primary" }}>รายการที่ {i + 1}</Typography>
                {removeBtn(i)}
              </Stack>
              <Stack spacing={1.5}>
                <TextField size="small" label="รายละเอียด" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
                {lineExtras(l, i)}
                <Stack direction="row" spacing={1}>
                  {numInput(`line-${i}-qty`, "จำนวน", l.qty, (n) => setLine(i, { qty: n }))}
                  {numInput(`line-${i}-unitPrice`, "ราคา/หน่วย", l.unitPrice, (n) => setLine(i, { unitPrice: n }))}
                  {numInput(`line-${i}-discount`, "ส่วนลด", l.discount ?? 0, (n) => setLine(i, { discount: n }))}
                </Stack>
                <Typography variant="body2" sx={{ textAlign: "right" }}>
                  รวม <strong className="mono">{fmtMoney(lineTotal(l))}</strong>
                </Typography>
              </Stack>
            </Paper>
          ))}
        </Stack>
      ) : (
        <Paper variant="outlined" sx={{ overflowX: "auto" }}>
          <Table size="small" aria-label="รายการในใบเสนอราคา" sx={{ minWidth: 900 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 40 }}>#</TableCell>
                <TableCell>รายการ</TableCell>
                <TableCell align="right" sx={{ width: 100 }}>จำนวน</TableCell>
                <TableCell align="right" sx={{ width: 140 }}>ราคา/หน่วย</TableCell>
                <TableCell align="right" sx={{ width: 120 }}>ส่วนลด</TableCell>
                <TableCell align="right" sx={{ width: 130 }}>รวม</TableCell>
                <TableCell sx={{ width: 56 }} />
              </TableRow>
            </TableHead>
            <TableBody>
              {v.lines.map((l, i) => (
                <TableRow key={i}>
                  <TableCell className="code">{i + 1}</TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      value={l.description}
                      onChange={(e) => setLine(i, { description: e.target.value })}
                      placeholder="รายละเอียดสินค้า/บริการ"
                      inputProps={{ "aria-label": `รายละเอียดรายการที่ ${i + 1}` }}
                    />
                    {lineExtras(l, i)}
                  </TableCell>
                  <TableCell>{numInput(`line-${i}-qty`, `จำนวน รายการที่ ${i + 1}`, l.qty, (n) => setLine(i, { qty: n }))}</TableCell>
                  <TableCell>{numInput(`line-${i}-unitPrice`, `ราคาต่อหน่วย รายการที่ ${i + 1}`, l.unitPrice, (n) => setLine(i, { unitPrice: n }))}</TableCell>
                  <TableCell>{numInput(`line-${i}-discount`, `ส่วนลด รายการที่ ${i + 1}`, l.discount ?? 0, (n) => setLine(i, { discount: n }))}</TableCell>
                  <TableCell align="right" className="mono">
                    {fmtMoney(lineTotal(l))}
                  </TableCell>
                  <TableCell align="center">{removeBtn(i)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
      <Button startIcon={<AddIcon />} onClick={addLine} sx={{ mt: 1 }}>
        เพิ่มรายการ
      </Button>

      <Grid container spacing={2} sx={{ mt: 1 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField {...fe("discount")} label="ส่วนลดท้ายบิล (บาท)" {...money.props("discount", v.discount ?? 0, (n) => set("discount", n))} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField {...fe("vatRate")} label="VAT (%)" {...money.props("vatRate", v.vatRate, (n) => set("vatRate", n))} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <FormControlLabel
            control={<Checkbox checked={!!v.externalCustomer} onChange={(e) => set("externalCustomer", e.target.checked)} />}
            label="ลูกค้าภายนอก (ไม่ผูกกับฐานข้อมูลกลาง)"
          />
          <Typography variant="body2">
            เลือกเครื่องในรายการได้เมื่อเครื่องอยู่ในฐานข้อมูล · รายการที่ไม่เลือกเครื่องจะไม่ถูกนับเป็นรายรับของเครื่องใด
          </Typography>
        </Grid>
        <Grid size={12}>
          <Paper variant="outlined" sx={{ p: 2, bgcolor: "background.default" }}>
            <Stack spacing={0.5} alignItems="flex-end">
              <Typography variant="body2">
                ยอดก่อนส่วนลดท้ายบิล: <b className="mono">{fmtMoney(grossTotal)}</b>
              </Typography>
              <Typography variant="body2">
                ยอดก่อน VAT: <b className="mono">{fmtMoney(subtotal)}</b>
              </Typography>
              <Typography variant="body2">
                VAT: <b className="mono">{fmtMoney(vatAmount)}</b>
              </Typography>
              <Typography sx={{ fontSize: 18, fontWeight: 700, color: "text.primary" }}>
                รวมสุทธิ: <span className="mono">{fmtMoney(total)}</span>
              </Typography>
            </Stack>
          </Paper>
        </Grid>
        <Grid size={12}>
          <TextField {...fe("note")} label="หมายเหตุ" multiline minRows={3} value={v.note} onChange={(e) => set("note", e.target.value)} />
        </Grid>
        {/* FB-08: เงื่อนไขการรับประกัน (แสดงในเอกสารใบเสนอราคา) */}
        <Grid size={12}>
          <TextField
            {...fe("warrantyTerms")}
            label="เงื่อนไขการรับประกัน"
            multiline
            minRows={3}
            value={v.warrantyTerms ?? ""}
            onChange={(e) => set("warrantyTerms", e.target.value)}
            inputProps={{ maxLength: 2000, "data-testid": "quo-warranty-terms" }}
            helperText={fe("warrantyTerms").helperText || "เช่น รับประกันตัวเครื่อง 1 ปี อะไหล่ 6 เดือน (แสดงในเอกสารที่ส่งลูกค้า)"}
          />
        </Grid>
      </Grid>

      <Button type="submit" variant="contained" disabled={busy || mismatches.length > 0} sx={{ mt: 3 }}>
        {busy ? "กำลังบันทึก…" : submitLabel}
      </Button>

      <Dialog open={creatingPartFor !== null} onClose={() => setCreatingPartFor(null)} maxWidth="sm" fullWidth>
        <DialogTitle>เพิ่มอะไหล่ใหม่</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }} onSubmit={(e: React.FormEvent) => e.stopPropagation()}>
            <PartForm
              onCancel={() => setCreatingPartFor(null)}
              onSaved={(p) => {
                setParts((ps) => [...ps.filter((x) => x.id !== p.id), p]);
                const i = creatingPartFor;
                if (i !== null && v.lines[i]) pickPart(i, v.lines[i], p);
                setCreatingPartFor(null);
              }}
            />
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
