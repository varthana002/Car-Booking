import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Car, Phone, ShieldCheck, Calendar, Clock, MapPin, Navigation,
  CheckCircle2, XCircle, Users, Briefcase,
  Snowflake, Music, BatteryCharging, Star, ExternalLink,
  Sparkles, ChevronLeft, ChevronRight, Maximize2, X, Wind,
  Bell, BadgeCheck, ClipboardList, LocateFixed, Lock, Download, Home, Sun, Moon
} from 'lucide-react';
import DriverPortal from './DriverPortal';
import { formatTime12h, getApiBase } from './timeUtils';
import './App.css';

const API_BASE = getApiBase();
const API_URL = `${API_BASE}/bookings`;
const DRIVER_ENTRIES_URL = `${API_BASE}/driver-entries`;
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
  hasLuggage: 'Yes',
  luggageDetails: '2 Medium Bags',
  notes: ''
};

export default function App() {
  const [activePage, setActivePage] = useState('home'); // 'home' | 'bookings' | 'cancelled'
  const [activeCarTab, setActiveCarTab] = useState('exterior');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [estKm, setEstKm] = useState(250);
  const [showLiveMap, setShowLiveMap] = useState(false); // Map loads only when clicked so page never hangs
  const [expandedMapId, setExpandedMapId] = useState(null);
  const [finishingId, setFinishingId] = useState(null);
  const [finishFare, setFinishFare] = useState('');
  const [finishDate, setFinishDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('naveen_theme') || 'dark');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('naveen_theme', theme);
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

  const updatePickupTimeParts = (h, m, p) => {
    setPickupHour(h);
    setPickupMinute(m);
    setPickupPeriod(p);
    setFormData((prev) => ({ ...prev, pickupTime: `${h}:${m} ${p}` }));
  };
  const [submitting, setSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [bookings, setBookings] = useState([]);

  const showNotification = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const fetchBookings = useCallback(async () => {
    try {
      const res = await axios.get(API_URL, { timeout: 8000 });
      setBookings(res.data);
    } catch (err) {
      console.error('Fetch bookings error:', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    axios.get(API_URL, { timeout: 8000 })
      .then((res) => {
        if (active) setBookings(res.data);
      })
      .catch((err) => console.error('Initial fetch error:', err));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!formData.travelDate) return;
    let active = true;
    axios.get(`${API_URL}/check/${formData.travelDate}`, { timeout: 8000 })
      .then((res) => {
        if (active) setIsDateAvailable(res.data.available);
      })
      .catch(() => {
        if (active) setIsDateAvailable(null);
      });
    return () => {
      active = false;
    };
  }, [formData.travelDate]);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      const res = await axios.post(API_URL, { ...formData, status: 'Confirmed' }, { timeout: 8000 });
      const confirmedName = res.data.customerName || formData.customerName;
      setBookingSuccess(res.data);
      setIsDateAvailable(false);
      setFormData(initialForm);
      setPickupHour('09');
      setPickupMinute('00');
      setPickupPeriod('AM');
      showNotification(`${confirmedName}, your booking is confirmed! Notifying driver ${OWNER_PHONE_DISPLAY}...`, 'success');
      sendWhatsAppSummary(res.data);
      fetchBookings();
    } catch (err) {
      const msg = err.response?.data?.message || 'Booking failed. Please try again.';
      setErrorMsg(msg);
      showNotification(msg, 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async (booking) => {
    try {
      await axios.patch(`${API_URL}/${booking._id}/status`, { status: 'Cancelled' }, { timeout: 8000 });
      await fetchBookings();
      showNotification(`${booking.customerName}'s booking moved to Cancelled List.`, 'info');
    } catch (err) {
      console.error('Cancel failed:', err);
      showNotification('Could not cancel booking. Please try again.', 'danger');
    }
  };

  const handleFinishTrip = async (e, booking) => {
    e.preventDefault();
    const fareVal = Math.max(0, Number(finishFare || 0));
    try {
      try {
        await axios.post(
          `${API_URL}/${booking._id}/finish`,
          { fare: fareVal, date: finishDate },
          { timeout: 12000 }
        );
      } catch (postErr) {
        // Fallback if an older backend instance without /finish is still running
        if (postErr.response?.status === 404) {
          await axios.patch(
            `${API_URL}/${booking._id}/status`,
            { status: 'Completed', fare: fareVal },
            { timeout: 12000 }
          );
          if (fareVal > 0) {
            await axios.post(
              DRIVER_ENTRIES_URL,
              {
                type: 'revenue',
                title: `${booking.customerName} (${booking.pickupLocation} → ${booking.dropLocation})`,
                category: booking.tripType || 'Trip Fare',
                amount: fareVal,
                date: finishDate,
                passengers: booking.passengers || 1,
                bookingId: String(booking._id)
              },
              { timeout: 12000 }
            ).catch(() => {});
          }
        } else {
          throw postErr;
        }
      }
      setFinishingId(null);
      setFinishFare('');
      await fetchBookings();
      showNotification(
        `Trip Finished for ${booking.customerName}!${fareVal > 0 ? ` ₹${fareVal.toLocaleString('en-IN')} added to Revenue.` : ''}`,
        'success'
      );
    } catch (err) {
      console.error('Finish trip failed:', err);
      const reason =
        err.response?.data?.message ||
        (err.code === 'ECONNABORTED' ? 'Backend request timed out.' : 'Backend server (port 5000) not reachable. Please start/restart backend.');
      showNotification(`Could not mark trip finished: ${reason}`, 'danger');
    }
  };

  // Google Maps Embed & Navigation Links
  const getMapEmbedUrl = (pickup, drop) => {
    const p = encodeURIComponent(pickup || 'Erode, Tamil Nadu');
    const d = encodeURIComponent(drop || '');
    if (pickup && drop) {
      return `https://maps.google.com/maps?saddr=${p}&daddr=${d}&output=embed`;
    }
    return `https://maps.google.com/maps?q=${p}&output=embed`;
  };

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

  const bookingList = bookings.filter((b) => b.status !== 'Cancelled');
  const cancelledList = bookings.filter((b) => b.status === 'Cancelled');

  return (
    <div>
      {/* TOP NOTIFICATION POPUP */}
      {toast && (
        <div className={`toast-banner toast-${toast.type}`} role="status">
          <Bell size={17} />
          <span>{toast.message}</span>
        </div>
      )}

      {/* NAVBAR — Home, Booking List, Cancelled List, Driver, Call Driver */}
      <header className="navbar">
        <div className="nav-container">
          <div className="brand" onClick={() => navigatePage('home')}>
            <div className="brand-icon">
              <Car size={20} />
            </div>
            <div>
              <span className="brand-title">Naveen Travels</span>
              <span className="brand-sub">Swift Dzire • Direct Owner-Driver</span>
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
                navigatePage('bookings');
                fetchBookings();
              }}
              className={`nav-tab-btn ${activePage === 'bookings' ? 'active' : ''}`}
            >
              <ClipboardList size={15} /> Booking List
              <span className="count-pill">{bookingList.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigatePage('cancelled');
                fetchBookings();
              }}
              className={`nav-tab-btn ${activePage === 'cancelled' ? 'active' : ''}`}
            >
              <XCircle size={15} /> Cancelled List
              <span className="count-pill">{cancelledList.length}</span>
            </button>

            <button
              type="button"
              onClick={() => navigatePage('driver')}
              className={`nav-tab-btn ${activePage === 'driver' ? 'active' : ''}`}
            >
              <Lock size={14} /> Driver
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
                  <a href="#book-now" className="btn-book-hero">
                    <Calendar size={16} /> Book Your Ride
                  </a>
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
                <span className="tariff-tag">City &amp; Temple Visits</span>
                <h3>Local Package</h3>
                <div className="price-tag">₹1,800</div>
                <p style={{ fontSize: '13px', color: 'var(--ink-500)', lineHeight: 1.65 }}>
                  • 8 Hours / 80 Kilometers included<br />
                  • Extra Hour: ₹150 | Extra Km: ₹13<br />
                  • Ideal for shopping, weddings &amp; hospital visits
                </p>
              </div>

              <div className="price-card featured">
                <span className="tariff-tag">Most Popular</span>
                <h3>Outstation Trip</h3>
                <div className="price-tag">₹13 / km</div>
                <p style={{ fontSize: '13px', color: 'var(--ink-700)', lineHeight: 1.65 }}>
                  • <strong>Minimum 250 km / day</strong><br />
                  • Driver allowance: ₹300/day<br />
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
                <h3 style={{ fontSize: '16.5px', marginBottom: '6px' }}>Quick Outstation Estimator</h3>
                <p style={{ fontSize: '12px', color: '#94a3b8' }}>Enter total round-trip km (Min 250 km):</p>
                <input
                  type="number"
                  min="250"
                  step="10"
                  value={estKm}
                  onChange={(e) => setEstKm(Math.max(250, Number(e.target.value)))}
                />
                <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #334155' }}>
                  <span style={{ fontSize: '12px', color: '#94a3b8' }}>Estimated Fare ({estKm} km × ₹13):</span>
                  <div style={{ fontSize: '26px', fontWeight: 700, color: '#93c5fd' }}>
                    ₹{(estKm * 13).toLocaleString('en-IN')}
                  </div>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>* + Driver Bata &amp; Tolls as applicable</span>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 3: BOOKING FORM + LIVE GOOGLE MAP ROUTE */}
          <section id="book-now" className="section">
            <div className="section-header centered">
              <h2>Book Your Ride &amp; Set Pickup Location</h2>
              <p>Enter your phone number and pickup point so the driver can call and reach you smoothly</p>
            </div>

            <div className="booking-layout">
              <div className="card">
                {bookingSuccess ? (
                  <div className="success-box">
                    <CheckCircle2 size={42} color="#10b981" style={{ margin: '0 auto 10px' }} />
                    <h3 style={{ color: 'var(--ink-900)', fontSize: '20px' }}>
                      {bookingSuccess.customerName}, your booking is confirmed!
                    </h3>
                    <p style={{ color: '#059669', fontSize: '14px', margin: '8px 0 16px' }}>
                      Reserved for <strong>{bookingSuccess.travelDate}</strong> at <strong>{formatTime12h(bookingSuccess.pickupTime)}</strong> • <strong>{bookingSuccess.passengers} Passengers</strong>
                    </p>

                    {/* Customer Call + Pickup Location Card right below */}
                    <div className="trip-location-box" style={{ textAlign: 'left', marginBottom: '16px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase', marginBottom: '6px' }}>
                        Driver Pickup &amp; Contact Details
                      </div>
                      <div className="trip-route" style={{ marginBottom: '8px' }}>
                        <MapPin size={16} color="#fb7185" />
                        <span>Pickup: {bookingSuccess.pickupLocation} → Drop: {bookingSuccess.dropLocation}</span>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                        <a href={`tel:${bookingSuccess.phone}`} className="btn-call">
                          <Phone size={14} /> Call {bookingSuccess.customerName} ({bookingSuccess.phone})
                        </a>
                        <a
                          href={getGoogleMapsPickupUrl(bookingSuccess.pickupLocation)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-primary"
                        >
                          <Navigation size={14} /> Pickup Location Map <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => sendWhatsAppSummary(bookingSuccess)}
                        className="btn-call"
                      >
                        <Phone size={14} /> WhatsApp Driver ({OWNER_PHONE_DISPLAY})
                      </button>
                      <a
                        href={getSmsDriverUrl(bookingSuccess)}
                        className="btn-primary"
                      >
                        Send SMS to Driver ({OWNER_PHONE_DISPLAY})
                      </a>
                      <button
                        type="button"
                        onClick={() => navigatePage('bookings')}
                        className="btn-outline"
                      >
                        View Booking List
                      </button>
                      <button
                        type="button"
                        onClick={() => setBookingSuccess(null)}
                        className="btn-outline"
                      >
                        Book Another Date
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit}>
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
                          <option value="Outstation">Outstation (Min 250 km/day - ₹13/km)</option>
                          <option value="Local Package">Local Package (8 Hrs / 80 km)</option>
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
                        <label><Briefcase size={13} style={{ display: 'inline' }} /> Carrying Luggage?</label>
                        <select
                          value={formData.hasLuggage}
                          onChange={(e) => setFormData({
                            ...formData,
                            hasLuggage: e.target.value,
                            luggageDetails: e.target.value === 'No' ? 'No Luggage' : '2 Medium Bags'
                          })}
                        >
                          <option value="Yes">Yes, carrying luggage</option>
                          <option value="No">No luggage</option>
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
                      disabled={submitting || isDateAvailable === false}
                      className="btn-submit"
                    >
                      {submitting ? 'Confirming...' : 'Confirm Booking'}
                    </button>
                  </form>
                )}
              </div>

              <div className="card">
                <h3 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ink-900)' }}>
                  <MapPin size={18} color="#2563eb" /> Pickup &amp; Drop Route Preview
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--ink-500)', marginTop: '4px' }}>
                  {formData.pickupLocation || 'Pickup'} → {formData.dropLocation || 'Destination'}
                </p>

                {showLiveMap ? (
                  <iframe
                    title="Route Map"
                    className="map-frame"
                    src={getMapEmbedUrl(formData.pickupLocation, formData.dropLocation)}
                    loading="lazy"
                  ></iframe>
                ) : (
                  <div className="map-placeholder">
                    <MapPin size={26} color="#2563eb" style={{ margin: '0 auto 8px' }} />
                    <p style={{ fontSize: '13px', color: 'var(--ink-500)', marginBottom: '12px' }}>
                      Load the interactive Google Map preview when needed.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowLiveMap(true)}
                      className="btn-outline"
                    >
                      Load Interactive Map Preview
                    </button>
                  </div>
                )}

                <a
                  href={getGoogleMapsDirectionsUrl(formData.pickupLocation, formData.dropLocation)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-gmap"
                >
                  <Navigation size={15} /> Open Directions in Google Maps
                </a>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* BOOKING LIST PAGE */}
      {activePage === 'bookings' && (
        <section className="section" style={{ maxWidth: '980px' }}>
          <div className="section-header">
            <h2>Booking List ({bookingList.length})</h2>
            <p>Call the customer directly, mark Trip Finished after drop-off, or cancel</p>
          </div>

          {bookingList.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--ink-500)' }}>
              No active bookings yet. New bookings appear here immediately.
            </div>
          ) : (
            bookingList.map((b) => (
              <div key={b._id} className="trip-card">
                <div className="trip-card-header">
                  <div>
                    <div>
                      <strong style={{ fontSize: '18.5px', color: 'var(--ink-900)' }}>{b.customerName}</strong>
                      <span className={`badge-status badge-${b.status === 'Completed' ? 'Completed' : 'Confirmed'}`}>
                        {b.status === 'Completed' ? 'Trip Finished' : 'Confirmed'}
                      </span>
                      {b.status === 'Completed' && b.fare > 0 && (
                        <span style={{ marginLeft: '10px', fontSize: '13px', fontWeight: 700, color: '#059669' }}>
                          ₹{Number(b.fare).toLocaleString('en-IN')} Earned
                        </span>
                      )}
                    </div>

                    <div className="trip-meta-list">
                      <span><Users size={15} color="#94a3b8" /> <strong>{b.passengers || 1}</strong> Passengers</span>
                      <span><Calendar size={15} color="#94a3b8" /> {b.travelDate}</span>
                      <span><Clock size={15} color="#94a3b8" /> {formatTime12h(b.pickupTime)}</span>
                      <span><Briefcase size={15} color="#94a3b8" /> {b.tripType}</span>
                    </div>
                  </div>

                  <div className="trip-actions">
                    {/* Direct Call Customer Button */}
                    <a href={`tel:${b.phone}`} className="btn-call">
                      <Phone size={14} /> Call {b.phone}
                    </a>

                    {b.status !== 'Completed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setFinishingId(finishingId === b._id ? null : b._id);
                            setFinishFare('');
                            setFinishDate(new Date().toISOString().split('T')[0]);
                          }}
                          className="btn-finish"
                        >
                          <CheckCircle2 size={14} /> Trip Finished
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b)}
                          className="btn-sm-cancel"
                        >
                          <XCircle size={14} /> Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Trip Finished Fare Collection Bar */}
                {finishingId === b._id && (
                  <form onSubmit={(e) => handleFinishTrip(e, b)} className="finish-fare-bar">
                    <div style={{ flex: '1 1 180px' }}>
                      <label style={{ fontSize: '11.5px', marginBottom: '4px' }}>Fare Collected (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder="e.g., 2500"
                        value={finishFare}
                        onChange={(e) => setFinishFare(e.target.value)}
                        style={{ padding: '7px 10px', fontSize: '13px' }}
                      />
                    </div>
                    <div style={{ flex: '0 1 160px' }}>
                      <label style={{ fontSize: '11.5px', marginBottom: '4px' }}>Drop Date</label>
                      <input
                        type="date"
                        required
                        value={finishDate}
                        onChange={(e) => setFinishDate(e.target.value)}
                        style={{ padding: '7px 10px', fontSize: '13px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignSelf: 'flex-end' }}>
                      <button type="submit" className="btn-finish">
                        Save &amp; Add to Weekly Revenue
                      </button>
                      <button type="button" onClick={() => setFinishingId(null)} className="btn-outline">
                        Close
                      </button>
                    </div>
                  </form>
                )}

                {/* Customer Pickup Location & Map Section right below */}
                <div className="trip-location-box">
                  <div className="trip-location-top">
                    <div className="trip-route">
                      <MapPin size={16} color="#fb7185" />
                      <span>{b.pickupLocation} → {b.dropLocation}</span>
                    </div>

                    <div className="trip-actions">
                      <button
                        type="button"
                        onClick={() => setExpandedMapId(expandedMapId === b._id ? null : b._id)}
                        className="btn-outline"
                      >
                        <MapPin size={14} />
                        {expandedMapId === b._id ? 'Hide Location Map' : 'Show Pickup Map'}
                      </button>

                      <a
                        href={getGoogleMapsPickupUrl(b.pickupLocation)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline"
                      >
                        <Navigation size={14} /> Navigate to Pickup
                      </a>

                      <a
                        href={getGoogleMapsDirectionsUrl(b.pickupLocation, b.dropLocation)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary"
                      >
                        <ExternalLink size={14} /> Google Maps Route
                      </a>
                    </div>
                  </div>

                  {expandedMapId === b._id && (
                    <iframe
                      title={`Pickup-Map-${b._id}`}
                      className="map-frame"
                      style={{ height: '240px', marginTop: '12px', marginBottom: 0 }}
                      src={getMapEmbedUrl(b.pickupLocation, b.dropLocation)}
                      loading="lazy"
                    ></iframe>
                  )}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* CANCELLED LIST PAGE */}
      {activePage === 'cancelled' && (
        <section className="section" style={{ maxWidth: '980px' }}>
          <div className="section-header">
            <h2>Cancelled List ({cancelledList.length})</h2>
            <p>Cancelled trips with customer contact, passenger count, route, and Google Maps link</p>
          </div>

          {cancelledList.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--ink-500)' }}>
              No cancelled bookings.
            </div>
          ) : (
            cancelledList.map((b) => (
              <div key={b._id} className="trip-card">
                <div className="trip-card-header">
                  <div>
                    <div>
                      <strong style={{ fontSize: '18.5px', color: 'var(--ink-900)' }}>{b.customerName}</strong>
                      <span className="badge-status badge-Cancelled">Cancelled</span>
                    </div>

                    <div className="trip-meta-list">
                      <span><Users size={15} color="#94a3b8" /> <strong>{b.passengers || 1}</strong> Passengers</span>
                      <span><Calendar size={15} color="#94a3b8" /> {b.travelDate}</span>
                      <span><Clock size={15} color="#94a3b8" /> {formatTime12h(b.pickupTime)}</span>
                    </div>
                  </div>

                  <div className="trip-actions">
                    <a href={`tel:${b.phone}`} className="btn-outline">
                      <Phone size={14} /> Call {b.phone}
                    </a>
                    <a
                      href={getGoogleMapsDirectionsUrl(b.pickupLocation, b.dropLocation)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary"
                    >
                      <Navigation size={14} /> Google Maps Route <ExternalLink size={13} />
                    </a>
                  </div>
                </div>

                <div className="trip-location-box">
                  <div className="trip-route">
                    <MapPin size={16} color="#fb7185" />
                    <span>{b.pickupLocation} → {b.dropLocation}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* DRIVER ONLY PORTAL */}
      {activePage === 'driver' && (
        <DriverPortal
          bookings={bookings}
          onRefreshBookings={fetchBookings}
          onExitToSite={() => navigatePage('home')}
          onNotify={showNotification}
        />
      )}

      {/* ANDROID MOBILE APP BOTTOM NAVIGATION BAR */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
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
            navigatePage('bookings');
            fetchBookings();
          }}
          className={`mobile-nav-item ${activePage === 'bookings' ? 'active' : ''}`}
        >
          {bookingList.length > 0 && <span className="mobile-nav-badge">{bookingList.length}</span>}
          <ClipboardList size={19} />
          <span>Bookings</span>
        </button>

        <button
          type="button"
          onClick={() => {
            navigatePage('cancelled');
            fetchBookings();
          }}
          className={`mobile-nav-item ${activePage === 'cancelled' ? 'active' : ''}`}
        >
          {cancelledList.length > 0 && (
            <span className="mobile-nav-badge" style={{ background: '#e11d48' }}>{cancelledList.length}</span>
          )}
          <XCircle size={19} />
          <span>Cancelled</span>
        </button>

        <button
          type="button"
          onClick={() => navigatePage('driver')}
          className={`mobile-nav-item ${activePage === 'driver' ? 'active' : ''}`}
        >
          <Lock size={19} />
          <span>Driver</span>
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
