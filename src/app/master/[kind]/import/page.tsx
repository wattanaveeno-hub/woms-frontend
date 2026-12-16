"use client";

// 16 ธ.ค. 2569: นำเข้าข้อมูลพื้นฐาน (ทีมช่าง โซน คลัง ฯลฯ) จาก Excel — ขั้นตอนเดียวกับหน้านำเข้าลูกค้า
// เดิมอ่านไฟล์ในเบราว์เซอร์แล้วเพิ่มทีละค่าทันที (ไม่มีขั้นตรวจ) — ตอนนี้ตรวจที่เซิร์ฟเวอร์ก่อนบันทึก
import { useMemo } from "react";
import { notFound, useParams } from "next/navigation";
import ImportWizard from "@/components/import/ImportWizard";
import { serverImport } from "@/components/import/serverImport";
import { masterLabel } from "@/lib/options";
import type { MasterKind } from "@/lib/types";

// ชนิดเดียวกับหน้า /master/[kind] (รุ่น/หมวดหมู่จัดการที่ "รุ่นเครื่อง (ข้อมูลหลัก)")
const VALID: MasterKind[] = ["team", "zone", "warehouse", "salesperson", "pm_package", "filter_unit"];

export default function MasterImportPage() {
  const params = useParams<{ kind: string }>();
  const kind = params.kind as MasterKind;
  const label = masterLabel[kind];
  const H = useMemo(
    () =>
      serverImport({
        unit: label,
        path: `/api/master/${kind}/import`,
        templatePath: `/api/master/${kind}/import/template.xlsx`,
        templateName: `woms-master-${kind}-template.xlsx`,
        logsPath: `/api/master/${kind}/imports`,
      }),
    [kind, label]
  );
  if (!VALID.includes(kind)) notFound();
  return (
    <ImportWizard
      testId="master-import"
      title={`นำเข้า${label}`}
      subtitle={`นำเข้า${label}จากไฟล์ Excel ระบบจะให้ตรวจทุกรายการก่อนบันทึก`}
      perm="master:manage"
      back={{ href: `/master/${kind}`, label }}
      unit={label}
      instructions={<>ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่อหนึ่งค่า · ค่าที่มีในระบบแล้วจะถูกข้าม · ยาวไม่เกิน 200 ตัวอักษร · สูงสุด 1,000 แถวต่อไฟล์ · ไฟล์จากแม่แบบเดิมใช้ได้</>}
      {...H}
    />
  );
}
