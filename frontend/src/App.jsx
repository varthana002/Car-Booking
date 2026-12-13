import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Phone, ShieldCheck, Calendar,
  CheckCircle2, XCircle, Users, Briefcase,
  Snowflake, Music, BatteryCharging, Star,
  Sparkles, ChevronLeft, ChevronRight, Maximize2, X, Wind,
  Bell, BadgeCheck, LocateFixed, Download, Home, Sun, Moon,
  MapPin, Pencil, ExternalLink
} from 'lucide-react';
import { formatTime12h, getApiBase } from './timeUtils';
import './App.css';

const API_BASE = getApiBase();
const API_URL = `${API_BASE}/bookings`;
const DISTANCE_API = `${API_BASE}/distance`;
const MY_BOOKING_STORAGE_KEY = 'naveen_my_booking_auth';
const OWNER_PHONE_DISPLAY = '9626105881';
const OWNER_WHATSAPP = '919626105881'; // உங்கள் சகோதரரின் WhatsApp நம்பர்

// Driver portrait saved locally in frontend/public/driver.jpg
const DRIVER_PHOTO = '/driver.jpg';

const CAR_VIEWS = {
  exterior: {
    label: 'Exterior View',
    tag: 'Freshly Washed & Scratch-Free',
    title: 'Maruti Suzuki Swift Dzire (White)',
    desc: 'Well-maintained, scratch-free body, smooth suspension for highway & city rides.',
    img: '/car-exterior.jpg'
  },
  front: {
    label: 'Front & Dashboard',
    tag: 'Sanitized Cockpit & Chilled AC',
    title: 'Clean Cockpit, Touchscreen Audio & Fast Charging',
    desc: 'Sanitized dashboard, chilled front AC vents, mobile holder & dual USB charging ports.',
    img: '/car-front.jpg'
  },
  back: {
    label: 'Back Passenger Seats',
    tag: 'Spotless Seats & Rear AC',
    title: 'Spacious Rear Cabin with Rear AC Vents',
    desc: 'Comfortable legroom for 3 adults in the back + 1 front passenger, center armrest & rear AC.',
    img: '/car-back.jpg'
  },
  boot: {
    label: 'Luggage Boot Space',
    tag: 'Clean 378L Carpeted Boot',
    title: '378-Litre Large Sedan Boot Space',
    desc: 'Easily fits 3 medium suitcases + 2 handbags for airport drops and family tours.',
    img: '/car-boot.jpg'
  }
};

const CAR_VIEW_KEYS = Object.keys(CAR_VIEWS);
const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES_STEP = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

const initialForm = {
  customerName: '',
  phone: '',
  tripType: 'Outstation',
  pickupLocation: '',
  dropLocation: '',
  travelDate: '',
  pickupTime: '09:00 AM',
  passengers: 2,
  hasLuggage: 'No',
  luggageDetails: 'No Luggage',
  estimatedKm: 0,
  notes: ''
};

function normalizePlaceClient(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\btrichy\b/g, 'tiruchirappalli')
    .replace(/\bkovai\b|\bcbe\b/g, 'coimbatore')
    .replace(/\bmadras\b/g, 'chennai')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseTime12hParts(timeStr) {
  const formatted = formatTime12h(timeStr) || '09:00 AM';
  const match = formatted.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { hour: '09', minute: '00', period: 'AM' };
  const h = String(Number(match[1])).padStart(2, '0');
  return {
    hour: HOURS_12.includes(h) ? h : '09',
    minute: MINUTES_STEP.includes(match[2]) ? match[2] : '00',
    period: match[3].toUpperCase() === 'PM' ? 'PM' : 'AM'
  };
}

function formatDurationText(mins) {
  const total = Math.max(1, Math.round(Number(mins || 0)));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h <= 0) return `${m} min`;
  return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
}

export default function App() {
  const [activePage, setActivePage] = useState('home'); // 'home' | 'booking'
  const [activeCarTab, setActiveCarTab] = useState('exterior');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [estKm, setEstKm] = useState(150);
  const [estLuggage, setEstLuggage] = useState('No');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('naveen_screen_theme') || 'light');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('naveen_screen_theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#ffffff' : '#06080d');
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const navigatePage = useCallback((page) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      showNotification('Naveen Travels App installed on your device!', 'success');
    }
  };

  const [formData, setFormData] = useState(initialForm);
  const [pickupHour, setPickupHour] = useState('09');
  const [pickupMinute, setPickupMinute] = useState('00');
  const [pickupPeriod, setPickupPeriod] = useState('AM');
  const [isDateAvailable, setIsDateAvailable] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedBookingAuth, setSavedBookingAuth] = useState(() => {
    try {
      const raw = localStorage.getItem(MY_BOOKING_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [bookingSuccess, setBookingSuccess] = useState(null);
  const [isEditingBooking, setIsEditingBooking] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const [rawRouteInfo, setRawRouteInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const skipAutoKmRef = useRef(false);

  const routeInfo =
    formData.pickupLocation.trim().length >= 3 && formData.dropLocation.trim().length >= 3
      ? rawRouteInfo
      : null;

  const updatePickupTimeParts = (h, m, p) => {
    setPickupHour(h);
    setPickupMinute(m);
    setPickupPeriod(p);
    setFormData((prev) => ({ ...prev, pickupTime: `${h}:${m} ${p}` }));
  };

  const showNotification = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  useEffect(() => {
    if (!savedBookingAuth?.id || !savedBookingAuth?.editToken) return;
    let active = true;
    axios.get(`${API_URL}/mine/${savedBookingAuth.id}`, {
      headers: { 'x-edit-token': savedBookingAuth.editToken },
      timeout: 8000
    })
      .then((res) => {
        if (!active) return;
        const b = res.data;
        if (b && b.status !== 'Cancelled' && b.status !== 'Completed') {
          setBookingSuccess(b);
        } else {
          localStorage.removeItem(MY_BOOKING_STORAGE_KEY);
          setSavedBookingAuth(null);
          setBookingSuccess(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 403 || err?.response?.status === 404) {
          localStorage.removeItem(MY_BOOKING_STORAGE_KEY);
          setSavedBookingAuth(null);
        }
      });
    return () => {
      active = false;
    };
  }, [savedBookingAuth]);

  const fetchRouteDistance = async (pickupText, dropText, applyAutoKm = true) => {
    const p = String(pickupText || '').trim();
    const d = String(dropText || '').trim();
    if (p.length < 3 || d.length < 3) {
      setRawRouteInfo(null);
      return null;
    }

    if (normalizePlaceClient(p) === normalizePlaceClient(d)) {
      const sameRes = {
        found: true,
        sameLocation: true,
        distanceKm: 0,
        durationMin: 0,
        message: 'Pickup and Drop locations cannot be the same.'
      };
      setRawRouteInfo(sameRes);
      if (applyAutoKm) {
        setFormData((prev) => ({ ...prev, estimatedKm: 0 }));
      }
      return sameRes;
    }

    setRawRouteInfo({ loading: true });
    try {
      const res = await axios.get(DISTANCE_API, {
        params: { pickup: p, drop: d },
        timeout: 9000
      });
      setRawRouteInfo(res.data);
      if (applyAutoKm) {
        if (res.data.sameLocation) {
          setFormData((prev) => ({ ...prev, estimatedKm: 0 }));
        } else if (res.data.found && res.data.distanceKm > 0) {
          setFormData((prev) => ({ ...prev, estimatedKm: res.data.distanceKm }));
        }
      }
      return res.data;
    } catch {
      setRawRouteInfo(null);
      return null;
    }
  };

  useEffect(() => {
    const p = formData.pickupLocation.trim();
    const d = formData.dropLocation.trim();
    if (p.length < 3 || d.length < 3) return;

    let active = true;
    const shouldAutoKm = !skipAutoKmRef.current;
    const timer = setTimeout(async () => {
      skipAutoKmRef.current = false;
      if (normalizePlaceClient(p) === normalizePlaceClient(d)) {
        if (!active) return;
        setRawRouteInfo({
          found: true,
          sameLocation: true,
          distanceKm: 0,
          durationMin: 0,
          message: 'Pickup and Drop locations cannot be the same.'
        });
        if (shouldAutoKm) {
          setFormData((prev) => ({ ...prev, estimatedKm: 0 }));
        }
        return;
      }

      if (!active) return;
      setRawRouteInfo({ loading: true });
      try {
        const res = await axios.get(DISTANCE_API, {
          params: { pickup: p, drop: d },
          timeout: 9000
        });
        if (!active) return;
        setRawRouteInfo(res.data);
        if (shouldAutoKm) {
          if (res.data.sameLocation) {
            setFormData((prev) => ({ ...prev, estimatedKm: 0 }));
          } else if (res.data.found && res.data.distanceKm > 0) {
            setFormData((prev) => ({ ...prev, estimatedKm: res.data.distanceKm }));
          }
        }
      } catch {
        if (active) setRawRouteInfo(null);
      }
    }, 650);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [formData.pickupLocation, formData.dropLocation]);

  useEffect(() => {
    if (!formData.travelDate) return;
    let active = true;
    axios.get(`${API_URL}/check/${formData.travelDate}`, { timeout: 8000 })
      .then((res) => {
        if (active) {
          const sameAsMine = isEditingBooking && bookingSuccess?.travelDate === formData.travelDate;
          setIsDateAvailable(sameAsMine ? true : res.data.available);
        }
      })
      .catch(() => {
        if (active) setIsDateAvailable(null);
      });
    return () => {
      active = false;
    };
  }, [formData.travelDate, isEditingBooking, bookingSuccess?.travelDate]);

  const activeCarIndex = CAR_VIEW_KEYS.indexOf(activeCarTab);
  const stepCarView = useCallback((dir) => {
    const nextIdx = (activeCarIndex + dir + CAR_VIEW_KEYS.length) % CAR_VIEW_KEYS.length;
    setActiveCarTab(CAR_VIEW_KEYS[nextIdx]);
  }, [activeCarIndex]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') stepCarView(1);
      if (e.key === 'ArrowLeft') stepCarView(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, stepCarView]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      showNotification('GPS is not supported in this browser. Please type your pickup area.', 'danger');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        setFormData((prev) => ({ ...prev, pickupLocation: coords }));
        showNotification('Current GPS pickup location captured!', 'info');
      },
      () => {
        showNotification('Unable to access GPS. Please type your pickup landmark.', 'danger');
      },
      { timeout: 6000 }
    );
  };

  const perKmRate = formData.hasLuggage === 'Yes' ? 17 : 14;
  const bookingKm = Math.max(0, Number(formData.estimatedKm || 0));
  const calculatedFare =
    bookingKm <= 0
      ? 0
      : formData.tripType === 'One Day Car'
        ? (formData.hasLuggage === 'Yes' ? 4000 + bookingKm * 3 : 4000)
        : bookingKm * perKmRate;

  const homeEstimatorRate = estLuggage === 'Yes' ? 17 : 14;
  const homeEstimatorFare = Math.max(1, Number(estKm || 0)) * homeEstimatorRate;

  const startEditingBooking = (bookingToEdit) => {
    if (!bookingToEdit) return;
    skipAutoKmRef.current = true;
    const parts = parseTime12hParts(bookingToEdit.pickupTime);
    setPickupHour(parts.hour);
    setPickupMinute(parts.minute);
    setPickupPeriod(parts.period);
    setFormData({
      customerName: bookingToEdit.customerName || '',
      phone: bookingToEdit.phone || '',
      tripType: bookingToEdit.tripType || 'Outstation',
      pickupLocation: bookingToEdit.pickupLocation || '',
      dropLocation: bookingToEdit.dropLocation || '',
      travelDate: bookingToEdit.travelDate || '',
      pickupTime: `${parts.hour}:${parts.minute} ${parts.period}`,
      passengers: Number(bookingToEdit.passengers || 2),
      hasLuggage: bookingToEdit.hasLuggage || 'No',
      luggageDetails: bookingToEdit.luggageDetails || 'No Luggage',
      estimatedKm: Number(bookingToEdit.estimatedKm || 0),
      notes: bookingToEdit.notes || ''
    });
    setErrorMsg('');
    setIsDateAvailable(true);
    setIsEditingBooking(true);
    navigatePage('confirmed');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const pickupNorm = normalizePlaceClient(formData.pickupLocation);
    const dropNorm = normalizePlaceClient(formData.dropLocation);
    if (!pickupNorm || !dropNorm || pickupNorm === dropNorm || routeInfo?.sameLocation) {
      const msg = 'Pickup and Drop locations cannot be the same (e.g. Trichy Airport → Trichy Airport cannot be booked).';
      setErrorMsg(msg);
      showNotification(msg, 'danger');
      return;
    }

    if (bookingKm <= 0) {
      const msg = 'Please enter a valid distance (km) greater than 0.';
      setErrorMsg(msg);
      showNotification(msg, 'danger');
      return;
    }

    if (routeInfo?.found && !routeInfo.sameLocation && routeInfo.distanceKm <= 2 && bookingKm >= 25) {
      const msg = `Map route between these locations is only ~${routeInfo.distanceKm} km, so ${bookingKm} km cannot be booked.`;
      setErrorMsg(msg);
      showNotification(msg, 'danger');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        estimatedKm: bookingKm,
        estimatedFare: calculatedFare,
        status: 'Confirmed'
      };

      if (isEditingBooking) {
        if (!savedBookingAuth?.id || !savedBookingAuth?.editToken) {
          const msg = 'Edit session unavailable — please make sure backend is updated and book again.';
          setErrorMsg(msg);
          showNotification(msg, 'danger');
          setSubmitting(false);
          return;
        }
        const res = await axios.put(`${API_URL}/${savedBookingAuth.id}`, payload, {
          headers: { 'x-edit-token': savedBookingAuth.editToken },
          timeout: 10000
        });
        setBookingSuccess(res.data);
        setIsEditingBooking(false);
        setJustUpdated(true);
        setActivePage('confirmed');
        showNotification(`${res.data.customerName}, booking updated on Confirmed page & Admin Portal!`, 'success');
      } else {
        const res = await axios.post(API_URL, payload, { timeout: 10000 });
        const confirmedName = res.data.customerName || formData.customerName;
        if (res.data?._id && res.data?.editToken) {
          const authObj = { id: res.data._id, editToken: res.data.editToken };
          localStorage.setItem(MY_BOOKING_STORAGE_KEY, JSON.stringify(authObj));
          setSavedBookingAuth(authObj);
        }
        setBookingSuccess(res.data);
        setIsEditingBooking(false);
        setJustUpdated(false);
        setIsDateAvailable(false);
        setFormData(initialForm);
        setPickupHour('09');
        setPickupMinute('00');
        setPickupPeriod('AM');
        setActivePage('confirmed');
        showNotification(`${confirmedName}, your booking is confirmed! Notifying driver ${OWNER_PHONE_DISPLAY}...`, 'success');
        sendWhatsAppSummary(res.data);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Booking failed. Please try again.';
      setErrorMsg(msg);
      showNotification(msg, 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  // Google Maps Navigation Links for Driver Notification Only
  const getGoogleMapsPickupUrl = (pickup) => {
    const dest = encodeURIComponent(pickup || 'Erode');
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
  };

  const getGoogleMapsDirectionsUrl = (pickup, drop) => {
    const origin = encodeURIComponent(pickup || 'My Location');
    const destination = encodeURIComponent(drop || 'Erode');
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
  };

  const buildDriverNotificationText = (data) => {
    const pickupMap = getGoogleMapsPickupUrl(data.pickupLocation);
    const routeMap = getGoogleMapsDirectionsUrl(data.pickupLocation, data.dropLocation);
    return (
      `Hello Naveen Travels, New Swift Dzire Booking!\n` +
      `• Passenger: ${data.customerName}\n` +
      `• Phone: ${data.phone}\n` +
      `• Trip: ${data.tripType}\n` +
      `• Distance: ${data.estimatedKm || 0} km | Est. Fare: ₹${Number(data.estimatedFare || 0).toLocaleString('en-IN')}\n` +
      `• Date & Time: ${data.travelDate} at ${formatTime12h(data.pickupTime)}\n` +
      `• Guests: ${data.passengers} | Luggage: ${data.hasLuggage} (${data.luggageDetails})\n` +
      `• Pickup: ${data.pickupLocation}\n` +
      `• Drop: ${data.dropLocation}\n` +
      `• Pickup Google Map: ${pickupMap}\n` +
      `• Full Route Map: ${routeMap}`
    );
  };

  const sendWhatsAppSummary = (data) => {
    const msg = encodeURIComponent(buildDriverNotificationText(data));
    window.open(`https://wa.me/${OWNER_WHATSAPP}?text=${msg}`, '_blank');
  };

  const getSmsDriverUrl = (data) => {
    const msg = encodeURIComponent(buildDriverNotificationText(data));
    return `sms:+${OWNER_WHATSAPP}?body=${msg}`;
  };

  return (
    <div>
      {/* TOP NOTIFICATION POPUP */}
      {toast && (
        <div className={`toast-banner toast-${toast.type}`} role="status">
          <Bell size={17} />
          <span>{toast.message}</span>
        </div>
      )}

      {/* NAVBAR — Customer Only: Home & Booking */}
      <header className="navbar">
        <div className="nav-container">
          <div className="brand" onClick={() => navigatePage('home')}>
            <img src="/logo.jpg" alt="Naveen Travels" className="brand-logo-img" />
            <div>
              <span className="brand-title">Naveen Travels</span>
            </div>
          </div>

          <nav className="nav-links">
            <button
              type="button"
              onClick={() => navigatePage('home')}
              className={`nav-tab-btn ${activePage === 'home' ? 'active' : ''}`}
            >
              Home
            </button>

            <button
              type="button"
              onClick={() => {
                setIsEditingBooking(false);
                navigatePage('booking');
              }}
              className={`nav-tab-btn ${activePage === 'booking' ? 'active' : ''}`}
            >
              <Calendar size={15} /> Booking
            </button>

            <button
              type="button"
              onClick={() => {
                setIsEditingBooking(false);
                navigatePage('confirmed');
              }}
              className={`nav-tab-btn ${activePage === 'confirmed' ? 'active' : ''}`}
            >
              <CheckCircle2 size={15} color={activePage === 'confirmed' ? '#ffffff' : (bookingSuccess ? '#10b981' : 'currentColor')} /> Confirmed
            </button>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-outline theme-toggle-btn"
              title={theme === 'dark' ? 'Switch to Light Screen' : 'Switch to Dark Screen'}
              aria-label="Toggle Dark or Light theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            {installPrompt && (
              <button type="button" onClick={handleInstallApp} className="btn-outline">
                <Download size={14} /> Install App
              </button>
            )}
            <a href={`tel:+${OWNER_WHATSAPP}`} className="btn-primary">
              <Phone size={14} /> Call Driver
            </a>
          </div>
        </div>
      </header>

      {/* HOME PAGE */}
      {activePage === 'home' && (
        <main>
          {/* HERO: SAFE DRIVER FIRST + LICENCE STYLE CREDENTIAL CARD */}
          <section className="hero">
            <div className="hero-container">
              <div>
                <div className="eyebrow">
                  <ShieldCheck size={14} /> Verified Owner-Driver • Dedicated Swift Dzire
                </div>
                <h1>
                  Safe, Reliable &amp; Comfortable Travel with <span>Naveen Travels</span>
                </h1>
                <p className="hero-desc">
                  Book directly with our owner-driver Naveen. Disciplined, calm driving for families, elders, women, and children across city, highway, temple, and airport routes—with zero last-minute driver changes.
                </p>
                <div className="hero-btns">
                  <button
                    type="button"
                    onClick={() => navigatePage('booking')}
                    className="btn-book-hero"
                    style={{ border: 'none', cursor: 'pointer' }}
                  >
                    <Calendar size={16} /> Book Your Ride
                  </button>
                  <a
                    href={`https://wa.me/${OWNER_WHATSAPP}?text=Hi%20Naveen%20Travels,%20I%20want%20to%20enquire%20about%20Swift%20Dzire%20booking.`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-whatsapp-hero"
                  >
                    WhatsApp Direct
                  </a>
                </div>
                <div className="hero-stats">
                  <div>
                    <div className="stat-val">Owner-Driver</div>
                    <div className="stat-lbl">Direct Accountability</div>
                  </div>
                  <div>
                    <div className="stat-val">4.9 / 5 ★</div>
                    <div className="stat-lbl">Family-Safe Rated</div>
                  </div>
                  <div>
                    <div className="stat-val">Swift Dzire</div>
                    <div className="stat-lbl">4 Guests • 378L Boot</div>
                  </div>
                </div>
              </div>

              {/* Executive Driving Licence Style Credential Card */}
              <div className="licence-card">
                <div className="licence-header">
                  <span className="licence-header-title">
                    <BadgeCheck size={15} /> Driver Licence &amp; Credentials
                  </span>
                  <span className="licence-verified-pill">VERIFIED SAFE</span>
                </div>

                <div className="licence-body">
                  <div className="licence-profile-row">
                    <img src={DRIVER_PHOTO} alt="Owner Driver Naveen" className="licence-photo" />
                    <div>
                      <span className="licence-role-tag">Owner &amp; Driver</span>
                      <h3 style={{ fontSize: '21px', fontWeight: 700, color: 'var(--ink-900)' }}>Naveen</h3>
                      <p style={{ fontSize: '13px', color: 'var(--ink-500)', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px' }}>
                        <Star size={14} fill="#f59e0b" color="#f59e0b" /> Commercial Transport Licensed Driver
                      </p>
                      <a
                        href={`tel:+${OWNER_WHATSAPP}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          marginTop: '6px',
                          fontSize: '13px',
                          fontWeight: 700,
                          color: '#059669',
                          textDecoration: 'none'
                        }}
                      >
                        <Phone size={13} /> +91 {OWNER_PHONE_DISPLAY}
                      </a>
                    </div>
                  </div>

                  <div className="licence-meta-grid">
                    <div className="licence-field">
                      <div className="licence-field-lbl">Licence Class</div>
                      <div className="licence-field-val">LMV-TR (Transport)</div>
                    </div>
                    <div className="licence-field">
                      <div className="licence-field-lbl">Vehicle Assigned</div>
                      <div className="licence-field-val">Swift Dzire (White)</div>
                    </div>
                    <div className="licence-field">
                      <div className="licence-field-lbl">Languages</div>
                      <div className="licence-field-val">Tamil &amp; English</div>
                    </div>
                    <div className="licence-field">
                      <div className="licence-field-lbl">Safety Record</div>
                      <div className="licence-field-val" style={{ color: '#047857' }}>Verified Clean</div>
                    </div>
                  </div>

                  <ul className="licence-points">
                    <li><CheckCircle2 size={15} color="#047857" /> Calm, safe driving for elders, families &amp; children</li>
                    <li><CheckCircle2 size={15} color="#047857" /> Experienced across highways, hill stations &amp; airports</li>
                    <li><CheckCircle2 size={15} color="#047857" /> Direct owner-driver booking with zero agency markup</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 1: CAR FEATURES PRAISE FIRST, THEN CAR IMAGES */}
          <section id="car-details" className="section">
            <div className="section-header centered">
              <h2>Swift Dzire Comfort &amp; Cleanliness</h2>
              <p>Inspect our car&apos;s cabin amenities and view all 4 angles before booking</p>
            </div>

            <div className="car-praise-grid">
              <div className="car-praise-card">
                <div className="car-praise-icon"><Sparkles size={18} /></div>
                <div>
                  <h3>Spotless &amp; Sanitized Cabin</h3>
                  <p>Cleaned and sanitized before every trip with fresh, odor-free interiors and neat seat covers.</p>
                </div>
              </div>

              <div className="car-praise-card">
                <div className="car-praise-icon"><Snowflake size={18} /></div>
                <div>
                  <h3>Front &amp; Rear AC Vents</h3>
                  <p>Dual-zone cabin cooling that keeps both front and rear passengers comfortable.</p>
                </div>
              </div>

              <div className="car-praise-card">
                <div className="car-praise-icon"><Music size={18} /></div>
                <div>
                  <h3>Music &amp; Fast Charging</h3>
                  <p>Touchscreen Bluetooth audio system and dual USB fast mobile chargers on board.</p>
                </div>
              </div>

              <div className="car-praise-card">
                <div className="car-praise-icon"><Briefcase size={18} /></div>
                <div>
                  <h3>378L Large Boot Space</h3>
                  <p>Spacious carpeted trunk that neatly fits 3 medium suitcases and family travel bags.</p>
                </div>
              </div>
            </div>

            <div className="showcase-card">
              <div className="view-tabs">
                {CAR_VIEW_KEYS.map((key) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => setActiveCarTab(key)}
                    className={`tab-btn ${activeCarTab === key ? 'active' : ''}`}
                  >
                    {CAR_VIEWS[key].label}
                  </button>
                ))}
              </div>

              <div className="car-image-box">
                <div className="car-hygiene-badge">
                  <Sparkles size={13} /> {CAR_VIEWS[activeCarTab].tag}
                </div>
                <button
                  type="button"
                  className="car-view-counter"
                  onClick={() => setLightboxOpen(true)}
                  title="Inspect full-size photo"
                >
                  {activeCarIndex + 1} / {CAR_VIEW_KEYS.length} <Maximize2 size={12} />
                </button>
                <button
                  type="button"
                  className="car-nav-arrow prev"
                  onClick={() => stepCarView(-1)}
                  aria-label="Previous car view"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="car-nav-arrow next"
                  onClick={() => stepCarView(1)}
                  aria-label="Next car view"
                >
                  <ChevronRight size={18} />
                </button>
                <img
                  src={CAR_VIEWS[activeCarTab].img}
                  alt={CAR_VIEWS[activeCarTab].title}
                  onClick={() => setLightboxOpen(true)}
                />
                <div className="car-caption">
                  <strong style={{ fontSize: '17px' }}>{CAR_VIEWS[activeCarTab].title}</strong>
                  <p style={{ fontSize: '13px', color: '#e2e8f0', marginTop: '3px' }}>
                    {CAR_VIEWS[activeCarTab].desc}
                  </p>
                </div>
              </div>

              <div className="car-thumbs-strip">
                {CAR_VIEW_KEYS.map((key) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => setActiveCarTab(key)}
                    className={`car-thumb-btn ${activeCarTab === key ? 'active' : ''}`}
                  >
                    <img src={CAR_VIEWS[key].img} alt={CAR_VIEWS[key].label} />
                    <span className="car-thumb-label">{CAR_VIEWS[key].label}</span>
                  </button>
                ))}
              </div>

              <div className="hygiene-strip">
                <span className="hygiene-chip"><Sparkles size={13} /> Sanitized Before Every Ride</span>
                <span className="hygiene-chip"><Wind size={13} /> Fresh &amp; Odor-Free Cabin</span>
                <span className="hygiene-chip"><CheckCircle2 size={13} /> Spotless Seats &amp; Clean Mats</span>
                <span className="hygiene-chip"><BatteryCharging size={13} /> Fast USB Charging &amp; Dual AC</span>
              </div>
            </div>
          </section>

          {/* SECTION 2: TARIFF & LIVE FARE ESTIMATOR */}
          <section id="tariff" className="section">
            <div className="section-header centered">
              <h2>Transparent Tariff &amp; Fare Estimator</h2>
              <p>Clear pricing with no hidden charges</p>
            </div>

            <div className="tariff-grid">
              <div className="price-card">
                <span className="tariff-tag">Full Day Car</span>
                <h3>One Day Car Package</h3>
                <div className="price-tag">₹4,000</div>
                <p style={{ fontSize: '13px', color: 'var(--ink-500)', lineHeight: 1.65 }}>
                  • 24 Hours / 200 Kilometers covered<br />
                  • ₹3,000 Driver Charge + ₹1,000 Diesel
                </p>
              </div>

              <div className="price-card featured">
                <span className="tariff-tag">Most Popular</span>
                <h3>Outstation Trip</h3>
                <div className="price-tag">₹14 / km</div>
                <p style={{ fontSize: '13px', color: 'var(--ink-700)', lineHeight: 1.65 }}>
                  • ₹14 per km (Without Luggage)<br />
                  • ₹17 per km (With Luggage: +₹3/km)<br />
                  • Toll, parking &amp; state permit actuals extra
                </p>
              </div>

              <div className="price-card">
                <span className="tariff-tag">On-Time Transfer</span>
                <h3>Airport Pickup &amp; Drop</h3>
                <div className="price-tag">Fixed Fare</div>
                <p style={{ fontSize: '13px', color: 'var(--ink-500)', lineHeight: 1.65 }}>
                  • Coimbatore / Trichy / Salem / Chennai<br />
                  • Flight timing tracking &amp; punctual pickup<br />
                  • Ample boot space for flight luggage
                </p>
              </div>

              <div className="calc-box">
                <h3 style={{ fontSize: '16.5px', marginBottom: '6px' }}>Quick Fare Estimator</h3>
                <p style={{ fontSize: '12px', color: '#94a3b8' }}>
                  Enter trip km (₹14/km normal • ₹17/km with luggage):
                </p>
                <input
                  type="number"
                  min="1"
                  step="5"
                  value={estKm}
                  onChange={(e) => setEstKm(Math.max(1, Number(e.target.value)))}
                />
                <div className="km-presets">
                  {[50, 100, 150, 250].map((km) => (
                    <button
                      type="button"
                      key={km}
                      onClick={() => setEstKm(km)}
                      className={`km-chip ${estKm === km ? 'active' : ''}`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setEstLuggage('No')}
                    className={`km-chip ${estLuggage === 'No' ? 'active' : ''}`}
                  >
                    No Luggage (₹14/km)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEstLuggage('Yes')}
                    className={`km-chip ${estLuggage === 'Yes' ? 'active' : ''}`}
                  >
                    With Luggage (₹17/km)
                  </button>
                </div>
                <div className="digital-fare-screen">
                  <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                    Digital Fare ({estKm} km × ₹{homeEstimatorRate}):
                  </span>
                  <div className="digital-fare-val">
                    ₹{homeEstimatorFare.toLocaleString('en-IN')}
                  </div>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                    * Tolls &amp; parking actuals extra
                  </span>
                </div>
              </div>
            </div>

            <div style={{ textAlign: 'center', marginTop: '26px' }}>
              <button
                type="button"
                onClick={() => navigatePage('booking')}
                className="btn-primary"
                style={{ padding: '12px 26px', fontSize: '14.5px' }}
              >
                <Calendar size={16} /> Proceed to Booking
              </button>
            </div>
          </section>
        </main>
      )}

      {/* DEDICATED BOOKING & CONFIRMED MODULE (FROM NAVBAR "Booking" / "Confirmed") */}
      {(activePage === 'booking' || activePage === 'confirmed') && (
        <main>
          <section id="book-now" className="section">
            <div className="section-header centered">
              <h2>
                {activePage === 'confirmed'
                  ? (isEditingBooking ? 'Edit & Re-Confirm Your Booking' : 'Confirmed Booking Details')
                  : 'Book Your Ride & Estimate Fare'}
              </h2>
              <p>
                {activePage === 'confirmed'
                  ? 'Review your confirmed ride or click Change / Edit Booking to update pickup location, time, or route — changes sync immediately to Admin.'
                  : 'Enter your details, distance (km), and luggage choice to see your exact fare calculation'}
              </p>
            </div>

            {activePage === 'booking' && bookingSuccess && !isEditingBooking && (
              <div style={{ maxWidth: '860px', margin: '0 auto 18px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', borderRadius: '12px', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '13.5px' }}>
                <span>
                  <CheckCircle2 size={15} color="#10b981" style={{ display: 'inline', verticalAlign: '-3px', marginRight: '6px' }} />
                  Active booking for <strong>{bookingSuccess.travelDate}</strong> ({bookingSuccess.pickupLocation} → {bookingSuccess.dropLocation})
                </span>
                <button
                  type="button"
                  onClick={() => navigatePage('confirmed')}
                  className="btn-primary"
                  style={{ padding: '7px 14px', fontSize: '12.5px' }}
                >
                  Open Confirmed Module
                </button>
              </div>
            )}

            <div className="booking-layout">
              <div className="card">
                {activePage === 'confirmed' && !bookingSuccess ? (
                  <div className="success-box" style={{ textAlign: 'center', padding: '28px 18px' }}>
                    <CheckCircle2 size={40} color="#94a3b8" style={{ margin: '0 auto 10px' }} />
                    <h3 style={{ color: 'var(--ink-900)', fontSize: '19px' }}>No Confirmed Booking Yet</h3>
                    <p style={{ color: 'var(--ink-500)', fontSize: '13.5px', margin: '8px 0 18px' }}>
                      Once you book a ride on the <strong>Booking</strong> page, your confirmed status, pickup/drop details, and <strong>Change / Edit Booking</strong> option will appear here.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigatePage('booking')}
                      className="btn-primary"
                    >
                      <Calendar size={15} /> Go to Booking Page
                    </button>
                  </div>
                ) : activePage === 'confirmed' && bookingSuccess && !isEditingBooking ? (
                  <div className="success-box" style={{ textAlign: 'left' }}>
                    <div style={{ textAlign: 'center', marginBottom: '16px' }}>
                      <CheckCircle2 size={42} color="#10b981" style={{ margin: '0 auto 8px' }} />
                      {justUpdated && (
                        <div style={{ display: 'inline-block', background: '#dcfce7', color: '#166534', fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', marginBottom: '8px' }}>
                          Updated &amp; Synced to Admin Portal
                        </div>
                      )}
                      <h3 style={{ color: 'var(--ink-900)', fontSize: '20px' }}>
                        {bookingSuccess.customerName}, your booking is confirmed!
                      </h3>
                      <p style={{ color: '#059669', fontSize: '13.5px', marginTop: '4px' }}>
                        Status: <strong>{bookingSuccess.status || 'Confirmed'}</strong> • Made a mistake in location, time, or distance? Click <strong>Change / Edit Booking</strong> below.
                      </p>
                    </div>

                    <div style={{ background: 'var(--bg-soft)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px', marginBottom: '16px', display: 'grid', gap: '8px', fontSize: '13.5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Passenger &amp; Phone:</span>
                        <strong>{bookingSuccess.customerName} ({bookingSuccess.phone})</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Date &amp; Pickup Time:</span>
                        <strong>{bookingSuccess.travelDate} at {formatTime12h(bookingSuccess.pickupTime)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Pickup Location:</span>
                        <strong style={{ textAlign: 'right' }}>{bookingSuccess.pickupLocation}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Drop Destination:</span>
                        <strong style={{ textAlign: 'right' }}>{bookingSuccess.dropLocation}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Package &amp; Distance:</span>
                        <strong>{bookingSuccess.tripType} • {bookingSuccess.estimatedKm || 0} km</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Guests &amp; Luggage:</span>
                        <strong>{bookingSuccess.passengers || 1} Guests • {bookingSuccess.hasLuggage}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', borderTop: '1px dashed var(--border)', paddingTop: '8px' }}>
                        <span style={{ color: 'var(--ink-500)' }}>Estimated Fare:</span>
                        <strong style={{ color: '#059669', fontSize: '15px' }}>₹{Number(bookingSuccess.estimatedFare || 0).toLocaleString('en-IN')}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => startEditingBooking(bookingSuccess)}
                        className="btn-primary"
                      >
                        <Pencil size={14} /> Change / Edit Booking
                      </button>
                      <a
                        href={getGoogleMapsDirectionsUrl(bookingSuccess.pickupLocation, bookingSuccess.dropLocation)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline"
                      >
                        <ExternalLink size={14} /> Google Maps Route
                      </a>
                      <button
                        type="button"
                        onClick={() => sendWhatsAppSummary(bookingSuccess)}
                        className="btn-call"
                      >
                        <Phone size={14} /> WhatsApp Driver
                      </button>
                      <a
                        href={getSmsDriverUrl(bookingSuccess)}
                        className="btn-outline"
                      >
                        Send SMS
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingBooking(false);
                          setFormData(initialForm);
                          setRawRouteInfo(null);
                          navigatePage('booking');
                        }}
                        className="btn-outline"
                      >
                        + Book Another Date
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit}>
                    {isEditingBooking && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', background: 'rgba(37, 99, 235, 0.1)', border: '1px solid rgba(37, 99, 235, 0.35)', padding: '10px 12px', borderRadius: '10px', marginBottom: '14px', fontSize: '13px' }}>
                        <span>
                          <strong>Editing Booking:</strong> Update your street, pickup/drop, or distance and click <strong>Re-Confirm Updated Booking</strong>.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingBooking(false);
                            setErrorMsg('');
                          }}
                          className="btn-outline"
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                        >
                          Cancel Edit
                        </button>
                      </div>
                    )}
                    <div className="form-row">
                      <div className="form-group">
                        <label>Travel Date *</label>
                        <input
                          type="date"
                          required
                          min={new Date().toISOString().split('T')[0]}
                          max="2099-12-31"
                          value={formData.travelDate}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            setFormData({ ...formData, travelDate: nextDate });
                            if (!nextDate) setIsDateAvailable(null);
                          }}
                        />
                        {isDateAvailable === true && (
                          <div className="status-ok"><CheckCircle2 size={14} /> Car is available on this date</div>
                        )}
                        {isDateAvailable === false && (
                          <div className="status-no"><XCircle size={14} /> Already booked on this date</div>
                        )}
                      </div>

                      <div className="form-group">
                        <label>Pickup Time (AM / PM) *</label>
                        <div className="time-picker-row">
                          <select
                            aria-label="Pickup Hour"
                            value={pickupHour}
                            onChange={(e) => updatePickupTimeParts(e.target.value, pickupMinute, pickupPeriod)}
                          >
                            {HOURS_12.map((h) => (
                              <option key={h} value={h}>{h} hr</option>
                            ))}
                          </select>

                          <select
                            aria-label="Pickup Minute"
                            value={pickupMinute}
                            onChange={(e) => updatePickupTimeParts(pickupHour, e.target.value, pickupPeriod)}
                          >
                            {MINUTES_STEP.map((m) => (
                              <option key={m} value={m}>{m} min</option>
                            ))}
                          </select>

                          <div className="ampm-toggle">
                            <button
                              type="button"
                              onClick={() => updatePickupTimeParts(pickupHour, pickupMinute, 'AM')}
                              className={`ampm-btn ${pickupPeriod === 'AM' ? 'active' : ''}`}
                            >
                              AM
                            </button>
                            <button
                              type="button"
                              onClick={() => updatePickupTimeParts(pickupHour, pickupMinute, 'PM')}
                              className={`ampm-btn ${pickupPeriod === 'PM' ? 'active' : ''}`}
                            >
                              PM
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label>Customer Name *</label>
                        <input
                          type="text"
                          required
                          placeholder="Full name"
                          value={formData.customerName}
                          onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Customer Phone Number *</label>
                        <input
                          type="tel"
                          required
                          placeholder="Enter 10-digit mobile number"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label>Trip Package *</label>
                        <select
                          value={formData.tripType}
                          onChange={(e) => setFormData({ ...formData, tripType: e.target.value })}
                        >
                          <option value="Outstation">Outstation (₹14/km)</option>
                          <option value="One Day Car">One Day Car (24 Hrs / 200 km - ₹4,000)</option>
                          <option value="Airport Pickup & Drop">Airport Pickup &amp; Drop</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label><Users size={13} style={{ display: 'inline' }} /> Total Passengers (Max 4) *</label>
                        <select
                          value={formData.passengers}
                          onChange={(e) => setFormData({ ...formData, passengers: Number(e.target.value) })}
                        >
                          <option value={1}>1 Passenger</option>
                          <option value={2}>2 Passengers</option>
                          <option value={3}>3 Passengers</option>
                          <option value={4}>4 Passengers (Full Car)</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label><Briefcase size={13} style={{ display: 'inline' }} /> Carrying Luggage? (+₹3/km if Yes)</label>
                        <select
                          value={formData.hasLuggage}
                          onChange={(e) => setFormData({
                            ...formData,
                            hasLuggage: e.target.value,
                            luggageDetails: e.target.value === 'No' ? 'No Luggage' : '2 Medium Bags'
                          })}
                        >
                          <option value="No">No luggage (₹14 / km)</option>
                          <option value="Yes">Yes, carrying luggage (₹17 / km)</option>
                        </select>
                      </div>

                      {formData.hasLuggage === 'Yes' && (
                        <div className="form-group">
                          <label>Luggage Size / Bags</label>
                          <select
                            value={formData.luggageDetails}
                            onChange={(e) => setFormData({ ...formData, luggageDetails: e.target.value })}
                          >
                            <option value="1-2 Small Bags">1–2 Small Backpacks</option>
                            <option value="2 Medium Bags">2 Medium Suitcases</option>
                            <option value="3 Suitcases (Full Boot)">3 Suitcases (Full Boot)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="form-group">
                      <div className="label-row">
                        <label>Estimated Distance (km) * (Starts at 0)</label>
                        <button
                          type="button"
                          onClick={() => fetchRouteDistance(formData.pickupLocation, formData.dropLocation, true)}
                          className="btn-gps"
                          disabled={!formData.pickupLocation.trim() || !formData.dropLocation.trim()}
                        >
                          <MapPin size={13} /> Auto Map km
                        </button>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        placeholder="0"
                        value={formData.estimatedKm === '' ? '' : formData.estimatedKm}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setFormData({
                            ...formData,
                            estimatedKm: raw === '' ? '' : Math.max(0, Number(raw))
                          });
                        }}
                      />
                      {routeInfo?.loading && (
                        <div style={{ fontSize: '12px', color: '#2563eb', marginTop: '6px' }}>
                          Calculating route distance between pickup &amp; drop...
                        </div>
                      )}
                      {routeInfo?.sameLocation && (
                        <div className="status-no" style={{ marginTop: '6px' }}>
                          <XCircle size={14} /> Same pickup &amp; drop location — cannot book
                        </div>
                      )}
                      {routeInfo?.found && !routeInfo.sameLocation && (
                        <div className="status-ok" style={{ marginTop: '6px' }}>
                          <CheckCircle2 size={14} /> Map Route: ~{routeInfo.distanceKm} km ({formatDurationText(routeInfo.durationMin)})
                        </div>
                      )}
                      <div className="km-presets" style={{ marginTop: '8px' }}>
                        {[0, 50, 100, 150, 250].map((km) => (
                          <button
                            type="button"
                            key={`bk-${km}`}
                            onClick={() => setFormData({ ...formData, estimatedKm: km })}
                            className={`km-chip ${Number(formData.estimatedKm || 0) === km ? 'active' : ''}`}
                          >
                            {km} km
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <div className="label-row">
                          <label>Pickup Location *</label>
                          <button type="button" onClick={handleUseCurrentLocation} className="btn-gps">
                            <LocateFixed size={13} /> Use GPS
                          </button>
                        </div>
                        <input
                          type="text"
                          required
                          placeholder="Area, landmark, or GPS"
                          value={formData.pickupLocation}
                          onChange={(e) => setFormData({ ...formData, pickupLocation: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label>Drop Destination *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g., Coimbatore Airport"
                          value={formData.dropLocation}
                          onChange={(e) => setFormData({ ...formData, dropLocation: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label>Additional Notes (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g., Senior citizens traveling, flight number..."
                        value={formData.notes}
                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      />
                    </div>

                    {errorMsg && (
                      <div style={{ background: '#fff1f2', color: '#be123c', padding: '10px', borderRadius: '8px', fontSize: '13px', marginBottom: '12px' }}>
                        {errorMsg}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || isDateAvailable === false || Boolean(routeInfo?.sameLocation)}
                      className="btn-submit"
                    >
                      {submitting
                        ? (isEditingBooking ? 'Updating & Syncing...' : 'Confirming...')
                        : (isEditingBooking ? 'Re-Confirm Updated Booking' : 'Confirm Booking')}
                    </button>
                  </form>
                )}
              </div>

              {/* Right Side: Live Fare Estimate & Booking Summary */}
              <div className="calc-box">
                <span className="tariff-tag" style={{ color: '#60a5fa' }}>Live Route &amp; Fare Summary</span>
                <h3 style={{ fontSize: '18px', marginBottom: '14px', color: '#ffffff' }}>
                  Booking Estimate Breakdown
                </h3>

                {(() => {
                  const summary = activePage === 'confirmed' && bookingSuccess && !isEditingBooking ? bookingSuccess : formData;
                  const summaryKm = Math.max(0, Number(summary.estimatedKm || 0));
                  const summaryRate = summary.hasLuggage === 'Yes' ? 17 : 14;
                  const summaryFare =
                    activePage === 'confirmed' && bookingSuccess && !isEditingBooking
                      ? Number(summary.estimatedFare || 0)
                      : calculatedFare;
                  return (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13.5px', color: '#cbd5e1', borderBottom: '1px solid #334155', paddingBottom: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Passenger:</span>
                          <strong style={{ color: '#ffffff' }}>{summary.customerName || '—'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Date &amp; Pickup:</span>
                          <strong style={{ color: '#ffffff' }}>
                            {summary.travelDate || '—'} • {formatTime12h(summary.pickupTime)}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Route:</span>
                          <strong style={{ color: '#ffffff', textAlign: 'right' }}>
                            {summary.pickupLocation || 'Pickup'} → {summary.dropLocation || 'Drop'}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Google Maps Route:</span>
                          <strong style={{ color: routeInfo?.sameLocation ? '#f87171' : '#34d399', textAlign: 'right' }}>
                            {routeInfo?.loading
                              ? 'Calculating...'
                              : routeInfo?.sameLocation
                                ? 'Same Location (Blocked)'
                                : routeInfo?.found
                                  ? `${routeInfo.distanceKm} km (${formatDurationText(routeInfo.durationMin)})`
                                  : `${summaryKm} km`}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Entered Distance:</span>
                          <strong style={{ color: '#ffffff' }}>{summaryKm} km</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Luggage Charge:</span>
                          <strong style={{ color: summary.hasLuggage === 'Yes' ? '#fbbf24' : '#34d399' }}>
                            {summary.hasLuggage === 'Yes' ? 'Yes (+₹3 / km)' : 'No (+₹0)'}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: '#94a3b8' }}>Rate Applied:</span>
                          <strong style={{ color: '#60a5fa' }}>
                            {summary.tripType === 'One Day Car' ? '₹4,000 Base' : `₹${summaryRate} / km`}
                          </strong>
                        </div>

                        {summary.pickupLocation && summary.dropLocation && (
                          <a
                            href={getGoogleMapsDirectionsUrl(summary.pickupLocation, summary.dropLocation)}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: 'rgba(59, 130, 246, 0.16)',
                              border: '1px solid rgba(96, 165, 250, 0.35)',
                              color: '#93c5fd',
                              fontWeight: 600,
                              fontSize: '12.5px',
                              textDecoration: 'none',
                              marginTop: '4px'
                            }}
                          >
                            <MapPin size={14} /> Check Live Distance on Google Maps
                          </a>
                        )}
                      </div>

                      <div className="digital-fare-screen">
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                          {summary.tripType === 'One Day Car'
                            ? `One Day Car${summary.hasLuggage === 'Yes' ? ` + Luggage (${summaryKm} km × ₹3)` : ''}:`
                            : `${summaryKm} km × ₹${summaryRate} (${summary.hasLuggage === 'Yes' ? '₹14 + ₹3 Luggage' : 'Standard ₹14'}):`}
                        </span>
                        <div className="digital-fare-val">
                          ₹{summaryFare.toLocaleString('en-IN')}
                        </div>
                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                          * Final trip details sync directly to the Admin Portal
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ANDROID MOBILE APP BOTTOM NAVIGATION BAR (Home, Booking, Confirmed) */}
      <nav className="mobile-bottom-nav has-three" aria-label="Mobile Navigation">
        <button
          type="button"
          onClick={() => navigatePage('home')}
          className={`mobile-nav-item ${activePage === 'home' ? 'active' : ''}`}
        >
          <Home size={19} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsEditingBooking(false);
            navigatePage('booking');
          }}
          className={`mobile-nav-item ${activePage === 'booking' ? 'active' : ''}`}
        >
          <Calendar size={19} />
          <span>Booking</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsEditingBooking(false);
            navigatePage('confirmed');
          }}
          className={`mobile-nav-item ${activePage === 'confirmed' ? 'active' : ''}`}
        >
          <CheckCircle2 size={19} />
          <span>Confirmed</span>
        </button>
      </nav>

      {/* CAR PHOTO LIGHTBOX */}
      {lightboxOpen && (
        <div className="lightbox-backdrop" onClick={() => setLightboxOpen(false)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close photo inspection"
            >
              <X size={18} />
            </button>
            <button
              type="button"
              className="car-nav-arrow prev"
              onClick={() => stepCarView(-1)}
              aria-label="Previous car view"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="car-nav-arrow next"
              onClick={() => stepCarView(1)}
              aria-label="Next car view"
            >
              <ChevronRight size={20} />
            </button>
            <img src={CAR_VIEWS[activeCarTab].img} alt={CAR_VIEWS[activeCarTab].title} />
            <div className="lightbox-footer">
              <div>
                <strong style={{ fontSize: '16px' }}>{CAR_VIEWS[activeCarTab].title}</strong>
                <p style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '2px' }}>
                  {CAR_VIEWS[activeCarTab].desc}
                </p>
              </div>
              <span className="car-hygiene-badge" style={{ position: 'static' }}>
                <Sparkles size={13} /> {CAR_VIEWS[activeCarTab].tag}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
