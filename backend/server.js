require('dotenv').config();
const crypto = require('crypto');
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const Booking = require('./models/Booking');
const DriverEntry = require('./models/DriverEntry');

const app = express();
app.use(cors());
app.use(express.json());

const ADMIN_PIN = String(process.env.ADMIN_PIN || '2629').trim();
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'naveen-travels-admin-token-key';

function createAdminToken() {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = String(exp);
  const sig = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const exp = Number(payload);
  if (!exp || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', ADMIN_SECRET).update(payload).digest('hex');
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ message: 'Admin authentication required.' });
  }
  return next();
}

const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error('Missing MONGO_URI environment variable.');
} else {
  mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 })
    .then(() => console.log('Connected to MongoDB Atlas (swift_dzire_db)'))
    .catch(err => console.error('MongoDB Atlas Connection Error:', err));
}

const DRIVER_PHONE = process.env.DRIVER_PHONE || '919626105881';

function normalizePlace(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\btrichy\b/g, 'tiruchirappalli')
    .replace(/\bkovai\b|\bcbe\b/g, 'coimbatore')
    .replace(/\bmadras\b/g, 'chennai')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function geocodePlace(placeText) {
  const raw = String(placeText || '').trim();
  if (!raw) return null;

  const coordMatch = raw.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return {
      lat: Number(coordMatch[1]),
      lon: Number(coordMatch[2]),
      label: raw
    };
  }

  const queries = [raw];
  if (!/india|tamil\s*nadu/i.test(raw)) {
    queries.push(`${raw}, Tamil Nadu, India`, `${raw}, India`);
  }

  for (const q of queries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'NaveenTravelsBooking/1.0' },
        signal: AbortSignal.timeout(5000)
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        return {
          lat: Number(data[0].lat),
          lon: Number(data[0].lon),
          label: data[0].display_name || raw
        };
      }
    } catch {
      // Try next query variant
    }
  }
  return null;
}

function tokensEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function notifyDriver(booking, isUpdate = false) {
  const pickupUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(booking.pickupLocation)}&travelmode=driving`;
  const routeUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(booking.pickupLocation)}&destination=${encodeURIComponent(booking.dropLocation)}&travelmode=driving`;
  const heading = isUpdate ? 'Updated Swift Dzire Booking!' : 'New Swift Dzire Booking!';
  const farePart = booking.estimatedFare > 0 ? ` | Est: Rs.${booking.estimatedFare} (${booking.estimatedKm || 0}km)` : '';
  const msg =
    `${heading}\n` +
    `Passenger: ${booking.customerName} (${booking.phone})\n` +
    `Date & Time: ${booking.travelDate} at ${booking.pickupTime}\n` +
    `Guests: ${booking.passengers || 1} | ${booking.tripType}\n` +
    (booking.estimatedFare > 0 ? `Estimated Fare: ₹${booking.estimatedFare} (${booking.estimatedKm || 0} km)\n` : '') +
    `Route: ${booking.pickupLocation} -> ${booking.dropLocation}\n` +
    `Pickup Map: ${pickupUrl}\n` +
    `Route Map: ${routeUrl}`;

  const smsText =
    `${isUpdate ? 'Updated' : 'New'} Booking: ${booking.customerName} (${booking.phone}), ` +
    `${booking.travelDate} ${booking.pickupTime}, ${booking.pickupLocation} to ${booking.dropLocation}${farePart}. ` +
    `Map: ${pickupUrl}`;

  const sentChannels = [];

  // Option A: Free CallMeBot WhatsApp alert to driver phone
  if (process.env.CALLMEBOT_API_KEY) {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${DRIVER_PHONE}&text=${encodeURIComponent(msg)}&apikey=${encodeURIComponent(process.env.CALLMEBOT_API_KEY)}`;
    const r = await fetch(url).catch((err) => {
      console.error('CallMeBot notify error:', err.message);
      return null;
    });
    if (r?.ok) sentChannels.push('WhatsApp (CallMeBot)');
  }

  // Option B: Fast2SMS (India SMS gateway — delivers straight to driver Messages inbox)
  if (process.env.FAST2SMS_API_KEY) {
    const mobile10 = DRIVER_PHONE.replace(/^91/, '');
    const r = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: process.env.FAST2SMS_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ route: 'q', message: smsText, numbers: mobile10 })
    }).catch((err) => {
      console.error('Fast2SMS notify error:', err.message);
      return null;
    });
    if (r?.ok) sentChannels.push('SMS (Fast2SMS)');
  }

  // Option C: Twilio SMS (delivers straight to driver Messages inbox)
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) {
    const toNumber = DRIVER_PHONE.startsWith('+') ? DRIVER_PHONE : `+${DRIVER_PHONE}`;
    const authHeader = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const body = new URLSearchParams({
      To: toNumber,
      From: process.env.TWILIO_FROM_NUMBER,
      Body: smsText
    });
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    }).catch((err) => {
      console.error('Twilio SMS error:', err.message);
      return null;
    });
    if (r?.ok) sentChannels.push('SMS (Twilio)');
  }

  // Option D: Custom Webhook (Zapier / n8n / Android SMS forwarder)
  if (process.env.WEBHOOK_NOTIFY_URL) {
    const r = await fetch(process.env.WEBHOOK_NOTIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        driverPhone: DRIVER_PHONE,
        isUpdate,
        message: msg,
        smsText,
        pickupUrl,
        routeUrl,
        booking
      })
    }).catch((err) => {
      console.error('Webhook notify error:', err.message);
      return null;
    });
    if (r?.ok) sentChannels.push('Webhook');
  }

  return sentChannels;
}

// 0. Admin Portal Login (Driver / Admin only)
app.post('/api/admin/login', (req, res) => {
  const pin = String(req.body?.pin || '').trim();
  if (pin !== ADMIN_PIN) {
    return res.status(401).json({ message: 'Invalid Admin PIN.' });
  }
  return res.json({ token: createAdminToken() });
});

// 0b. Test Direct SMS / Driver Message Delivery (Admin Portal Only)
app.post('/api/admin/test-sms', requireAdmin, async (req, res) => {
  const hasAnyGateway = Boolean(
    process.env.FAST2SMS_API_KEY ||
    (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) ||
    process.env.CALLMEBOT_API_KEY ||
    process.env.WEBHOOK_NOTIFY_URL
  );
  if (!hasAnyGateway) {
    return res.status(400).json({
      message: 'No SMS/WhatsApp gateway key configured yet. Add FAST2SMS_API_KEY (or TWILIO_* / CALLMEBOT_API_KEY) in Render Environment Variables.'
    });
  }

  const sampleBooking = {
    customerName: 'Test Customer',
    phone: DRIVER_PHONE.replace(/^91/, ''),
    travelDate: new Date().toISOString().split('T')[0],
    pickupTime: '09:00 AM',
    passengers: 2,
    tripType: 'Outstation',
    estimatedKm: 50,
    estimatedFare: 700,
    pickupLocation: 'Erode Bus Stand',
    dropLocation: 'Salem'
  };

  const sentChannels = await notifyDriver(sampleBooking, false);
  if (sentChannels.length === 0) {
    return res.status(502).json({
      message: 'SMS/WhatsApp gateway key is present, but delivery failed. Check your API key or Render logs.'
    });
  }
  return res.json({
    ok: true,
    channels: sentChannels,
    message: `Test message sent to ${DRIVER_PHONE} via ${sentChannels.join(', ')}!`
  });
});

// 1. Check car availability for a specific date
app.get('/api/bookings/check/:date', async (req, res) => {
  try {
    const existing = await Booking.findOne({
      travelDate: req.params.date,
      status: { $in: ['Pending', 'Confirmed'] }
    });
    res.json({ available: !existing });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 1b. Calculate real road distance between pickup and drop (Google Maps style route estimate)
app.get('/api/distance', async (req, res) => {
  try {
    const pickup = String(req.query.pickup || '').trim();
    const drop = String(req.query.drop || '').trim();
    if (!pickup || !drop) {
      return res.status(400).json({ message: 'Pickup and drop locations are required.' });
    }

    if (normalizePlace(pickup) === normalizePlace(drop)) {
      return res.json({
        found: true,
        sameLocation: true,
        distanceKm: 0,
        durationMin: 0,
        message: 'Pickup and Drop locations cannot be the same.'
      });
    }

    const [pCoord, dCoord] = await Promise.all([geocodePlace(pickup), geocodePlace(drop)]);
    if (!pCoord || !dCoord) {
      return res.json({
        found: false,
        sameLocation: false,
        distanceKm: null,
        durationMin: null
      });
    }

    const directKm = haversineKm(pCoord.lat, pCoord.lon, dCoord.lat, dCoord.lon);
    if (directKm < 0.8) {
      return res.json({
        found: true,
        sameLocation: true,
        distanceKm: 0,
        durationMin: 0,
        message: 'Pickup and Drop point to the same location.'
      });
    }

    let distanceKm = Math.max(1, Math.round(directKm * 1.25));
    let durationMin = Math.max(5, Math.round((distanceKm / 45) * 60));

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${pCoord.lon},${pCoord.lat};${dCoord.lon},${dCoord.lat}?overview=false`;
      const routeResp = await fetch(osrmUrl, { signal: AbortSignal.timeout(5000) });
      if (routeResp.ok) {
        const routeData = await routeResp.json();
        const route = routeData?.routes?.[0];
        if (route && typeof route.distance === 'number') {
          distanceKm = Math.max(1, Math.round(route.distance / 1000));
          durationMin = Math.max(5, Math.round((route.duration || 0) / 60));
        }
      }
    } catch {
      // Fallback to road-adjusted Haversine estimate
    }

    return res.json({
      found: true,
      sameLocation: false,
      distanceKm,
      durationMin,
      pickupLabel: pCoord.label,
      dropLabel: dCoord.label
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// 2. Create a new booking
app.post('/api/bookings', async (req, res) => {
  try {
    const { travelDate, pickupLocation, dropLocation, estimatedKm } = req.body;
    if (normalizePlace(pickupLocation) === normalizePlace(dropLocation)) {
      return res.status(400).json({
        message: 'Pickup and Drop locations cannot be the same.'
      });
    }
    if (Number(estimatedKm || 0) <= 0) {
      return res.status(400).json({
        message: 'Please enter a valid distance (km) greater than 0.'
      });
    }

    const conflict = await Booking.findOne({
      travelDate,
      status: { $in: ['Pending', 'Confirmed'] }
    });

    if (conflict) {
      return res.status(400).json({ 
        message: 'Sorry, the Swift Dzire is already booked for this date.' 
      });
    }

    const editToken = crypto.randomBytes(16).toString('hex');
    const booking = new Booking({ ...req.body, status: 'Confirmed', editToken });
    await booking.save();
    notifyDriver(booking).catch(() => {});
    const safeBooking = booking.toObject();
    safeBooking.editToken = editToken;
    res.status(201).json(safeBooking);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 2b. Customer views their own booking (requires booking editToken)
app.get('/api/bookings/mine/:id', async (req, res) => {
  try {
    const token = String(req.headers['x-edit-token'] || '');
    const booking = await Booking.findById(req.params.id).select('+editToken');
    if (!booking || !tokensEqual(token, booking.editToken)) {
      return res.status(403).json({ message: 'Booking access denied.' });
    }
    const obj = booking.toObject();
    delete obj.editToken;
    return res.json(obj);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// 2c. Customer edits & re-confirms their own booking (syncs immediately to Admin)
app.put('/api/bookings/:id', async (req, res) => {
  try {
    const token = String(req.headers['x-edit-token'] || '');
    const existing = await Booking.findById(req.params.id).select('+editToken');
    if (!existing || !tokensEqual(token, existing.editToken)) {
      return res.status(403).json({ message: 'You are not authorized to edit this booking.' });
    }
    if (existing.status === 'Completed' || existing.status === 'Cancelled') {
      return res.status(400).json({ message: `Cannot edit a ${existing.status.toLowerCase()} booking.` });
    }

    const nextPickup = String(req.body.pickupLocation ?? existing.pickupLocation).trim();
    const nextDrop = String(req.body.dropLocation ?? existing.dropLocation).trim();
    const nextKm = Number(req.body.estimatedKm ?? existing.estimatedKm);
    const nextDate = String(req.body.travelDate ?? existing.travelDate).trim();

    if (normalizePlace(nextPickup) === normalizePlace(nextDrop)) {
      return res.status(400).json({ message: 'Pickup and Drop locations cannot be the same.' });
    }
    if (nextKm <= 0) {
      return res.status(400).json({ message: 'Please enter a valid distance (km) greater than 0.' });
    }

    if (nextDate !== existing.travelDate) {
      const conflict = await Booking.findOne({
        _id: { $ne: existing._id },
        travelDate: nextDate,
        status: { $in: ['Pending', 'Confirmed'] }
      });
      if (conflict) {
        return res.status(400).json({ message: 'Sorry, the Swift Dzire is already booked for that date.' });
      }
    }

    const updated = await Booking.findByIdAndUpdate(
      existing._id,
      {
        customerName: req.body.customerName ?? existing.customerName,
        phone: req.body.phone ?? existing.phone,
        tripType: req.body.tripType ?? existing.tripType,
        pickupLocation: nextPickup,
        dropLocation: nextDrop,
        travelDate: nextDate,
        pickupTime: req.body.pickupTime ?? existing.pickupTime,
        passengers: req.body.passengers ?? existing.passengers,
        hasLuggage: req.body.hasLuggage ?? existing.hasLuggage,
        luggageDetails: req.body.luggageDetails ?? existing.luggageDetails,
        notes: req.body.notes ?? existing.notes,
        estimatedKm: nextKm,
        estimatedFare: Number(req.body.estimatedFare ?? existing.estimatedFare)
      },
      { new: true }
    );

    notifyDriver(updated, true).catch(() => {});
    return res.json(updated);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }
});

// 3. Get all bookings (Admin Portal Only) — purge bookings older than 1 month (30 days)
app.get('/api/bookings', requireAdmin, async (req, res) => {
  try {
    const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await Booking.deleteMany({ createdAt: { $lt: oneMonthAgo } });
    const bookings = await Booking.find().sort({ travelDate: 1 });
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 4. Update booking status (Admin Portal Only)
app.patch('/api/bookings/:id/status', requireAdmin, async (req, res) => {
  try {
    const updateData = { status: req.body.status };
    if (req.body.fare !== undefined) {
      updateData.fare = Math.max(0, Number(req.body.fare || 0));
    }
    const updated = await Booking.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    );
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4b. Mark Trip Finished & record revenue entry (Admin Portal Only)
app.post('/api/bookings/:id/finish', requireAdmin, async (req, res) => {
  try {
    const existing = await Booking.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    const fareAmount = Math.max(0, Number(req.body.fare ?? existing.estimatedFare ?? 0));
    const entryDate = req.body.date || new Date().toISOString().split('T')[0];

    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status: 'Completed', fare: fareAmount },
      { new: true }
    );

    let entry = null;
    if (fareAmount > 0) {
      entry = new DriverEntry({
        type: 'revenue',
        title: `${booking.customerName} (${booking.pickupLocation} → ${booking.dropLocation})`,
        category: booking.tripType || 'Trip Fare',
        amount: fareAmount,
        date: entryDate,
        passengers: booking.passengers || 1,
        bookingId: String(booking._id)
      });
      await entry.save();
    }

    res.json({ booking, entry });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 5. Driver Revenue & Expense Ledger Endpoints (Admin Portal Only)
app.get('/api/driver-entries', requireAdmin, async (req, res) => {
  try {
    const entries = await DriverEntry.find().sort({ date: -1, createdAt: -1 });
    res.json(entries);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/driver-entries', requireAdmin, async (req, res) => {
  try {
    const entry = new DriverEntry(req.body);
    await entry.save();
    res.status(201).json(entry);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/driver-entries/:id', requireAdmin, async (req, res) => {
  try {
    await DriverEntry.findByIdAndDelete(req.params.id);
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'Naveen Travels API' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));