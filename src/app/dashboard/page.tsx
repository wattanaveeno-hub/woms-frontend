"use client";

// หน้าหลัก (ENTECH design Main.dc.html): ทักทาย + KPI 4 ช่อง + "ต้องจัดการตอนนี้" + ทีมช่างวันนี้ เท่านั้น
// UAT R2 Phase 2: สรุปภาพรวม กราฟ งานบำรุงรักษา และ "สรุปผล" (ตัวกรอง + Export Excel) ย้ายไปหน้า /reports
//   ข้อมูล สิทธิ์ และลิงก์เหมือนเดิม — เข้าจากปุ่ม "รายงาน & ส่งออก" บนหัวหน้านี้
import { useEffect, useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import Link from "next/link";
import Button from "@mui/material/Button";
import { api, type JobActionBoard } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import DashboardActionBoard from "@/components/DashboardActionBoard";
import type { Contract, EquipmentDashboard, JobDashboard } from "@/lib/types";
import { FEATURES } from "@/lib/features";
import { dashboardFetchPlan } from "@/lib/fetchGuards";
import { WomsLoadingState } from "@/components/woms";

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

export default function DashboardPage() {
  const { status, has, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [board, setBoard] = useState<JobActionBoard | null>(null);
  const [equipDash, setEquipDash] = useState<EquipmentDashboard | null>(null);
  const [jobDash, setJobDash] = useState<JobDashboard | null>(null);

  // MOM-34: รีเฟรชข้อมูลหน้าหลักเองทุก 30 วินาที / เมื่อกลับมาที่แท็บ (ไม่แสดงตัวโหลดทับ)
  const [tick, setTick] = useState(0);
  useAutoRefresh(() => setTick((n) => n + 1), { enabled: status === "authed" });

  useEffect(() => {
    if (status !== "authed") return;
    let active = true;
    (async () => {
      // FE-02 (O-01): เรียกเฉพาะ endpoint ที่บทบาทมีสิทธิ์ (แผนเดียวกับหน้ารายงาน)
      const plan = dashboardFetchPlan(has, FEATURES, user?.role); // QA-010: DASH-01 ตามบทบาท
      const skip = Promise.resolve(null);
      const [c, j, ed, jd] = await Promise.all([
        plan.contracts ? safe(api.listContracts({})) : skip,
        plan.jobs ? safe(api.jobActionBoard()) : skip,
        plan.equipmentDashboard ? safe(api.dashboardEquipment()) : skip,
        plan.jobDashboard ? safe(api.dashboardJobs()) : skip,
      ]);
      if (!active) return;
      setContracts(c ? c.items : null);
      setBoard(j);
      setEquipDash(ed);
      setJobDash(jd);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [status, has, tick, user?.role]);

  if (status !== "authed") return null;
  if (loading) return <WomsLoadingState rows={4} />;
  return (
    <DashboardActionBoard
      board={board}
      jobDash={jobDash}
      equipDash={equipDash}
      contracts={contracts}
      actions={
        <Button component={Link} href="/reports" variant="outlined" data-testid="dashboard-reports-link">
          รายงาน &amp; ส่งออก
        </Button>
      }
    />
  );
}
