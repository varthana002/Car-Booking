const mongoose = require('mongoose');

const driverEntrySchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['revenue', 'expense'],
    required: true
  },
  title: { type: String, required: true },
  category: { type: String, default: 'Trip Fare' },
  amount: { type: Number, required: true, min: 0 },
  date: { type: String, required: true }, // YYYY-MM-DD
  passengers: { type: Number, default: 0 },
  bookingId: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('DriverEntry', driverEntrySchema);
