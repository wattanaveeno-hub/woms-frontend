"use client";

// ---------------------------------------------------------------------------
// การแจ้งเตือนของระบบ
// ---------------------------------------------------------------------------
// รวมการแจ้งเตือนที่ requirement ระบุไว้: ใบงานเลยนัด +6 ชม., PM ใกล้/ถึง/เกินกำหนด,
// สัญญาใกล้หมดอายุ/ค้างชำระ — สร้างโดยตัวตั้งเวลาฝั่งเซิร์ฟเวอร์

import { canPushVapid } from "@/lib/fetchGuards";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/Toast";
import type { AppNotification } from "@/lib/types";
import { bangkokDateTime } from "@/lib/date";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import { isIOSNotInstalled, useWebPush } from "@/lib/useWebPush";
import { WomsCountTabs, WomsDataTable, WomsPageHeader, WomsStatusChip, type StatusTone, type WomsColumn } from "@/components/woms";

const SEVERITY_TONE: Record<string, StatusTone> = {
  INFO: "info",
  WARNING: "warning",
  URGENT: "error",
};

export default function NotificationsPage() {
  const { has, user } = useAuth();
  // ช่างเปิดใบงานจากการแจ้งเตือน → หน้ามือถือของช่าง (/m/job/:id) แทนหน้าใบงานของ Admin
  const hrefOf = (url: string) => (user?.role === "tech" && /^\/jobs\/[^/]+$/.test(url) ? url.replace(/^\/jobs\//, "/m/job/") : url);
  const toast = useToast();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  // FB-16: แยก "ต้องดำเนินการ" กับ "ยังไม่อ่าน"
  // Phase 7 (ENTECH design "Notifications"): เพิ่มแท็บ "เพื่อทราบ" และ "ทำแล้ว" — คงแท็บเดิม (ต้องดำเนินการ / ยังไม่อ่าน / ทั้งหมด) ของ FB-16/R3-N2
  const [view, setView] = useState<"action" | "info" | "done" | "unread" | "all">("action");
  const { status } = useAuth();
  const push = useWebPush(status === "authed" && canPushVapid(has)); // QA-010
  // R3-N2 (Round 3): กระดิ่ง (ทางเข้าเดียวหลัง D-20 ซ่อนเมนู) เปิดด้วย ?view=unread — ตัวเลขบนกระดิ่งนับ "ยังไม่อ่าน"
  //   รวมแจ้งเตือนเพื่อทราบ เช่น ถูกแท็กในแชท (D-13) ซึ่งมุมมอง "ต้องดำเนินการ" ไม่แสดง
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "unread" || v === "all" || v === "action" || v === "info" || v === "done") setView(v);
  }, []);
  const unreadOnly = view === "unread";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await api.listNotifications({ unreadOnly, actionOnly: view === "action", limit: 300 });
      // เพื่อทราบ = ไม่ต้องดำเนินการและยังไม่ปิด · ทำแล้ว = ดำเนินการแล้ว (กรองจากรายการทั้งหมด)
      setItems(
        view === "info"
          ? r.items.filter((n) => n.actionRequired === false && !n.resolvedAt)
          : view === "done"
            ? r.items.filter((n) => !!n.resolvedAt)
            : r.items
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "โหลดการแจ้งเตือนไม่สำเร็จ");
      setItems([]);
    }
  }, [unreadOnly, view]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (n: AppNotification) => {
    try {
      await api.markNotificationRead(n.id);
      setItems((prev) => (prev ?? []).map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      window.dispatchEvent(new Event("woms:notifications-read"));
    } catch {
      /* ไม่สำคัญพอจะรบกวนผู้ใช้ */
    }
  };

  const readAll = async () => {
    setBusy(true);
    try {
      const r = await api.markAllNotificationsRead();
      toast.success(`ทำเครื่องหมายว่าอ่านแล้ว ${r.updated} รายการ`);
      window.dispatchEvent(new Event("woms:notifications-read"));
      await load();
    } catch (e) {
      // เดิมไม่มี catch — ล้มเหลวแล้วเงียบ (unhandled promise)
      toast.error(e instanceof ApiError ? e.message : "ทำเครื่องหมายไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    setBusy(true);
    try {
      const r = await api.runNotifications();
      toast.success(`ประมวลกติกาแล้ว — ใหม่ ${r.created} รายการ, ซ้ำ ${r.skipped} รายการ`);
      if (r.errors.length) toast.warning(`มีข้อผิดพลาดบางส่วน: ${r.errors[0]}`);
      await load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "สั่งประมวลไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const stateChip = (n: AppNotification) =>
    n.resolvedAt ? (
      <WomsStatusChip label="ดำเนินการแล้ว" tone="neutral" title={n.resolvedReason || undefined} />
    ) : n.actionRequired === false ? (
      <WomsStatusChip label="เพื่อทราบ" tone="info" />
    ) : (
      <WomsStatusChip label="ต้องดำเนินการ" tone="warning" />
    );
  const kindChip = (n: AppNotification) => <WomsStatusChip label={n.kindLabel} tone={SEVERITY_TONE[n.severity] ?? "neutral"} />;
  const actions = (n: AppNotification) => (
    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
      {n.url ? (
        <Button size="small" variant="outlined" component={Link} href={hrefOf(n.url)} onClick={() => markRead(n)}>
          เปิด
        </Button>
      ) : null}
      {!n.read ? (
        <Button size="small" onClick={() => markRead(n)}>
          อ่านแล้ว
        </Button>
      ) : null}
    </Stack>
  );
  const columns: WomsColumn<AppNotification>[] = [
    { key: "at", label: "เวลา", sortValue: (n) => n.createdAt, render: (n) => <span className="mono">{bangkokDateTime(n.createdAt)}</span> },
    { key: "kind", label: "ประเภท", sortValue: (n) => n.kindLabel, render: kindChip },
    {
      key: "title",
      label: "เรื่อง",
      render: (n) => (
        <Box sx={{ fontWeight: n.read ? 400 : 700 }}>
          {n.title}
          {!n.read ? <WomsStatusChip label="ใหม่" tone="primary" /> : null}
          {stateChip(n)}
        </Box>
      ),
    },
    { key: "body", label: "รายละเอียด", hideBelowLg: true, render: (n) => n.body },
    { key: "act", label: "", render: actions },
  ];

  return (
    <>
      <WomsPageHeader
        title="การแจ้งเตือน"
        subtitle="สร้างอัตโนมัติจากสถานะปัจจุบันของข้อมูล — เลื่อนนัด ยกเลิก หรือปิดงานแล้วจะไม่มีการเตือนจากกำหนดเดิมอีก"
        actions={
          <>
            <Button variant="outlined" startIcon={<DoneAllIcon />} disabled={busy} onClick={readAll}>
              อ่านทั้งหมด
            </Button>
            {push.supported && !isIOSNotInstalled() && push.configured === false && !push.pushOn ? (
              <Chip
                size="small"
                variant="outlined"
                label="แจ้งเตือนบนเครื่อง: ระบบยังไม่ได้ตั้งค่า"
                title="ผู้ดูแลระบบยังไม่ได้ตั้งค่า Web Push (VAPID) บนเซิร์ฟเวอร์ — การแจ้งเตือนในระบบยังใช้งานได้ตามปกติ"
                data-testid="push-unavailable"
              />
            ) : push.supported && !isIOSNotInstalled() ? (
              push.pushOn ? (
                <Button variant="outlined" startIcon={<NotificationsOffIcon />} disabled={push.pushBusy} onClick={push.disablePush} data-testid="push-toggle">
                  ปิดแจ้งเตือนบนเครื่องนี้
                </Button>
              ) : (
                <Button variant="outlined" startIcon={<NotificationsActiveIcon />} disabled={push.pushBusy} onClick={push.enablePush} data-testid="push-toggle">
                  เปิดแจ้งเตือนบนเครื่องนี้
                </Button>
              )
            ) : null}
            {has("users:manage") ? (
              <Button disabled={busy} onClick={runNow}>
                ตรวจเดี๋ยวนี้
              </Button>
            ) : null}
          </>
        }
      />

      <Box data-testid="notif-view">
        <WomsCountTabs
          ariaLabel="มุมมองการแจ้งเตือน"
          value={view}
          onChange={setView}
          tabs={[
            { value: "action", label: "ต้องดำเนินการ", count: view === "action" && items ? items.length : undefined },
            { value: "info", label: "เพื่อทราบ", count: view === "info" && items ? items.length : undefined },
            { value: "done", label: "ทำแล้ว", count: view === "done" && items ? items.length : undefined },
            { value: "unread", label: "ยังไม่อ่าน", count: view === "unread" && items ? items.length : undefined },
            { value: "all", label: "ทั้งหมด" },
          ]}
        />
      </Box>
      <WomsDataTable
        caption="การแจ้งเตือน"
        rows={items ?? []}
        loading={items === null}
        error={error}
        onRetry={load}
        columns={columns}
        rowKey={(n) => n.id}
        pageSize={25}
        emptyTitle={view === "action" ? "ไม่มีเรื่องที่ต้องดำเนินการ" : view === "info" ? "ไม่มีเรื่องเพื่อทราบ" : view === "done" ? "ยังไม่มีเรื่องที่ดำเนินการแล้ว" : unreadOnly ? "ไม่มีการแจ้งเตือนที่ยังไม่อ่าน" : "ไม่มีการแจ้งเตือน"}
        renderCard={(n) => (
          <Box sx={{ border: 1, borderColor: n.read ? "divider" : "primary.main", borderRadius: 1, p: 1.5 }}>
            <Stack direction="row" justifyContent="space-between" spacing={1} alignItems="center">
              {kindChip(n)}
              <Typography variant="body2" className="mono">
                {bangkokDateTime(n.createdAt)}
              </Typography>
            </Stack>
            <Typography sx={{ color: "text.primary", fontWeight: n.read ? 400 : 700, mt: 0.5 }}>
              {n.title} {stateChip(n)}
            </Typography>
            <Typography variant="body2">{n.body}</Typography>
            <Box sx={{ mt: 1 }}>{actions(n)}</Box>
          </Box>
        )}
      />
    </>
  );
}
