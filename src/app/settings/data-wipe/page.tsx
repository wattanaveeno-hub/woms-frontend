"use client";
// ลบข้อมูลทั้งหมด (Developer/MA · 8 ธ.ค. 2569)
//   ใช้ได้เฉพาะบทบาท Developer/MA บนระบบที่เปิด DATA_WIPE_ENABLED (UAT) · ไม่มีสำรองข้อมูล กู้คืนไม่ได้
//   เก็บบัญชีผู้ใช้ไว้ทั้งหมด · ยืนยันด้วยการพิมพ์ชื่อระบบ + รหัสผ่านของตนเอง
import { useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { api, ApiError, type DataWipeResult, type DataWipeStatus } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { WomsPageHeader } from "@/components/woms";

const fmt = (n: number) => n.toLocaleString("th-TH");

export default function DataWipePage() {
  const { user } = useAuth();
  const isDev = user?.role === "developer";
  const [st, setSt] = useState<DataWipeStatus | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: string; message: string } | null>(null);
  const [done, setDone] = useState<DataWipeResult | null>(null);

  const load = () =>
    api
      .dataWipeStatus()
      .then((s) => {
        setSt(s);
        setLoadErr("");
      })
      .catch((e) => setLoadErr(e instanceof Error ? e.message : String(e)));

  useEffect(() => {
    if (isDev) void load();
  }, [isDev]);

  const total = useMemo(() => (st?.wipe ?? []).reduce((s, w) => s + w.count, 0), [st]);
  const typedOk = !!st && confirmText.trim() === st.envName;

  const run = async () => {
    if (!st || !typedOk || !password) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.runDataWipe(confirmText, password);
      setDone(r);
      setPassword("");
      setConfirmText("");
      void load();
    } catch (e) {
      if (e instanceof ApiError) setErr({ field: e.field, message: e.message });
      else setErr({ message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (!isDev)
    return (
      <Box sx={{ pt: 1 }}>
        <WomsPageHeader title="ลบข้อมูลทั้งหมด" />
        <Alert severity="error">หน้านี้ใช้ได้เฉพาะบทบาท Developer / MA</Alert>
      </Box>
    );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1, maxWidth: 820 }}>
      <WomsPageHeader title="ลบข้อมูลทั้งหมด" subtitle="ล้างข้อมูลงานทั้งระบบ เก็บไว้เฉพาะบัญชีผู้ใช้" />
      {loadErr ? <Alert severity="error">{loadErr}</Alert> : null}
      {st && !st.enabled ? (
        <Alert severity="info" data-testid="data-wipe-disabled">
          ระบบนี้ปิดการลบข้อมูลทั้งหมด — เปิดได้เฉพาะ UAT โดยตั้งค่า <b>DATA_WIPE_ENABLED=true</b> ที่ backend
        </Alert>
      ) : null}

      {done ? (
        <Alert severity={done.ok ? "success" : "warning"} data-testid="data-wipe-done">
          ลบแล้ว {fmt(done.total)} รายการ จาก {done.deleted.length} กลุ่มข้อมูล
          {done.failed.length ? ` · ลบไม่สำเร็จ: ${done.failed.map((f) => f.name).join(", ")} — ลองกดลบอีกครั้ง` : ""}
          <br />
          ถ้าบางหน้ายังแสดงข้อมูลเดิม ให้รีเฟรชหน้าเว็บ
        </Alert>
      ) : null}

      {st?.enabled ? (
        <>
          <Alert severity="error" variant="outlined">
            <b>ลบแล้วกู้คืนไม่ได้</b> — ไม่มีการสำรองข้อมูลก่อนลบ ใบงาน คิว ลูกค้า เครื่อง สัญญา บิล ข้อมูลพื้นฐาน การตั้งค่า
            สิทธิ์ที่แก้ไว้ในหน้าบทบาท และประวัติการใช้งานจะหายทั้งหมด · รูปที่เก็บใน Cloudflare R2 ไม่ถูกลบ (ไฟล์ยังอยู่แต่ไม่มีที่อ้างถึง)
          </Alert>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography component="h2" sx={{ fontWeight: 700, mb: 1 }}>
              จะถูกลบ · {fmt(total)} รายการ
            </Typography>
            <Box
              component="ul"
              data-testid="data-wipe-list"
              sx={{ m: 0, pl: 2.5, columns: { xs: 1, sm: 2 }, fontSize: 14, color: "#2c3a46" }}
            >
              {(st.wipe ?? []).map((w) => (
                <li key={w.name}>
                  {w.name} — {fmt(w.count)}
                </li>
              ))}
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography component="h2" sx={{ fontWeight: 700, mb: 1 }}>
              เก็บไว้
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: 14, color: "#2c3a46" }}>
              {st.keepRules.map((k) => {
                const c = st.keep.find((x) => x.name === k.name);
                return (
                  <li key={k.name}>
                    <b>{k.name}</b>
                    {c ? ` (${fmt(c.count)})` : ""} — {k.reason}
                  </li>
                );
              })}
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 2, borderColor: "#b3261e" }}>
            <Stack spacing={2}>
              <TextField
                label={`พิมพ์ "${st.envName}" เพื่อยืนยัน`}
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoComplete="off"
                inputProps={{ "data-testid": "data-wipe-confirm", spellCheck: false }}
                error={err?.field === "confirmText"}
                helperText={err?.field === "confirmText" ? err.message : `ชื่อระบบนี้: ${st.envName}`}
              />
              <TextField
                label="รหัสผ่านของท่าน"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                inputProps={{ "data-testid": "data-wipe-password" }}
                error={err?.field === "password"}
                helperText={err?.field === "password" ? err.message : "ยืนยันตัวตนอีกครั้งก่อนลบ"}
              />
              {err && !err.field ? <Alert severity="error">{err.message}</Alert> : null}
              <Button
                variant="contained"
                color="error"
                size="large"
                disabled={busy || !typedOk || !password}
                onClick={run}
                data-testid="data-wipe-run"
                sx={{ alignSelf: "flex-start", minHeight: 48 }}
              >
                {busy ? "กำลังลบ…" : "ลบข้อมูลทั้งหมด"}
              </Button>
            </Stack>
          </Paper>
        </>
      ) : null}
    </Box>
  );
}
