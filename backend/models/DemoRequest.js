// models/DemoRequest.js — "Book a Demo" requests from the public website
const mongoose = require('mongoose');

const demoRequestSchema = new mongoose.Schema({
  id:        { type: String, required: true, unique: true },
  name:      { type: String, required: true },
  email:     { type: String, required: true },
  phone:     { type: String, required: true },
  company:   { type: String, required: true },
  date:      { type: String, required: true },          // YYYY-MM-DD, as the visitor picked it
  time:      { type: String, required: true },          // HH:mm in the visitor's timezone
  timezone:  { type: String, default: 'Asia/Kolkata' },
  createdAt: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('DemoRequest', demoRequestSchema);
