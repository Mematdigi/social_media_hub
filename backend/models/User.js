const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  avatar: { type: String, default: '' },
  role: { type: String, enum: ['admin', 'editor', 'viewer'], default: 'admin' },

  createdAt: { type: Date, default: Date.now },

  // 🆕 Two-step verification
  emailVerified:   { type: Boolean, default: false },   // true once a sign-up / login code was confirmed
  emailVerifiedAt: { type: Date,    default: null },
  // "Remember this device for 30 days" — only a hash of the device token is stored
  trustedDevices: [{
    _id:        false,
    tokenHash:  { type: String, required: true },
    label:      { type: String, default: '' },        // browser / OS, for reference
    createdAt:  { type: Date,   default: Date.now },
    lastUsedAt: { type: Date,   default: Date.now },
    expiresAt:  { type: Date,   required: true },
  }],
  lastLoginAt: { type: Date, default: null },

  // 🆕 Billing details printed on invoices (edited on the Invoices page)
  billing: {
    _id:      false,
    name:     { type: String, default: '' },   // person or business name on the invoice
    company:  { type: String, default: '' },
    gstin:    { type: String, default: '' },   // optional — only for GST-registered businesses
    address1: { type: String, default: '' },
    address2: { type: String, default: '' },
    city:     { type: String, default: '' },
    state:    { type: String, default: '' },
    pincode:  { type: String, default: '' },
    country:  { type: String, default: 'India' },
    phone:    { type: String, default: '' },
    updatedAt:{ type: Date, default: null },
  },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);
