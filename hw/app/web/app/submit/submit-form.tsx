'use client';

import { useState } from 'react';

export default function SubmitForm() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/submit', { method: 'POST', body: new FormData(event.currentTarget) });
      const body = await response.json();
      if (!response.ok) setError(body.error || 'ส่งงานไม่สำเร็จ');
    } catch {
      setError('เชื่อมต่อระบบไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  }

  return <section><h1>ส่งภาพตรวจความปลอดภัย</h1>
    <form onSubmit={submit}>
      <label htmlFor="files">ไฟล์ JPG หรือ PNG (สูงสุด 30 ไฟล์)</label>
      <input id="files" type="file" name="files" accept="image/jpeg,image/png" multiple data-testid="submit-files" />
      <label><input type="checkbox" name="urgent" value="true" data-testid="submit-urgent" /> งานด่วน (สูงสุด 5 ภาพ)</label>
      <button data-testid="submit-send" disabled={busy}>{busy ? 'กำลังส่ง…' : 'ส่งตรวจ'}</button>
      <p className="error" role="alert" data-testid="submit-error" style={{ display: error ? 'block' : 'none' }}>{error}</p>
    </form>
  </section>;
}
