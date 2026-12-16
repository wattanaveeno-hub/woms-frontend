"use client";

// 16 ธ.ค. 2569: นำเข้าคู่ค้า / ผู้จัดจำหน่ายจาก Excel — ขั้นตอนเดียวกับหน้านำเข้าลูกค้า
// เดิมอ่านไฟล์ในเบราว์เซอร์แล้วสร้างทีละแถวทันที (ไม่มีขั้นตรวจ) — ตอนนี้ตรวจที่เซิร์ฟเวอร์ก่อนบันทึก
// ?view=supplier = หน้าผู้จัดจำหน่าย (นำเข้าเป็นผู้จัดจำหน่ายทุกแถว)
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import CircularProgress from "@mui/material/CircularProgress";
import ImportWizard from "@/components/import/ImportWizard";
import { serverImport } from "@/components/import/serverImport";

const PARTNERS = serverImport({
  unit: "คู่ค้า",
  path: "/api/partners/import",
  templatePath: "/api/partners/import/template.xlsx",
  templateName: "woms-partners-template.xlsx",
  logsPath: "/api/partners/imports",
});
const SUPPLIERS = serverImport({
  unit: "ผู้จัดจำหน่าย",
  path: "/api/partners/import",
  extraBody: { type: "SUPPLIER" },
  templatePath: "/api/partners/import/template.xlsx?type=SUPPLIER",
  templateName: "woms-suppliers-template.xlsx",
  logsPath: "/api/partners/imports",
});

function Inner() {
  const supplier = useSearchParams().get("view") === "supplier";
  const unit = supplier ? "ผู้จัดจำหน่าย" : "คู่ค้า";
  return (
    <ImportWizard
      key={unit}
      testId="partners-import"
      title={`นำเข้า${unit}`}
      subtitle={`นำเข้า${unit}จากไฟล์ Excel ระบบจะให้ตรวจทุกรายการก่อนบันทึก`}
      perm="partners:create"
      back={supplier ? { href: "/partners?view=supplier", label: "ผู้จัดจำหน่าย" } : { href: "/partners", label: "คู่ค้า" }}
      unit={unit}
      instructions={
        <>
          ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่อหนึ่งราย · ชื่อที่มีในระบบแล้วจะถูกข้าม ไม่สร้างซ้ำ
          {supplier ? " · ทุกแถวจะถูกบันทึกเป็นผู้จัดจำหน่าย" : " · ประเภท: ลูกค้า / ผู้จัดจำหน่าย / ทั้งคู่ (ว่าง = ลูกค้า)"} · สูงสุด 1,000 แถวต่อไฟล์ · ไฟล์จากแม่แบบเดิมใช้ได้
        </>
      }
      {...(supplier ? SUPPLIERS : PARTNERS)}
    />
  );
}

export default function PartnersImportPage() {
  return (
    <Suspense fallback={<CircularProgress />}>
      <Inner />
    </Suspense>
  );
}
