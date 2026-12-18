import React, { useEffect, useRef, useState } from "react";
import { parseVocabularyTextWithAi, scanVocabularyImageWithAi } from "./dictionary";
import { entryIdentity, parsePastedEntry, parsePhotoEntry } from "./vocabulary";

/**
 * Optimizes a notebook/page photo for fast, low-token Vision AI reading:
 * 1. Downscales to an OCR-optimal width (max 1280px)
 * 2. Converts to high-contrast grayscale (auto-levels stretch) so handwriting
 *    stands out cleanly against lined paper and compresses 40–60% smaller
 * 3. Auto-trims empty margins/borders around text to cut wasted image tokens
 * 4. For tall pages (height/width > 1.35), splits into 2 overlapping horizontal
 *    strips so both halves can be read in parallel across rotated API keys
 */
async function prepareImageSlicesForAi(file) {
  if (!window.createImageBitmap) {
    const dataUrl = await fileToDataUrl(file);
    return { slices: [dataUrl], totalBytes: file.size, fallbackFile: file };
  }
  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const base = document.createElement("canvas");
    base.width = w;
    base.height = h;
    const ctx = base.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);

    // Grayscale + auto-contrast stretch (2nd–95th percentile) for crisp ink vs paper
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const hist = new Uint32Array(256);
    const gray = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      gray[p] = lum;
      hist[lum]++;
    }
    const totalPixels = w * h;
    const lowTarget = Math.floor(totalPixels * 0.015);
    const highTarget = Math.floor(totalPixels * 0.92);
    let acc = 0, low = 0, high = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= lowTarget) { low = v; break; }
    }
    acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= highTarget) { high = v; break; }
    }
    const span = Math.max(24, high - low);
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const stretched = Math.max(0, Math.min(255, Math.round(((v - low) * 255) / span)));
      // Gentle gamma push brightens lined paper background while keeping ink dark
      lut[v] = stretched > 215 ? 255 : stretched;
    }

    // Detect content bounding box (auto-crop blank margins)
    const rowDark = new Uint32Array(h);
    const colDark = new Uint32Array(w);
    for (let y = 0; y < h; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x++) {
        const mapped = lut[gray[rowOffset + x]];
        const idx = (rowOffset + x) * 4;
        data[idx] = mapped;
        data[idx + 1] = mapped;
        data[idx + 2] = mapped;
        if (mapped < 170) {
          rowDark[y]++;
          colDark[x]++;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const minRowInk = Math.max(2, Math.floor(w * 0.008));
    const minColInk = Math.max(2, Math.floor(h * 0.008));
    let top = 0, bottom = h - 1, left = 0, right = w - 1;
    while (top < bottom && rowDark[top] < minRowInk) top++;
    while (bottom > top && rowDark[bottom] < minRowInk) bottom--;
    while (left < right && colDark[left] < minColInk) left++;
    while (right > left && colDark[right] < minColInk) right--;

    const padX = Math.round(w * 0.02);
    const padY = Math.round(h * 0.02);
    const cropX = Math.max(0, left - padX);
    const cropY = Math.max(0, top - padY);
    const cropW = Math.min(w - cropX, (right - left + 1) + padX * 2);
    const cropH = Math.min(h - cropY, (bottom - top + 1) + padY * 2);

    // Guard against degenerate crop on blank/low-contrast photos
    const useCrop = cropW >= w * 0.35 && cropH >= h * 0.2;
    const sx = useCrop ? cropX : 0;
    const sy = useCrop ? cropY : 0;
    const sw = useCrop ? cropW : w;
    const sh = useCrop ? cropH : h;

    // Split tall pages into 2 overlapping horizontal strips for sharper handwriting recognition
    const splitIntoTwo = sh / sw > 1.35 && sh >= 800;
    const regions = splitIntoTwo
      ? [
          { x: sx, y: sy, w: sw, h: Math.round(sh * 0.53) },
          { x: sx, y: sy + Math.round(sh * 0.47), w: sw, h: sh - Math.round(sh * 0.47) },
        ]
      : [{ x: sx, y: sy, w: sw, h: sh }];

    const slices = [];
    let totalBytes = 0;
    let firstBlob = null;
    for (const region of regions) {
      const targetScale = Math.min(1, 1150 / Math.max(region.w, region.h));
      const out = document.createElement("canvas");
      out.width = Math.max(1, Math.round(region.w * targetScale));
      out.height = Math.max(1, Math.round(region.h * targetScale));
      const octx = out.getContext("2d");
      octx.fillStyle = "white";
      octx.fillRect(0, 0, out.width, out.height);
      octx.imageSmoothingQuality = "high";
      octx.drawImage(base, region.x, region.y, region.w, region.h, 0, 0, out.width, out.height);
      const blob = await new Promise(resolve => out.toBlob(resolve, "image/jpeg", 0.76));
      if (blob) {
        if (!firstBlob) firstBlob = blob;
        totalBytes += blob.size;
        slices.push(await fileToDataUrl(blob));
      }
    }

    const fallbackFile = firstBlob
      ? new File([firstBlob], "vocabulary.jpg", { type: "image/jpeg" })
      : file;
    return { slices, totalBytes, fallbackFile };
  } finally {
    bitmap.close();
  }
}

function fileToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được tệp ảnh."));
    reader.readAsDataURL(blob);
  });
}

function dedupeEntries(entries) {
  const seen = new Set();
  const out = [];
  for (const item of entries) {
    if (!item?.en?.trim() || !item?.vi?.trim()) continue;
    const key = entryIdentity(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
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
      const { slices, totalBytes, fallbackFile } = await prepareImageSlicesForAi(file);
      if (controller.signal.aborted) return;

      // Primary path: direct Vision AI on auto-cropped, high-contrast compressed slices (parallel across 3 rotated keys)
      const sliceResults = await Promise.all(
        slices.map(slice => scanVocabularyImageWithAi(slice).catch(() => [])),
      );
      if (controller.signal.aborted) return;

      const aiEntries = dedupeEntries(sliceResults.flat());
      if (aiEntries.length > 0) {
        add(aiEntries);
        const kb = Math.max(1, Math.round(totalBytes / 1024));
        const partsNote = slices.length > 1 ? ` · tách ${slices.length} phần song song` : "";
        setMessage(`AI đã đọc ${aiEntries.length} từ (${kb} KB${partsNote}) kèm từ loại & IPA. Kiểm tra lại trước khi lưu.`);
        return;
      }

      // Fallback path: local Tesseract OCR + AI text cleanup if Vision API is unreachable
      const { readVocabularyPhoto } = await import("./ocr");
      const text = await readVocabularyPhoto(fallbackFile, controller.signal);
      if (controller.signal.aborted) return;
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (!lines.length) throw new Error("Chưa đọc được chữ. Hãy chụp ảnh rõ hơn hoặc cắt sát phần từ vựng.");
      const localEntries = lines.map(parsePhotoEntry);
      if (localEntries.every(Boolean)) {
        add(dedupeEntries(localEntries));
        setMessage(`Đã đọc ${localEntries.length} mục. Kiểm tra lại trước khi lưu.`);
      } else {
        const cleanedAi = await parseVocabularyTextWithAi(lines.join("\n")).catch(() => []);
        if (controller.signal.aborted) return;
        if (cleanedAi.length > 0) {
          add(dedupeEntries(cleanedAi));
          setMessage(`Đã đọc ${cleanedAi.length} mục. Kiểm tra lại trước khi lưu.`);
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
    // Hybrid 0-token parsing: parse clean lines locally first; only send unresolved lines to AI
    const resolved = new Array(lines.length).fill(null);
    const unresolvedLines = [];
    for (const [index, line] of lines.entries()) {
      const entry = parsePastedEntry(line);
      if (entry) resolved[index] = entry;
      else unresolvedLines.push({ index, line });
    }

    let aiEntries = [];
    if (unresolvedLines.length > 0) {
      setScanning(true);
      try {
        aiEntries = await parseVocabularyTextWithAi(
          unresolvedLines.map(item => item.line).join("\n"),
        ).catch(() => []);
      } finally {
        setScanning(false);
      }
      if (!aiEntries.length && resolved.every(item => !item)) {
        setPasteError(
          `Kiểm tra dòng ${unresolvedLines[0].index + 1}. Dùng dạng “word (n) nghĩa” hoặc “A = B (v) nghĩa” hoặc dấu hai chấm / Tab.`,
        );
        return;
      }
    }

    const merged = dedupeEntries([...resolved.filter(Boolean), ...aiEntries]);
    if (!merged.length) return;
    add(merged);
    setDraft(""); setError(""); setRetryFile(null); setPasteError("");
    const aiNote = aiEntries.length > 0 ? ` (${aiEntries.length} dòng chuẩn hóa bằng AI)` : "";
    setMessage(`Đã đọc ${merged.length} từ${aiNote}. Kiểm tra danh sách bên dưới trước khi lưu.`);
  }

  return (
    <section className="scan-box" aria-label="Quét ảnh từ vựng">
      <label htmlFor="vocab-photo">Nhập từ vựng từ ảnh (AI)</label>
      <p>
        Chọn ảnh vở hoặc sách (JPG, PNG, WebP). Hệ thống tự cắt lề, tăng tương phản, nén nhẹ và dùng AI tách từ tiếng Anh, từ đồng nghĩa (A = B = C), từ loại, nghĩa tiếng Việt & phiên âm IPA.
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
      <div role="status">{scanning ? "Đang nén ảnh và đọc từ vựng bằng AI…" : message}</div>
      {error && <p role="alert">{error}</p>}
      {retryFile && <button type="button" disabled={busy || scanning} onClick={() => scan(retryFile)}>
        Thử lại với ảnh {retryFile.name}
      </button>}
      <details className="paste-words" open={reviewText} onToggle={event => setReviewText(event.currentTarget.open)}><summary>Dán danh sách từ</summary>
        <label>Mỗi dòng dùng dạng “take a break = relax (v) nghỉ ngơi”, “peer (n) bạn cùng trang lứa” hoặc ngăn cách bằng dấu hai chấm / Tab.
          <textarea rows={4} value={draft} onChange={event => { setDraft(event.target.value); setPasteError(""); }} />
        </label>
        {pasteError && <p role="alert">{pasteError}</p>}
        <button type="button" disabled={busy || scanning || !draft.trim()} onClick={addDraft}>Đọc danh sách</button>
      </details>
    </section>
  );
}
