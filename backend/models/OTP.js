// backend/models/OTP.js
const mongoose = require('mongoose');
const crypto = require('crypto');

const otpSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  queueId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Queue',
    // Only required for queue_entry purpose
  },
  otp: {
    type: String,
    required: true
  },
  purpose: {
    type: String,
    enum: ['account_verification', 'password_reset', 'queue_entry'],
    required: true
  },
  attempts: {
    type: Number,
    default: 0
  },
  maxAttempts: {
    type: Number,
    default: 3
  },
  used: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 600 // Auto-delete after 10 minutes (600 seconds)
  },
  expiresAt: {
    type: Date,
    required: true
  }
});

// Index for faster lookups
otpSchema.index({ userId: 1, purpose: 1 });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Generate a random OTP code
function generateRandomCode(length = 6) {
  // Generate a numeric-only OTP for ease of use
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Generate a new OTP for a user for a specific purpose
otpSchema.statics.generateOtp = async function(userId, queueId = null, purpose = 'queue_entry', expiryMinutes = 10) {
  try {
    // Find and invalidate any existing OTPs
    await this.updateMany(
      { userId, purpose, used: false, queueId: queueId },
      { $set: { used: true } }
    );
    
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiryMinutes);
    
    // Create new OTP
    const otpCode = generateRandomCode();
    
    const otpData = {
      userId,
      otp: otpCode,
      purpose,
      expiresAt
    };
    
    // Add queueId if provided (for queue_entry purpose)
    if (queueId) {
      otpData.queueId = queueId;
    }
    
    const otpRecord = await this.create(otpData);
    
    return {
      id: otpRecord._id,
      otp: otpRecord.otp,
      expiresAt: otpRecord.expiresAt
    };
  } catch (error) {
    console.error('Error generating OTP:', error);
    throw error;
  }
};

// Verify OTP provided by the user
otpSchema.statics.verifyOtp = async function(userId, queueId = null, otp, purpose = 'queue_entry') {
  try {
    let query = {
      userId,
      purpose,
      used: false,
      expiresAt: { $gt: new Date() }
    };
    
    // Add queueId to query if provided
    if (queueId) {
      query.queueId = queueId;
    }
    
    const otpRecord = await this.findOne(query);
    
    if (!otpRecord) {
      return false;
    }
    
    // Increment attempts
    otpRecord.attempts += 1;
    
    // Check if max attempts exceeded
    if (otpRecord.attempts > otpRecord.maxAttempts) {
      otpRecord.used = true;
      await otpRecord.save();
      return false;
    }
    
    // Check if OTP matches
    const isMatch = otpRecord.otp === otp;
    
    if (isMatch) {
      // Mark as used if matched
      otpRecord.used = true;
      await otpRecord.save();
      return true;
    } else {
      // Save attempts and return false
      await otpRecord.save();
      return false;
    }
  } catch (error) {
    console.error('Error verifying OTP:', error);
    throw error;
  }
};

// Check if user has a valid OTP for a purpose
otpSchema.statics.hasValidOtp = async function(userId, purpose = 'queue_entry') {
  try {
    const otpRecord = await this.findOne({
      userId,
      purpose,
      used: false,
      expiresAt: { $gt: new Date() }
    });
    
    return !!otpRecord;
  } catch (error) {
    console.error('Error checking valid OTP:', error);
    return false;
  }
};

// Resend OTP (invalidate existing and create new)
otpSchema.statics.resendOtp = async function(userId, queueId = null, purpose = 'queue_entry', expiryMinutes = 10) {
  try {
    return await this.generateOtp(userId, queueId, purpose, expiryMinutes);
  } catch (error) {
    console.error('Error resending OTP:', error);
    throw error;
  }
};

module.exports = mongoose.model('OTP', otpSchema);