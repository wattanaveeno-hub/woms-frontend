"use client";

// 16 ธ.ค. 2569: นำเข้าอะไหล่ (Master อะไหล่) จาก Excel — ขั้นตอนเดียวกับหน้านำเข้าลูกค้า
import ImportWizard from "@/components/import/ImportWizard";
import { serverImport } from "@/components/import/serverImport";

const H = serverImport({
  unit: "อะไหล่",
  path: "/api/parts/import",
  templatePath: "/api/parts/import/template.xlsx",
  templateName: "woms-parts-template.xlsx",
  logsPath: "/api/parts/imports",
});

export default function PartsImportPage() {
  return (
    <ImportWizard
      testId="parts-import"
      title="นำเข้าอะไหล่"
      subtitle="นำเข้ารายการอะไหล่จากไฟล์ Excel ระบบจะให้ตรวจทุกรายการก่อนบันทึก"
      perm="stock:manage"
      back={{ href: "/parts", label: "อะไหล่" }}
      unit="อะไหล่"
      instructions={
        <>ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่ออะไหล่หนึ่งรายการ · รหัสที่มีในระบบแล้วจะถูกข้าม ไม่แก้ทับ · ดูคำอธิบายแต่ละคอลัมน์ในชีต &quot;คำอธิบาย&quot; ของเทมเพลต · สูงสุด 2,000 แถวต่อไฟล์</>
      }
      {...H}
    />
  );
}
