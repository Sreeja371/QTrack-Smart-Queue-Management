// backend/models/User.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email address']
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  verified: {
    type: Boolean,
    default: false
  },
  preferredNotification: {
    type: String,
    enum: ['email', 'sms', 'web'],
    default: 'email'
  },
  notificationThreshold: {
    type: Number,
    default: 5 // Notify 5 tokens before turn
  },
  created: {
    type: Date,
    default: Date.now
  },
  lastLogin: {
    type: Date
  }
  
});

// Virtual for tokens issued to this user
userSchema.virtual('tokens', {
  ref: 'QueueEntry',
  localField: '_id',
  foreignField: 'userId'
});

module.exports = mongoose.model('User', userSchema);