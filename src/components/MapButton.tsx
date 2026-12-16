"use client";
// FB-15 / FB-16 (Feedback 07/12/69): ปุ่มเปิดแผนที่ของสาขา — เปิดแท็บใหม่ (Google Maps) · ไม่มีลิงก์ = ไม่แสดงปุ่ม
//   ขนาดกดได้ ≥ 44px บนมือถือ (ผู้ใช้สูงอายุ/ช่างใช้มือเดียว)
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import Button from "@mui/material/Button";

export default function MapButton({ url, label, size = "medium" }: { url?: string; label: string; size?: "small" | "medium" }) {
  if (!url) return null;
  return (
    <Button
      component="a"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      variant="outlined"
      size={size}
      startIcon={<MapOutlinedIcon />}
      // QA-006 (WCAG 2.5.3): ชื่อต้องมีคำที่เห็นบนปุ่ม ("Map")
      aria-label={`Map เปิดแผนที่ ${label} (แท็บใหม่)`}
      data-testid="map-button"
      onClick={(e) => e.stopPropagation()}
      sx={{ flex: "none", minHeight: { xs: 44, md: size === "small" ? 32 : 40 }, fontWeight: 700, whiteSpace: "nowrap" }}
    >
      Map
    </Button>
  );
}
