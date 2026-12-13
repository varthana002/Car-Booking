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

async function notifyDriver(booking) {
  const pickupUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(booking.pickupLocation)}&travelmode=driving`;
  const routeUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(booking.pickupLocation)}&destination=${encodeURIComponent(booking.dropLocation)}&travelmode=driving`;
  const msg =
    `New Swift Dzire Booking!\n` +
    `Passenger: ${booking.customerName} (${booking.phone})\n` +
    `Date & Time: ${booking.travelDate} at ${booking.pickupTime}\n` +
    `Guests: ${booking.passengers || 1} | ${booking.tripType}\n` +
    (booking.estimatedFare > 0 ? `Estimated Fare: ₹${booking.estimatedFare} (${booking.estimatedKm || 0} km)\n` : '') +
    `Route: ${booking.pickupLocation} -> ${booking.dropLocation}\n` +
    `Pickup Map: ${pickupUrl}\n` +
    `Route Map: ${routeUrl}`;

  // Option A: Free CallMeBot WhatsApp alert to driver phone
  if (process.env.CALLMEBOT_API_KEY) {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${DRIVER_PHONE}&text=${encodeURIComponent(msg)}&apikey=${encodeURIComponent(process.env.CALLMEBOT_API_KEY)}`;
    await fetch(url).catch((err) => console.error('CallMeBot notify error:', err.message));
  }

  // Option B: Fast2SMS (India SMS gateway)
  if (process.env.FAST2SMS_API_KEY) {
    const mobile10 = DRIVER_PHONE.replace(/^91/, '');
    const smsText = `New Booking: ${booking.customerName} (${booking.phone}), ${booking.travelDate} ${booking.pickupTime}, ${booking.pickupLocation} to ${booking.dropLocation}. Map: ${pickupUrl}`;
    await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: process.env.FAST2SMS_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ route: 'q', message: smsText, numbers: mobile10 })
    }).catch((err) => console.error('Fast2SMS notify error:', err.message));
  }

  // Option C: Custom Webhook (Zapier / n8n / Twilio bridge)
  if (process.env.WEBHOOK_NOTIFY_URL) {
    await fetch(process.env.WEBHOOK_NOTIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        driverPhone: DRIVER_PHONE,
        message: msg,
        pickupUrl,
        routeUrl,
        booking
      })
    }).catch((err) => console.error('Webhook notify error:', err.message));
  }
}

// 0. Admin Portal Login (Driver / Admin only)
app.post('/api/admin/login', (req, res) => {
  const pin = String(req.body?.pin || '').trim();
  if (pin !== ADMIN_PIN) {
    return res.status(401).json({ message: 'Invalid Admin PIN.' });
  }
  return res.json({ token: createAdminToken() });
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

// 2. Create a new booking
app.post('/api/bookings', async (req, res) => {
  try {
    const { travelDate } = req.body;
    const conflict = await Booking.findOne({
      travelDate,
      status: { $in: ['Pending', 'Confirmed'] }
    });

    if (conflict) {
      return res.status(400).json({ 
        message: 'Sorry, the Swift Dzire is already booked for this date.' 
      });
    }

    const booking = new Booking({ ...req.body, status: 'Confirmed' });
    await booking.save();
    notifyDriver(booking).catch(() => {});
    res.status(201).json(booking);
  } catch (err) {
    res.status(400).json({ message: err.message });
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