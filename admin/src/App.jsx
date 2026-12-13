import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Lock, LogOut, Search, Phone, Navigation, Users,
  TrendingUp, TrendingDown, LayoutGrid, ClipboardList, Wallet,
  Plus, Trash2, CheckCircle2, ShieldCheck, Bell, Download, RefreshCw, MessageSquare
} from 'lucide-react';
import { formatTime12h, getApiBase } from './timeUtils';
import './App.css';

const API_BASE = getApiBase();
const LOGIN_API = `${API_BASE}/admin/login`;
const BOOKINGS_API = `${API_BASE}/bookings`;
const ENTRIES_API = `${API_BASE}/driver-entries`;

const DRIVER_NAME = 'Naveen';
const DRIVER_PHONE = '9626105881';
const DRIVER_EMAIL = 'naveen.travels@gmail.com';
const TOKEN_KEY = 'naveen_admin_token';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getWeekDays(anchorDateStr) {
  const base = anchorDateStr ? new Date(`${anchorDateStr}T00:00:00`) : new Date();
  const dayOfWeek = base.getDay();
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
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatINR(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN')}`;
}

function StockMarketChart({ data, mode, onModeChange, weeklyRevenue, weeklyExpense }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const maxVal = Math.max(1000, ...data.map((d) => Math.max(d.revenue, d.expense)));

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
  const revPoints = data.map((d, i) => `${padL + i * stepX + stepX / 2},${yPos(d.revenue)}`).join(' ');
  const expPoints = data.map((d, i) => `${padL + i * stepX + stepX / 2},${yPos(d.expense)}`).join(' ');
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
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: 'pointer' }}
              >
                <rect x={cx - barW - 1.5} y={padT + plotH - revH} width={barW} height={revH} rx="3" fill={d.revenue > 0 ? '#10b981' : '#d1fae5'} />
                <rect x={cx + 1.5} y={padT + plotH - expH} width={barW} height={expH} rx="3" fill={d.expense > 0 ? '#ef4444' : '#fee2e2'} />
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

function makeBookingSig(b) {
  return `${b.customerName}|${b.phone}|${b.pickupLocation}|${b.dropLocation}|${b.travelDate}|${b.pickupTime}|${b.estimatedKm}|${b.estimatedFare}|${b.status}`;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '');
  const [pinInput, setPinInput] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState('overview');
  const [chartMode, setChartMode] = useState('weekly');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr);
  const [selectedWeekDate, setSelectedWeekDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [finishingBooking, setFinishingBooking] = useState(null);
  const [finishFare, setFinishFare] = useState('');

  const [bookings, setBookings] = useState([]);
  const [entries, setEntries] = useState([]);
  const [tripSearch, setTripSearch] = useState('');
  const [tripFilter, setTripFilter] = useState('Confirmed');
  const [toast, setToast] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);

  const [entryForm, setEntryForm] = useState({
    type: 'revenue',
    title: '',
    category: 'Trip Fare',
    amount: '',
    date: new Date().toISOString().split('T')[0]
  });
  const [savingEntry, setSavingEntry] = useState(false);
  const seenIdsRef = useRef(new Set());
  const bookingSnapshotsRef = useRef(new Map());

  const showNotification = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
      showNotification('Naveen Travels Admin App installed!', 'success');
    }
  };

  const authHeaders = useCallback(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const handleAuthFailure = useCallback((err) => {
    if (err?.response?.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      setToken('');
      showNotification('Session expired. Please login again.', 'danger');
    }
  }, [showNotification]);

  const fetchAllData = useCallback(async (markSeen = false) => {
    if (!token) return;
    try {
      const [bRes, eRes] = await Promise.all([
        axios.get(BOOKINGS_API, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }),
        axios.get(ENTRIES_API, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 })
      ]);
      if (markSeen) {
        seenIdsRef.current = new Set(bRes.data.map((b) => b._id));
        bookingSnapshotsRef.current = new Map(bRes.data.map((b) => [b._id, makeBookingSig(b)]));
      }
      setBookings(bRes.data);
      setEntries(eRes.data);
    } catch (err) {
      handleAuthFailure(err);
    }
  }, [token, handleAuthFailure]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([
      axios.get(BOOKINGS_API, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }),
      axios.get(ENTRIES_API, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 })
    ])
      .then(([bRes, eRes]) => {
        if (!active) return;
        seenIdsRef.current = new Set(bRes.data.map((b) => b._id));
        bookingSnapshotsRef.current = new Map(bRes.data.map((b) => [b._id, makeBookingSig(b)]));
        setBookings(bRes.data);
        setEntries(eRes.data);
      })
      .catch((err) => {
        if (active) handleAuthFailure(err);
      });
    return () => {
      active = false;
    };
  }, [token, handleAuthFailure]);

  useEffect(() => {
    if (!token) return;
    bookings.forEach((b) => {
      const sig = makeBookingSig(b);
      if (!seenIdsRef.current.has(b._id)) {
        seenIdsRef.current.add(b._id);
        bookingSnapshotsRef.current.set(b._id, sig);
        showNotification(`New Booking: ${b.customerName} (${b.pickupLocation} → ${b.dropLocation})`, 'success');
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Naveen Travels — New Booking', {
            body: `${b.customerName} (${b.phone}) • ${b.pickupLocation} → ${b.dropLocation}`,
            icon: '/icon-192.png'
          });
        }
      } else if (
        bookingSnapshotsRef.current.has(b._id) &&
        bookingSnapshotsRef.current.get(b._id) !== sig
      ) {
        bookingSnapshotsRef.current.set(b._id, sig);
        showNotification(`Updated Booking: ${b.customerName} (${b.pickupLocation} → ${b.dropLocation})`, 'success');
      }
    });
  }, [bookings, token, showNotification]);

  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => fetchAllData(false), 6000);
    return () => clearInterval(timer);
  }, [token, fetchAllData]);

  const handlePinLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await axios.post(LOGIN_API, { pin: pinInput.trim() }, { timeout: 30000 });
      sessionStorage.setItem(TOKEN_KEY, res.data.token);
      setToken(res.data.token);
      setPinInput('');
      setLoginError('');
      showNotification(`Welcome back, ${DRIVER_NAME}!`, 'success');
    } catch (err) {
      let msg;
      if (!err.response) {
        msg = `Cannot reach backend server (${API_BASE}). Please start/redeploy backend.`;
      } else if (err.response.status === 401) {
        msg = err.response.data?.message || 'Invalid Admin PIN.';
      } else if (err.response.status === 404) {
        msg = `Backend needs update/restart (${LOGIN_API} returned 404).`;
      } else {
        msg = err.response.data?.message || `Server error (${err.response.status}).`;
      }
      setLoginError(msg);
      showNotification(msg, 'danger');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken('');
    setBookings([]);
    setEntries([]);
  };

  const requestAlertsPermission = async () => {
    if (!('Notification' in window)) {
      showNotification('Browser notifications not supported on this device.', 'info');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      showNotification(`Live booking alerts enabled for ${DRIVER_PHONE}!`, 'success');
    }
  };

  const handleTestDriverSms = async () => {
    try {
      const res = await axios.post(`${API_BASE}/admin/test-sms`, {}, { headers: authHeaders(), timeout: 12000 });
      showNotification(res.data?.message || `Test SMS sent to ${DRIVER_PHONE}!`, 'success');
    } catch (err) {
      handleAuthFailure(err);
      showNotification(
        err.response?.data?.message || 'Unable to send test SMS. Check Render SMS API key.',
        'danger'
      );
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!entryForm.title.trim() || !entryForm.amount) return;
    setSavingEntry(true);
    try {
      await axios.post(
        ENTRIES_API,
        { ...entryForm, amount: Number(entryForm.amount) },
        { headers: authHeaders(), timeout: 8000 }
      );
      setEntryForm({
        type: entryForm.type,
        title: '',
        category: entryForm.type === 'revenue' ? 'Trip Fare' : 'Fuel / Toll',
        amount: '',
        date: new Date().toISOString().split('T')[0]
      });
      await fetchAllData(false);
      showNotification('Entry saved to Ledger.', 'success');
    } catch (err) {
      handleAuthFailure(err);
      showNotification('Failed to save entry.', 'danger');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (id) => {
    try {
      await axios.delete(`${ENTRIES_API}/${id}`, { headers: authHeaders(), timeout: 8000 });
      await fetchAllData(false);
      showNotification('Entry removed.', 'info');
    } catch (err) {
      handleAuthFailure(err);
      showNotification('Delete failed.', 'danger');
    }
  };

  const handleBookingAction = async (booking, status) => {
    try {
      await axios.patch(
        `${BOOKINGS_API}/${booking._id}/status`,
        { status },
        { headers: authHeaders(), timeout: 8000 }
      );
      await fetchAllData(false);
      showNotification(`Trip status updated to ${status}.`, 'info');
    } catch (err) {
      handleAuthFailure(err);
      showNotification('Could not update trip status.', 'danger');
    }
  };

  const handleFinishTrip = async (e) => {
    e.preventDefault();
    if (!finishingBooking) return;
    const fareVal = Math.max(0, Number(finishFare || 0));
    try {
      await axios.post(
        `${BOOKINGS_API}/${finishingBooking._id}/finish`,
        { fare: fareVal, date: new Date().toISOString().split('T')[0] },
        { headers: authHeaders(), timeout: 12000 }
      );
      const name = finishingBooking.customerName;
      setFinishingBooking(null);
      setFinishFare('');
      await fetchAllData(false);
      showNotification(`Trip Finished for ${name}! Revenue added to Weekly & Monthly tracker.`, 'success');
    } catch (err) {
      handleAuthFailure(err);
      showNotification(err.response?.data?.message || 'Could not complete trip.', 'danger');
    }
  };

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
      const days = weekDays.map((w) => ({ label: w.label, dateStr: w.dateStr, revenue: 0, expense: 0 }));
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

  const bookingCounts = useMemo(() => {
    let active = 0;
    let finished = 0;
    let finishedFare = 0;
    let cancelled = 0;
    bookings.forEach((b) => {
      if (b.status === 'Completed') {
        finished += 1;
        finishedFare += Number(b.fare || b.estimatedFare || 0);
      } else if (b.status === 'Cancelled') {
        cancelled += 1;
      } else {
        active += 1;
      }
    });
    return { active, finished, finishedFare, cancelled, all: bookings.length };
  }, [bookings]);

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

  if (!token) {
    return (
      <div>
        {toast && (
          <div className={`toast-banner toast-${toast.type}`} role="status">
            <Bell size={17} />
            <span>{toast.message}</span>
          </div>
        )}
        <div className="driver-login-wrap">
          <form onSubmit={handlePinLogin} className="driver-login-card">
            <img src="/logo.jpg" alt="Naveen Travels" className="driver-login-avatar" />
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              <ShieldCheck size={14} color="#047857" /> Private Admin Portal
            </div>
            <h2 style={{ fontSize: '21px', fontWeight: 700 }}>Naveen Travels — Admin</h2>
            <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
              {DRIVER_PHONE} • Enter your Admin PIN to continue
            </p>

            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              required
              placeholder="••••"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                if (loginError) setLoginError('');
              }}
              className="driver-pin-input"
              autoFocus
            />

            {loginError && (
              <p style={{ color: '#dc2626', fontSize: '12.5px', fontWeight: 600, marginBottom: '12px' }}>
                {loginError}
              </p>
            )}

            <button type="submit" disabled={loggingIn} className="btn-submit">
              <Lock size={15} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }} />
              {loggingIn ? 'Verifying...' : 'Login to Admin Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="driver-shell-bg">
      {toast && (
        <div className={`toast-banner toast-${toast.type}`} role="status">
          <Bell size={17} />
          <span>{toast.message}</span>
        </div>
      )}

      <div className="driver-shell">
        <div className="driver-topbar">
          <div className="driver-top-brand">
            <img src="/logo.jpg" alt="Naveen Travels" className="driver-top-brand-logo" />
            <span>Naveen Travels Admin</span>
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
              onClick={() => {
                setTab('trips');
                setTripFilter('Confirmed');
              }}
              className={`driver-pill-btn ${tab === 'trips' ? 'active' : ''}`}
            >
              Booking List ({bookingCounts.active})
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`driver-pill-btn ${tab === 'ledger' ? 'active' : ''}`}
            >
              Revenue &amp; Expenses
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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

            {installPrompt && (
              <button type="button" onClick={handleInstallApp} className="btn-outline">
                <Download size={14} /> Install Admin
              </button>
            )}

            <button type="button" onClick={() => fetchAllData(false)} className="btn-outline" title="Refresh bookings">
              <RefreshCw size={14} /> Refresh
            </button>

            <button type="button" onClick={handleTestDriverSms} className="btn-outline" title="Test direct SMS to driver phone">
              <MessageSquare size={14} /> Test SMS
            </button>

            <button type="button" onClick={requestAlertsPermission} className="btn-outline">
              <Bell size={14} /> Alerts
            </button>

            <button type="button" onClick={handleLogout} className="btn-outline">
              <LogOut size={14} /> Lock
            </button>
          </div>
        </div>

        <div className="driver-greeting-row">
          <div>
            <h1>{getTimeGreeting()}, {DRIVER_NAME}</h1>
            <p>Private Admin Portal • Manage bookings, customer calls, weekly revenue &amp; expenses.</p>
          </div>

          <div className="driver-date-filters">
            <div className="driver-filter-item">
              <label>Week</label>
              <input
                type="date"
                value={selectedWeekDate}
                onChange={(e) => setSelectedWeekDate(e.target.value)}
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
              title="Booking List"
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
          </aside>

          <div>
            {tab === 'overview' && (
              <div className="driver-top-grid">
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

                <StockMarketChart
                  data={chartData}
                  mode={chartMode}
                  onModeChange={setChartMode}
                  weeklyRevenue={weeklyTotals.rev}
                  weeklyExpense={weeklyTotals.exp}
                />
              </div>
            )}

            <div className="driver-bottom-grid" style={tab !== 'overview' ? { gridTemplateColumns: '1fr' } : undefined}>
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

                      <div style={{ marginBottom: '10px' }}>
                        <label>Description</label>
                        <input
                          type="text"
                          required
                          placeholder={entryForm.type === 'revenue' ? 'e.g., Erode → Coimbatore Trip' : 'e.g., Diesel / Fastag Toll'}
                          value={entryForm.title}
                          onChange={(e) => setEntryForm({ ...entryForm, title: e.target.value })}
                        />
                      </div>

                      <div style={{ marginBottom: '12px' }}>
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
                                <div style={{ fontWeight: 600 }}>{entry.title}</div>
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

              {(tab === 'overview' || tab === 'trips') && (
                <div className="dash-card">
                  <div className="trips-toolbar">
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
                        {tripFilter === 'Confirmed'
                          ? 'Booking List (Active)'
                          : tripFilter === 'Completed'
                            ? 'Booking Finished'
                            : tripFilter === 'Cancelled'
                              ? 'Cancelled Bookings'
                              : 'All Bookings'}
                      </h3>
                      <p style={{ fontSize: '12px', color: '#64748b' }}>
                        {tripFilter === 'Completed'
                          ? `${bookingCounts.finished} finished trips • Total collected: ${formatINR(bookingCounts.finishedFare)}`
                          : tripFilter === 'Cancelled'
                            ? `${bookingCounts.cancelled} cancelled bookings • Auto-deletes after 30 days`
                            : 'Auto-deletes after 1 month (30 days) • Call, Pickup Map, Amount & Trip Finished'}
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
                    </div>
                  </div>

                  <div className="booking-view-tabs" role="tablist" aria-label="Booking Category">
                    <button
                      type="button"
                      onClick={() => setTripFilter('Confirmed')}
                      className={`booking-view-tab ${tripFilter === 'Confirmed' ? 'active-confirmed' : ''}`}
                    >
                      Booking List ({bookingCounts.active})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTripFilter('Completed')}
                      className={`booking-view-tab ${tripFilter === 'Completed' ? 'active-finished' : ''}`}
                    >
                      Booking Finished ({bookingCounts.finished})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTripFilter('Cancelled')}
                      className={`booking-view-tab ${tripFilter === 'Cancelled' ? 'active-cancelled' : ''}`}
                    >
                      Cancel ({bookingCounts.cancelled})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTripFilter('All')}
                      className={`booking-view-tab ${tripFilter === 'All' ? 'active-all' : ''}`}
                    >
                      All ({bookingCounts.all})
                    </button>
                  </div>

                  {finishingBooking && (
                    <form
                      onSubmit={handleFinishTrip}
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
                      <button type="submit" className="btn-finish">
                        Confirm Trip Finished
                      </button>
                      <button type="button" onClick={() => setFinishingBooking(null)} className="btn-outline">
                        Close
                      </button>
                    </form>
                  )}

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
                              No matching bookings found.
                            </td>
                          </tr>
                        ) : (
                          filteredTrips.map((b) => (
                            <tr key={b._id}>
                              <td>
                                <div style={{ fontWeight: 700 }}>{b.customerName}</div>
                                <a
                                  href={`tel:${b.phone}`}
                                  style={{ fontSize: '12px', color: '#047857', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}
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
                                    style={{ fontSize: '11.5px', color: '#1d4ed8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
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
                                <span className={`badge-status badge-${b.status === 'Pending' ? 'Confirmed' : b.status}`}>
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

                  <div className="mobile-trip-list">
                    {filteredTrips.length === 0 ? (
                      <div style={{ textAlign: 'center', color: '#64748b', padding: '20px', fontSize: '13px' }}>
                        No matching bookings found.
                      </div>
                    ) : (
                      filteredTrips.map((b) => (
                        <div key={`m-${b._id}`} className="mobile-trip-item">
                          <div className="mobile-trip-top">
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '15px' }}>{b.customerName}</div>
                              <div style={{ fontSize: '12px', color: '#64748b' }}>
                                {b.travelDate} • {formatTime12h(b.pickupTime)} • {b.passengers || 1} Guests
                              </div>
                            </div>
                            <span className={`badge-status badge-${b.status === 'Pending' ? 'Confirmed' : b.status}`}>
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
                            <a href={`tel:${b.phone}`} className="btn-call">
                              <Phone size={13} /> {b.phone}
                            </a>
                            <a
                              href={getPickupUrl(b.pickupLocation)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-outline"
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
                                >
                                  <CheckCircle2 size={13} /> Trip Finished
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBookingAction(b, 'Cancelled')}
                                  className="btn-outline"
                                  style={{ color: '#be123c' }}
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
