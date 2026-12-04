
import './App.css'

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'

function App() {const dailyData = [
  { day: 'Mon', consumption: 12000 },
  { day: 'Tue', consumption: 15000 },
  { day: 'Wed', consumption: 11000 },
  { day: 'Thu', consumption: 18000 },
  { day: 'Fri', consumption: 14000 },
  { day: 'Sat', consumption: 16000 },
  { day: 'Sun', consumption: 13000 }
]

const buildingData = [
  { building: 'Main Block', consumption: 5000 },
  { building: 'Hostel', consumption: 8500 },
  { building: 'Library', consumption: 2000 },
  { building: 'Canteen', consumption: 3500 },
  { building: 'Labs', consumption: 4000 }
]

const hourlyData = [
  { time: '6 AM', consumption: 800 },
  { time: '9 AM', consumption: 1500 },
  { time: '12 PM', consumption: 2200 },
  { time: '3 PM', consumption: 1800 },
  { time: '6 PM', consumption: 2500 },
  { time: '9 PM', consumption: 1200 }
]
  return (
    <div className="dashboard">

      {/* Sidebar */}
      <aside className="sidebar">
        <h2>💧 AquaSense</h2>
        <p className="subtitle">Smart Water Management</p>

        <nav>
          <a className="active" href="#overview">▦ Dashboard</a>
          <a href="#buildings">🏢 Buildings</a>
          <a href="#tanks">🛢 Tank Monitoring</a>
          <a href="#analytics">📊 Analytics</a>
          <a href="#alerts">🔔 Alerts</a>
          <a href="#reports">📄 Reports</a>
        </nav>

        <div className="sidebar-bottom">
          <p>Campus Water System</p>
          <small>Version 1.0</small>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">

        <header className="topbar">
          <div>
            <h1>Campus Dashboard</h1>
            <p>Monitor and manage your campus water resources.</p>
          </div>
          <div className="profile">👤 Admin</div>
        </header>

        {/* Overview */}
        <section id="overview">
          <h2>Water Overview</h2>

          <div className="stats-grid">
            <div className="stat-card">
              <p>Total Water Available</p>
              <h2>50,000 L</h2>
              <span>Campus water availability</span>
            </div>

            <div className="stat-card">
              <p>Water Consumption</p>
              <h2>18,000 L</h2>
              <span>Today's consumption</span>
            </div>

            <div className="stat-card">
              <p>Water Supply</p>
              <h2>25,000 L</h2>
              <span>Today's supply</span>
            </div>

            <div className="stat-card">
              <p>Total Buildings</p>
              <h2>05</h2>
              <span>Buildings monitored</span>
            </div>
          </div>
        </section>

        {/* Tank Monitoring */}
        <section id="tanks">
          <h2>Tank Monitoring</h2>

          <div className="tank-grid">
            <div className="tank-card">
              <h3>Main Tank</h3>
              <h2>75%</h2>
              <div className="progress">
                <div className="progress-fill" style={{width:'75%'}}></div>
              </div>
              <p>7,500 / 10,000 Litres</p>
            </div>

            <div className="tank-card">
              <h3>Hostel Tank</h3>
              <h2>45%</h2>
              <div className="progress">
                <div className="progress-fill" style={{width:'45%'}}></div>
              </div>
              <p>4,500 / 10,000 Litres</p>
            </div>

            <div className="tank-card">
              <h3>Academic Block</h3>
              <h2>90%</h2>
              <div className="progress">
                <div className="progress-fill" style={{width:'90%'}}></div>
              </div>
              <p>9,000 / 10,000 Litres</p>
            </div>
          </div>
        </section>

{/* Water Analytics */}
<section id="analytics">
  <h2>Water Consumption Analytics</h2>

  <div className="charts-grid">

    {/* Weekly Chart */}
    <div className="chart-card">
      <h3>Weekly Water Consumption</h3>
      <p>Consumption trends over seven days</p>

      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={dailyData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="day" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="consumption"
            name="Consumption (L)"
            stroke="#0785c1"
            strokeWidth={3}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>

    {/* Building Comparison */}
    <div className="chart-card">
      <h3>Building-wise Consumption</h3>
      <p>Compare water usage across buildings</p>

      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={buildingData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="building" />
          <YAxis />
          <Tooltip />
          <Bar
            dataKey="consumption"
            name="Consumption (L)"
            fill="#1597d4"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>

    {/* Daily Chart */}
    <div className="chart-card">
      <h3>Daily Consumption Pattern</h3>
      <p>Water usage at different times of the day</p>

      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={hourlyData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="time" />
          <YAxis />
          <Tooltip />
          <Line
            type="monotone"
            dataKey="consumption"
            name="Consumption (L)"
            stroke="#16a085"
            strokeWidth={3}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>

  </div>
</section>

        {/* Buildings */}
        <section id="buildings">
          <h2>Building-wise Water Status</h2>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Building</th>
                  <th>Consumption</th>
                  <th>Supply</th>
                  <th>Temperature</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Main Block</td>
                  <td>5,000 L</td>
                  <td>7,000 L</td>
                  <td>28°C</td>
                  <td><span className="status normal">Normal</span></td>
                </tr>

                <tr>
                  <td>Hostel</td>
                  <td>8,500 L</td>
                  <td>9,000 L</td>
                  <td>30°C</td>
                  <td><span className="status warning">High Usage</span></td>
                </tr>

                <tr>
                  <td>Library</td>
                  <td>2,000 L</td>
                  <td>3,000 L</td>
                  <td>27°C</td>
                  <td><span className="status normal">Normal</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

{/* Water Reports */}
<section id="reports">
  <h2>Water Management Reports</h2>

  <div className="report-grid">

    <div className="report-card">
      <h3>Daily Water Report</h3>
      <p>Today's total water consumption</p>
      <h2>18,000 Litres</h2>
      <span className="report-tag">Daily Summary</span>
    </div>

    <div className="report-card">
      <h3>Weekly Water Report</h3>
      <p>Total water consumed this week</p>
      <h2>99,000 Litres</h2>
      <span className="report-tag">Weekly Summary</span>
    </div>

    <div className="report-card">
      <h3>Water Supply Report</h3>
      <p>Total water supplied today</p>
      <h2>25,000 Litres</h2>
      <span className="report-tag">Supply Summary</span>
    </div>

  </div>

  <div className="report-table">
    <h3>Building-wise Water Report</h3>

    <table>
      <thead>
        <tr>
          <th>Building</th>
          <th>Water Supply</th>
          <th>Consumption</th>
          <th>Water Balance</th>
        </tr>
      </thead>

      <tbody>
        <tr>
          <td>Main Block</td>
          <td>7,000 L</td>
          <td>5,000 L</td>
          <td>2,000 L</td>
        </tr>

        <tr>
          <td>Hostel</td>
          <td>9,000 L</td>
          <td>8,500 L</td>
          <td>500 L</td>
        </tr>

        <tr>
          <td>Library</td>
          <td>3,000 L</td>
          <td>2,000 L</td>
          <td>1,000 L</td>
        </tr>
      </tbody>
    </table>
  </div>
</section>

        {/* Alerts */}
        <section id="alerts">
          <h2>Recent Alerts</h2>

          <div className="alert-card">
            <span>⚠️</span>
            <div>
              <strong>High Water Consumption</strong>
              <p>Unusual consumption recorded in Hostel.</p>
            </div>
          </div>

          <div className="alert-card safe">
            <span>✓</span>
            <div>
              <strong>System Status Normal</strong>
              <p>No other critical water alerts.</p>
            </div>
          </div>
        </section>

        <footer>
          AquaSense © 2026 | Smart Campus Water Management
        </footer>

      </main>
    </div>
  )
}

export default App
