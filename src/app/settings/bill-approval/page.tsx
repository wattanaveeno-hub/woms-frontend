"use client";

// ---------------------------------------------------------------------------
// FB-20 / FB-21 (Feedback 30/11/69): ผู้อนุมัติบิลช่าง (dynamic approval)
//   ผู้อนุมัติบิล      = ใครกด "อนุมัติ" บิลที่ช่างส่งได้ · ไม่เลือกใคร = ตามสิทธิ์ "อนุมัติบิล" ในบทบาท (ค่าเดิม)
//   ผู้อนุมัติจ่ายเงิน  = ใครกด "อนุมัติจ่ายเงิน" หลังออกใบวางบิล · ไม่เลือกใคร = ผู้บริหาร (CEO) และ Developer/MA
//   แก้ไขได้เฉพาะ CEO และ Developer/MA (backend ตรวจซ้ำ)
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ApiError } from "@/lib/api";
import { billsApi } from "@/lib/billsApi";
import { bangkokDateTime } from "@/lib/date";
import { useToast } from "@/components/Toast";
import { WomsErrorState, WomsFormSection, WomsLoadingState, WomsPageHeader } from "@/components/woms";

type Person = { id: string; name: string; role?: string };
type Data = Awaited<ReturnType<typeof billsApi.approvalSettings>>;

function PeoplePicker({ label, help, value, options, disabled, onChange, testId }: { label: string; help: string; value: Person[]; options: Person[]; disabled: boolean; onChange: (v: Person[]) => void; testId: string }) {
  return (
    <Autocomplete
      multiple
      options={options}
      value={value}
      disabled={disabled}
      getOptionLabel={(o) => `${o.name}${o.role ? ` (${o.role})` : ""}`}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      onChange={(_, v) => onChange(v)}
      renderInput={(params) => <TextField {...params} label={label} helperText={help} inputProps={{ ...params.inputProps, "data-testid": testId }} />}
    />
  );
}

export default function BillApprovalSettingsPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approvers, setApprovers] = useState<Person[]>([]);
  const [payApprovers, setPayApprovers] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    billsApi
      .approvalSettings()
      .then((d) => {
        setData(d);
        setApprovers(d.approvers);
        setPayApprovers(d.paymentApprovers);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "โหลดการตั้งค่าไม่สำเร็จ"));
  }, []);
  useEffect(load, [load]);

  if (error) return <WomsErrorState message={error} onRetry={load} />;
  if (!data) return <WomsLoadingState rows={3} />;
  const options: Person[] = data.canEdit ? data.candidates : [...data.approvers, ...data.paymentApprovers];

  const save = async () => {
    setBusy(true);
    try {
      await billsApi.saveApprovalSettings({ approverIds: approvers.map((p) => p.id), paymentApproverIds: payApprovers.map((p) => p.id) });
      toast.success("บันทึกผู้อนุมัติแล้ว");
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <WomsPageHeader back={{ href: "/settings", label: "ตั้งค่า" }} title="ผู้อนุมัติบิลช่าง" subtitle="กำหนดว่าใครกดอนุมัติบิล และใครอนุมัติจ่ายเงินหลังออกใบวางบิล" />
      {!data.canEdit ? <Alert severity="info" sx={{ mb: 2 }}>ดูได้อย่างเดียว — แก้ไขได้เฉพาะผู้บริหาร (CEO) และ Developer/MA</Alert> : null}
      <WomsFormSection title="ขั้นตอนบิลช่าง">
        <Typography variant="body2" color="text.secondary">
          ช่างส่งตรวจ → Admin ตรวจ (แก้ไขแล้วส่งกลับให้ช่างได้) → <b>ผู้อนุมัติบิล</b> อนุมัติ → ออกใบวางบิล → <b>ผู้อนุมัติจ่ายเงิน</b> อนุมัติ → รอจ่ายเงิน → จ่ายแล้ว
        </Typography>
      </WomsFormSection>
      <WomsFormSection title="ผู้อนุมัติ">
        <Stack spacing={2.5}>
          <PeoplePicker
            label="ผู้อนุมัติบิล"
            help="ไม่เลือกใคร = ทุกคนที่บทบาทมีสิทธิ์อนุมัติบิล (ค่าเดิม) · เลือกแล้ว = เฉพาะคนในรายชื่อ"
            value={approvers}
            options={options}
            disabled={!data.canEdit || busy}
            onChange={setApprovers}
            testId="bill-approvers"
          />
          <PeoplePicker
            label="ผู้อนุมัติจ่ายเงิน (หลังออกใบวางบิล)"
            help="ไม่เลือกใคร = ผู้บริหาร (CEO) และ Developer/MA"
            value={payApprovers}
            options={options}
            disabled={!data.canEdit || busy}
            onChange={setPayApprovers}
            testId="bill-payment-approvers"
          />
          {data.updatedAt ? (
            <Typography variant="caption" color="text.secondary">
              แก้ล่าสุด {bangkokDateTime(data.updatedAt)} โดย {data.updatedBy}
            </Typography>
          ) : null}
          {data.canEdit ? (
            <Stack direction="row" justifyContent="flex-end">
              <Button variant="contained" onClick={save} disabled={busy} data-testid="bill-approval-save">
                {busy ? "กำลังบันทึก…" : "บันทึก"}
              </Button>
            </Stack>
          ) : null}
        </Stack>
      </WomsFormSection>
    </>
  );
}
