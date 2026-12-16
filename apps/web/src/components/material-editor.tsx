"use client";

import { useState } from "react";
import { materials } from "@/lib/materials";
import { ReferencePhoto, useMaterialPhotos } from "./material-photos";

export function MaterialEditor({ kind }: { kind: "ink" | "paper" }) {
  const choices = materials.filter(item => item.kind === kind);
  const [id, setId] = useState<string>(choices[0].id);
  const [revision, setRevision] = useState(0);
  const photos = useMaterialPhotos(revision);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  async function save(form: HTMLFormElement, remove: boolean) {
    if (busy || (remove && !window.confirm("下架這張參考圖？"))) return;
    const data = new FormData(form);
    if (remove) { data.set("remove", "yes"); data.delete("file"); }
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/materials", { method: "POST", body: data });
      const result = await res.json();
      if (!res.ok || !result.ok) return setMessage(result.error || "更新失敗。");
      setRevision(n => n + 1);
      setPreview("");
      setMessage(remove ? "已下架。" : "已上架。");
    } catch { setMessage("未能更新，請稍後重試。"); }
    finally { setBusy(false); }
  }
  return <details className="my-5 border-2 p-4">
    <summary className="cursor-pointer font-bold">下單頁參考圖</summary>
    <form key={id + revision} className="mt-4 grid max-w-lg gap-4" onSubmit={event => {
      event.preventDefault();
      void save(event.currentTarget, false);
    }}>
      <label>項目　<select disabled={busy} name="id" value={id} onChange={event => {
        setId(event.target.value); setPreview(""); setMessage("");
      }}>{choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <ReferencePhoto photo={photos[id]} />
      <label>PNG 或 JPEG（最多 3 MB）
        <input className="block" disabled={busy} required type="file" name="file" accept="image/png,image/jpeg"
          onChange={event => {
            const file = event.target.files?.[0];
            setPreview("");
            if (!file || file.size > 3 * 1024 * 1024) return setMessage("請選擇 3 MB 以內的圖片。");
            setMessage("");
            const reader = new FileReader();
            reader.onload = () => setPreview(String(reader.result));
            reader.readAsDataURL(file);
          }} />
      </label>
      {preview && <ReferencePhoto photo={{ src: preview, alt: "待上架圖片" }} />}
      <label>圖片描述<input className="block w-full border p-2" name="alt" maxLength={120} required disabled={busy} /></label>
      <div className="flex gap-5">
        <button type="submit" disabled={busy} className="bg-primary px-4 py-2 font-bold">上架圖片</button>
        {photos[id] && <button type="button" disabled={busy} onClick={event => void save(event.currentTarget.form!, true)}>下架圖片</button>}
      </div>
    </form>
    <p role="status">{message}</p>
  </details>;
}
