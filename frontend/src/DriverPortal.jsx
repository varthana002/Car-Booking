import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Car, Lock, LogOut, Search, Phone, Navigation, Users,
  TrendingUp, TrendingDown, LayoutGrid, ClipboardList, Wallet,
  Plus, Trash2, CheckCircle2, ArrowLeft, ShieldCheck, Bell
} from 'lucide-react';
import { formatTime12h, getApiBase } from './timeUtils';

const API_BASE = getApiBase();
const BOOKINGS_API = `${API_BASE}/bookings`;
const ENTRIES_API = `${API_BASE}/driver-entries`;
const DRIVER_PIN = '2629';
const DRIVER_NAME = 'Naveen';
const DRIVER_PHONE = '9626105881';
const DRIVER_EMAIL = 'naveen.travels@gmail.com';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getWeekDays(anchorDateStr) {
  const base = anchorDateStr ? new Date(`${anchorDateStr}T00:00:00`) : new Date();
  const dayOfWeek = base.getDay(); // 0=Sun..6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMonday);

  return DAY_LABELS.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return { label, dateStr: `${yyyy}-${mm}-${dd}` };
  });
}

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getCurrentMonthStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatINR(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN')}`;
}

function StockMarketChart({ data, mode, onModeChange, weeklyRevenue, weeklyExpense }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const maxVal = Math.max(
    1000,
    ...data.map((d) => Math.max(d.revenue, d.expense))
  );

  const chartW = 460;
  const chartH = 190;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const stepX = plotW / Math.max(1, data.length);
  const barW = Math.min(14, Math.max(7, stepX * 0.24));

  const yPos = (v) => padT + plotH - (v / maxVal) * plotH;

  const revPoints = data
    .map((d, i) => `${padL + i * stepX + stepX / 2},${yPos(d.revenue)}`)
    .join(' ');
  const expPoints = data
    .map((d, i) => `${padL + i * stepX + stepX / 2},${yPos(d.expense)}`)
    .join(' ');

  const activeItem = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="dash-card">
      <div className="chart-header">
        <div>
          <h3 style={{ fontSize: '15.5px', fontWeight: 700, color: '#0f172a' }}>
            Revenue &amp; Expense Tracker
          </h3>
          <p style={{ fontSize: '12px', color: '#64748b' }}>
            {mode === 'weekly'
              ? `7-Day Total — Rev: ${formatINR(weeklyRevenue)} | Exp: ${formatINR(weeklyExpense)}`
              : 'Stock-style Monthly Performance'}
          </p>
        </div>

        <div className="chart-controls">
          <div className="chart-legend">
            <span><i className="legend-dot" style={{ background: '#10b981' }} />Revenue</span>
            <span><i className="legend-dot" style={{ background: '#ef4444' }} />Expense</span>
          </div>

          <div className="chart-mode-toggle">
            <button
              type="button"
              onClick={() => onModeChange('weekly')}
              className={`chart-mode-btn ${mode === 'weekly' ? 'active' : ''}`}
            >
              Week-wise
            </button>
            <button
              type="button"
              onClick={() => onModeChange('monthly')}
              className={`chart-mode-btn ${mode === 'monthly' ? 'active' : ''}`}
            >
              Monthly
            </button>
          </div>
        </div>
      </div>

      <div className="stock-chart-wrap">
        {activeItem && (
          <div className="chart-tooltip">
            <strong>{activeItem.label}</strong>
            <span style={{ color: '#34d399' }}>Rev: {formatINR(activeItem.revenue)}</span>
            <span style={{ color: '#f87171' }}>Exp: {formatINR(activeItem.expense)}</span>
          </div>
        )}

        <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            const val = Math.round(maxVal * t);
            const label = val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : `${val}`;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b">
                  {label}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const cx = padL + i * stepX + stepX / 2;
            const revH = Math.max(2, (d.revenue / maxVal) * plotH);
            const expH = Math.max(2, (d.expense / maxVal) * plotH);
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: 'pointer' }}
              >
                {isHovered && (
                  <rect
                    x={padL + i * stepX + 2}
                    y={padT}
                    width={Math.max(4, stepX - 4)}
                    height={plotH}
                    fill="rgba(15, 23, 42, 0.04)"
                    rx="4"
                  />
                )}
                <rect
                  x={cx - barW - 1.5}
                  y={padT + plotH - revH}
                  width={barW}
                  height={revH}
                  rx="3"
                  fill={d.revenue > 0 ? '#10b981' : '#d1fae5'}
                />
                <rect
                  x={cx + 1.5}
                  y={padT + plotH - expH}
                  width={barW}
                  height={expH}
                  rx="3"
                  fill={d.expense > 0 ? '#ef4444' : '#fee2e2'}
                />
                <text x={cx} y={chartH - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
                  {d.label}
                </text>
              </g>
            );
          })}

          <polyline fill="none" stroke="#059669" strokeWidth="2" strokeLinejoin="round" points={revPoints} />
          <polyline fill="none" stroke="#dc2626" strokeWidth="2" strokeLinejoin="round" strokeDasharray="4 3" points={expPoints} />

          {data.map((d, i) => {
            const cx = padL + i * stepX + stepX / 2;
            return (
              <g key={`pt-${d.label}`}>
                <circle cx={cx} cy={yPos(d.revenue)} r="3" fill="#059669" stroke="#ffffff" strokeWidth="1" />
                <circle cx={cx} cy={yPos(d.expense)} r="3" fill="#dc2626" stroke="#ffffff" strokeWidth="1" />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function DriverPortal({ bookings, onRefreshBookings, onExitToSite, onNotify }) {
  const [pinInput, setPinInput] = useState('');
  const [isAuth, setIsAuth] = useState(false);
  const [tab, setTab] = useState('overview'); // 'overview' | 'trips' | 'ledger'
  const [chartMode, setChartMode] = useState('weekly'); // 'weekly' | 'monthly'
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr);
  const [selectedWeekDate, setSelectedWeekDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [finishingBooking, setFinishingBooking] = useState(null);
  const [finishFare, setFinishFare] = useState('');

  const [entries, setEntries] = useState([]);
  const [tripSearch, setTripSearch] = useState('');
  const [tripFilter, setTripFilter] = useState('All');
  const seenIdsRef = useRef(new Set(bookings.map((b) => b._id)));

  const requestAlertsPermission = async () => {
    if (!('Notification' in window)) {
      onNotify('Browser notifications not supported on this device.', 'info');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onNotify(`Live booking alerts enabled for ${DRIVER_PHONE}!`, 'success');
    }
  };

  // Detect newly arrived bookings while Driver Portal is open & poll every 20s
  useEffect(() => {
    if (!isAuth) return;
    bookings.forEach((b) => {
      if (!seenIdsRef.current.has(b._id)) {
        seenIdsRef.current.add(b._id);
        const alertMsg = `New Booking: ${b.customerName} (${b.pickupLocation} → ${b.dropLocation})`;
        onNotify(alertMsg, 'success');
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Naveen Travels — New Booking', {
            body: `${b.customerName} (${b.phone}) • ${b.pickupLocation} → ${b.dropLocation}`,
            icon: '/icon-192.png'
          });
        }
      }
    });
  }, [bookings, isAuth, onNotify]);

  useEffect(() => {
    if (!isAuth) return;
    const timer = setInterval(() => {
      onRefreshBookings();
    }, 20000);
    return () => clearInterval(timer);
  }, [isAuth, onRefreshBookings]);

  const [entryForm, setEntryForm] = useState({
    type: 'revenue',
    title: '',
    category: 'Trip Fare',
    amount: '',
    date: new Date().toISOString().split('T')[0]
  });
  const [savingEntry, setSavingEntry] = useState(false);

  const fetchEntries = useCallback(async () => {
    try {
      const res = await axios.get(ENTRIES_API, { timeout: 3000 });
      setEntries(res.data);
    } catch (err) {
      console.error('Fetch driver entries error:', err);
    }
  }, []);

  useEffect(() => {
    if (!isAuth) return;
    let active = true;
    axios.get(ENTRIES_API, { timeout: 3000 })
      .then((res) => {
        if (active) setEntries(res.data);
      })
      .catch((err) => console.error('Initial entries fetch error:', err));
    return () => {
      active = false;
    };
  }, [isAuth]);

  const handlePinLogin = (e) => {
    e.preventDefault();
    if (pinInput === DRIVER_PIN) {
      setIsAuth(true);
      onRefreshBookings();
      onNotify(`Welcome back, ${DRIVER_NAME}!`, 'success');
    } else {
      onNotify('Invalid Driver PIN. Please enter the correct PIN.', 'danger');
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!entryForm.title.trim() || !entryForm.amount) return;
    setSavingEntry(true);
    try {
      await axios.post(
        ENTRIES_API,
        {
          ...entryForm,
          amount: Number(entryForm.amount)
        },
        { timeout: 4000 }
      );
      setEntryForm({
        type: entryForm.type,
        title: '',
        category: entryForm.type === 'revenue' ? 'Trip Fare' : 'Fuel / Toll',
        amount: '',
        date: new Date().toISOString().split('T')[0]
      });
      await fetchEntries();
      onNotify('Entry saved to Driver Ledger.', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to save entry.', 'danger');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (id) => {
    try {
      await axios.delete(`${ENTRIES_API}/${id}`, { timeout: 4000 });
      await fetchEntries();
      onNotify('Entry removed.', 'info');
    } catch (err) {
      console.error(err);
      onNotify('Delete failed.', 'danger');
    }
  };

  const handleBookingAction = async (booking, status) => {
    try {
      await axios.patch(`${BOOKINGS_API}/${booking._id}/status`, { status }, { timeout: 4000 });
      await onRefreshBookings();
      onNotify(`Trip status updated to ${status}.`, 'info');
    } catch (err) {
      console.error(err);
      onNotify('Could not update trip status.', 'danger');
    }
  };

  const handleFinishInsidePortal = async (e) => {
    e.preventDefault();
    if (!finishingBooking) return;
    const fareVal = Math.max(0, Number(finishFare || 0));
    const todayStr = new Date().toISOString().split('T')[0];
    try {
      try {
        await axios.post(
          `${BOOKINGS_API}/${finishingBooking._id}/finish`,
          { fare: fareVal, date: todayStr },
          { timeout: 12000 }
        );
      } catch (postErr) {
        if (postErr.response?.status === 404) {
          await axios.patch(
            `${BOOKINGS_API}/${finishingBooking._id}/status`,
            { status: 'Completed', fare: fareVal },
            { timeout: 12000 }
          );
          if (fareVal > 0) {
            await axios.post(
              ENTRIES_API,
              {
                type: 'revenue',
                title: `${finishingBooking.customerName} (${finishingBooking.pickupLocation} → ${finishingBooking.dropLocation})`,
                category: finishingBooking.tripType || 'Trip Fare',
                amount: fareVal,
                date: todayStr,
                passengers: finishingBooking.passengers || 1,
                bookingId: String(finishingBooking._id)
              },
              { timeout: 12000 }
            ).catch(() => {});
          }
        } else {
          throw postErr;
        }
      }
      const name = finishingBooking.customerName;
      setFinishingBooking(null);
      setFinishFare('');
      await Promise.all([onRefreshBookings(), fetchEntries()]);
      onNotify(`Trip Finished for ${name}! Revenue added to Weekly & Monthly tracker.`, 'success');
    } catch (err) {
      console.error(err);
      const reason =
        err.response?.data?.message ||
        (err.code === 'ECONNABORTED' ? 'Request timed out.' : 'Backend server (port 5000) not reachable.');
      onNotify(`Could not complete trip: ${reason}`, 'danger');
    }
  };

  // Monthly stats based on selectedMonth
  const monthBookings = useMemo(
    () => bookings.filter((b) => (b.travelDate || '').startsWith(selectedMonth) && b.status !== 'Cancelled'),
    [bookings, selectedMonth]
  );

  const monthlyPassengers = useMemo(
    () => monthBookings.reduce((sum, b) => sum + Number(b.passengers || 1), 0),
    [monthBookings]
  );

  const monthEntries = useMemo(
    () => entries.filter((e) => (e.date || '').startsWith(selectedMonth)),
    [entries, selectedMonth]
  );

  const monthlyRevenue = useMemo(
    () => monthEntries.filter((e) => e.type === 'revenue').reduce((s, e) => s + Number(e.amount || 0), 0),
    [monthEntries]
  );

  const monthlyExpense = useMemo(
    () => monthEntries.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount || 0), 0),
    [monthEntries]
  );

  const netProfit = monthlyRevenue - monthlyExpense;
  const expenseRatio = monthlyRevenue > 0 ? Math.min(100, Math.round((monthlyExpense / monthlyRevenue) * 100)) : 0;

  // 7-Day Weekly Data (Mon-Sun) & Monthly Data (Jan-Dec)
  const weekDays = useMemo(() => getWeekDays(selectedWeekDate), [selectedWeekDate]);

  const weeklyTotals = useMemo(() => {
    const daySet = new Set(weekDays.map((w) => w.dateStr));
    let rev = 0;
    let exp = 0;
    entries.forEach((entry) => {
      if (daySet.has(entry.date)) {
        if (entry.type === 'revenue') rev += Number(entry.amount || 0);
        else exp += Number(entry.amount || 0);
      }
    });
    return { rev, exp };
  }, [entries, weekDays]);

  const chartData = useMemo(() => {
    if (chartMode === 'weekly') {
      const days = weekDays.map((w) => ({
        label: w.label,
        dateStr: w.dateStr,
        revenue: 0,
        expense: 0
      }));
      entries.forEach((entry) => {
        const dObj = days.find((d) => d.dateStr === entry.date);
        if (dObj) {
          if (entry.type === 'revenue') dObj.revenue += Number(entry.amount || 0);
          else dObj.expense += Number(entry.amount || 0);
        }
      });
      return days;
    }

    const yearPrefix = selectedMonth.split('-')[0];
    const months = MONTH_LABELS.map((label, idx) => ({
      label,
      key: `${yearPrefix}-${String(idx + 1).padStart(2, '0')}`,
      revenue: 0,
      expense: 0
    }));
    entries.forEach((entry) => {
      const ym = (entry.date || '').slice(0, 7);
      const mObj = months.find((m) => m.key === ym);
      if (mObj) {
        if (entry.type === 'revenue') mObj.revenue += Number(entry.amount || 0);
        else mObj.expense += Number(entry.amount || 0);
      }
    });
    return months;
  }, [chartMode, weekDays, entries, selectedMonth]);

  // Searchable & Filterable Trips List
  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      const matchFilter =
        tripFilter === 'All' ||
        (tripFilter === 'Confirmed' && (b.status === 'Confirmed' || b.status === 'Pending')) ||
        b.status === tripFilter;
      if (!matchFilter) return false;
      if (!q) return true;
      return (
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.phone || '').toLowerCase().includes(q) ||
        (b.pickupLocation || '').toLowerCase().includes(q) ||
        (b.dropLocation || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, tripSearch, tripFilter]);

  const getPickupUrl = (pickup) =>
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pickup || 'Erode')}&travelmode=driving`;

  // DRIVER PIN LOGIN SCREEN (Login Only — No Registration)
  if (!isAuth) {
    return (
      <div className="driver-login-wrap">
        <form onSubmit={handlePinLogin} className="driver-login-card">
          <img src="/driver.jpg" alt={DRIVER_NAME} className="driver-login-avatar" />
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
            <ShieldCheck size={14} color="#047857" /> Driver Only Access
          </div>
          <h2 style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a' }}>Driver Portal Login</h2>
          <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
            {DRIVER_PHONE} • Enter your 4-digit Driver PIN
          </p>

          <input
            type="password"
            maxLength={8}
            required
            placeholder="••••"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            className="driver-pin-input"
            autoFocus
          />

          <button type="submit" className="btn-submit">
            <Lock size={15} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }} />
            Login to Driver Portal
          </button>

          <button
            type="button"
            onClick={onExitToSite}
            className="btn-outline"
            style={{ width: '100%', justifyContent: 'center', marginTop: '10px' }}
          >
            <ArrowLeft size={14} /> Back to Booking Website
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="driver-shell-bg">
      <div className="driver-shell">
        {/* TOP BAR */}
        <div className="driver-topbar">
          <div className="driver-top-brand">
            <div className="driver-top-brand-dot">
              <Car size={18} />
            </div>
            <span>Naveen Travels Portal</span>
          </div>

          <div className="driver-pill-nav">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={`driver-pill-btn ${tab === 'overview' ? 'active' : ''}`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setTab('trips')}
              className={`driver-pill-btn ${tab === 'trips' ? 'active' : ''}`}
            >
              Trips ({bookings.filter((b) => b.status !== 'Cancelled').length})
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`driver-pill-btn ${tab === 'ledger' ? 'active' : ''}`}
            >
              Revenue &amp; Expenses
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="driver-profile-chip">
              <img src="/driver.jpg" alt={DRIVER_NAME} />
              <div>
                <div className="driver-profile-name">{DRIVER_NAME}</div>
                <div className="driver-profile-email">
                  <a href={`tel:+91${DRIVER_PHONE}`} style={{ color: '#047857', textDecoration: 'none', fontWeight: 600 }}>
                    {DRIVER_PHONE}
                  </a>
                  {' • '}
                  {DRIVER_EMAIL}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={requestAlertsPermission}
              className="btn-outline"
              title="Enable New Booking Alerts"
            >
              <Bell size={14} /> Alerts
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAuth(false);
                setPinInput('');
              }}
              className="btn-outline"
              title="Lock Driver Portal"
            >
              <LogOut size={14} /> Lock
            </button>
          </div>
        </div>

        {/* GREETING + MONTH PICKER */}
        <div className="driver-greeting-row">
          <div>
            <h1>{getTimeGreeting()}, {DRIVER_NAME}</h1>
            <p>Stay on top of passenger pickups, monitor monthly revenue, and track expenses.</p>
          </div>

          <div className="driver-date-filters">
            <div className="driver-filter-item">
              <label>Week</label>
              <input
                type="date"
                value={selectedWeekDate}
                onChange={(e) => setSelectedWeekDate(e.target.value)}
                title="Select any day in the week to inspect 7-day totals"
              />
            </div>
            <div className="driver-filter-item">
              <label>Month</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="driver-workspace">
          {/* LEFT RAIL */}
          <aside className="driver-rail">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={`driver-rail-btn ${tab === 'overview' ? 'active' : ''}`}
              title="Overview"
            >
              <LayoutGrid size={17} />
            </button>
            <button
              type="button"
              onClick={() => setTab('trips')}
              className={`driver-rail-btn ${tab === 'trips' ? 'active' : ''}`}
              title="Trips"
            >
              <ClipboardList size={17} />
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`driver-rail-btn ${tab === 'ledger' ? 'active' : ''}`}
              title="Revenue & Expenses"
            >
              <Wallet size={17} />
            </button>
            <button
              type="button"
              onClick={onExitToSite}
              className="driver-rail-btn"
              title="Back to Customer Website"
            >
              <ArrowLeft size={17} />
            </button>
          </aside>

          {/* MAIN WORKSPACE */}
          <div>
            {tab === 'overview' && (
              <>
                {/* TOP 3-COLUMN ROW */}
                <div className="driver-top-grid">
                  {/* COL 1: CAR NAME ON TOP + CAR IMAGE + SIDE MONTHLY PASSENGERS */}
                  <div className="dash-card">
                    <div className="dash-car-header">
                      <span className="dash-car-name">Maruti Suzuki Swift Dzire</span>
                      <span className="dash-car-badge">Active</span>
                    </div>

                    <div className="dash-car-split">
                      <img src="/car-exterior.jpg" alt="Swift Dzire" className="dash-car-img" />

                      <div className="dash-car-side-stats">
                        <div className="dash-side-box">
                          <div className="dash-side-lbl">Monthly Passengers</div>
                          <div className="dash-side-val">{monthlyPassengers}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>Carried in {selectedMonth}</div>
                        </div>

                        <div className="dash-side-box">
                          <div className="dash-side-lbl">Monthly Rides</div>
                          <div className="dash-side-val">{monthBookings.length}</div>
                          <div style={{ fontSize: '11px', color: '#047857', fontWeight: 600 }}>Confirmed / Done</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* COL 2: 2x2 KPI TILES */}
                  <div className="kpi-grid-2x2">
                    <div className="kpi-tile kpi-revenue-hero">
                      <div className="kpi-tile-top">
                        <span>Monthly Revenue</span>
                        <TrendingUp size={16} />
                      </div>
                      <div className="kpi-tile-val">{formatINR(monthlyRevenue)}</div>
                      <span className="kpi-tile-sub" style={{ color: '#d1fae5' }}>
                        Green • Income ({selectedMonth})
                      </span>
                    </div>

                    <div className="kpi-tile">
                      <div className="kpi-tile-top">
                        <span>Monthly Expenses</span>
                        <TrendingDown size={16} color="#ef4444" />
                      </div>
                      <div className="kpi-tile-val" style={{ color: '#dc2626' }}>{formatINR(monthlyExpense)}</div>
                      <span className="kpi-tile-sub" style={{ color: '#ef4444' }}>
                        Red • Fuel, Toll &amp; Service
                      </span>
                    </div>

                    <div className="kpi-tile">
                      <div className="kpi-tile-top">
                        <span>Net Balance</span>
                        <Wallet size={15} color="#0f172a" />
                      </div>
                      <div className="kpi-tile-val" style={{ color: netProfit >= 0 ? '#047857' : '#dc2626' }}>
                        {formatINR(netProfit)}
                      </div>
                      <span className="kpi-tile-sub" style={{ color: '#64748b' }}>
                        Revenue minus Expenses
                      </span>
                    </div>

                    <div className="kpi-tile">
                      <div className="kpi-tile-top">
                        <span>Total Passengers</span>
                        <Users size={15} color="#0f172a" />
                      </div>
                      <div className="kpi-tile-val">{monthlyPassengers} Guests</div>
                      <span className="kpi-tile-sub" style={{ color: '#64748b' }}>
                        Across {monthBookings.length} trips
                      </span>
                    </div>
                  </div>

                  {/* COL 3: STOCK-MARKET STYLE GREEN/RED CHART */}
                  <StockMarketChart
                    data={chartData}
                    mode={chartMode}
                    onModeChange={setChartMode}
                    weeklyRevenue={weeklyTotals.rev}
                    weeklyExpense={weeklyTotals.exp}
                  />
                </div>
              </>
            )}

            {/* BOTTOM 2-COLUMN ROW (OR FOCUSED VIEW FOR TRIPS / LEDGER) */}
            <div className="driver-bottom-grid" style={tab !== 'overview' ? { gridTemplateColumns: '1fr' } : undefined}>
              {/* LEFT: EXPENSE RATIO + QUICK REVENUE/EXPENSE ENTRY */}
              {(tab === 'overview' || tab === 'ledger') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div className="dash-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '14.5px' }}>Monthly Expense Ratio</strong>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#dc2626' }}>{expenseRatio}% of Revenue</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill-red" style={{ width: `${expenseRatio}%` }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b' }}>
                      <span>Spent: {formatINR(monthlyExpense)}</span>
                      <span>Earned: {formatINR(monthlyRevenue)}</span>
                    </div>
                  </div>

                  <div className="dash-card">
                    <h3 style={{ fontSize: '15.5px', fontWeight: 700, marginBottom: '12px' }}>
                      Record Trip Revenue / Expense
                    </h3>

                    <form onSubmit={handleAddEntry}>
                      <div className="form-row" style={{ marginBottom: '10px' }}>
                        <div>
                          <label>Entry Type</label>
                          <select
                            value={entryForm.type}
                            onChange={(e) => setEntryForm({
                              ...entryForm,
                              type: e.target.value,
                              category: e.target.value === 'revenue' ? 'Trip Fare' : 'Fuel / Toll'
                            })}
                          >
                            <option value="revenue">Revenue (Green +)</option>
                            <option value="expense">Expense (Red -)</option>
                          </select>
                        </div>

                        <div>
                          <label>Amount (₹)</label>
                          <input
                            type="number"
                            min="1"
                            required
                            placeholder="e.g., 3250"
                            value={entryForm.amount}
                            onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="form-group" style={{ marginBottom: '10px' }}>
                        <label>Description</label>
                        <input
                          type="text"
                          required
                          placeholder={entryForm.type === 'revenue' ? 'e.g., Erode → Coimbatore Trip' : 'e.g., Diesel / Fastag Toll'}
                          value={entryForm.title}
                          onChange={(e) => setEntryForm({ ...entryForm, title: e.target.value })}
                        />
                      </div>

                      <div className="form-group" style={{ marginBottom: '12px' }}>
                        <label>Date</label>
                        <input
                          type="date"
                          required
                          value={entryForm.date}
                          onChange={(e) => setEntryForm({ ...entryForm, date: e.target.value })}
                        />
                      </div>

                      <button type="submit" disabled={savingEntry} className="btn-submit">
                        <Plus size={15} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} />
                        {savingEntry ? 'Saving...' : 'Add to Tracker'}
                      </button>
                    </form>

                    {entries.length > 0 && (
                      <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e5e7eb' }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', marginBottom: '8px' }}>
                          Recent Ledger Entries
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
                          {entries.slice(0, tab === 'ledger' ? 30 : 5).map((entry) => (
                            <div
                              key={entry._id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '8px 10px',
                                background: '#f8f9fb',
                                borderRadius: '8px',
                                fontSize: '12.5px'
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{entry.title}</div>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{entry.date}</div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <strong style={{ color: entry.type === 'revenue' ? '#059669' : '#dc2626' }}>
                                  {entry.type === 'revenue' ? '+' : '-'}{formatINR(entry.amount)}
                                </strong>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(entry._id)}
                                  style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                                  title="Delete entry"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* RIGHT: TRIPS — PASSENGERS TO PICK UP */}
              {(tab === 'overview' || tab === 'trips') && (
                <div className="dash-card">
                  <div className="trips-toolbar">
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                        Trips — Passengers to Pick Up
                      </h3>
                      <p style={{ fontSize: '12px', color: '#64748b' }}>
                        Search passengers, call directly, and open pickup navigation
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <div className="trips-search-box">
                        <Search size={14} />
                        <input
                          type="text"
                          placeholder="Search name, phone, route..."
                          value={tripSearch}
                          onChange={(e) => setTripSearch(e.target.value)}
                        />
                      </div>

                      <select
                        value={tripFilter}
                        onChange={(e) => setTripFilter(e.target.value)}
                        style={{ width: 'auto', height: '36px', padding: '0 10px', fontSize: '12.5px' }}
                      >
                        <option value="All">All Status</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Completed">Trip Finished</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  {finishingBooking && (
                    <form
                      onSubmit={handleFinishInsidePortal}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                        padding: '12px',
                        marginBottom: '12px',
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        borderRadius: '10px'
                      }}
                    >
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e3a8a' }}>
                        Finish Trip for {finishingBooking.customerName}:
                      </span>
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder="Fare Collected (₹)"
                        value={finishFare}
                        onChange={(e) => setFinishFare(e.target.value)}
                        style={{ width: '160px', padding: '6px 10px', fontSize: '13px' }}
                        autoFocus
                      />
                      <button type="submit" className="btn-finish" style={{ padding: '6px 12px', fontSize: '12.5px' }}>
                        Confirm Trip Finished
                      </button>
                      <button
                        type="button"
                        onClick={() => setFinishingBooking(null)}
                        className="btn-outline"
                        style={{ padding: '6px 10px', fontSize: '12.5px' }}
                      >
                        Close
                      </button>
                    </form>
                  )}

                  {/* DESKTOP TABLE */}
                  <div className="trips-table-wrap">
                    <table className="trips-table">
                      <thead>
                        <tr>
                          <th>Passenger</th>
                          <th>Pickup → Drop</th>
                          <th>Guests</th>
                          <th>Date &amp; Time</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTrips.length === 0 ? (
                          <tr>
                            <td colSpan="6" style={{ textAlign: 'center', color: '#64748b', padding: '24px' }}>
                              No matching trips found.
                            </td>
                          </tr>
                        ) : (
                          filteredTrips.map((b) => (
                            <tr key={b._id}>
                              <td>
                                <div style={{ fontWeight: 700 }}>{b.customerName}</div>
                                <a
                                  href={`tel:${b.phone}`}
                                  style={{
                                    fontSize: '12px',
                                    color: '#047857',
                                    fontWeight: 600,
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    marginTop: '2px'
                                  }}
                                >
                                  <Phone size={12} /> {b.phone}
                                </a>
                              </td>
                              <td>
                                <div style={{ fontWeight: 600 }}>{b.pickupLocation} → {b.dropLocation}</div>
                                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '2px', flexWrap: 'wrap' }}>
                                  <a
                                    href={getPickupUrl(b.pickupLocation)}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                      fontSize: '11.5px',
                                      color: '#1d4ed8',
                                      textDecoration: 'none',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                  >
                                    <Navigation size={11} /> Pickup Map
                                  </a>
                                  {b.estimatedFare > 0 && (
                                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#047857' }}>
                                      Est: {formatINR(b.estimatedFare)} ({b.estimatedKm || 0} km)
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>{b.passengers || 1}</td>
                              <td>
                                <div>{b.travelDate}</div>
                                <div style={{ fontSize: '11.5px', color: '#64748b' }}>{formatTime12h(b.pickupTime)}</div>
                              </td>
                              <td>
                                <span className={`badge-status badge-${b.status === 'Pending' ? 'Confirmed' : b.status}`} style={{ marginLeft: 0 }}>
                                  {b.status === 'Completed'
                                    ? `Trip Finished${b.fare > 0 ? ` (${formatINR(b.fare)})` : ''}`
                                    : b.status === 'Pending'
                                      ? 'Confirmed'
                                      : b.status}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  {(b.status === 'Confirmed' || b.status === 'Pending') && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFinishingBooking(b);
                                          setFinishFare(b.estimatedFare > 0 ? String(b.estimatedFare) : '');
                                        }}
                                        className="btn-outline"
                                        style={{ padding: '4px 9px', fontSize: '11.5px', color: '#1d4ed8' }}
                                      >
                                        <CheckCircle2 size={12} color="#2563eb" /> Trip Finished
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleBookingAction(b, 'Cancelled')}
                                        className="btn-outline"
                                        style={{ padding: '4px 9px', fontSize: '11.5px', color: '#be123c' }}
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* MOBILE ANDROID APP TRIP CARDS */}
                  <div className="mobile-trip-list">
                    {filteredTrips.length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#64748b', padding: '20px', fontSize: '13px' }}>
                        No matching trips found.
                      </div>
                    ) : (
                      filteredTrips.map((b) => (
                        <div key={`m-${b._id}`} className="mobile-trip-item">
                          <div className="mobile-trip-top">
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '15px', color: '#0f172a' }}>{b.customerName}</div>
                              <div style={{ fontSize: '12px', color: '#64748b' }}>
                                {b.travelDate} • {formatTime12h(b.pickupTime)} • {b.passengers || 1} Guests
                              </div>
                            </div>
                            <span className={`badge-status badge-${b.status === 'Pending' ? 'Confirmed' : b.status}`} style={{ marginLeft: 0 }}>
                              {b.status === 'Completed'
                                ? `Trip Finished${b.fare > 0 ? ` (${formatINR(b.fare)})` : ''}`
                                : b.status === 'Pending'
                                  ? 'Confirmed'
                                  : b.status}
                            </span>
                          </div>

                          <div className="mobile-trip-route">
                            {b.pickupLocation} → {b.dropLocation}
                            {b.estimatedFare > 0 && (
                              <div style={{ fontSize: '12px', color: '#047857', marginTop: '3px' }}>
                                Estimated Amount: {formatINR(b.estimatedFare)} ({b.estimatedKm || 0} km)
                              </div>
                            )}
                          </div>

                          <div className="mobile-trip-actions">
                            <a href={`tel:${b.phone}`} className="btn-call" style={{ padding: '6px 12px', fontSize: '12px', minHeight: '36px' }}>
                              <Phone size={13} /> {b.phone}
                            </a>
                            <a
                              href={getPickupUrl(b.pickupLocation)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-outline"
                              style={{ padding: '6px 10px', fontSize: '12px', minHeight: '36px' }}
                            >
                              <Navigation size={13} /> Pickup Map
                            </a>
                            {(b.status === 'Confirmed' || b.status === 'Pending') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFinishingBooking(b);
                                    setFinishFare(b.estimatedFare > 0 ? String(b.estimatedFare) : '');
                                  }}
                                  className="btn-finish"
                                  style={{ padding: '6px 11px', fontSize: '12px', minHeight: '36px' }}
                                >
                                  <CheckCircle2 size={13} /> Trip Finished
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBookingAction(b, 'Cancelled')}
                                  className="btn-outline"
                                  style={{ padding: '6px 10px', fontSize: '12px', color: '#be123c', minHeight: '36px' }}
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
