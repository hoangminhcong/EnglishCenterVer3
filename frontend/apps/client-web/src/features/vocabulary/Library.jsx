import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getTodayIsoInVietnam, shiftIsoYmd } from "@english-center/utils";
import { useGarden } from "./gardenContext";
import { lookupReadings } from "./dictionary";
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
  const missing = new Set(rows.map(w => w.en.trim()).filter(en => en && !known.has(en)));
  const batch = JSON.stringify([...missing].slice(0, 500));
  useEffect(() => {
    const words = JSON.parse(batch);
    if (!words.length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await lookupReadings(words);
        if (!controller.signal.aborted)
          setKnown(prev => new Map([...prev, ...Object.entries(found)]));
      } catch {
        // The learner can still enter a reading manually.
      }
    }, 300);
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
    try {
      const id = append
        ? await garden.appendWords(pot.id, rows)
        : wordForm
          ? await garden.createPot(course.id, title, rows)
          : await garden.createCourse(title);
      created(id);
    } catch (ex) {
      error(ex.message);
      setBusy(false);
    }
  }
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
      <dialog ref={dialog}
        className="modal"
        aria-label={heading}
        onCancel={event => { event.preventDefault(); if (!busy) close(); }}
      >
        <header>
          <h2>{heading}</h2>
          <button aria-label="Đóng" disabled={busy} onClick={close}>
            ×
          </button>
        </header>
        <form onSubmit={submit}>
          {!append && (
            <label>
              {type === "pot" ? "Tên chậu cây" : "Tên vườn cây"}
              <input
                autoFocus
                name="title"
                defaultValue={initialTitle}
                required
                maxLength={120}
                placeholder={
                  type === "pot"
                    ? "Ví dụ: Level 1"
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
                    {[
                      ["en", "Tiếng Anh", 180],
                      ["pos", "Từ loại", 30],
                      ["vi", "Nghĩa tiếng Việt", 400],
                      ["clue", "Gợi ý (tùy chọn)", 180],
                      ["synonyms", "Từ đồng nghĩa", 1500],
                    ].map(([key, name, max]) => (
                      <input
                        key={key}
                        aria-label={name + " " + (i + 1)}
                        placeholder={name}
                        maxLength={max}
                        required={key === "en" || key === "vi"}
                        value={word[key] ?? ""}
                        onChange={(e) => edit(i, key, e.target.value)}
                      />
                    ))}
                    <button
                      type="button"
                      disabled={!append && rows.length === 1}
                      aria-label={"Bỏ từ " + (i + 1)}
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                    <label className="ipa-field">
                      Phiên âm (IPA)
                      <input
                        aria-label={"IPA " + (i + 1)}
                        value={word.ipa ?? pronunciations.get(word.en.trim()) ?? ""}
                        placeholder={pronunciations.get(word.en.trim()) === ""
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
                disabled={rows.length >= capacity}
                onClick={() =>
                  setRows([...rows, { en: "", vi: "", pos: "", clue: "" }])
                }
              >
                ＋ Thêm từ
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
  const courseId = Number(path[1]),
    potId = Number(path[3]),
    mode = path[4];
  const courses = library?.courses;
  const course = courses?.find((x) => x.id === courseId),
    pot = course?.pots.find((p) => p.id === potId);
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
              <div>
                <b>
                  {flowerLabels[stage]} · {pot.bloomed} / {pot.total} từ đã học xong
                </b>
                <div className="progress slim">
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
                <button disabled={!pot.total} onClick={() => go(detail + "/speed")}>
                  {stage === 7 ? "Tưới hoa · Speed Review" : "ϟ Speed Review"}
                </button>
                <button
                  className="mint"
                  disabled={!pot.total}
                  onClick={() => go(detail + "/learn")}
                >
                  Học bình thường →
                </button>
              </div>
            </div>
            <div className="section-title">
              <h2>Từ trong chậu</h2>
              <div className="actions">
                <span>Kỷ lục tốc độ · {pot.best} điểm</span>
                <button className="primary" onClick={() => setModal("append")}>
                  Nhập từ vựng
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
            <div className="word-table">
              <div className="word-head"><b>Tiếng Anh</b><b>Nghĩa</b><b>Từ đồng nghĩa</b><span/></div>
              {pool.map((w) => (
                <div key={w.id}>
                  <b>
                    {w.en} <small>{w.pos}</small>
                    {w.ipa && <small className="word-ipa">{w.ipa}</small>}
                  </b>
                  <span>{w.vi}</span>
                  <button className="synonym-cell" aria-label={"Sửa từ đồng nghĩa của " + w.en} onClick={() => setEditing({ action: "synonyms", item: w })}>{w.synonyms || "—"} <small>✎</small></button>
                  <span title={"Cấp " + w.level + "/6"}>
                    {w.level === 6 ? "🌼" : w.level === 3 ? "🌱" : "·"}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : course ? (
          <>
            <div className="section-title course-heading">
              <h2>Các chậu cây</h2>
              <div className="actions">
                <button onClick={() => setEditing({scope: "course", action: "title", item: course})}>Đổi tên vườn cây</button>
                <button onClick={() => setEditing({scope: "course", action: "delete", item: course})}>Xóa vườn cây</button>
                <button
                  className="primary"
                  onClick={() => setModal("pot")}
                >
                  ＋ Tạo chậu cây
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
                {course.pots.map((item, i) => <PotCard key={item.id} pot={item} index={i}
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
