// backend/models/Queue.js
const mongoose = require('mongoose');

const queueSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  prefix: { 
    type: String, 
    default: null 
  },     
  address: {
     type: String, 
     default: null 
  }, 
  description: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['active', 'paused', 'closed', 'maintenance'],
    default: 'active'
  },
  currentToken: {
    type: Number,
    default: 0
  },
  dailyTokenReset: {
    type: Boolean,
    default: true // If true, tokens reset to 1 each day
  },
  maxDailyTokens: {
    type: Number,
    default: 0 // 0 means no limit
  },
  operatingHours: {
    startTime: {
      type: String, // Format: HH:MM in 24-hour
      default: '09:00'
    },
    endTime: {
      type: String, // Format: HH:MM in 24-hour
      default: '17:00'
    },
    weekdays: {
      type: [Number], // 0-6 (Sunday to Saturday)
      default: [1, 2, 3, 4, 5] // Mon-Fri by default
    }
  },
  averageServiceTime: {
    type: Number,
    default: 5 // minutes per customer
  },
  notificationRules: {
    sendNotifications: {
      type: Boolean,
      default: true
    },
    defaultThreshold: {
      type: Number,
      default: 5 // Notify when 5 tokens away by default
    },
    reminderInterval: {
      type: Number, 
      default: 5 // Send reminder every 5 minutes
    }
  },
  requireOtpVerification: {
    type: Boolean,
    default: true
  },
  noShowTimeout: {
    type: Number,
    default: 10 // minutes
  },
  stats: {
    totalServed: {
      type: Number,
      default: 0
    },
    noShows: {
      type: Number,
      default: 0
    },
    averageWaitTime: {
      type: Number, // in minutes
      default: 0
    },
    dailyStats: [{
      date: Date,
      served: Number,
      noShows: Number,
      averageWaitTime: Number
    }]
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Pre-save hook to update `updatedAt`
queueSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Method to advance to next token
queueSchema.methods.advanceToken = async function() {
  this.currentToken += 1;
  this.stats.totalServed += 1;
  
  // Update daily stats
  const today = new Date().toISOString().split('T')[0];
  let dailyStatFound = false;
  
  for (const stat of this.stats.dailyStats) {
    if (stat.date.toISOString().split('T')[0] === today) {
      stat.served += 1;
      dailyStatFound = true;
      break;
    }
  }
  
  if (!dailyStatFound) {
    this.stats.dailyStats.push({
      date: new Date(),
      served: 1,
      noShows: 0,
      averageWaitTime: 0
    });
  }
  
  return this.save();
};

// Method to check if queue is currently operating
queueSchema.methods.isOperating = function() {
  if (this.status !== 'active') return false;
  
  const now = new Date();
  const day = now.getDay();
  
  // Check if current day is in operating weekdays
  if (!this.operatingHours.weekdays.includes(day)) return false;
  
  // Parse operating hours
  const currentTime = now.getHours() * 60 + now.getMinutes();
  const [startHour, startMinute] = this.operatingHours.startTime.split(':').map(Number);
  const [endHour, endMinute] = this.operatingHours.endTime.split(':').map(Number);
  
  const startTimeMinutes = startHour * 60 + startMinute;
  const endTimeMinutes = endHour * 60 + endMinute;
  
  // Check if current time is within operating hours
  return currentTime >= startTimeMinutes && currentTime <= endTimeMinutes;
};

// Static method to get estimated wait time
queueSchema.statics.getEstimatedWaitTime = async function(queueId, tokenNumber) {
  const queue = await this.findById(queueId);
  if (!queue) return null;
  
  const tokensAhead = tokenNumber - queue.currentToken - 1;
  if (tokensAhead < 0) return 0; // Already passed
  
  return tokensAhead * queue.averageServiceTime;
};

// Method to record a no-show
queueSchema.methods.recordNoShow = function() {
  this.stats.noShows += 1;
  
  // Update daily stats
  const today = new Date().toISOString().split('T')[0];
  
  for (const stat of this.stats.dailyStats) {
    if (stat.date.toISOString().split('T')[0] === today) {
      stat.noShows += 1;
      return this.save();
    }
  }
  
  // If no stats entry for today
  this.stats.dailyStats.push({
    date: new Date(),
    served: 0,
    noShows: 1,
    averageWaitTime: 0
  });
  
  return this.save();
};

// Method to reset tokens for a new day
queueSchema.methods.resetDailyTokens = function() {
  if (this.dailyTokenReset) {
    this.currentToken = 0;
  }
  return this.save();
};

// Index for efficient queries
queueSchema.index({ status: 1 });
queueSchema.index({ createdAt: 1 });
queueSchema.index({ 'operatingHours.weekdays': 1 });

module.exports = mongoose.model('Queue', queueSchema);