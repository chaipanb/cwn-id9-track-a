import type { ReactNode } from 'react';
import Link from 'next/link';
import './style.css';

export const metadata = { title: 'SiteGate', description: 'ระบบตรวจความปลอดภัย SiteGate' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th"><body><header><Link href="/submit">SiteGate</Link><nav><Link href="/submit">ส่งภาพ</Link><Link href="/results">ผล</Link><Link href="/report">รายงาน</Link><Link href="/telemetry">สถานะ</Link><form action="/api/logout" method="post"><button>ออกจากระบบ</button></form></nav></header><main>{children}</main></body></html>;
}
