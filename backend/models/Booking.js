const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  tripType: { 
    type: String, 
    enum: ['One Day Car', 'Local Package', 'Outstation', 'Airport Pickup & Drop'], 
    required: true 
  },
  pickupLocation: { type: String, required: true },
  dropLocation: { type: String, required: true },
  travelDate: { type: String, required: true },
  pickupTime: { type: String, required: true },
  passengers: { type: Number, default: 2 },
  hasLuggage: { type: String, default: 'No' },
  luggageDetails: { type: String, default: 'None' },
  notes: { type: String, default: '' },
  estimatedKm: { type: Number, default: 0 },
  estimatedFare: { type: Number, default: 0 },
  fare: { type: Number, default: 0 },
  status: { 
    type: String, 
    enum: ['Pending', 'Confirmed', 'Completed', 'Cancelled'], 
    default: 'Pending' 
  },
  editToken: { type: String, select: false }
}, { timestamps: true });

// Automatically remove bookings after 1 month (30 days)
bookingSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model('Booking', bookingSchema);