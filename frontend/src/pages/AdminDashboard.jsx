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
      "https://openelectivenitkkr.vercel.app/api/admin/chosen-electives",
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    )

    console.log("Assignment successful:", res.data)

    setMessage(res.data.message)
    setMessageType("success")
    fetchCounts()

  } catch (error) {
    console.error("Assignment failed:", error.response?.data || error.message)

    setMessage(
      error.response?.data?.message ||
      "Elective assignment failed. Please try again."
    )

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
    <div style={styles.page}>

      {/* Top Nav */}
      <nav style={styles.nav}>
        <div style={styles.navInner}>
          <div style={styles.navBrand}>
            <div style={styles.navLogo}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" />
              </svg>
            </div>
            <div>
              <div style={styles.navTitle}>Admin Dashboard</div>
              <div style={styles.navSub}>NIT Kurukshetra — Open Elective Allocation</div>
            </div>
          </div>
          <button onClick={() => { localStorage.clear(); window.location.href = "/" }} style={styles.logoutBtn}>
            Sign out
          </button>
        </div>
      </nav>

      <main style={styles.main}>

        {/* Stats Row */}
        <section style={styles.section}>
          <h2 style={styles.sectionLabel}>Submission overview</h2>
          <div style={styles.statsGrid}>
            <StatCard
              label="Semester 6"
              filled={counts.sem6.filled}
              total={counts.sem6.total}
              pct={sem6Pct}
              color="#4f46e5"
            />
            <StatCard
              label="Semester 8"
              filled={counts.sem8.filled}
              total={counts.sem8.total}
              pct={sem8Pct}
              color="#0891b2"
            />
            <div style={styles.actionCard}>
              <div style={styles.actionCardIcon}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ca8a04" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </div>
              <div style={styles.actionCardText}>
                <div style={styles.actionCardTitle}>Pending students</div>
                <div style={styles.actionCardDesc}>Export students who haven't submitted choices</div>
              </div>
              <button onClick={downloadUnfilledExcel} style={styles.exportBtn}>
                Export CSV
              </button>
            </div>
          </div>
        </section>

        {/* Upload Section */}
        <section style={styles.section}>
          <h2 style={styles.sectionLabel}>Data upload</h2>
          <div style={styles.card}>
            {/* Toggle */}
            <div style={styles.toggleRow}>
              {["students", "subjects"].map(t => (
                <button
                  key={t}
                  onClick={() => { setUploadType(t); setPreviewData([]); setFile(null) }}
                  style={uploadType === t ? styles.toggleActive : styles.toggleInactive}
                >
                  {t === "students" ? "Students" : "Subjects"}
                </button>
              ))}
            </div>

            {/* Format hint */}
            <div style={styles.formatHint}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: 1 }}>
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>
                {uploadType === "students"
                  ? "Required columns: rollNumber, name, branch, dept, email, sem, CG, cgpa_avg, password"
                  : "Required columns: name, code, sem, branch, defaultSeats"}
              </span>
            </div>

            {/* Drop zone */}
            <label style={styles.dropZone}>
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
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="12" y1="18" x2="12" y2="12" /><line x1="9" y1="15" x2="15" y2="15" />
              </svg>
              {file ? (
                <div style={{ marginTop: 8 }}>
                  <div style={styles.fileName}>{file.name}</div>
                  <div style={styles.fileSize}>{(file.size / 1024).toFixed(1)} KB</div>
                </div>
              ) : (
                <div style={{ marginTop: 8 }}>
                  <div style={styles.dropText}>Click to choose an Excel file</div>
                  <div style={styles.dropSub}>.xlsx or .xls accepted</div>
                </div>
              )}
            </label>

            {/* Preview Table */}
            {previewData.length > 0 && (
              <div style={styles.previewWrap}>
                <div style={styles.previewHeader}>
                  Preview — first {previewData.length} rows
                </div>
                <div style={styles.tableScroll}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        {Object.keys(previewData[0]).map(k => (
                          <th key={k} style={styles.th}>{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.map((row, i) => (
                        <tr key={i} style={i % 2 === 1 ? styles.trAlt : {}}>
                          {Object.values(row).map((v, j) => (
                            <td key={j} style={styles.td}>{String(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <button
              onClick={handleUploadExcel}
              disabled={loading || previewData.length === 0}
              style={previewData.length === 0 || loading ? styles.primaryBtnDisabled : styles.primaryBtn}
            >
              {loading ? (
                <span style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                  <Spinner /> Uploading…
                </span>
              ) : "Confirm & upload"}
            </button>
          </div>
        </section>

        {/* Allocation Actions */}
        <section style={styles.section}>
          <h2 style={styles.sectionLabel}>Allocation actions</h2>
          <div style={styles.actionsGrid}>
            <div style={styles.card}>
              <div style={styles.actionHeader}>
                <div style={{ ...styles.iconCircle, background: "#ecfdf5", color: "#059669" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                  </svg>
                </div>
                <div>
                  <div style={styles.actionTitle}>Assign electives</div>
                  <div style={styles.actionDesc}>Run the allocation algorithm across all students</div>
                </div>
              </div>
              <button
                onClick={handleAssignElectives}
                disabled={loading}
                style={loading ? styles.primaryBtnDisabled : styles.primaryBtn}
              >
                {loading ? <span style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}><Spinner /> Running…</span> : "Run allocation"}
              </button>
            </div>

            <div style={styles.card}>
              <div style={styles.actionHeader}>
                <div style={{ ...styles.iconCircle, background: "#eff6ff", color: "#2563eb" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
                  </svg>
                </div>
                <div>
                  <div style={styles.actionTitle}>Subject-wise view</div>
                  <div style={styles.actionDesc}>Browse students allocated to each subject</div>
                </div>
              </div>
              <button
                onClick={() => navigate("/subjecticon")}
                style={styles.secondaryBtn}
              >
                Open view
              </button>
            </div>
          </div>

          {/* Status message */}
          {message && (
            <div style={messageType === "success" ? styles.alertSuccess : styles.alertError}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                {messageType === "success"
                  ? <><path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></>
                  : <><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></>}
              </svg>
              {message}
            </div>
          )}
        </section>
      </main>

      <footer style={styles.footer}>
        © {new Date().getFullYear()} National Institute of Technology, Kurukshetra. All rights reserved.
      </footer>
    </div>
  )
}

/* ── Sub-components ────────────────────────────── */

function StatCard({ label, filled, total, pct, color }) {
  return (
    <div style={styles.statCard}>
      <div style={styles.statTop}>
        <span style={styles.statLabel}>{label}</span>
        <span style={{ ...styles.statBadge, background: color + "18", color }}>
          {pct}%
        </span>
      </div>
      <div style={styles.statNumber}>
        {filled} <span style={styles.statOf}>/ {total}</span>
      </div>
      <div style={styles.progressTrack}>
        <div style={{ ...styles.progressFill, width: `${pct}%`, background: color }} />
      </div>
      <div style={styles.statFooter}>students submitted choices</div>
    </div>
  )
}

function Spinner() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      style={{ animation: "spin 0.8s linear infinite" }}>
      <path d="M21 12a9 9 0 11-6.219-8.56" />
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </svg>
  )
}

/* ── Styles ────────────────────────────────────── */

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f8fafc",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    color: "#0f172a",
  },
  nav: {
    background: "#ffffff",
    borderBottom: "1px solid #e2e8f0",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  navInner: {
    maxWidth: 960,
    margin: "0 auto",
    padding: "0 24px",
    height: 64,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBrand: { display: "flex", alignItems: "center", gap: 12 },
  navLogo: {
    width: 36, height: 36, borderRadius: 8,
    background: "#4f46e5", color: "#fff",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  navTitle: { fontSize: 15, fontWeight: 600, color: "#0f172a" },
  navSub: { fontSize: 12, color: "#64748b", marginTop: 1 },
  logoutBtn: {
    fontSize: 13, padding: "6px 14px",
    border: "1px solid #e2e8f0", borderRadius: 8,
    background: "transparent", color: "#64748b",
    cursor: "pointer",
  },
  main: {
    maxWidth: 960,
    margin: "0 auto",
    padding: "32px 24px 64px",
  },
  section: { marginBottom: 36 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: "#94a3b8",
    marginBottom: 12,
    margin: "0 0 12px",
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: 16,
  },
  statCard: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "20px 24px",
  },
  statTop: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  statLabel: { fontSize: 13, color: "#64748b", fontWeight: 500 },
  statBadge: { fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 20 },
  statNumber: { fontSize: 32, fontWeight: 700, color: "#0f172a", lineHeight: 1.1, marginBottom: 12 },
  statOf: { fontSize: 20, fontWeight: 400, color: "#94a3b8" },
  progressTrack: { height: 4, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99, transition: "width 0.6s ease" },
  statFooter: { fontSize: 12, color: "#94a3b8", marginTop: 8 },

  actionCard: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "20px 24px",
    display: "flex",
    alignItems: "center",
    gap: 16,
  },
  actionCardIcon: {
    width: 40, height: 40, borderRadius: 10,
    background: "#fefce8", flexShrink: 0,
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  actionCardText: { flex: 1 },
  actionCardTitle: { fontSize: 14, fontWeight: 600, color: "#0f172a" },
  actionCardDesc: { fontSize: 12, color: "#64748b", marginTop: 2 },

  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "24px",
  },
  toggleRow: {
    display: "flex",
    gap: 8,
    marginBottom: 20,
    background: "#f8fafc",
    padding: 4,
    borderRadius: 10,
    width: "fit-content",
  },
  toggleActive: {
    padding: "7px 20px", borderRadius: 8,
    background: "#fff", border: "1px solid #e2e8f0",
    fontWeight: 600, fontSize: 13, color: "#0f172a",
    cursor: "pointer",
    boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
  },
  toggleInactive: {
    padding: "7px 20px", borderRadius: 8,
    background: "transparent", border: "1px solid transparent",
    fontWeight: 500, fontSize: 13, color: "#64748b",
    cursor: "pointer",
  },
  formatHint: {
    display: "flex", gap: 8, alignItems: "flex-start",
    fontSize: 12, color: "#64748b",
    background: "#f8fafc", border: "1px solid #e2e8f0",
    borderRadius: 8, padding: "10px 14px",
    marginBottom: 20, lineHeight: 1.6,
  },
  dropZone: {
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    border: "2px dashed #cbd5e1", borderRadius: 12,
    padding: "36px 24px", marginBottom: 20,
    cursor: "pointer", textAlign: "center",
    transition: "border-color 0.2s",
  },
  dropText: { fontSize: 14, fontWeight: 500, color: "#475569", marginBottom: 4 },
  dropSub: { fontSize: 12, color: "#94a3b8" },
  fileName: { fontSize: 14, fontWeight: 600, color: "#0f172a" },
  fileSize: { fontSize: 12, color: "#94a3b8", marginTop: 2 },

  previewWrap: {
    border: "1px solid #e2e8f0",
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: 20,
  },
  previewHeader: {
    padding: "10px 16px",
    background: "#f8fafc",
    fontSize: 12, fontWeight: 600,
    color: "#64748b",
    borderBottom: "1px solid #e2e8f0",
  },
  tableScroll: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12 },
  th: {
    padding: "8px 14px", textAlign: "left",
    background: "#f8fafc", color: "#64748b",
    fontWeight: 600, whiteSpace: "nowrap",
    borderBottom: "1px solid #e2e8f0",
  },
  td: { padding: "8px 14px", color: "#0f172a", borderBottom: "1px solid #f1f5f9", whiteSpace: "nowrap" },
  trAlt: { background: "#fafafa" },

  actionsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: 16,
  },
  actionHeader: { display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 20 },
  iconCircle: {
    width: 40, height: 40, borderRadius: 10, flexShrink: 0,
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  actionTitle: { fontSize: 14, fontWeight: 600, color: "#0f172a", marginBottom: 2 },
  actionDesc: { fontSize: 12, color: "#64748b", lineHeight: 1.5 },

  primaryBtn: {
    width: "100%", padding: "11px 20px",
    background: "#4f46e5", color: "#fff",
    border: "none", borderRadius: 10,
    fontSize: 14, fontWeight: 600,
    cursor: "pointer",
  },
  primaryBtnDisabled: {
    width: "100%", padding: "11px 20px",
    background: "#e2e8f0", color: "#94a3b8",
    border: "none", borderRadius: 10,
    fontSize: 14, fontWeight: 600,
    cursor: "not-allowed",
  },
  secondaryBtn: {
    width: "100%", padding: "11px 20px",
    background: "#fff", color: "#2563eb",
    border: "1px solid #bfdbfe", borderRadius: 10,
    fontSize: 14, fontWeight: 600,
    cursor: "pointer",
  },
  exportBtn: {
    flexShrink: 0,
    padding: "8px 16px",
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 8,
    fontSize: 13, fontWeight: 600, color: "#0f172a",
    cursor: "pointer",
  },

  alertSuccess: {
    display: "flex", alignItems: "center", gap: 10,
    marginTop: 16, padding: "12px 16px",
    background: "#f0fdf4", border: "1px solid #bbf7d0",
    borderRadius: 10, fontSize: 13, color: "#15803d",
  },
  alertError: {
    display: "flex", alignItems: "center", gap: 10,
    marginTop: 16, padding: "12px 16px",
    background: "#fef2f2", border: "1px solid #fecaca",
    borderRadius: 10, fontSize: 13, color: "#b91c1c",
  },

  footer: {
    textAlign: "center",
    padding: "24px",
    fontSize: 12,
    color: "#94a3b8",
    borderTop: "1px solid #e2e8f0",
    background: "#fff",
  },
}

export default AdminDashboard
