import React, { useEffect, useRef, useState } from "react";
import { parseVocabularyTextWithAi } from "./dictionary";
import { parsePastedEntry, parsePhotoEntry } from "./vocabulary";

async function preparePhoto(file) {
  if (!window.createImageBitmap) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 256 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!jpeg || (scale === 1 && jpeg.size >= file.size)) return file;
    return new File([jpeg], "vocabulary.jpg", { type: "image/jpeg" });
  } finally { bitmap.close(); }
}

export default function ImageScan({ busy, scanning, setScanning, add }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [retryFile, setRetryFile] = useState(null);
  const [draft, setDraft] = useState("");
  const [reviewText, setReviewText] = useState(false);
  const [pasteError, setPasteError] = useState("");
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function scan(file) {
    if (!file || pending.current) return;
    setMessage("");
    setError("");
    setRetryFile(null);
    if (file.size > 24 * 1024 * 1024) {
      setError("Ảnh quá 24 MB. Hãy cắt ảnh hoặc chọn tệp nhỏ hơn.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setScanning(true);
    try {
      const photo = await preparePhoto(file);
      const { readVocabularyPhoto } = await import("./ocr");
      const text = await readVocabularyPhoto(photo, controller.signal);
      if (controller.signal.aborted) return;
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (!lines.length) throw new Error("Chưa đọc được chữ. Hãy chọn ảnh rõ hơn.");
      const entries = lines.map(parsePhotoEntry);
      if (entries.every(Boolean)) {
        add(entries);
        setMessage("Đã đọc " + entries.length + " mục. Kiểm tra lại trước khi lưu.");
      } else {
        const aiEntries = await parseVocabularyTextWithAi(lines.join("\n")).catch(() => []);
        if (controller.signal.aborted) return;
        if (aiEntries.length > 0) {
          add(aiEntries);
          setMessage("Đã đọc " + aiEntries.length + " mục. Kiểm tra lại trước khi lưu.");
        } else {
          setDraft(lines.join("\n"));
          setReviewText(true);
          setMessage("Kiểm tra văn bản đã nhận dạng và ngăn cách từ với nghĩa trước khi thêm.");
        }
      }
    } catch (ex) {
      if (!controller.signal.aborted) {
        setError(ex.message || "Chưa đọc được ảnh. Hãy thử lại hoặc dán danh sách từ.");
        setRetryFile(file);
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setScanning(false);
    }
  }
  async function addDraft() {
    const lines = draft.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length) return;
    const entries = [];
    let failedIndex = -1;
    for (const [index, line] of lines.entries()) {
      const entry = parsePastedEntry(line);
      if (!entry) {
        failedIndex = index;
        break;
      }
      entries.push(entry);
    }
    if (failedIndex >= 0) {
      setScanning(true);
      try {
        const aiEntries = await parseVocabularyTextWithAi(lines.join("\n")).catch(() => []);
        if (aiEntries.length > 0) {
          add(aiEntries);
          setDraft(""); setError(""); setRetryFile(null); setPasteError("");
          setMessage("Đã đọc " + aiEntries.length + " dòng. Kiểm tra danh sách bên dưới trước khi lưu.");
          return;
        }
      } finally {
        setScanning(false);
      }
      setPasteError("Kiểm tra dòng " + (failedIndex + 1) + ". Dùng dấu hai chấm hoặc Tab để ngăn cách từ và nghĩa.");
      return;
    }
    add(entries);
    setDraft(""); setError(""); setRetryFile(null); setPasteError("");
    setMessage("Đã đọc " + entries.length + " dòng. Kiểm tra danh sách bên dưới trước khi lưu.");
  }
  return (
    <section className="scan-box" aria-label="Quét ảnh từ vựng">
      <label htmlFor="vocab-photo">Nhập từ vựng từ ảnh</label>
      <p>
        Chọn ảnh JPG, PNG hoặc WebP. Cắt sát phần từ vựng để dễ đọc chữ nhỏ.
        Ảnh được nhận dạng ngay trên thiết bị.
      </p>
      <input
        id="vocab-photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={event => {
          const file = event.target.files[0];
          event.target.value = "";
          if (file) scan(file);
        }}
        disabled={busy || scanning}
      />
      <div role="status">{scanning ? "Đang đọc từ trong ảnh…" : message}</div>
      {error && <p role="alert">{error}</p>}
      {retryFile && <button type="button" disabled={busy || scanning} onClick={() => scan(retryFile)}>
        Thử lại với ảnh {retryFile.name}
      </button>}
      <details className="paste-words" open={reviewText} onToggle={event => setReviewText(event.currentTarget.open)}><summary>Dán danh sách từ</summary>
        <label>Mỗi dòng dùng dạng “fast = quick = rapid : nhanh” hoặc các cột cách nhau bằng Tab.
          <textarea rows={4} value={draft} onChange={event=>{setDraft(event.target.value);setPasteError("");}} />
        </label>
        {pasteError && <p role="alert">{pasteError}</p>}
        <button type="button" disabled={busy || scanning || !draft.trim()} onClick={addDraft}>Đọc danh sách</button>
      </details>
    </section>
  );
}
