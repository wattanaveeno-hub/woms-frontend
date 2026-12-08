"use client";

// ---------------------------------------------------------------------------
// ตาราง PM รายเดือน · 3.3 ขั้นที่ 1 — ช่างของรอบเสนอวันและเวลาเริ่ม (เข้า Flow คิวเดิม: Admin รับ → ลูกค้ายืนยัน → Admin เปิด JN)
//   v1.2 PM-22: ปุ่ม "เสนอคิว" ในแถว · แสดงหมายเหตุลูกค้าก่อนเสนอ (ระบบส่งต่อไปคิว/JN เอง) · PM นอกแผนส่ง roundKind=UNSCHEDULED
//   ใช้ POST /api/pm/propose-machines (BD-3) · backend ตรวจผู้ดูแล/ช่างของรอบ · ถึงรอบรายเดือน · คิวซ้ำ · สิทธิ์ใช้ครบ
// ---------------------------------------------------------------------------
import { useEffect, useState } from "react";
import DateField from "@/components/DateField";
import { api, ApiError, PmRoundRow } from "@/lib/api";
import { bangkokToday } from "@/lib/date";
import { monthLabel } from "@/lib/pmRoundRules";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

export default function PmProposeDialog({
  row,
  siblings = [],
  onClose,
  onDone,
}: {
  row: PmRoundRow | null;
  /** FB-17: เครื่องอื่นร้านเดียวกัน เดือนเดียวกัน ที่เสนอรวมเป็นงานเดียวได้ (ค่าเริ่มต้น = เลือกทั้งหมด) */
  siblings?: PmRoundRow[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [note, setNote] = useState("");
  const [ack, setAck] = useState(false);
  const [needAck, setNeedAck] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const sibKey = siblings.map((x) => x.equipmentId).join(",");
  useEffect(() => {
    setPicked(new Set(sibKey ? sibKey.split(",") : []));
  }, [row, sibKey]);
  useEffect(() => {
    setDate("");
    setTime("09:00");
    setNote("");
    setAck(false);
    setNeedAck(null);
    setErr(null);
  }, [row]);
  if (!row) return null;
  const today = bangkokToday();
  const submit = async () => {
    if (!date) return setErr("เลือกวันที่เข้าทำ");
    if (date < today) return setErr("ห้ามเสนอวันย้อนหลัง");
    if (needAck && !ack) return setErr("ยืนยันว่ารอบนี้ไม่ใช่สิทธิ์ฟรีก่อนเสนอ");
    setBusy(true);
    setErr(null);
    try {
      const r = await api.proposePmMachines({
        equipmentIds: [row.equipmentId, ...siblings.filter((x) => picked.has(x.equipmentId)).map((x) => x.equipmentId)],
        date,
        time,
        note: note.trim(),
        acknowledgeNoFreeEntitlement: ack,
        ...(row.kind === "UNSCHEDULED" ? { roundKind: "UNSCHEDULED" as const } : {}),
      });
      const n = 1 + siblings.filter((x) => picked.has(x.equipmentId)).length;
      onDone(`เสนอวัน PM แล้ว${n > 1 ? ` (รวม ${n} เครื่องร้านเดียวกันเป็นงานเดียว)` : ""} · คิว ${r.queue.queueNo || r.queue.id} รอ Admin รับคิว`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "PM_ENTITLEMENT_EXHAUSTED") setNeedAck(e.message);
      else setErr(e instanceof ApiError ? e.message : "เสนอวันไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="pm-propose-title">
      <DialogTitle id="pm-propose-title" sx={{ pb: 0.5 }}>
        เสนอคิว PM
        <Typography variant="body2" component="div" sx={{ mt: 0.5 }}>
          {row.customerName} · {row.serial} · {row.kind === "UNSCHEDULED" ? "PM นอกแผน" : "รอบ"} {monthLabel(row.roundMonth)}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1.5 }}>
          {err ? <Alert severity="error">{err}</Alert> : null}
          <Alert severity={row.customerNote ? "info" : "success"} icon={false} data-testid="pm-propose-note">
            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>หมายเหตุจากตาราง</Typography>
            <Typography variant="body2">{row.customerNote || "ยังไม่มีหมายเหตุ"}</Typography>
            {row.customerNote ? <Typography variant="body2" sx={{ fontSize: 12, mt: 0.5 }}>ระบบแนบหมายเหตุนี้ไปกับคิวและใบงานให้</Typography> : null}
          </Alert>
          {siblings.length ? (
            // FB-17: เครื่องร้านเดียวกันในเดือนนี้ → เสนอเป็นงานเดียว (ช่างไปครั้งเดียว ทำครบทุกเครื่อง)
            <Alert severity="info" icon={false} data-testid="pm-propose-siblings">
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>ร้านนี้มีเครื่องถึงรอบอีก {siblings.length} เครื่อง — รวมเป็นงานเดียว</Typography>
              <Typography variant="body2" sx={{ fontSize: 13, mb: 0.5 }}>เอาเครื่องที่ยังไม่ทำรอบนี้ออกได้</Typography>
              <Stack>
                <FormControlLabel control={<Checkbox checked disabled />} label={`${row.model || "-"} · ${row.serial} (เครื่องที่เลือก)`} />
                {siblings.map((x) => (
                  <FormControlLabel
                    key={x.equipmentId}
                    control={
                      <Checkbox
                        checked={picked.has(x.equipmentId)}
                        onChange={(e) =>
                          setPicked((prev) => {
                            const n = new Set(prev);
                            if (e.target.checked) n.add(x.equipmentId);
                            else n.delete(x.equipmentId);
                            return n;
                          })
                        }
                        inputProps={{ "aria-label": `รวมเครื่อง ${x.serial}` }}
                      />
                    }
                    label={`${x.model || "-"} · ${x.serial}`}
                  />
                ))}
              </Stack>
            </Alert>
          ) : null}
          {needAck ? (
            <Alert severity="warning">
              {needAck}
              <FormControlLabel sx={{ display: "flex", mt: 1 }} control={<Checkbox checked={ack} onChange={(e) => setAck(e.target.checked)} />} label="ยืนยัน รอบนี้ไม่ใช่สิทธิ์ฟรี" />
            </Alert>
          ) : null}
          <DateField id="pm-propose-date" label="วันที่ช่างเสนอ" value={date} onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ min: today }} required />
          <TextField id="pm-propose-time" type="time" label="เวลาเริ่ม" value={time} onChange={(e) => setTime(e.target.value)} InputLabelProps={{ shrink: true }} required />
          <Typography variant="body2" sx={{ fontSize: 12 }}>
            ส่งให้ Admin รับคิวในระบบจัดการคิว
          </Typography>
          <TextField id="pm-propose-note" label="หมายเหตุถึง Admin" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} inputProps={{ maxLength: 500 }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          ยกเลิก
        </Button>
        <Button variant="contained" onClick={submit} disabled={busy}>
          ส่งเข้าระบบจัดการคิว
        </Button>
      </DialogActions>
    </Dialog>
  );
}
