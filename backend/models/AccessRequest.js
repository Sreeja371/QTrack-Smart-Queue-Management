// backend/models/AccessRequest.js
const mongoose = require('mongoose');

const AccessRequestSchema = new mongoose.Schema({
  orgName: { type: String, required: true },
  contactName: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, required: true },
  message: { type: String },
  reviewed: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('AccessRequest', AccessRequestSchema);
