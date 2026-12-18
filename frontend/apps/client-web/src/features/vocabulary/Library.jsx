import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Pencil, Plus, Sprout, Trash2, Trophy, X, Zap } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getTodayIsoInVietnam, shiftIsoYmd } from "@english-center/utils";
import { useGarden } from "./gardenContext";
import { lookupWordMeta } from "./dictionary";
import { example } from "./learning";
import Study from "./Study";
import ImageScan from "./ImageScan";
import { entryIdentity } from "./vocabulary";
import Plant from "./Plant";
import { GardenDialog, PotCard } from "./PotCard";
import { GardenBanner, GardenCollection } from "./GardenLibrary";
import { flowerStage, flowerLabels, vietnamDate } from "./flowers";
import "./style.css";

function usePronunciations(rows) {
  const [known, setKnown] = useState(() => new Map());
  // Skip words that already have IPA populated (e.g. from Vision AI scan) to avoid redundant /lookup calls
  const missing = new Set(
    rows
      .filter(w => !(w.ipa && w.ipa.trim()))
      .map(w => w.en.trim())
      .filter(en => en && !known.has(en)),
  );
  const batch = JSON.stringify([...missing].slice(0, 100));
  useEffect(() => {
    const words = JSON.parse(batch);
    if (!words.length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await lookupWordMeta(words);
        if (!controller.signal.aborted)
          setKnown(prev => new Map([...prev, ...Object.entries(found)]));
      } catch {
        // The learner can still enter a reading manually.
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [batch]);
  return known;
}

function Creator({ type, course, pot, initialTitle, existing = [], close, created }) {
  const garden = useGarden();
  const dialog = useRef(null);
  const titleInput = useRef(null);
  const append = type === "append";
  const wordForm = type !== "course";
  const heading = append
    ? "Nhập từ vào " + pot.title
    : wordForm
      ? "Tạo chậu cây"
      : "Tạo vườn cây";
  const capacity = 500 - (append ? existing.length : 0);
  const [rows, setRows] = useState(
      append ? [] : [{ en: "", vi: "", pos: "", clue: "" }],
    ),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false),
    [scanning, setScanning] = useState(false);
  const pronunciations = usePronunciations(rows);
  function mergeScan(words) {
    setRows((current) => {
      const entered = current.filter((w) => Object.values(w).some(Boolean));
      const seen = new Set(
        [...(append ? existing : []), ...entered].map(entryIdentity),
      );
      const fresh = words.filter((w) => {
        const key = entryIdentity(w);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return [...entered, ...fresh];
    });
  }
  function edit(i, field, v) {
    setRows(prev => prev.map((w, j) => {
      if (i !== j) return w;
      if (field === "en" && w.en.trim().toLowerCase() !== v.trim().toLowerCase())
        return { ...w, en: v, ipa: null };
      return { ...w, [field]: v };
    }));
  }
  async function submit(e) {
    e.preventDefault();
    if (
      busy ||
      scanning ||
      (wordForm && (!rows.length || rows.length > capacity))
    )
      return;
    setBusy(true);
    error("");
    const title = new FormData(e.target).get("title");
    const preparedRows = wordForm
      ? rows.map(w => {
          const meta = pronunciations.get(w.en.trim());
          return {
            ...w,
            ipa: w.ipa ?? meta?.ipa ?? "",
            pos: w.pos?.trim() ? w.pos : (meta?.pos ?? ""),
          };
        })
      : rows;
    try {
      const id = append
        ? await garden.appendWords(pot.id, preparedRows)
        : wordForm
          ? await garden.createPot(course.id, title, preparedRows)
          : await garden.createCourse(title);
      created(id);
    } catch (ex) {
      error(ex.message);
      setBusy(false);
    }
  }
  useEffect(() => {
    dialog.current.showModal();
    titleInput.current?.focus({ preventScroll: true });
  }, []);
  return (
      <dialog ref={dialog}
        className="modal"
        aria-labelledby="vocabulary-creator-title"
        onCancel={event => { event.preventDefault(); if (!busy) close(); }}
      >
        <form onSubmit={submit}>
          <header>
            <span className="creator-symbol"><Sprout size={22} aria-hidden="true" /></span>
            <h2 id="vocabulary-creator-title">{heading}</h2>
            <button type="button" className="creator-close" aria-label="Đóng" disabled={busy} onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="creator-body">
            {!append && (
              <label>
                {type === "pot" ? "Tên chậu cây" : "Tên vườn cây"}
                <input
                  ref={titleInput}
                  name="title"
                  defaultValue={initialTitle}
                  required
                  maxLength={120}
                  placeholder={
                    type === "pot"
                      ? "Ví dụ: Từ vựng công sở"
                      : "Ví dụ: Từ vựng Giao tiếp"
                  }
                />
              </label>
            )}
            {wordForm && (
              <>
                <ImageScan
                  busy={busy}
                  scanning={scanning}
                  setScanning={setScanning}
                  add={mergeScan}
                />
                <div className="row-title">
                  <h3>Từ vựng ({rows.length})</h3>
                  {!append && (
                    <button
                      type="button"
                      className="textbtn"
                      onClick={() =>
                        setRows([
                          ...rows.filter((w) => w.en || w.vi || w.pos),
                          ...example.map(([en, vi, pos, synonyms]) => ({
                            en,
                            vi,
                            pos,
                            clue: "", synonyms,
                          })),
                        ])
                      }
                      disabled={rows.length > 495}
                    >
                      Thêm 5 từ mẫu
                    </button>
                  )}
                </div>
                <div className="entry-list">
                  {rows.map((word, i) => (
                    <div className="entry" key={i}>
                      <div className="entry-heading">
                        <strong>Từ {i + 1}</strong>
                        <button
                          type="button"
                          disabled={!append && rows.length === 1}
                          aria-label={"Bỏ từ " + (i + 1)}
                          onClick={() => setRows(rows.filter((_, j) => j !== i))}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </div>
                      {[
                        ["en", "Tiếng Anh", "appointment", 180, true],
                        ["vi", "Nghĩa tiếng Việt", "Cuộc hẹn", 400, true],
                        ["pos", "Từ loại", "Danh từ", 30, false],
                        ["clue", "Gợi ý", "Đặt lịch", 180, false],
                        ["synonyms", "Từ đồng nghĩa", "Meeting", 1500, false],
                      ].map(([key, name, placeholder, max, required]) => (
                        <label key={key}>
                          {name}{required && <span className="creator-required" aria-hidden="true"> *</span>}
                          <input
                            aria-label={name + " " + (i + 1)}
                            placeholder={placeholder}
                            maxLength={max}
                            required={required}
                            value={word[key] ?? ""}
                            onChange={(e) => edit(i, key, e.target.value)}
                          />
                        </label>
                      ))}
                      <label>
                        Phiên âm (IPA)
                        <input
                          aria-label={"IPA " + (i + 1)}
                          value={word.ipa ?? pronunciations.get(word.en.trim())?.ipa ?? ""}
                          placeholder={pronunciations.get(word.en.trim())?.ipa === ""
                            ? "Chưa có trong từ điển"
                            : "Tự điền theo từ tiếng Anh"}
                          maxLength={180}
                          onChange={e => edit(i, "ipa", e.target.value)}
                        />
                      </label>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="creator-add-word"
                  disabled={rows.length >= capacity}
                  onClick={() =>
                    setRows([...rows, { en: "", vi: "", pos: "", clue: "" }])
                  }
                >
                  <Plus size={17} aria-hidden="true" /> Thêm từ
                </button>
                {rows.length > capacity && (
                  <p role="alert">
                    Chậu còn chỗ cho {capacity} từ. Hãy bỏ bớt{" "}
                    {rows.length - capacity} dòng trước khi lưu.
                  </p>
                )}
              </>
            )}
            {err && <p role="alert">{err}</p>}
          </div>
          <footer>
            <button type="button" disabled={busy} onClick={close}>
              Hủy
            </button>
            <button
              disabled={
                busy ||
                scanning ||
                (wordForm && (!rows.length || rows.length > capacity))
              }
              className="primary"
            >
              {busy
                ? "Đang lưu…"
                : append
                  ? "Thêm từ vào chậu"
                  : "Lưu " + (wordForm ? "chậu cây" : "vườn cây")}
            </button>
          </footer>
        </form>
      </dialog>
  );
}
function WitherSchedule({ pot, onSaved }) {
  const garden = useGarden();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const localDate = pot.nextWitherAt
    ? new Date(Date.parse(pot.nextWitherAt) + 7 * 3600000).toISOString().slice(0, 16)
    : "";
  async function submit(event) {
    event.preventDefault();
    const date = new FormData(event.currentTarget).get("date");
    setError("");
    setSaving(true);
    try {
      await garden.reschedule(pot.id, new Date(date + ":00+07:00").toISOString());
      onSaved();
    } catch (ex) {
      setError(ex.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="wither-editor">
      <summary>Sửa ngày héo</summary>
      <form onSubmit={submit}>
        <label>Ngày và giờ héo (giờ Việt Nam)
          <input type="datetime-local" name="date" required defaultValue={localDate} />
        </label>
        <button disabled={saving}>{saving ? "Đang lưu…" : "Lưu lịch"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}

export default function Library({ account }) {
  const garden = useGarden();
  const navigate = useNavigate();
  const root = "/student/vocabulary";
  const go = (suffix) => navigate(root + suffix);
  const route = useParams()["*"] || "";
  const path = route.split("/");
  const [library, setLibrary] = useState(null),
    [words, setWords] = useState(null),
    [revision, reload] = useState(0),
    [modal, setModal] = useState(""),
    [initialTitle, setInitialTitle] = useState(""),
    [editing, setEditing] = useState(null),
    [now, setNow] = useState(Date.now),
    [imported, setImported] = useState(null),
    [error, setError] = useState("");
  const courseId = path[1] || "",
    potId = path[3] || "",
    mode = path[4];
  const courses = library?.courses;
  const course = courses?.find((x) => String(x.id) === String(courseId)),
    pot = course?.pots.find((p) => String(p.id) === String(potId));
  useEffect(() => {
    const refreshClock = () => setNow(Date.now());
    const deadlines = (courses || []).flatMap((c) =>
      c.pots.map((p) => Date.parse(p.nextWitherAt)).filter((time) => time > now)
    );
    const tomorrow = shiftIsoYmd(getTodayIsoInVietnam(new Date(now)), 1);
    const midnight = Date.parse(tomorrow + "T00:00:00+07:00");
    const nextDue = deadlines.reduce((a, b) => Math.min(a, b), midnight);
    const timer = setTimeout(refreshClock, Math.max(nextDue - Date.now(), 0));
    window.addEventListener("focus", refreshClock);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refreshClock);
    };
  }, [courses, now]);
  const stage = pot && flowerStage(pot, now);
  useEffect(() => {
    let live = true;
    garden.getLibrary()
      .then((data) => {
        if (live) setLibrary(data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [garden, revision, route]);
  useEffect(() => {
    let live = true;
    if (potId)
      garden.listWords(potId)
        .then((data) => {
          if (live) setWords({ potId, mode, data });
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [garden, potId, revision, mode]);
  const base = "/courses/" + courseId,
    detail = base + "/pots/" + potId;
  const pool =
    words?.potId === potId && words.mode === mode ? words.data : null;
  if (pot && pool && ["learn", "speed"].includes(mode))
    return (
      <Study
        key={[potId, mode, revision].join("-")}
        account={account}
        course={course}
        pot={pot}
        pool={pool}
        mode={mode}
        leave={() => go(detail)}
        restart={() => {
          setWords(null);
          reload((n) => n + 1);
        }}
      />
    );
  function created(id) {
    setModal("");
    reload((n) => n + 1);
    if (modal === "append") {
      setImported({ potId, count: id });
      return;
    }
    go(modal === "course" ? "/courses/" + id : base + "/pots/" + id);
  }
  const loading = !courses || (pot && !pool);
  return (
    <div className="garden-shell">
      <GardenBanner account={account} library={library} course={course} pot={pot} now={now} />
      <section className="garden-content">
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              onClick={() => {
                setError("");
                reload((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </p>
        )}
        {loading ? (
          <p>Đang tải…</p>
        ) : (courseId && !course) || (potId && !pot) ? (
          <section className="blank">
            <h2>Không tìm thấy mục này</h2>
            <Link to={root}>Về thư viện</Link>
          </section>
        ) : pot ? (
          <>
            <div className="learnbar">
              <div className="learnbar-status">
                <div className="learnbar-summary">
                  <span className="learnbar-stage" data-wilted={stage === 7 || undefined}>
                    <Sprout size={16} aria-hidden="true" /> {flowerLabels[stage]}
                  </span>
                  <strong>{pot.bloomed} / {pot.total} từ đã học xong</strong>
                </div>
                <div className="progress" role="progressbar" aria-label="Tiến độ học từ trong chậu"
                  aria-valuenow={pot.bloomed} aria-valuemax={pot.total || 1}>
                  <i style={{ width: (100 * pot.bloomed) / (pot.total || 1) + "%" }} />
                </div>
                {stage === 4 || stage === 5 ? (
                  <p>Thắng {2 - (pot.reviewWins || 0)} lượt Speed Review nữa để hoa nở.</p>
                ) : stage === 7 ? (
                  <p>Thắng một lượt Speed Review để hoa tươi lại.</p>
                ) : null}
                {stage >= 6 && <>
                  {pot.nextWitherAt && <p>{stage === 7 ? "Đã héo lúc " : "Sẽ héo lúc "}{vietnamDate(pot.nextWitherAt)} (giờ Việt Nam)</p>}
                  <WitherSchedule key={pot.id + ":" + pot.nextWitherAt} pot={pot} onSaved={() => reload((n) => n + 1)} />
                </>}
              </div>
              <div className="actions">
                <button className="garden-press practice-speed" disabled={!pot.total} onClick={() => go(detail + "/speed")}>
                  <Zap size={17} aria-hidden="true" /> {stage === 7 ? "Tưới hoa · Speed Review" : "Speed Review"}
                </button>
                <button
                  className="garden-press practice-start"
                  disabled={!pot.total}
                  onClick={() => go(detail + "/learn")}
                >
                  Học bình thường <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="section-title word-section-title">
              <h2 id="pot-words-title">Từ trong chậu</h2>
              <div className="actions">
                <span className="word-record"><Trophy size={15} aria-hidden="true" /> Kỷ lục tốc độ · {pot.best} điểm</span>
                <button className="garden-press" onClick={() => setModal("append")}>
                  <BookOpen size={17} aria-hidden="true" /> Nhập từ vựng
                </button>
              </div>
            </div>
            {imported?.potId === potId && (
              <p role="status">
                {imported.count
                  ? "Đã thêm " + imported.count + " từ vào chậu."
                  : "Các từ này đã có trong chậu."}
              </p>
            )}
            <table className="word-table" aria-labelledby="pot-words-title">
              <thead>
                <tr>
                  <th scope="col">Tiếng Anh</th><th scope="col">Nghĩa</th><th scope="col">Từ đồng nghĩa</th>
                  <th scope="col" aria-label="Cấp độ"><Sprout size={16} aria-hidden="true" /></th>
                </tr>
              </thead>
              <tbody>
                {pool.map((w) => (
                  <tr key={w.id}>
                    <th scope="row">
                      {w.en} {w.pos && <span className="word-pos">{w.pos}</span>}
                      {w.ipa && <small className="word-ipa">{w.ipa}</small>}
                    </th>
                    <td>{w.vi}</td>
                    <td>
                      <button className="synonym-cell" aria-label={"Sửa từ đồng nghĩa của " + w.en} onClick={() => setEditing({ action: "synonyms", item: w })}>
                        <span>{w.synonyms || "—"}</span><Pencil size={13} aria-hidden="true" />
                      </button>
                    </td>
                    <td className="word-level"><span role="img" aria-label={"Cấp " + w.level + "/6"}>{w.level === 6 ? "🌼" : w.level === 3 ? "🌱" : "·"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : course ? (
          <>
            <div className="section-title course-heading">
              <h2>Các chậu cây</h2>
              <div className="actions">
                <button
                  type="button"
                  className="garden-command"
                  onClick={() => setEditing({scope: "course", action: "title", item: course})}
                >
                  <Pencil size={15} aria-hidden="true" /> Đổi tên vườn cây
                </button>
                <button
                  type="button"
                  className="garden-command garden-delete"
                  onClick={() => setEditing({scope: "course", action: "delete", item: course})}
                >
                  <Trash2 size={16} aria-hidden="true" /> Xóa vườn cây
                </button>
                <button
                  type="button"
                  className="garden-create"
                  onClick={() => setModal("pot")}
                >
                  <Plus size={18} aria-hidden="true" /> Tạo chậu cây
                </button>
              </div>
            </div>
            {!course.pots.length ? (
              <section className="blank">
                <Plant level={1} />
                <h3>Chưa có chậu cây</h3>
                <p>Thêm một chậu cây và nhập các từ muốn học.</p>
              </section>
            ) : (
              <div className="pot-grid">
                {course.pots.map(item => <PotCard key={item.id} pot={item}
                  href={root + base + "/pots/" + item.id} now={now}
                  edit={(action, item) => setEditing({action, item})} />)}
              </div>
            )}
          </>
        ) : (
          <GardenCollection courses={courses} now={now} create={title => {
            setInitialTitle(title);
            setModal("course");
          }} />
        )}
      </section>
      {editing && <GardenDialog {...editing} now={now} close={() => setEditing(null)} saved={() => {
        if (editing.scope === "course" && editing.action === "delete") go("/courses");
        setEditing(null);
        reload(n => n + 1);
      }}/>}
      {modal && (
        <Creator
          type={modal}
          initialTitle={modal === "course" ? initialTitle : ""}
          course={course}
          pot={pot}
          existing={pool || []}
          close={() => setModal("")}
          created={created}
        />
      )}
    </div>
  );
}
