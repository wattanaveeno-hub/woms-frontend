"use client";

// 16 ธ.ค. 2569: ปุ่มไปหน้านำเข้า Excel — ใช้หน้าตาเดียวกันทุกหน้า (แทนปุ่มเปิด popup นำเข้าแบบเดิม)
import Link from "next/link";
import Button from "@mui/material/Button";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { useAuth } from "@/lib/AuthContext";

export default function ImportLinkButton({ href, label, perm }: { href: string; label: string; perm: string }) {
  const { has } = useAuth();
  if (!has(perm)) return null;
  return (
    <Button component={Link} href={href} variant="outlined" startIcon={<UploadFileIcon />}>
      {label}
    </Button>
  );
}
