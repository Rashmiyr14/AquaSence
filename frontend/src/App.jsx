import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'

const formatLiters = (value) => `${Number(value ?? 0).toLocaleString()} L`
const titleCase = (value) => value?.replaceAll('_', ' ').toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase())
const EMPTY_ALERTS = []
const ISSUE_REPORT_STATUSES = ['New', 'Under review', 'Resolved']

async function loadIntelligence() {
  const response = await fetch('/api/intelligence')
  if (!response.ok) {
    throw new Error(`Analytics API returned ${response.status}`)
  }
  return response.json()
}

async function loadIssueReports() {
  const response = await fetch('/api/issue-reports')
  if (!response.ok) {
    throw new Error(`Issue report API returned ${response.status}`)
  }
  return response.json()
}

function playAlertTone(context) {
  if (!context || context.state !== 'running') return

  const oscillator = context.createOscillator()
  const volume = context.createGain()
  const now = context.currentTime
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(740, now)
  volume.gain.setValueAtTime(0.001, now)
  volume.gain.exponentialRampToValueAtTime(0.12, now + 0.025)
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
  oscillator.connect(volume)
  volume.connect(context.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.23)
}

function App() {
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [soundError, setSoundError] = useState('')
  const [issueReports, setIssueReports] = useState([])
  const [issueDescription, setIssueDescription] = useState('')
  const [issueLocationName, setIssueLocationName] = useState('')
  const [issueLocation, setIssueLocation] = useState(null)
  const [locationMessage, setLocationMessage] = useState('')
  const [issuePhoto, setIssuePhoto] = useState(null)
  const [issueMessage, setIssueMessage] = useState('')
  const [isSubmittingIssue, setIsSubmittingIssue] = useState(false)
  const [reviewDrafts, setReviewDrafts] = useState({})
  const [reviewMessages, setReviewMessages] = useState({})
  const [savingReviewId, setSavingReviewId] = useState(null)
  const audioContextRef = useRef(null)
  const seenHighAlertsRef = useRef(null)

  const refreshResults = useCallback(async () => {
    try {
      setResults(await loadIntelligence())
      setError('')
      setLastUpdated(new Date())
    } catch (fetchError) {
      setError(fetchError.message)
    } finally {
      setIsRefreshing(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    loadIntelligence()
      .then((data) => {
        if (active) {
          setResults(data)
          setLastUpdated(new Date())
        }
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    loadIssueReports()
      .then((reports) => {
        if (active) setIssueReports(reports)
      })
      .catch((reportError) => {
        if (active) setIssueMessage(`Could not load reports: ${reportError.message}`)
      })

    return () => {
      active = false
    }
  }, [])

  const exportReport = () => {
    if (!results) return
    const report = new Blob([JSON.stringify(results, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(report)
    const link = document.createElement('a')
    link.href = url
    link.download = 'aquasense-water-intelligence.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const dailyData = useMemo(() => {
    const totals = (results?.daily_usage ?? []).reduce((days, record) => {
      const date = record.date.slice(0, 10)
      const day = days[date] ?? { date, consumption: 0, supply: 0 }
      day.consumption += record.daily_consumption_liters
      day.supply += record.daily_supply_liters
      days[date] = day
      return days
    }, {})
    return Object.values(totals)
  }, [results])

  const summary = results?.summary
  const alerts = results?.recommendations ?? EMPTY_ALERTS
  const anomalies = (results?.consumption_analysis ?? [])
    .filter((record) => record.consumption_status === 'HIGH_CONSUMPTION')
  const balanceIssues = (results?.balance_analysis ?? [])
    .filter((record) => record.water_balance_status !== 'NORMAL')
  const urgentAlerts = alerts.filter((alert) => alert.severity === 'HIGH').length
  const highAlertKeys = useMemo(
    () => alerts
      .filter((alert) => alert.severity === 'HIGH')
      .map((alert) => `${alert.building_id}-${alert.category}-${alert.finding}`),
    [alerts],
  )

  useEffect(() => {
    const previousKeys = seenHighAlertsRef.current
    if (
      previousKeys !== null
      && soundEnabled
      && highAlertKeys.some((key) => !previousKeys.has(key))
    ) {
      playAlertTone(audioContextRef.current)
    }
    seenHighAlertsRef.current = new Set(highAlertKeys)
  }, [highAlertKeys, soundEnabled])

  const toggleAlertSound = async () => {
    setSoundError('')
    if (soundEnabled) {
      setSoundEnabled(false)
      return
    }

    try {
      const context = audioContextRef.current ?? new window.AudioContext()
      await context.resume()
      audioContextRef.current = context
      setSoundEnabled(true)
    } catch (audioError) {
      setSoundError(`Could not enable alert sound: ${audioError.message}`)
    }
  }

  const captureLocation = () => {
    setLocationMessage('')
    if (!navigator.geolocation) {
      setLocationMessage('Location is not supported by this browser. Add a place name instead.')
      return
    }

    setLocationMessage('Requesting location permission…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIssueLocation({ latitude: coords.latitude, longitude: coords.longitude })
        setLocationMessage('Location attached to this report.')
      },
      () => {
        setIssueLocation(null)
        setLocationMessage('Location was not shared. You can enter the place name manually.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const submitIssueReport = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    if (!issuePhoto) {
      setIssueMessage('Choose a photo before submitting.')
      return
    }

    setIsSubmittingIssue(true)
    setIssueMessage('')
    try {
      const formData = new FormData(form)
      if (issueLocation) {
        formData.set('latitude', String(issueLocation.latitude))
        formData.set('longitude', String(issueLocation.longitude))
      }
      const response = await fetch('/api/issue-reports', {
        method: 'POST',
        body: formData,
      })
      const report = await response.json()
      if (!response.ok) {
        throw new Error(report.detail ?? `Report submission failed (${response.status})`)
      }
      setIssueReports((currentReports) => [report, ...currentReports])
      setIssueDescription('')
      setIssueLocationName('')
      setIssueLocation(null)
      setIssuePhoto(null)
      setLocationMessage('')
      form.reset()
      setIssueMessage('Report submitted. Thank you for helping monitor this place.')
    } catch (submitError) {
      setIssueMessage(`Could not submit report: ${submitError.message}`)
    } finally {
      setIsSubmittingIssue(false)
    }
  }

  const changeReviewDraft = (report, field, value) => {
    setReviewDrafts((drafts) => ({
      ...drafts,
      [report.id]: {
        status: drafts[report.id]?.status ?? report.status ?? 'New',
        assigned_to: drafts[report.id]?.assigned_to ?? report.assigned_to ?? '',
        staff_notes: drafts[report.id]?.staff_notes ?? report.staff_notes ?? '',
        [field]: value,
      },
    }))
  }

  const saveIssueReview = async (report) => {
    const draft = reviewDrafts[report.id] ?? {
      status: report.status ?? 'New',
      assigned_to: report.assigned_to ?? '',
      staff_notes: report.staff_notes ?? '',
    }
    setSavingReviewId(report.id)
    setReviewMessages((messages) => ({ ...messages, [report.id]: null }))
    try {
      const response = await fetch(`/api/issue-reports/${report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      const updatedReport = await response.json()
      if (!response.ok) {
        throw new Error(updatedReport.detail ?? `Review update failed (${response.status})`)
      }
      setIssueReports((reports) => reports.map((item) => (
        item.id === report.id ? updatedReport : item
      )))
      setReviewDrafts((drafts) => {
        const remainingDrafts = { ...drafts }
        delete remainingDrafts[report.id]
        return remainingDrafts
      })
      setReviewMessages((messages) => ({
        ...messages,
        [report.id]: { type: 'success', text: 'Review saved.' },
      }))
    } catch (saveError) {
      setReviewMessages((messages) => ({
        ...messages,
        [report.id]: { type: 'error', text: `Could not save review: ${saveError.message}` },
      }))
    } finally {
      setSavingReviewId(null)
    }
  }

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="AquaSense dashboard">
          <span className="brand-icon" aria-hidden="true">⌁</span>
          <span><strong>AquaSense</strong><small>WATER INTELLIGENCE</small></span>
        </a>
        <nav>
          <span className="nav-label">WORKSPACE</span>
          <a className="active" href="#overview"><span>◫</span> Overview</a>
          <a href="#tanks"><span>◉</span> Tank monitoring</a>
          <a href="#analytics"><span>⌁</span> Demand forecast</a>
          <a href="#anomalies"><span>⌕</span> Anomaly checks</a>
          <a href="#report"><span>◎</span> Report a place</a>
          <a href="#alerts"><span>⚑</span> Recommendations{alerts.length > 0 && <b>{alerts.length}</b>}</a>
        </nav>
        <div className="sidebar-status">
          <span className="status-orb" />
          <div><strong>Analytics online</strong><small>3 intelligence systems connected</small></div>
        </div>
        <div className="sidebar-bottom">
          <span className="demo-label">DEMO DATASET</span>
          <p>Campus water operations</p>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="page-heading">
            <span className="eyebrow">CAMPUS OPERATIONS / WATER</span>
            <h1>Water intelligence</h1>
            <p>A clearer view of every drop across your campus.</p>
          </div>
          <div className="topbar-actions">
            <div className={`connection ${results ? 'online' : ''}`}>
              <span className="connection-dot" />
              {results ? 'System live' : 'Connecting…'}
            </div>
            <button
              className={`button button-quiet sound-button ${soundEnabled ? 'sound-on' : ''}`}
              onClick={toggleAlertSound}
              aria-pressed={soundEnabled}
              title="Sound is off by default and only plays for newly detected high-severity alerts"
            >
              <span aria-hidden="true">{soundEnabled ? '◖))' : '◖'}</span>
              Sound {soundEnabled ? 'on' : 'off'}
            </button>
            <button
              className="button button-quiet"
              onClick={() => {
                setIsRefreshing(true)
                refreshResults()
              }}
              disabled={isRefreshing}
            >
              <span className={isRefreshing ? 'refresh-icon spinning' : 'refresh-icon'}>↻</span>
              {isRefreshing ? 'Refreshing' : 'Refresh'}
            </button>
            <button className="button button-primary" onClick={exportReport} disabled={!results}>
              <span aria-hidden="true">↓</span> Export report
            </button>
          </div>
        </header>

        {soundError && <p className="sound-error" role="alert">{soundError}</p>}

        {error && (
          <div className="api-error" role="alert">
            Could not load intelligence results: {error}. Start the backend on
            port 8000 and refresh this page.
          </div>
        )}

        {!results && !error && <p className="loading">Loading water analytics…</p>}

        {results && (
          <>
            <section className="hero-panel" aria-label="Campus water summary">
              <div className="hero-copy">
                <span className="hero-kicker"><span /> DAILY SITUATION REPORT</span>
                <h2>Every drop,<br /><em>in perspective.</em></h2>
                <p>
                  Water supply, demand, and tank health in one connected view.
                  {lastUpdated && ` Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`}
                </p>
                <a className="hero-link" href="#analytics">Explore the forecast <span>→</span></a>
              </div>
              <div className="hero-visual" aria-hidden="true">
                <div className="water-ring ring-one" />
                <div className="water-ring ring-two" />
                <div className="water-core">
                  <span>CAMPUS RESERVE</span>
                  <strong>{(summary.available_water_liters / 1000).toFixed(1)}<small>k</small></strong>
                  <span>LITRES AVAILABLE</span>
                </div>
                <div className="hero-alert">
                  <span className="hero-alert-icon">!</span>
                  <span><strong>{urgentAlerts} urgent alerts</strong><small>Need attention today</small></span>
                </div>
              </div>
              <div className="hero-footer">
                <span>MONITORING <strong>{summary.total_buildings} BUILDINGS</strong></span>
                <span>READINGS ANALYZED <strong>{summary.record_count}</strong></span>
                <span>INTELLIGENCE <strong>3 MODULES ACTIVE</strong></span>
              </div>
            </section>

            <section id="overview">
              <div className="section-heading">
                <div><span className="eyebrow">THE BIG PICTURE</span><h2>Campus at a glance</h2></div>
                <span className="section-note">Based on latest available readings</span>
              </div>
              <div className="stats-grid">
                <StatCard icon="◉" tone="blue" label="Available water" value={formatLiters(summary.available_water_liters)} detail="Across all latest tank readings" />
                <StatCard icon="⌁" tone="teal" label="Total consumption" value={formatLiters(summary.total_consumption_liters)} detail={`${summary.record_count} readings analyzed`} />
                <StatCard icon="↗" tone="violet" label="Water supplied" value={formatLiters(summary.total_supply_liters)} detail="Across the sample period" />
                <StatCard icon="⌂" tone="amber" label="Buildings monitored" value={summary.total_buildings} detail={`${summary.total_tanks} tanks connected`} />
              </div>
            </section>

            <section id="tanks">
              <div className="section-heading">
                <div><span className="eyebrow">STORAGE NETWORK</span><h2>Tank health</h2></div>
                <span className="section-note">{summary.total_tanks} tanks · live status</span>
              </div>
              <div className="tank-grid">
                {results.tank_status.map((tank) => (
                  <article className="tank-card" key={`${tank.building_id}-${tank.tank_id}`}>
                    <div className="card-heading">
                      <h3>{tank.building_name}</h3>
                      <span className={`status ${tank.tank_status.toLowerCase()}`}>
                        {titleCase(tank.tank_status)}
                      </span>
                    </div>
                    <strong>{tank.tank_level_percentage}%</strong>
                    <div className="progress">
                      <div
                        className={`progress-fill ${tank.tank_status.toLowerCase()}`}
                        style={{ width: `${tank.tank_level_percentage}%` }}
                      />
                    </div>
                    <p>{formatLiters(tank.available_water_liters)} available</p>
                  </article>
                ))}
              </div>
            </section>

            <section id="analytics">
              <div className="section-heading">
                <div><span className="eyebrow">WHAT HAPPENS NEXT</span><h2>Demand &amp; supply forecast</h2></div>
                <span className="forecast-badge"><span /> 3-day moving average</span>
              </div>
              <div className="charts-grid">
                <article className="chart-card">
                  <h3>Daily Water Usage</h3>
                  <p>Recorded campus consumption and supply</p>
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={dailyData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="consumption" name="Consumption (L)" stroke="#0785c1" strokeWidth={3} />
                      <Line type="monotone" dataKey="supply" name="Supply (L)" stroke="#16a085" strokeWidth={3} />
                    </LineChart>
                  </ResponsiveContainer>
                </article>
                <article className="chart-card">
                  <h3>Predicted Daily Demand</h3>
                  <p>Forecast from the most recent three days</p>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={results.forecasts.filter((item) => item.forecast_status === 'AVAILABLE')}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="building_name" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="predicted_daily_demand_liters" name="Demand (L)" fill="#1597d4" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="predicted_daily_supply_liters" name="Supply (L)" fill="#16a085" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </article>
              </div>
              <div className="table-container">
                <h3>Shortage Estimation</h3>
                <DataTable
                  columns={['Building', 'Status', 'Daily Demand', 'Daily Supply', 'Estimated Deficit', 'Days Remaining']}
                  rows={results.shortage_analysis.map((item) => [
                    item.building_name,
                    titleCase(item.shortage_status),
                    item.predicted_daily_demand_liters == null ? '—' : formatLiters(item.predicted_daily_demand_liters),
                    item.predicted_daily_supply_liters == null ? '—' : formatLiters(item.predicted_daily_supply_liters),
                    item.estimated_deficit_liters == null ? '—' : formatLiters(item.estimated_deficit_liters),
                    item.estimated_days_remaining == null ? '—' : `${item.estimated_days_remaining} days`,
                  ])}
                />
              </div>
            </section>

            <section id="anomalies">
              <div className="section-heading">
                <div><span className="eyebrow">EARLY WARNING</span><h2>Anomaly detection</h2></div>
                <span className="section-note">{anomalies.length + balanceIssues.length} findings to review</span>
              </div>
              <div className="table-container">
                <h3>Unusual Consumption</h3>
                <DataTable
                  columns={['Building', 'Current Usage', 'Historical Average', 'Change', 'Status']}
                  rows={anomalies.map((item) => [
                    item.building_name,
                    formatLiters(item.current_consumption_liters),
                    formatLiters(item.historical_average_liters),
                    `${item.change_percent}%`,
                    titleCase(item.consumption_status),
                  ])}
                  emptyMessage="No unusually high consumption detected."
                />
              </div>
              <div className="table-container">
                <h3>Water Balance Checks</h3>
                <DataTable
                  columns={['Building', 'Tank', 'Balance Status', 'Unexplained Difference']}
                  rows={balanceIssues.map((item) => [
                    item.building_name,
                    item.tank_id,
                    titleCase(item.water_balance_status),
                    formatLiters(item.unexplained_difference_liters),
                  ])}
                  emptyMessage="All tank water balance readings are within tolerance."
                />
              </div>
            </section>

            <section id="alerts">
              <div className="section-heading">
                <div><span className="eyebrow">NEXT BEST ACTIONS</span><h2>Recommendations</h2></div>
                <span className="alert-count">{alerts.length} generated</span>
              </div>
              <div className="recommendation-list">
                {alerts.map((alert, index) => (
                  <article className={`recommendation ${alert.severity.toLowerCase()}`} key={`${alert.category}-${index}`}>
                    <div className="recommendation-heading">
                      <strong>{alert.building_name}</strong>
                      <span className={`status ${alert.severity.toLowerCase()}`}>
                        {titleCase(alert.severity)} · {titleCase(alert.category)}
                      </span>
                    </div>
                    <p>{alert.finding}</p>
                    <small>Recommended action: {alert.recommended_action}</small>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}

        <section id="report" className="issue-section">
          <div className="section-heading">
            <div><span className="eyebrow">COMMUNITY WATER WATCH</span><h2>Report an unmonitored place</h2></div>
            <span className="section-note">Help flag a leak, overflow, or water concern</span>
          </div>
          <div className="issue-layout">
            <form className="issue-form" onSubmit={submitIssueReport}>
              <div className="issue-form-heading">
                <span className="issue-form-icon">◎</span>
                <div><strong>Share what you noticed</strong><small>Photo required · location is optional</small></div>
              </div>
              <label className="field-label">
                Place or area name
                <input
                  type="text"
                  name="location_name"
                  value={issueLocationName}
                  onChange={(event) => setIssueLocationName(event.target.value)}
                  maxLength={200}
                  placeholder="e.g. North parking area, near building B"
                />
              </label>
              <div className="location-row">
                <button className="location-button" type="button" onClick={captureLocation}>
                  <span aria-hidden="true">⌖</span>
                  {issueLocation ? 'Location attached' : 'Use my current location'}
                </button>
                {issueLocation && (
                  <span className="coordinates">
                    {issueLocation.latitude.toFixed(5)}, {issueLocation.longitude.toFixed(5)}
                  </span>
                )}
              </div>
              {locationMessage && <p className="form-hint" aria-live="polite">{locationMessage}</p>}
              <label className="field-label">
                What did you see?
                <textarea
                  name="description"
                  value={issueDescription}
                  onChange={(event) => setIssueDescription(event.target.value)}
                  minLength={5}
                  maxLength={1500}
                  required
                  placeholder="Describe the leak, standing water, damaged pipe, or other concern."
                  rows={4}
                />
              </label>
              <label className={`photo-drop ${issuePhoto ? 'photo-attached' : ''}`}>
                <input
                  type="file"
                  name="photo"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  required
                  onChange={(event) => {
                    const selectedPhoto = event.target.files?.[0] ?? null
                    if (selectedPhoto && selectedPhoto.size > 5 * 1024 * 1024) {
                      event.target.value = ''
                      setIssuePhoto(null)
                      setIssueMessage('Photo must be 5 MB or smaller.')
                      return
                    }
                    setIssueMessage('')
                    setIssuePhoto(selectedPhoto)
                  }}
                />
                <span className="photo-drop-icon" aria-hidden="true">{issuePhoto ? '✓' : '＋'}</span>
                <span className="photo-drop-copy">
                  <strong>{issuePhoto?.name ?? 'Take or choose a photo'}</strong>
                  <small>JPEG, PNG or WebP · up to 5 MB</small>
                </span>
                <span className="photo-drop-action">{issuePhoto ? 'Change' : 'Browse'}</span>
              </label>
              <div className="form-submit-row">
                <p className="privacy-note">Your location is only requested when you choose to share it.</p>
                <button className="button button-primary submit-report" type="submit" disabled={isSubmittingIssue}>
                  {isSubmittingIssue ? 'Submitting…' : 'Submit report'} <span aria-hidden="true">→</span>
                </button>
              </div>
              {issueMessage && <p className="form-feedback" role="status">{issueMessage}</p>}
            </form>

            <aside className="issue-feed">
              <div className="issue-feed-heading">
                <div><span className="eyebrow">RECENT SIGHTINGS</span><h3>Community reports</h3></div>
                <span className="report-total">{issueReports.length}</span>
              </div>
              {issueReports.length ? (
                <div className="issue-list">
                  {issueReports.map((report) => {
                    const draft = reviewDrafts[report.id] ?? {
                      status: report.status ?? 'New',
                      assigned_to: report.assigned_to ?? '',
                      staff_notes: report.staff_notes ?? '',
                    }
                    const statusClass = (draft.status ?? 'New')
                      .toLowerCase()
                      .replaceAll(' ', '-')
                    const reviewMessage = reviewMessages[report.id]

                    return (
                      <article className="issue-item" key={report.id}>
                        <img src={report.photo_url} alt="Photo attached to the issue report" loading="lazy" />
                        <div className="issue-item-copy">
                          <div className="issue-item-title">
                            <strong>{report.location_name || 'Unmonitored location'}</strong>
                            <span className={`report-status ${statusClass}`}>{report.status ?? 'New'}</span>
                          </div>
                          <p>{report.description}</p>
                          <small>
                            {report.latitude != null && report.longitude != null
                              ? `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)} · `
                              : ''}
                            {new Date(report.created_at).toLocaleDateString()}
                          </small>
                        </div>
                        <div className="issue-review-controls">
                          <label className="review-field">
                            Status
                            <select
                              value={draft.status}
                              onChange={(event) => changeReviewDraft(report, 'status', event.target.value)}
                            >
                              {ISSUE_REPORT_STATUSES.map((status) => (
                                <option key={status} value={status}>{status}</option>
                              ))}
                            </select>
                          </label>
                          <label className="review-field">
                            Assigned to
                            <input
                              type="text"
                              value={draft.assigned_to}
                              maxLength={120}
                              placeholder="Staff member or team"
                              onChange={(event) => changeReviewDraft(report, 'assigned_to', event.target.value)}
                            />
                          </label>
                          <label className="review-field review-notes">
                            Staff notes · visible in this demo
                            <textarea
                              value={draft.staff_notes}
                              maxLength={3000}
                              rows={2}
                              placeholder="Add a review note; avoid sensitive details"
                              onChange={(event) => changeReviewDraft(report, 'staff_notes', event.target.value)}
                            />
                          </label>
                          <div className="review-save-row">
                            <p
                              className={`review-feedback ${reviewMessage?.type ?? ''}`}
                              role="status"
                              aria-live="polite"
                            >
                              {reviewMessage?.text ?? ''}
                            </p>
                            <button
                              type="button"
                              className="button button-primary review-save"
                              onClick={() => saveIssueReview(report)}
                              disabled={savingReviewId === report.id}
                            >
                              {savingReviewId === report.id ? 'Saving…' : 'Save review'}
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="issue-empty">
                  <span aria-hidden="true">⌖</span>
                  <strong>No community reports yet</strong>
                  <p>Reports submitted here will appear for campus review.</p>
                </div>
              )}
              <p className="local-storage-note">
                Reports and review details are stored locally. Review controls and notes are not private or sign-in protected in this demo.
              </p>
            </aside>
          </div>
        </section>

        <footer>AquaSense © 2026 | Smart Campus Water Management</footer>
      </main>
    </div>
  )
}

function StatCard({ icon, tone, label, value, detail }) {
  return (
    <article className={`stat-card ${tone}`}>
      <div className="stat-card-top"><span className="stat-icon">{icon}</span><span className="stat-dots">•••</span></div>
      <p>{label}</p>
      <h2>{value}</h2>
      <span>{detail}</span>
    </article>
  )
}

function DataTable({ columns, rows, emptyMessage }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, index) => (
            <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
          )) : (
            <tr><td className="empty-table" colSpan={columns.length}>{emptyMessage}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export default App
