import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import axios from "axios"
import * as XLSX from "xlsx"

function AdminDashboard() {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [messageType, setMessageType] = useState("") // "success" | "error"
  const [counts, setCounts] = useState({
    sem6: { filled: 0, total: 0 },
    sem8: { filled: 0, total: 0 }
  })
  const [file, setFile] = useState(null)
  const [previewData, setPreviewData] = useState([])
  const [uploadType, setUploadType] = useState("students")

  // Theme (UI only)
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("theme")
      if (saved === "light" || saved === "dark") return saved
    } catch {}
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  })

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark"
    setTheme(next)
    try { localStorage.setItem("theme", next) } catch {}
  }

  const navigate = useNavigate()

  const downloadUnfilledExcel = async () => {
    try {
      const token = localStorage.getItem("token")
      const res = await axios.get("https://openelectivenitkkr.vercel.app/api/admin/unfilled-students", {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (!res.data || res.data.length === 0) {
        alert("No unfilled students found")
        return
      }
      const exportData = res.data.map(s => ({
        Name: s.name,
        "Roll Number": s.rollNumber,
        Department: s.dept,
        Semester: s.sem,
        CG: s.CG,
        "Avg CGPA": s.cgpa_avg,
        Email: s.email
      }))
      const worksheet = XLSX.utils.json_to_sheet(exportData)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, "Unfilled Students")
      XLSX.writeFile(workbook, "students_not_filled_choices.xlsx")
    } catch (err) {
      console.error(err)
      alert("Failed to download Excel")
    }
  }

  const fetchCounts = async () => {
    try {
      const token = localStorage.getItem("token")
      const res = await axios.get("https://openelectivenitkkr.vercel.app/api/admin/filled-counts", {
        headers: { Authorization: `Bearer ${token}` }
      })
      setCounts(res.data)
    } catch (err) {
      console.error("Failed to fetch counts")
    }
  }

  useEffect(() => { fetchCounts() }, [])

const handleFilePreview = (file) => {
  const reader = new FileReader()

  reader.onload = (e) => {
    const workbook = XLSX.read(e.target.result, { type: "binary" })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const data = XLSX.utils.sheet_to_json(sheet)

    if (!data || data.length === 0) {
      alert("Excel is empty ❌")
      setFile(null)
      setPreviewData([])
      return
    }

    const requiredFields = uploadType === "students"
      ? ["rollNumber", "name", "branch", "dept", "email", "sem", "CG", "cgpa_avg", "password"]
      : ["name", "code", "sem", "branch", "defaultSeats"]

    const headers = Object.keys(data[0])

    // ❗ STRICT CHECK: EXACT MATCH (no extra, no missing)
    const isExactMatch =
      headers.length === requiredFields.length &&
      requiredFields.every(field => headers.includes(field))

    if (!isExactMatch) {
      alert(
        `Invalid format ❌\n\nExpected exactly:\n${requiredFields.join(", ")}\n\nGot:\n${headers.join(", ")}`
      )
      setFile(null)
      setPreviewData([])
      return
    }

    // ✅ Row validation
    for (let i = 0; i < data.length; i++) {
      const row = data[i]

      for (let field of requiredFields) {
        if (row[field] === undefined || row[field] === "") {
          alert(`Missing value for "${field}" at row ${i + 2}`)
          setFile(null)
          setPreviewData([])
          return
        }
      }

      if (uploadType === "students") {
        if (row.sem < 1 || row.sem > 8) {
          alert(`Invalid semester at row ${i + 2}`)
          return
        }

        if (row.CG > 10 || row.cgpa_avg > 10) {
          alert(`Invalid CGPA at row ${i + 2}`)
          return
        }
      }
    }

    setPreviewData(data.slice(0, 5))
  }

  reader.readAsBinaryString(file)
}

  const handleUploadExcel = async () => {
    if (!file) { alert("Please select an Excel file"); return }
    setLoading(true)
    setMessage("")
    try {
      const token = localStorage.getItem("token")
      const formData = new FormData()
      formData.append("file", file)
      const url = uploadType === "students"
        ? "https://openelectivenitkkr.vercel.app/api/admin/upload-students"
        : "https://openelectivenitkkr.vercel.app/api/admin/upload-subjects"
      const res = await axios.post(url, formData, {
        headers: { Authorization: `Bearer ${token}` }
      })
      setMessage(res.data.message || "Upload successful")
      setMessageType("success")
      setFile(null)
      setPreviewData([])
      fetchCounts()
    } catch (err) {
      console.error(err)
      setMessage("Excel upload failed. Please check the file format and try again.")
      setMessageType("error")
    } finally {
      setLoading(false)
    }
  }

  const handleAssignElectives = async () => {
    setLoading(true)
    setMessage("")
    try {
      const token = localStorage.getItem("token")
      const res = await axios.post(
        "https://openelectivenitkkr.vercel.app/api/admin/electives", {},
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setMessage(res.data.message)
      setMessageType("success")
      fetchCounts()
    } catch {
      setMessage("Elective assignment failed. Please try again.")
      setMessageType("error")
    } finally {
      setLoading(false)
    }
  }

  const sem6Pct = counts.sem6.total > 0
    ? Math.round((counts.sem6.filled / counts.sem6.total) * 100)
    : 0
  const sem8Pct = counts.sem8.total > 0
    ? Math.round((counts.sem8.filled / counts.sem8.total) * 100)
    : 0

  return (
    <div className="ad" data-theme={theme}>
      <style>{css}</style>

      <header className="ad-bar">
        <div className="ad-bar-in">
          <div className="ad-brand">
            <span className="ad-mark" aria-hidden="true" />
            <div>
              <div className="ad-title">Open elective allocation</div>
              <div className="ad-sub">NIT Kurukshetra · Admin</div>
            </div>
          </div>
          <div className="ad-bar-actions">
            <button
              onClick={toggleTheme}
              className="ad-icon-btn"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              {theme === "dark" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
                </svg>
              )}
            </button>
            <button
              onClick={() => { localStorage.clear(); window.location.href = "/" }}
              className="ad-btn ad-btn-quiet"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="ad-main">

        {/* Overview */}
        <section className="ad-section">
          <h2 className="ad-h2">Choices submitted</h2>
          <div className="ad-stats">
            <Stat label="Semester 6" filled={counts.sem6.filled} total={counts.sem6.total} pct={sem6Pct} tone="a" />
            <Stat label="Semester 8" filled={counts.sem8.filled} total={counts.sem8.total} pct={sem8Pct} tone="b" />
            <div className="ad-stat ad-stat-action">
              <div>
                <div className="ad-stat-label">Not submitted yet</div>
                <p className="ad-muted">Download the list of students who haven’t chosen.</p>
              </div>
              <button onClick={downloadUnfilledExcel} className="ad-btn ad-btn-outline">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Export Excel
              </button>
            </div>
          </div>
        </section>

        {/* Upload */}
        <section className="ad-section">
          <div className="ad-section-head">
            <h2 className="ad-h2">Upload data</h2>
            <div className="ad-seg" role="tablist">
              {["students", "subjects"].map(t => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={uploadType === t}
                  onClick={() => { setUploadType(t); setPreviewData([]); setFile(null) }}
                  className={uploadType === t ? "on" : ""}
                >
                  {t === "students" ? "Students" : "Subjects"}
                </button>
              ))}
            </div>
          </div>

          <div className="ad-panel">
            <p className="ad-hint">
              <span className="ad-hint-label">Columns needed</span>
              <code>
                {uploadType === "students"
                  ? "rollNumber, name, branch, dept, email, sem, CG, cgpa_avg, password"
                  : "name, code, sem, branch, defaultSeats"}
              </code>
            </p>

            <label className={"ad-drop" + (file ? " has-file" : "")}>
              <input
                type="file"
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files[0]
                  setFile(f)
                  handleFilePreview(f)
                }}
              />
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="12" y1="18" x2="12" y2="12" /><line x1="9" y1="15" x2="15" y2="15" />
              </svg>
              {file ? (
                <span>
                  <span className="ad-file-name">{file.name}</span>
                  <span className="ad-file-size">{(file.size / 1024).toFixed(1)} KB</span>
                </span>
              ) : (
                <span>
                  <span className="ad-file-name">Choose an Excel file</span>
                  <span className="ad-file-size">.xlsx or .xls</span>
                </span>
              )}
            </label>

            {previewData.length > 0 && (
              <div className="ad-preview">
                <div className="ad-preview-head">First {previewData.length} rows</div>
                <div className="ad-scroll">
                  <table className="ad-table">
                    <thead>
                      <tr>
                        {Object.keys(previewData[0]).map(k => (
                          <th key={k}>{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.map((row, i) => (
                        <tr key={i}>
                          {Object.values(row).map((v, j) => (
                            <td key={j}>{String(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="ad-row-end">
              <button
                onClick={handleUploadExcel}
                disabled={loading || previewData.length === 0}
                className="ad-btn ad-btn-primary"
              >
                {loading ? (<><Spinner /> Uploading…</>) : "Confirm and upload"}
              </button>
            </div>
          </div>
        </section>

        {/* Allocation */}
        <section className="ad-section">
          <h2 className="ad-h2">Allocation</h2>
          <div className="ad-list">
            <div className="ad-item">
              <div>
                <div className="ad-item-title">Assign electives</div>
                <p className="ad-muted">Runs the allocation across all students.</p>
              </div>
              <button
                onClick={handleAssignElectives}
                disabled={loading}
                className="ad-btn ad-btn-primary"
              >
                {loading ? (<><Spinner /> Running…</>) : "Run allocation"}
              </button>
            </div>

            <div className="ad-item">
              <div>
                <div className="ad-item-title">Subject-wise view</div>
                <p className="ad-muted">See which students landed in each subject.</p>
              </div>
              <button onClick={() => navigate("/subjecticon")} className="ad-btn ad-btn-outline">
                Open view
              </button>
            </div>
          </div>

          {message && (
            <div className={"ad-alert " + (messageType === "success" ? "ok" : "err")} role="status">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
                {messageType === "success"
                  ? <><path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></>
                  : <><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></>}
              </svg>
              <span>{message}</span>
            </div>
          )}
        </section>
      </main>

      <footer className="ad-foot">
        © {new Date().getFullYear()} National Institute of Technology, Kurukshetra
      </footer>
    </div>
  )
}

/* ── Sub-components ────────────────────────────── */

function Stat({ label, filled, total, pct, tone }) {
  return (
    <div className="ad-stat">
      <div className="ad-stat-label">{label}</div>
      <div className="ad-stat-num">
        {filled}<span> of {total}</span>
      </div>
      <div className="ad-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={"ad-fill " + tone} style={{ width: `${pct}%` }} />
      </div>
      <div className="ad-stat-pct">{pct}% submitted</div>
    </div>
  )
}

function Spinner() {
  return <span className="ad-spin" aria-hidden="true" />
}

/* ── Styles ────────────────────────────────────── */

const css = `
@import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap');

.ad {
  --bg: #f3f4f6;
  --surface: #ffffff;
  --sunken: #eceef1;
  --line: #dcdfe4;
  --line-soft: #e8eaee;
  --text: #15181d;
  --text-2: #4a515c;
  --text-3: #7b838f;
  --accent: #2b50d6;
  --accent-ink: #ffffff;
  --accent-soft: #e5ebfd;
  --b: #0d8a72;
  --ok-bg: #e4f5ef; --ok-text: #0b6a56; --ok-line: #bfe6da;
  --err-bg: #fdebea; --err-text: #a42a22; --err-line: #f3c4c0;
  --disabled-bg: #e3e5e9; --disabled-text: #9aa1ab;

  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  font-family: 'Instrument Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.ad[data-theme="dark"] {
  --bg: #0f1114;
  --surface: #171a1f;
  --sunken: #1d2127;
  --line: #2a2f37;
  --line-soft: #22262d;
  --text: #e8eaee;
  --text-2: #a8afba;
  --text-3: #727a86;
  --accent: #7f9bff;
  --accent-ink: #0c1230;
  --accent-soft: #1d2540;
  --b: #4fd1b3;
  --ok-bg: #12261f; --ok-text: #6fdcc0; --ok-line: #1f4538;
  --err-bg: #2a1614; --err-text: #ff9a91; --err-line: #51241f;
  --disabled-bg: #22262d; --disabled-text: #5d6470;
}

.ad *, .ad *::before, .ad *::after { box-sizing: border-box; }
.ad button { font-family: inherit; }
.ad p { margin: 0; }

/* Top bar */
.ad-bar { position: sticky; top: 0; z-index: 10; background: var(--bg); border-bottom: 1px solid var(--line); }
.ad-bar-in { max-width: 920px; margin: 0 auto; padding: 0 24px; height: 60px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.ad-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.ad-mark { width: 10px; height: 28px; border-radius: 3px; background: var(--accent); flex-shrink: 0; }
.ad-title { font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
.ad-sub { font-size: 12px; color: var(--text-3); }
.ad-bar-actions { display: flex; align-items: center; gap: 8px; }

/* Buttons */
.ad-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  height: 36px; padding: 0 16px; border-radius: 8px;
  font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
  border: 1px solid transparent; transition: background-color .15s, border-color .15s, color .15s;
}
.ad-btn:focus-visible, .ad-icon-btn:focus-visible, .ad-seg button:focus-visible, .ad-drop:focus-within {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
.ad-btn-primary { background: var(--accent); color: var(--accent-ink); }
.ad-btn-primary:hover:not(:disabled) { filter: brightness(1.08); }
.ad-btn-primary:disabled { background: var(--disabled-bg); color: var(--disabled-text); cursor: not-allowed; }
.ad-btn-outline { background: transparent; color: var(--text); border-color: var(--line); }
.ad-btn-outline:hover { background: var(--sunken); }
.ad-btn-quiet { background: transparent; color: var(--text-2); }
.ad-btn-quiet:hover { background: var(--sunken); color: var(--text); }
.ad-icon-btn {
  width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 8px; border: 1px solid var(--line); background: transparent; color: var(--text-2); cursor: pointer;
}
.ad-icon-btn:hover { background: var(--sunken); color: var(--text); }

/* Layout */
.ad-main { max-width: 920px; margin: 0 auto; padding: 40px 24px 72px; }
.ad-section { margin-bottom: 48px; }
.ad-section-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
.ad-h2 { margin: 0 0 16px; font-size: 20px; font-weight: 600; letter-spacing: -0.015em; }
.ad-section-head .ad-h2 { margin: 0; }
.ad-muted { color: var(--text-2); font-size: 13px; margin-top: 2px; }

/* Stats: one band, divided, no cards */
.ad-stats {
  display: grid; grid-template-columns: repeat(3, 1fr);
  background: var(--surface); border: 1px solid var(--line); border-radius: 12px; overflow: hidden;
}
.ad-stat { padding: 22px 24px; border-right: 1px solid var(--line); min-width: 0; }
.ad-stats > .ad-stat:last-child { border-right: 0; }
.ad-stat-label { font-size: 13px; color: var(--text-2); font-weight: 500; }
.ad-stat-num { font-size: 34px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.15; margin: 6px 0 14px; font-variant-numeric: tabular-nums; }
.ad-stat-num span { font-size: 15px; font-weight: 400; color: var(--text-3); letter-spacing: 0; margin-left: 6px; }
.ad-track { height: 3px; background: var(--sunken); border-radius: 2px; overflow: hidden; }
.ad-fill { height: 100%; border-radius: 2px; transition: width .5s ease; }
.ad-fill.a { background: var(--accent); }
.ad-fill.b { background: var(--b); }
.ad-stat-pct { font-size: 12px; color: var(--text-3); margin-top: 8px; font-variant-numeric: tabular-nums; }
.ad-stat-action { display: flex; flex-direction: column; justify-content: space-between; gap: 16px; align-items: flex-start; }

/* Segmented control */
.ad-seg { display: inline-flex; padding: 3px; gap: 2px; background: var(--sunken); border-radius: 9px; }
.ad-seg button {
  height: 30px; padding: 0 16px; border: 0; border-radius: 7px; background: transparent;
  color: var(--text-2); font-size: 13px; font-weight: 500; cursor: pointer;
}
.ad-seg button.on { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 0 0 1px var(--line); }

/* Upload panel */
.ad-panel { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 24px; }
.ad-hint { display: flex; flex-direction: column; gap: 6px; margin-bottom: 18px; }
.ad-hint-label { font-size: 13px; color: var(--text-2); font-weight: 500; }
.ad-hint code {
  display: block; font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 12px;
  color: var(--text-2); background: var(--sunken); border-radius: 6px; padding: 9px 12px; line-height: 1.6; overflow-wrap: anywhere;
}
.ad-drop {
  display: flex; align-items: center; gap: 14px; padding: 18px 20px; margin-bottom: 20px;
  border: 1px dashed var(--line); border-radius: 10px; color: var(--text-3); cursor: pointer;
  transition: border-color .15s, background-color .15s;
}
.ad-drop:hover { border-color: var(--accent); background: var(--accent-soft); }
.ad-drop.has-file { border-style: solid; color: var(--accent); }
.ad-file-name { display: block; font-size: 14px; font-weight: 600; color: var(--text); }
.ad-file-size { display: block; font-size: 12px; color: var(--text-3); }

.ad-preview { border: 1px solid var(--line); border-radius: 10px; overflow: hidden; margin-bottom: 20px; }
.ad-preview-head { padding: 9px 14px; font-size: 12px; font-weight: 600; color: var(--text-2); background: var(--sunken); border-bottom: 1px solid var(--line); }
.ad-scroll { overflow-x: auto; }
.ad-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.ad-table th { text-align: left; padding: 8px 14px; font-weight: 600; color: var(--text-2); white-space: nowrap; border-bottom: 1px solid var(--line); }
.ad-table td { padding: 8px 14px; white-space: nowrap; color: var(--text); border-bottom: 1px solid var(--line-soft); }
.ad-table tbody tr:last-child td { border-bottom: 0; }
.ad-row-end { display: flex; justify-content: flex-end; }

/* Allocation: ruled list instead of cards */
.ad-list { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
.ad-item { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 18px 24px; }
.ad-item + .ad-item { border-top: 1px solid var(--line); }
.ad-item-title { font-size: 14px; font-weight: 600; }

/* Status */
.ad-alert { display: flex; gap: 10px; align-items: flex-start; margin-top: 16px; padding: 12px 14px; border-radius: 8px; font-size: 13px; border: 1px solid; }
.ad-alert.ok { background: var(--ok-bg); color: var(--ok-text); border-color: var(--ok-line); }
.ad-alert.err { background: var(--err-bg); color: var(--err-text); border-color: var(--err-line); }

.ad-foot { text-align: center; padding: 24px; font-size: 12px; color: var(--text-3); border-top: 1px solid var(--line); }

/* Spinner */
.ad-spin { width: 14px; height: 14px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: ad-spin .7s linear infinite; }
@keyframes ad-spin { to { transform: rotate(360deg); } }

@media (max-width: 720px) {
  .ad-stats { grid-template-columns: 1fr; }
  .ad-stat { border-right: 0; border-bottom: 1px solid var(--line); }
  .ad-stats > .ad-stat:last-child { border-bottom: 0; }
  .ad-item { flex-direction: column; align-items: stretch; }
  .ad-item .ad-btn { width: 100%; }
  .ad-row-end .ad-btn { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .ad *, .ad *::before, .ad *::after { transition: none !important; }
  .ad-spin { animation-duration: 1.6s; }
}
`

export default AdminDashboard
