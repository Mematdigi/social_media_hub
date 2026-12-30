// models/JobLock.js — makes sure a background job runs on one server at a time
const mongoose = require('mongoose');
const schema = new mongoose.Schema({ id: { type: String, required: true, unique: true }, until: { type: Date, required: true } });
module.exports = mongoose.model('JobLock', schema);
