import { useState, useEffect, useRef } from 'react'
import './App.css'
import {
  fetchPlayers,
  fetchLevels,
  fetchProgressMain,
  fetchProgress,
  fetchMain,
  fetchKesalahanPlay,
  fetchLogin,
  syncIgnore // gunakan fungsi ini untuk refresh data khusus
} from './config/api'
import type { Player } from './models/Player'
import type { Level } from './models/Level'
import type { ProgressMain, ProgressDetail, Main, KesalahanPlay, Login } from './config/api'
import Chart from 'chart.js/auto'
import { saveAs } from 'file-saver' // install file-saver if not present: npm install file-saver

// === ADD: helper parsing tanggal yang aman ===
function parseDateSafe(input?: string | null): Date | null {
  if (!input) return null
  let s = String(input).trim()
  if (s === '' || s.toLowerCase() === 'null') return null
  // Convert "YYYY-MM-DD HH:MM:SS" to "YYYY-MM-DDTHH:MM:SS" for reliable parsing
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
    s = s.replace(' ', 'T')
  }
  const d = new Date(s)
  return isNaN(d.getTime()) ? null : d
}
// === END helper ===

function Dashboard() {
  const [levels, setLevels] = useState<Level[]>([])
  const [progressMain, setProgressMain] = useState<ProgressMain[]>([])
  const [progress, setProgress] = useState<ProgressDetail[]>([])
  const [main, setMain] = useState<Main[]>([])
  const [login, setLogin] = useState<Login[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingTime, setLoadingTime] = useState(true)
  const [kesalahanPlay, setKesalahanPlay] = useState<KesalahanPlay[]>([])
  const [loadingError, setLoadingError] = useState(true)
  const timeChartRef = useRef<HTMLCanvasElement>(null)
  const chartInstance = useRef<Chart | null>(null)
  const errorChartRef = useRef<HTMLCanvasElement>(null)
  const errorChartInstance = useRef<Chart | null>(null)
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // State untuk countdown loading per card
  const [levelCountdown, setLevelCountdown] = useState(2)
  const [timeCountdown, setTimeCountdown] = useState(2)
  const [errorCountdown, setErrorCountdown] = useState(2)

  // Loading animasi countdown untuk setiap card
  useEffect(() => {
    if (loading && levelCountdown > 0) {
      const timer = setTimeout(() => setLevelCountdown(levelCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [loading, levelCountdown])
  useEffect(() => {
    if (loadingTime && timeCountdown > 0) {
      const timer = setTimeout(() => setTimeCountdown(timeCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [loadingTime, timeCountdown])
  useEffect(() => {
    if (loadingError && errorCountdown > 0) {
      const timer = setTimeout(() => setErrorCountdown(errorCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [loadingError, errorCountdown])

  // Fetch data dengan delay 2 detik per card
  useEffect(() => {
    setLoading(true)
    setLevelCountdown(2)
    setTimeout(() => {
      fetchLevels().then(data => {
        setLevels(data)
        setLoading(false)
      })
    }, 2000)
    setLoadingTime(true)
    setTimeCountdown(2)
    setTimeout(() => {
      Promise.all([fetchProgressMain(), fetchProgress(), fetchMain(), fetchLogin()]).then(
        ([progressMainData, progressData, mainData, loginData]) => {
          setProgressMain(progressMainData)
          setProgress(progressData)
          setMain(mainData)
          setLogin(loginData)
          setLoadingTime(false)
        }
      )
    }, 2000)
    setLoadingError(true)
    setErrorCountdown(2)
    setTimeout(() => {
      fetchKesalahanPlay().then(data => {
        setKesalahanPlay(data)
        setLoadingError(false)
      })
    }, 2000)
  }, [])

  // Hitung persentase selesai per level
  const levelNames = ['level_1', 'level_2', 'level_3', 'level_4', 'level_5']
  const progressData = levelNames.map(nama_level => {
    const items = levels.filter(l => l.nama_level === nama_level)
    const total = items.length
    const selesai = items.filter(l => l.status_level === "1").length
    const percent = total === 0 ? 0 : Math.round((selesai / total) * 100)
    return { nama_level, percent }
  })

  // Hitung rata-rata waktu penyelesaian per level (dalam detik)
  let avgTimePerLevel: { [level: string]: number } = {}
  if (!loadingTime) {
    const levelTimeMap: { [level: string]: number[] } = {}
    progressMain.forEach(pm => {
      if (pm.status_penyelesaian == 1) {
        const progressObj = progress.find(p => p.id_progress === pm.id_progress)
        const mainObj = main.find(m => m.id_main === pm.id_main)
        if (progressObj && mainObj && mainObj.waktu_mulai && mainObj.waktu_berakhir) {
          const levelMatch = progressObj.fk_id_level.match(/level_\d+/)
          const levelName = levelMatch ? levelMatch[0] : 'unknown'
          const startDate = parseDateSafe(mainObj.waktu_mulai)
          const endDate = parseDateSafe(mainObj.waktu_berakhir)
          if (startDate && endDate && endDate.getTime() > startDate.getTime()) {
            const duration = Math.round((endDate.getTime() - startDate.getTime()) / 1000)
            if (!levelTimeMap[levelName]) levelTimeMap[levelName] = []
            levelTimeMap[levelName].push(duration)
          }
        }
      }
    })
    levelNames.forEach(level => {
      const arr = levelTimeMap[level] || []
      avgTimePerLevel[level] = arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0
    })
  }

  // Data Kesalahan Per Level
  // 1. Gabungkan kesalahan dengan progress untuk dapatkan level
  // 2. Group by level, jumlahkan jumlah_kesalahan
  let errorPerLevel: { [level: string]: number } = {}
  if (!loadingError && progress.length > 0) {
    const progressMap: { [id_progress: string]: ProgressDetail } = {}
    progress.forEach(p => { progressMap[p.id_progress] = p })
    kesalahanPlay.forEach(k => {
      const prog = progressMap[k.id_progress]
      if (prog) {
        const levelName = (() => {
          const match = prog.fk_id_level.match(/level_\d+/)
          return match ? match[0] : 'unknown'
        })()
        if (!errorPerLevel[levelName]) errorPerLevel[levelName] = 0
        // Pastikan jumlah_kesalahan bertipe number
        const jumlah = typeof k.jumlah_kesalahan === 'string' ? parseInt(k.jumlah_kesalahan) : k.jumlah_kesalahan
        errorPerLevel[levelName] += jumlah
      }
    })
    // Pastikan semua level ada
    levelNames.forEach(lvl => { if (!errorPerLevel[lvl]) errorPerLevel[lvl] = 0 })
  }

  // Jenis Kesalahan: Group by tipe_kesalahan, jumlahkan jumlah_kesalahan, judul dari tipe_kesalahan unik di API
  let jenisKesalahan: { tipe: string; jumlah: number }[] = []
  if (kesalahanPlay.length > 0) {
    const temp: { [tipe: string]: number } = {}
    kesalahanPlay.forEach(k => {
      // Pastikan jumlah_kesalahan bertipe number
      const jumlah = typeof k.jumlah_kesalahan === 'string' ? parseInt(k.jumlah_kesalahan) : k.jumlah_kesalahan
      temp[k.tipe_kesalahan] = (temp[k.tipe_kesalahan] || 0) + jumlah
    })
    jenisKesalahan = Object.entries(temp).map(([tipe, jumlah]) => ({
      tipe,
      jumlah
    }))
  }

  // Render Chart.js bar chart setelah data siap
  useEffect(() => {
    if (!loadingTime && timeChartRef.current) {
      if (chartInstance.current) {
        chartInstance.current.destroy()
      }
      chartInstance.current = new Chart(timeChartRef.current, {
        type: 'bar',
        // Chart.js bar chart
        data: {
          labels: levelNames.map((_, i) => `Level ${i + 1}`),
          datasets: [{
            label: 'Waktu (detik)',
            data: levelNames.map(l => avgTimePerLevel[l] || 0),
            backgroundColor: [
              'rgba(102, 126, 234, 0.8)',
              'rgba(118, 75, 162, 0.8)',
              'rgba(255, 107, 107, 0.8)',
              'rgba(78, 205, 196, 0.8)',
              'rgba(255, 190, 118, 0.8)'
            ],
            borderColor: [
              'rgba(102, 126, 234, 1)',
              'rgba(118, 75, 162, 1)',
              'rgba(255, 107, 107, 1)',
              'rgba(78, 205, 196, 1)',
              'rgba(255, 190, 118, 1)'
            ],
            borderWidth: 2,
            borderRadius: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' }
          },
          scales: {
            y: { beginAtZero: true }
          }
        }
      })
    }
    // Cleanup chart on unmount
    return () => {
      if (chartInstance.current) chartInstance.current.destroy()
    }
  }, [loadingTime, avgTimePerLevel])

  // Render Chart.js line chart untuk error per level
  useEffect(() => {
    if (!loadingError && errorChartRef.current) {
      if (errorChartInstance.current) {
        errorChartInstance.current.destroy()
      }
      errorChartInstance.current = new Chart(errorChartRef.current, {
        type: 'line',
        // Chart.js line chart
        data: {
          labels: levelNames.map((_, i) => `Level ${i + 1}`),
          datasets: [{
            label: 'Jumlah Kesalahan',
            data: levelNames.map(l => errorPerLevel[l] || 0),
            borderColor: 'rgba(255, 107, 107, 1)',
            backgroundColor: 'rgba(255, 107, 107, 0.2)',
            borderWidth: 3,
            fill: true,
            tension: 0.4,
            pointBackgroundColor: 'rgba(255, 107, 107, 1)',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
            pointRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' }
          },
          scales: {
            y: { beginAtZero: true }
          }
        }
      })
    }
    return () => {
      if (errorChartInstance.current) errorChartInstance.current.destroy()
    }
  }, [loadingError, errorPerLevel])

  // Statistik Pengguna
  // Total waktu bermain (detik)
  let totalSeconds = 0
  main.forEach(m => {
    const startDate = parseDateSafe(m.waktu_mulai)
    const endDate = parseDateSafe(m.waktu_berakhir)
    if (startDate && endDate && endDate.getTime() > startDate.getTime()) {
      totalSeconds += Math.round((endDate.getTime() - startDate.getTime()) / 1000)
    }
  })
  // Konversi ke jam dan menit
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const totalWaktuBermain = `${hours}h ${minutes}m`
  const permainanDibuka = login.length

  // Sesi Permainan Terakhir: ambil 3 sesi terakhir saja untuk dashboard
  let sesiTerakhir: { tanggal: string; totalWaktu: string; jam: string }[] = []
  if (login.length > 0 && main.length > 0 && progressMain.length > 0) {
    // 1) Filter login yang punya minimal satu main selesai (valid waktu) via progress_main -> main
    const validLogins = login.filter(lg => {
      const pmList = progressMain.filter(pm => pm.id_login === lg.id_login)
      return pmList.some(pm => {
        const mainObj = main.find(m => m.id_main === pm.id_main)
        const s = mainObj ? parseDateSafe(mainObj.waktu_mulai) : null
        const e = mainObj ? parseDateSafe(mainObj.waktu_berakhir) : null
        return s && e && e.getTime() > s.getTime()
      })
    })
    // 2) Sort valid logins by tanggal_login desc
    const sortedLogin = [...validLogins].sort((a, b) => {
      const da = parseDateSafe(a.tanggal_login)
      const db = parseDateSafe(b.tanggal_login)
      if (da && db) return db.getTime() - da.getTime()
      if (db) return 1
      if (da) return -1
      return 0
    })
    // 3) Ambil 3 terbaru yang valid
    sesiTerakhir = sortedLogin.slice(0, 3).map(lg => {
      const pmList = progressMain.filter(pm => pm.id_login === lg.id_login)
      let totalSeconds = 0
      pmList.forEach(pm => {
        const mainObj = main.find(m => m.id_main === pm.id_main)
        if (mainObj) {
          const start = parseDateSafe(mainObj.waktu_mulai)
          const end = parseDateSafe(mainObj.waktu_berakhir)
          if (start && end && end.getTime() > start.getTime()) {
            totalSeconds += Math.round((end.getTime() - start.getTime()) / 1000)
          }
        }
      })
      let totalWaktu = '0 detik'
      if (totalSeconds > 0) {
        const jam = Math.floor(totalSeconds / 3600)
        const menit = Math.floor((totalSeconds % 3600) / 60)
        const detik = totalSeconds % 60
        totalWaktu =
          (jam > 0 ? `${jam} jam ` : '') +
          (menit > 0 ? `${menit} menit ` : '') +
          `${detik} detik`
      }
      const tanggalDate = parseDateSafe(lg.tanggal_login)
      const jam = tanggalDate ? tanggalDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'
      const tanggal = tanggalDate ? tanggalDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '-'
      return { tanggal, totalWaktu: totalWaktu.trim(), jam }
    })
  }

  // Jumlah Bermain Ulang per Level
  // Hitung berapa kali progress_main untuk setiap id_progress pada setiap level (replay = count > 1)
  let replayCountPerLevel: { [level: string]: number } = {}
  if (progressMain.length > 0 && progress.length > 0) {
    // Map id_progress ke level
    const progressToLevel: { [id_progress: string]: string } = {}
    progress.forEach(p => {
      const match = p.fk_id_level.match(/level_\d+/)
      progressToLevel[p.id_progress] = match ? match[0] : 'unknown'
    })
    // Hitung replay per level
    const replayMap: { [level: string]: { [id_progress: string]: number } } = {}
    progressMain.forEach(pm => {
      const level = progressToLevel[pm.id_progress] || 'unknown'
      if (!replayMap[level]) replayMap[level] = {}
      replayMap[level][pm.id_progress] = (replayMap[level][pm.id_progress] || 0) + 1
    })
    // Untuk setiap level, jumlahkan id_progress yang count > 1 (bermain ulang)
    const levelNames = ['level_1', 'level_2', 'level_3', 'level_4', 'level_5']
    levelNames.forEach(level => {
      let totalReplay = 0
      const replayObj = replayMap[level] || {}
      Object.values(replayObj).forEach(count => {
        if (count > 1) totalReplay += count - 1
      })
      replayCountPerLevel[level] = totalReplay
    })
  }

  // Fungsi untuk refresh data dari endpoint khusus
  const refreshData = async () => {
    setRefreshing(true)
    try {
      await syncIgnore()
      // Setelah refresh, fetch ulang semua data dashboard
      const [levelsData, progressMainData, progressData, mainData, loginData, kesalahanData] = await Promise.all([
        fetchLevels(),
        fetchProgressMain(),
        fetchProgress(),
        fetchMain(),
        fetchLogin(),
        fetchKesalahanPlay()
      ])
      setLevels(levelsData)
      setProgressMain(progressMainData)
      setProgress(progressData)
      setMain(mainData)
      setLogin(loginData)
      setKesalahanPlay(kesalahanData)
    } catch (e) {
      alert('Gagal refresh data')
    }
    setRefreshing(false)
  }

  // Fungsi export JSON (ambil semua data player beserta data terkait)
  const exportJSON = async () => {
    setExporting('json')
    try {
      // Ambil semua data dari API
      const [players, levels, progressMain, progress, main, kesalahanPlay, login] = await Promise.all([
        fetchPlayers(),
        fetchLevels(),
        fetchProgressMain(),
        fetchProgress(),
        fetchMain(),
        fetchKesalahanPlay(),
        fetchLogin()
      ])
      // Gabungkan semua data dalam satu objek
      const exportData = {
        players,
        levels,
        progressMain,
        progress,
        main,
        kesalahanPlay,
        login
      }
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
      saveAs(blob, `all_player_data_${Date.now()}.json`)
    } catch (e) {
      alert('Gagal export JSON')
    }
    setExporting(null)
  }

  // Fungsi export CSV (gabungkan semua data player, progress_main, main, login, dst ke CSV terpisah)
  const exportCSV = async () => {
    setExporting('csv')
    try {
      const [players, levels, progressMain, progress, main, kesalahanPlay, login] = await Promise.all([
        fetchPlayers(),
        fetchLevels(),
        fetchProgressMain(),
        fetchProgress(),
        fetchMain(),
        fetchKesalahanPlay(),
        fetchLogin()
      ])
      // Helper untuk convert array of object ke CSV string
      function toCSV(arr: any[], name: string) {
        if (!arr || !arr.length) return ''
        const header = Object.keys(arr[0]).join(',')
        const rows = arr.map(row => Object.values(row).map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        return `\n\n# ${name}\n${header}\n${rows.join('\n')}`
      }
      let csv = ''
      csv += toCSV(players, 'players')
      csv += toCSV(levels, 'levels')
      csv += toCSV(progressMain, 'progress_main')
      csv += toCSV(progress, 'progress')
      csv += toCSV(main, 'main')
      csv += toCSV(kesalahanPlay, 'kesalahan_play')
      csv += toCSV(login, 'login')
      const blob = new Blob([csv.trim()], { type: 'text/csv' })
      saveAs(blob, `all_player_data_${Date.now()}.csv`)
    } catch (e) {
      alert('Gagal export CSV')
    }
    setExporting(null)
  }

  return (
    <div className="dashboard-grid dashboard-grid-rows">
      {/* Baris 1 */}
      <div className="card">
        {/* Progress Level Game */}
        <div className="card-header">
          <div className="card-icon progress-icon">📈</div>
          <h3>Progress Level Game</h3>
        </div>
        <div>
          {loading ? (
            <div>
              Loading... {levelCountdown} detik
              <div className="progress-bar" style={{ marginTop: 8 }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${(3 - levelCountdown) / 2 * 100}%`,
                    background: 'linear-gradient(90deg, #667eea, #764ba2)'
                  }}
                />
              </div>
            </div>
          ) : (
            progressData.map((l, idx) => (
              <div className="level-progress" key={l.nama_level}>
                <div className="level-header">
                  <span className="level-name">{`Level ${idx + 1}`}</span>
                  <span className="level-percentage">{l.percent}%</span>
                </div>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${l.percent}%` }} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="card">
        {/* Waktu Penyelesaian Level */}
        <div className="card-header">
          <div className="card-icon time-icon">⏱️</div>
          <h3>Waktu Penyelesaian Level</h3>
        </div>
        <div className="chart-container" style={{ height: 300 }}>
          {loadingTime ? (
            <div>
              Loading... {timeCountdown} detik
              <div className="progress-bar" style={{ marginTop: 8 }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${(3 - timeCountdown) / 2 * 100}%`,
                    background: 'linear-gradient(90deg, #ffecd2, #fcb69f)'
                  }}
                />
              </div>
            </div>
          ) : (
            <canvas ref={timeChartRef} />
          )}
        </div>
      </div>
      <div className="card">
        {/* Data Kesalahan Per Level */}
        <div className="card-header">
          <div className="card-icon error-icon">❌</div>
          <h3>Data Kesalahan Per Level</h3>
        </div>
        <div className="chart-container" style={{ height: 300 }}>
          {loadingError ? (
            <div>
              Loading... {errorCountdown} detik
              <div className="progress-bar" style={{ marginTop: 8 }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${(3 - errorCountdown) / 2 * 100}%`,
                    background: 'linear-gradient(90deg, #f093fb, #f5576c)'
                  }}
                />
              </div>
            </div>
          ) : (
            <canvas ref={errorChartRef} />
          )}
        </div>
      </div>
      {/* Baris 2 */}
      <div className="card">
        {/* Jenis Kesalahan */}
        <div className="card-header">
          <div className="card-icon error-icon">🎯</div>
          <h3>Jenis Kesalahan</h3>
        </div>
        <ul className="error-list">
          {jenisKesalahan.length === 0 ? (
            <li className="error-item">
              <span className="error-type">Tidak ada data</span>
              <span className="error-count">0</span>
            </li>
          ) : (
            jenisKesalahan.map(jk => (
              <li className="error-item" key={jk.tipe}>
                <span className="error-type">{jk.tipe}</span>
                <span className="error-count">{jk.jumlah}</span>
              </li>
            ))
          )}
        </ul>
      </div>
      <div className="card">
        {/* Statistik Pengguna */}
        <div className="card-header">
          <div className="card-icon user-icon">👤</div>
          <h3>Statistik Pengguna</h3>
        </div>
        <div className="stats-container">
          <div className="stat-item">
            <div className="stat-value">{totalWaktuBermain}</div>
            <div className="stat-label">Total Waktu Bermain</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{permainanDibuka}</div>
            <div className="stat-label">Permainan Dibuka</div>
          </div>
        </div>
      </div>
      <div className="card">
        {/* Sesi Permainan Terakhir */}
        <div className="card-header">
          <div className="card-icon stats-icon">📅</div>
          <h3>Sesi Permainan Terakhir</h3>
        </div>
        <div style={{ maxHeight: 260, overflowY: 'auto' }}>
          {sesiTerakhir.length === 0 ? (
            <div style={{ color: '#aaa', textAlign: 'center', padding: 24 }}>Tidak ada data sesi permainan.</div>
          ) : (
            sesiTerakhir.map((sesi, idx) => (
              <div className="session-item" key={idx}>
                <div>
                  <div className="session-date">{sesi.tanggal}</div>
                  <div className="session-time">{sesi.totalWaktu}</div>
                </div>
                <div className="session-time">{sesi.jam.replace('.', ':')}</div>
              </div>
            ))
          )}
        </div>
      </div>
      {/* Baris 3 */}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        {/* Replay Statistics */}
        <div className="card-header">
          <div className="card-icon game-icon">🔄</div>
          <h3>Jumlah Bermain Ulang</h3>
        </div>
        <div className="replay-stats">
          {['level_1', 'level_2', 'level_3', 'level_4', 'level_5'].map((level, idx) => (
            <div className="replay-item" key={level}>
              <div className="replay-level">{`Level ${idx + 1}`}</div>
              <div className="replay-count">{replayCountPerLevel[level] || 0}</div>
            </div>
          ))}
        </div>
      </div>
      {/* Pindahkan export-section ke sini */}
      <div className="card export-section" style={{ gridColumn: '1 / -1' }}>
        <div className="export-header">
          <div className="export-title">
            <span>📥</span>
            <span>Ambil Data Player</span>
          </div>
        </div>
        <div className="export-buttons">
          <button className="btn btn-primary" onClick={exportJSON} disabled={exporting !== null || refreshing}>
            {exporting === 'json' ? <span>⏳ Exporting...</span> : <span>📄 Export JSON</span>}
          </button>
          <button className="btn btn-secondary" onClick={exportCSV} disabled={exporting !== null || refreshing}>
            {exporting === 'csv' ? <span>⏳ Exporting...</span> : <span>📊 Export CSV</span>}
          </button>
          <button className="btn btn-success" onClick={refreshData} disabled={refreshing || exporting !== null}>
            {refreshing ? <span>⏳ Refreshing...</span> : <span>🔄 Refresh Data</span>}
          </button>
        </div>
      </div>
    </div>
  )
}

function SummaryGrid() {
  return (
    <div className="summary-grid">
    </div>
  )
}

function PlayerProfile() {
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null)
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // Fungsi untuk refresh data dari endpoint khusus
  const refreshData = async () => {
    setRefreshing(true)
    try {
      await syncIgnore()
      // Setelah refresh, fetch ulang data player
      const data = await fetchPlayers()
      setPlayers(data)
    } catch (e) {
      alert('Gagal refresh data')
    }
    setRefreshing(false)
  }

  // Fungsi export JSON (ambil semua data player beserta data terkait)
  const exportJSON = async () => {
    setExporting('json')
    try {
      // Ambil semua data dari API
      const [players, levels, progressMain, progress, main, kesalahanPlay, login] = await Promise.all([
        fetchPlayers(),
        fetchLevels(),
        fetchProgressMain(),
        fetchProgress(),
        fetchMain(),
        fetchKesalahanPlay(),
        fetchLogin()
      ])
      // Gabungkan semua data dalam satu objek
      const exportData = {
        players,
        levels,
        progressMain,
        progress,
        main,
        kesalahanPlay,
        login
      }
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
      saveAs(blob, `all_player_data_${Date.now()}.json`)
    } catch (e) {
      alert('Gagal export JSON')
    }
    setExporting(null)
  }

  // Fungsi export CSV (gabungkan semua data player, progress_main, main, login, dst ke CSV terpisah)
  const exportCSV = async () => {
    setExporting('csv')
    try {
      const [players, levels, progressMain, progress, main, kesalahanPlay, login] = await Promise.all([
        fetchPlayers(),
        fetchLevels(),
        fetchProgressMain(),
        fetchProgress(),
        fetchMain(),
        fetchKesalahanPlay(),
        fetchLogin()
      ])
      // Helper untuk convert array of object ke CSV string
      function toCSV(arr: any[], name: string) {
        if (!arr || !arr.length) return ''
        const header = Object.keys(arr[0]).join(',')
        const rows = arr.map(row => Object.values(row).map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        return `\n\n# ${name}\n${header}\n${rows.join('\n')}`
      }
      let csv = ''
      csv += toCSV(players, 'players')
      csv += toCSV(levels, 'levels')
      csv += toCSV(progressMain, 'progress_main')
      csv += toCSV(progress, 'progress')
      csv += toCSV(main, 'main')
      csv += toCSV(kesalahanPlay, 'kesalahan_play')
      csv += toCSV(login, 'login')
      const blob = new Blob([csv.trim()], { type: 'text/csv' })
      saveAs(blob, `all_player_data_${Date.now()}.csv`)
    } catch (e) {
      alert('Gagal export CSV')
    }
    setExporting(null)
  }

  useEffect(() => {
    fetchPlayers().then(data => {
      setPlayers(data)
      setLoading(false)
    })
  }, [])

  if (loading) return <div>Loading...</div>

  // Jika player dipilih, tampilkan statistik player
  if (selectedPlayer) {
    return (
      <PlayerStats player={selectedPlayer} onBack={() => setSelectedPlayer(null)} />
    )
  }

  return (
    <>
      {players.map(p => (
        <div
          className="card user-profile-card"
          key={p.id_player}
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedPlayer(p)}
        >
          <div className="card-header">
            <div className="user-avatar">👤</div>
            <div className="user-info">
              <div className="user-name">{p.nama_player}</div>
              <div className="user-id">ID: {p.id_player}</div>
              <div className="user-status">
                <span className="status-badge">{p.jenis_kelamin}</span>
                {p.instansi_sekolah && (
                  <span className="status-badge">{p.instansi_sekolah}</span>
                )}
                <span className="status-badge">{new Date(p.created_at).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        </div>
      ))}
      <div className="export-section">
        <div className="export-header">
          <div className="export-title">
            <span>📥</span>
            <span>Ambil Data Player</span>
          </div>
        </div>
        <div className="export-buttons">
          <button className="btn btn-primary" onClick={exportJSON} disabled={exporting !== null || refreshing}>
            {exporting === 'json' ? <span>⏳ Exporting...</span> : <span>📄 Export JSON</span>}
          </button>
          <button className="btn btn-secondary" onClick={exportCSV} disabled={exporting !== null || refreshing}>
            {exporting === 'csv' ? <span>⏳ Exporting...</span> : <span>📊 Export CSV</span>}
          </button>
          <button className="btn btn-success" onClick={refreshData} disabled={refreshing || exporting !== null}>
            {refreshing ? <span>⏳ Refreshing...</span> : <span>🔄 Refresh Data</span>}
          </button>
        </div>
      </div>
    </>
  )
}

// Komponen statistik player
function PlayerStats({ player, onBack }: { player: Player, onBack: () => void }) {
  const [levels, setLevels] = useState<Level[]>([])
  const [progressMain, setProgressMain] = useState<ProgressMain[]>([])
  const [progress, setProgress] = useState<ProgressDetail[]>([])
  const [main, setMain] = useState<Main[]>([])
  const [login, setLogin] = useState<Login[]>([])
  const [kesalahanPlay, setKesalahanPlay] = useState<KesalahanPlay[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingTime, setLoadingTime] = useState(true)
  const [loadingError, setLoadingError] = useState(true)
  // Tambahkan deklarasi countdown untuk loading animasi
  const [levelCountdown, setLevelCountdown] = useState(2)
  const [timeCountdown, setTimeCountdown] = useState(2)
  const [errorCountdown, setErrorCountdown] = useState(2)
  // Tambahkan deklarasi ref chart
  const timeChartRef = useRef<HTMLCanvasElement>(null)
  const errorChartRef = useRef<HTMLCanvasElement>(null)
  const chartInstance = useRef<Chart | null>(null)
  const errorChartInstance = useRef<Chart | null>(null)

  // Tambahkan efek countdown animasi
  useEffect(() => {
    if (loading && levelCountdown > 0) {
      const timer = setTimeout(() => setLevelCountdown(levelCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [loading, levelCountdown])
  useEffect(() => {
    if (loadingTime && timeCountdown > 0) {
      const timer = setTimeout(() => setTimeCountdown(timeCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [loadingTime, timeCountdown])
  useEffect(() => {
    if (loadingError && errorCountdown > 0) {
      const timer = setTimeout(() => setErrorCountdown(errorCountdown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [loadingError, errorCountdown])

  useEffect(() => {
    Promise.all([
      fetchLevels(),
      fetchProgressMain(),
      fetchProgress(),
      fetchMain(),
      fetchLogin(),
      fetchKesalahanPlay()
    ]).then(([levelsData, pmData, progData, mainData, loginData, kesalahanData]) => {
      // Filter berdasarkan id_player dan nama_player
      const playerId = player.id_player
      const playerName = player.nama_player

      // Level: id_level mengandung nama_player
      setLevels(levelsData.filter(l => l.id_level.includes(playerName)))
      // Progress: fk_id_level mengandung nama_player
      const playerProgress = progData.filter(p => p.fk_id_level.includes(playerName))
      setProgress(playerProgress)
      // ProgressMain: id_main/id_progress milik player ini (dari progress yang sudah difilter)
      const playerProgressIds = playerProgress.map(p => p.id_progress)
      setProgressMain(pmData.filter(pm => playerProgressIds.includes(pm.id_progress)))
      // Main: id_main mengandung id_player
      setMain(mainData.filter(m => m.id_main.includes(playerId)))
      // Login: id_player === playerId
      setLogin(loginData.filter(lg => lg.id_player === playerId))
      // KesalahanPlay: id_progress milik progress player ini
      setKesalahanPlay(kesalahanData.filter(k => playerProgressIds.includes(k.id_progress)))
      setLoading(false)
      setLoadingTime(false)
      setLoadingError(false)
    })
  }, [player.id_player, player.nama_player])

  // Hitung persentase selesai per level
  const levelNames = ['level_1', 'level_2', 'level_3', 'level_4', 'level_5']
  const progressData = levelNames.map(nama_level => {
    const items = levels.filter(l => l.nama_level === nama_level)
    const total = items.length
    const selesai = items.filter(l => l.status_level === "1").length
    const percent = total === 0 ? 0 : Math.round((selesai / total) * 100)
    return { nama_level, percent }
  })

  // Hitung rata-rata waktu penyelesaian per level (dalam detik)
  let avgTimePerLevel: { [level: string]: number } = {}
  if (!loadingTime) {
    const levelTimeMap: { [level: string]: number[] } = {}
    progressMain.forEach(pm => {
      if (pm.status_penyelesaian == 1) {
        const progressObj = progress.find(p => p.id_progress === pm.id_progress)
        const mainObj = main.find(m => m.id_main === pm.id_main)
        if (progressObj && mainObj && mainObj.waktu_mulai && mainObj.waktu_berakhir) {
          const levelMatch = progressObj.fk_id_level.match(/level_\d+/)
          const levelName = levelMatch ? levelMatch[0] : 'unknown'
          const startDate = parseDateSafe(mainObj.waktu_mulai)
          const endDate = parseDateSafe(mainObj.waktu_berakhir)
          if (startDate && endDate && endDate.getTime() > startDate.getTime()) {
            const duration = Math.round((endDate.getTime() - startDate.getTime()) / 1000)
            if (!levelTimeMap[levelName]) levelTimeMap[levelName] = []
            levelTimeMap[levelName].push(duration)
          }
        }
      }
    })
    levelNames.forEach(level => {
      const arr = levelTimeMap[level] || []
      avgTimePerLevel[level] = arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0
    })
  }

  // Data Kesalahan Per Level
  // 1. Gabungkan kesalahan dengan progress untuk dapatkan level
  // 2. Group by level, jumlahkan jumlah_kesalahan
  let errorPerLevel: { [level: string]: number } = {}
  if (!loadingError && progress.length > 0) {
    const progressMap: { [id_progress: string]: ProgressDetail } = {}
    progress.forEach(p => { progressMap[p.id_progress] = p })
    kesalahanPlay.forEach(k => {
      const prog = progressMap[k.id_progress]
      if (prog) {
        const levelName = (() => {
          const match = prog.fk_id_level.match(/level_\d+/)
          return match ? match[0] : 'unknown'
        })()
        if (!errorPerLevel[levelName]) errorPerLevel[levelName] = 0
        // Pastikan jumlah_kesalahan bertipe number
        const jumlah = typeof k.jumlah_kesalahan === 'string' ? parseInt(k.jumlah_kesalahan) : k.jumlah_kesalahan
        errorPerLevel[levelName] += jumlah
      }
    })
    // Pastikan semua level ada
    levelNames.forEach(lvl => { if (!errorPerLevel[lvl]) errorPerLevel[lvl] = 0 })
  }

  // Jenis Kesalahan: Group by tipe_kesalahan, jumlahkan jumlah_kesalahan, judul dari tipe_kesalahan unik di API
  let jenisKesalahan: { tipe: string; jumlah: number }[] = []
  if (kesalahanPlay.length > 0) {
    const temp: { [tipe: string]: number } = {}
    kesalahanPlay.forEach(k => {
      // Pastikan jumlah_kesalahan bertipe number
      const jumlah = typeof k.jumlah_kesalahan === 'string' ? parseInt(k.jumlah_kesalahan) : k.jumlah_kesalahan
      temp[k.tipe_kesalahan] = (temp[k.tipe_kesalahan] || 0) + jumlah
    })
    jenisKesalahan = Object.entries(temp).map(([tipe, jumlah]) => ({
      tipe,
      jumlah
    }))
  }

  // Render Chart.js bar chart setelah data siap
  useEffect(() => {
    if (!loadingTime && timeChartRef.current) {
      if (chartInstance.current) {
        chartInstance.current.destroy()
      }
      chartInstance.current = new Chart(timeChartRef.current, {
        type: 'bar',
        // Chart.js bar chart
        data: {
          labels: levelNames.map((_, i) => `Level ${i + 1}`),
          datasets: [{
            label: 'Waktu (detik)',
            data: levelNames.map(l => avgTimePerLevel[l] || 0),
            backgroundColor: [
              'rgba(102, 126, 234, 0.8)',
              'rgba(118, 75, 162, 0.8)',
              'rgba(255, 107, 107, 0.8)',
              'rgba(78, 205, 196, 0.8)',
              'rgba(255, 190, 118, 0.8)'
            ],
            borderColor: [
              'rgba(102, 126, 234, 1)',
              'rgba(118, 75, 162, 1)',
              'rgba(255, 107, 107, 1)',
              'rgba(78, 205, 196, 1)',
              'rgba(255, 190, 118, 1)'
            ],
            borderWidth: 2,
            borderRadius: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' }
          },
          scales: {
            y: { beginAtZero: true }
          }
        }
      })
    }
    // Cleanup chart on unmount
    return () => {
      if (chartInstance.current) chartInstance.current.destroy()
    }
  }, [loadingTime, avgTimePerLevel])

  // Render Chart.js line chart untuk error per level
  useEffect(() => {
    if (!loadingError && errorChartRef.current) {
      if (errorChartInstance.current) {
        errorChartInstance.current.destroy()
      }
      errorChartInstance.current = new Chart(errorChartRef.current, {
        type: 'line',
        // Chart.js line chart
        data: {
          labels: levelNames.map((_, i) => `Level ${i + 1}`),
          datasets: [{
            label: 'Jumlah Kesalahan',
            data: levelNames.map(l => errorPerLevel[l] || 0),
            borderColor: 'rgba(255, 107, 107, 1)',
            backgroundColor: 'rgba(255, 107, 107, 0.2)',
            borderWidth: 3,
            fill: true,
            tension: 0.4,
            pointBackgroundColor: 'rgba(255, 107, 107, 1)',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
            pointRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top' }
          },
          scales: {
            y: { beginAtZero: true }
          }
        }
      })
    }
    return () => {
      if (errorChartInstance.current) errorChartInstance.current.destroy()
    }
  }, [loadingError, errorPerLevel])

  // Statistik Pengguna
  // Total waktu bermain (detik)
  let totalSeconds = 0
  main.forEach(m => {
    const startDate = parseDateSafe(m.waktu_mulai)
    const endDate = parseDateSafe(m.waktu_berakhir)
    if (startDate && endDate && endDate.getTime() > startDate.getTime()) {
      totalSeconds += Math.round((endDate.getTime() - startDate.getTime()) / 1000)
    }
  })
  // Konversi ke jam dan menit
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const totalWaktuBermain = `${hours}h ${minutes}m`
  const permainanDibuka = login.length

  // Sesi Permainan Terakhir: tampilkan semua sesi (tanpa slice) => ubah menjadi hanya sesi valid, sort desc
  let sesiTerakhir: { tanggal: string; totalWaktu: string; jam: string }[] = []
  if (login.length > 0 && main.length > 0 && progressMain.length > 0) {
    const validLogins = login.filter(lg => {
      const pmList = progressMain.filter(pm => pm.id_login === lg.id_login)
      return pmList.some(pm => {
        const mainObj = main.find(m => m.id_main === pm.id_main)
        const s = mainObj ? parseDateSafe(mainObj.waktu_mulai) : null
        const e = mainObj ? parseDateSafe(mainObj.waktu_berakhir) : null
        return s && e && e.getTime() > s.getTime()
      })
    })
    const sortedLogin = [...validLogins].sort((a, b) => {
      const da = parseDateSafe(a.tanggal_login)
      const db = parseDateSafe(b.tanggal_login)
      if (da && db) return db.getTime() - da.getTime()
      if (db) return 1
      if (da) return -1
      return 0
    })
    sesiTerakhir = sortedLogin.map(lg => {
      const pmList = progressMain.filter(pm => pm.id_login === lg.id_login)
      let totalSeconds = 0
      pmList.forEach(pm => {
        const mainObj = main.find(m => m.id_main === pm.id_main)
        if (mainObj) {
          const s = parseDateSafe(mainObj.waktu_mulai)
          const e = parseDateSafe(mainObj.waktu_berakhir)
          if (s && e && e.getTime() > s.getTime()) {
            totalSeconds += Math.round((e.getTime() - s.getTime()) / 1000)
          }
        }
      })
      let totalWaktu = '0 detik'
      if (totalSeconds > 0) {
        const jam = Math.floor(totalSeconds / 3600)
        const menit = Math.floor((totalSeconds % 3600) / 60)
        const detik = totalSeconds % 60
        totalWaktu =
          (jam > 0 ? `${jam} jam ` : '') +
          (menit > 0 ? `${menit} menit ` : '') +
          `${detik} detik`
      }
      const tanggalDate = parseDateSafe(lg.tanggal_login)
      const jam = tanggalDate ? tanggalDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-'
      const tanggal = tanggalDate ? tanggalDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '-'
      return { tanggal, totalWaktu: totalWaktu.trim(), jam }
    })
  }

  // Jumlah Bermain Ulang per Level
  // Hitung berapa kali progress_main untuk setiap id_progress pada setiap level (replay = count > 1)
  let replayCountPerLevel: { [level: string]: number } = {}
  if (progressMain.length > 0 && progress.length > 0) {
    // Map id_progress ke level
    const progressToLevel: { [id_progress: string]: string } = {}
    progress.forEach(p => {
      const match = p.fk_id_level.match(/level_\d+/)
      progressToLevel[p.id_progress] = match ? match[0] : 'unknown'
    })
    // Hitung replay per level
    const replayMap: { [level: string]: { [id_progress: string]: number } } = {}
    progressMain.forEach(pm => {
      const level = progressToLevel[pm.id_progress] || 'unknown'
      if (!replayMap[level]) replayMap[level] = {}
      replayMap[level][pm.id_progress] = (replayMap[level][pm.id_progress] || 0) + 1
    })
    // Untuk setiap level, jumlahkan id_progress yang count > 1 (bermain ulang)
    const levelNames = ['level_1', 'level_2', 'level_3', 'level_4', 'level_5']
    levelNames.forEach(level => {
      let totalReplay = 0
      const replayObj = replayMap[level] || {}
      Object.values(replayObj).forEach(count => {
        if (count > 1) totalReplay += count - 1
      })
      replayCountPerLevel[level] = totalReplay
    })
  }

  return (
    <div>
      <button className="btn btn-secondary" style={{ marginBottom: 20 }} onClick={onBack}>← Kembali ke Daftar Player</button>
      <div className="dashboard-grid dashboard-grid-rows">
        {/* Baris 1 */}
        <div className="card">
          {/* Progress Level Game */}
          <div className="card-header">
            <div className="card-icon progress-icon">📈</div>
            <h3>Progress Level Game</h3>
          </div>
          <div>
            {loading ? (
              <div>
                Loading... {levelCountdown} detik
                <div className="progress-bar" style={{ marginTop: 8 }}>
                  <div
                    className="progress-fill"
                    style={{
                      width: `${(3 - levelCountdown) / 2 * 100}%`,
                      background: 'linear-gradient(90deg, #667eea, #764ba2)'
                    }}
                  />
                </div>
              </div>
            ) : (
              progressData.map((l, idx) => (
                <div className="level-progress" key={l.nama_level}>
                  <div className="level-header">
                    <span className="level-name">{`Level ${idx + 1}`}</span>
                    <span className="level-percentage">{l.percent}%</span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${l.percent}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="card">
          {/* Waktu Penyelesaian Level */}
          <div className="card-header">
            <div className="card-icon time-icon">⏱️</div>
            <h3>Waktu Penyelesaian Level</h3>
          </div>
          <div className="chart-container" style={{ height: 300 }}>
            {loadingTime ? (
              <div>
                Loading... {timeCountdown} detik
                <div className="progress-bar" style={{ marginTop: 8 }}>
                  <div
                    className="progress-fill"
                    style={{
                      width: `${(3 - timeCountdown) / 2 * 100}%`,
                      background: 'linear-gradient(90deg, #ffecd2, #fcb69f)'
                    }}
                  />
                </div>
              </div>
            ) : (
              <canvas ref={timeChartRef} />
            )}
          </div>
        </div>
        <div className="card">
          {/* Data Kesalahan Per Level */}
          <div className="card-header">
            <div className="card-icon error-icon">❌</div>
            <h3>Data Kesalahan Per Level</h3>
          </div>
          <div className="chart-container" style={{ height: 300 }}>
            {loadingError ? (
              <div>
                Loading... {errorCountdown} detik
                <div className="progress-bar" style={{ marginTop: 8 }}>
                  <div
                    className="progress-fill"
                    style={{
                      width: `${(3 - errorCountdown) / 2 * 100}%`,
                      background: 'linear-gradient(90deg, #f093fb, #f5576c)'
                    }}
                  />
                </div>
              </div>
            ) : (
              <canvas ref={errorChartRef} />
            )}
          </div>
        </div>
        {/* Baris 2 */}
        <div className="card">
          {/* Jenis Kesalahan */}
          <div className="card-header">
            <div className="card-icon error-icon">🎯</div>
            <h3>Jenis Kesalahan</h3>
          </div>
          <ul className="error-list">
            {jenisKesalahan.length === 0 ? (
              <li className="error-item">
                <span className="error-type">Tidak ada data</span>
                <span className="error-count">0</span>
              </li>
            ) : (
              jenisKesalahan.map(jk => (
                <li className="error-item" key={jk.tipe}>
                  <span className="error-type">{jk.tipe}</span>
                  <span className="error-count">{jk.jumlah}</span>
                </li>
              ))
            )}
          </ul>
        </div>
        <div className="card">
          {/* Statistik Pengguna */}
          <div className="card-header">
            <div className="card-icon user-icon">👤</div>
            <h3>Statistik Pengguna</h3>
          </div>
          <div className="stats-container">
            <div className="stat-item">
              <div className="stat-value">{totalWaktuBermain}</div>
              <div className="stat-label">Total Waktu Bermain</div>
            </div>
            <div className="stat-item">
              <div className="stat-value">{permainanDibuka}</div>
              <div className="stat-label">Permainan Dibuka</div>
            </div>
          </div>
        </div>
        <div className="card">
          {/* Sesi Permainan Terakhir */}
          <div className="card-header">
            <div className="card-icon stats-icon">📅</div>
            <h3>Sesi Permainan Terakhir</h3>
          </div>
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            {sesiTerakhir.length === 0 ? (
              <div style={{ color: '#aaa', textAlign: 'center', padding: 24 }}>Tidak ada data sesi permainan.</div>
            ) : (
              sesiTerakhir.map((sesi, idx) => (
                <div className="session-item" key={idx}>
                  <div>
                    <div className="session-date">{sesi.tanggal}</div>
                    <div className="session-time">{sesi.totalWaktu}</div>
                  </div>
                  <div className="session-time">{sesi.jam.replace('.', ':')}</div>
                </div>
              ))
            )}
          </div>
        </div>
        {/* Baris 3 */}
        <div className="card" style={{ gridColumn: '1 / -1' }}>
          {/* Replay Statistics */}
          <div className="card-header">
            <div className="card-icon game-icon">🔄</div>
            <h3>Jumlah Bermain Ulang</h3>
          </div>
          <div className="replay-stats">
            {['level_1', 'level_2', 'level_3', 'level_4', 'level_5'].map((level, idx) => (
              <div className="replay-item" key={level}>
                <div className="replay-level">{`Level ${idx + 1}`}</div>
                <div className="replay-count">{replayCountPerLevel[level] || 0}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function App() {
  const [page, setPage] = useState<'dashboard' | 'player-profile'>('dashboard')
  return (
    <div className="container">
      <div className="header">
        <h1>🎮 Dashboard Analytics Game Grodelos</h1>
        <p>Visualisasi Data Permainan dan Statistik Player</p>
      </div>
      <div className="nav-container">
        <div className="nav-tabs">
          <button className={`nav-tab${page === 'dashboard' ? ' active' : ''}`} onClick={() => setPage('dashboard')}>
            📊 Dashboard
          </button>
          <button className={`nav-tab${page === 'player-profile' ? ' active' : ''}`} onClick={() => setPage('player-profile')}>
            👤 Profil Player
          </button>
        </div>
      </div>
      <div className={`page${page === 'dashboard' ? ' active' : ''}`} style={{ display: page === 'dashboard' ? 'block' : 'none' }}>
        <Dashboard />
        <SummaryGrid />
      </div>
      <div className={`page${page === 'player-profile' ? ' active' : ''}`} style={{ display: page === 'player-profile' ? 'block' : 'none' }}>
        <PlayerProfile />
      </div>
    </div>
  )
}

export default App
