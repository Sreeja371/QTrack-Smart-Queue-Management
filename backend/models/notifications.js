// backend/models/Notification.js
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  queueId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Queue',
    required: false
  },
  type: {
    type: String,
    required: true,
    enum: [
      'queue_joined',
      'token_ready', 
      'token_advanced',
      'queue_update',
      'otp_sent',
      'token_cancelled',
      'token_rescheduled',
      'system',
      'maintenance'
    ]
  },
  title: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true
  },
  data: {
    tokenNumber: Number,
    currentToken: Number,
    tokensAway: Number,
    estimatedWaitTime: Number,
    queueName: String,
    otp: String
  },
  read: {
    type: Boolean,
    default: false
  },
  readAt: {
    type: Date
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  }
}, {
  timestamps: true
});

// Index for efficient queries
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });

// Static method to create notification
notificationSchema.statics.createNotification = async function(data) {
  const notification = new this(data);
  await notification.save();
  return notification;
};

module.exports = mongoose.model('Notification', notificationSchema);