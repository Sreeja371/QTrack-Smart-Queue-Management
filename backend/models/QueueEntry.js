// backend/models/QueueEntry.js
const mongoose = require('mongoose');

const queueEntrySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  queueId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Queue',
    required: true,
    index: true
  },
  tokenNumber: {
    type: Number,
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['pending', 'joined', 'otp_sent', 'verified', 'active', 'completed', 'cancelled', 'no_show', 'rescheduled', 'expired'],
    default: 'pending',
    index: true
  },
  notificationPreference: {
    method: {
      type: String,
      enum: ['sms', 'email', 'web'],
      default: 'web'
    },
    threshold: {
      type: Number,
      default: 5, // Notify 5 tokens before their turn
      min: 0,
      max: 20
    }
  },
  otpVerified: {
    type: Boolean,
    default: false
  },
  verifiedAt: {
    type: Date,
    default: null
  },
  otpAttempts: {
    type: Number,
    default: 0
  },
  activeTime: {
    type: Date,
    default: null, // Set when token becomes active
    index: true
  },
  noShowDeadline: {
    type: Date,
    default: null // Used to calculate when to mark as no-show
  },
  rescheduleInfo: {
    originalTokenNumber: Number,
    rescheduledAt: Date,
    reason: String
  },
  notifications: [{
    type: {
      type: String,
      enum: ['threshold', 'active', 'reminder', 'expiry']
    },
    sentAt: Date,
    successful: Boolean,
    method: String
  }],
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Pre-save hook to update `updatedAt`
queueEntrySchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Static method to generate a new token number for a queue
queueEntrySchema.statics.generateTokenNumber = async function(queueId) {
  const lastEntry = await this.findOne({ queueId }).sort({ tokenNumber: -1 });
  return lastEntry ? lastEntry.tokenNumber + 1 : 1;
};

// Instance method to verify OTP (works with external OTP model)
queueEntrySchema.methods.verifyOtp = async function() {
  if (this.otpVerified) return true;
  
  this.otpVerified = true;
  this.verifiedAt = new Date();
  this.status = 'verified';
  
  return this.save();
};

// Instance method to track failed OTP attempt
queueEntrySchema.methods.trackOtpAttempt = function() {
  this.otpAttempts += 1;
  return this.save();
};

// Mark token as active and set no-show deadline
queueEntrySchema.methods.markActive = function() {
  const now = new Date();
  this.status = 'active';
  this.activeTime = now;
  // Set no-show deadline 10 minutes from now
  this.noShowDeadline = new Date(now.getTime() + 10 * 60 * 1000);
  return this.save();
};

// Mark token as no-show if deadline has passed
queueEntrySchema.statics.checkAndMarkNoShows = async function() {
  const now = new Date();
  const result = await this.updateMany(
    { 
      status: 'active', 
      noShowDeadline: { $lt: now } 
    },
    { 
      $set: { status: 'no_show' }
    }
  );
  return result.modifiedCount;
};

// Method for rescheduling a token
queueEntrySchema.methods.reschedule = async function(reason = "User requested") {
  const originalToken = this.tokenNumber;
  
  // Generate a new token at the end of the queue
  const newTokenNumber = await this.constructor.generateTokenNumber(this.queueId);
  
  this.rescheduleInfo = {
    originalTokenNumber: originalToken,
    rescheduledAt: new Date(),
    reason: reason
  };
  
  this.tokenNumber = newTokenNumber;
  this.status = 'rescheduled';
  
  return this.save();
};

// Record a notification
queueEntrySchema.methods.addNotification = function(type, method, successful = true) {
  this.notifications.push({
    type,
    sentAt: new Date(),
    successful,
    method
  });
  return this.save();
};

// Index to auto-expire documents (e.g., cancelled, no_show, or expired queue entries after a day)
queueEntrySchema.index(
  { updatedAt: 1 }, 
  { 
    expireAfterSeconds: 86400, 
    partialFilterExpression: { 
      status: { $in: ['cancelled', 'no_show', 'expired', 'completed'] } 
    } 
  }
);

module.exports = mongoose.model('QueueEntry', queueEntrySchema);