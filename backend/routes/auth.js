// File: routes/auth.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const OTP = require('../models/OTP');
const { sendSMS, sendEmail } = require('../utils/notifications');
//const { protect, authorize } = require('../middleware/auth');
//const { verifyToken } = require('../middleware/authMiddleware'); // For specific routes
const { protect, authorize, verifyToken } = require('../middleware/authMiddleware');

// Generate OTP utility
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// =====================
// Core Auth Routes
// =====================

// Register user
router.post('/register', async (req, res) => {
  try {
    const { fullName, email, phone, password, preferredNotification } = req.body;

    if (!fullName || !email || !phone || !password) {
      return res.status(400).json({ message: 'Please fill all required fields.' });
    }

    const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
    if (existingUser) {
      return res.status(409).json({
        message: existingUser.email === email
          ? 'Email already registered.'
          : 'Phone number already registered.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      fullName,
      email,
      phone,
      password: hashedPassword,
      role: 'user',
      preferredNotification: preferredNotification || 'email',
      notificationThreshold: 5,
      created: new Date(),
      verified: false
    });

    const savedUser = await newUser.save();

    const verificationOTP = generateOTP();
    const otpRecord = new OTP({
      userId: savedUser._id,
      otp: verificationOTP,
      purpose: 'account_verification',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });
    await otpRecord.save();

    if (preferredNotification === 'sms') {
      await sendSMS(phone, `Your QTrack verification code is: ${verificationOTP}`);
    } else {
      await sendEmail(email, 'QTrack Account Verification',
        `Your verification code is: ${verificationOTP}. It will expire in 10 minutes.`);
    }

    const token = jwt.sign(
    {
      id: savedUser._id,     // ← use savedUser instead
      email: savedUser.email,
      role: savedUser.role
    },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );


    res.status(201).json({
      message: 'Signup successful. Please verify your account with the OTP sent.',
      token,
      userId: savedUser._id
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Server error during signup. Please try again later.' });
  }
});

// Login user (no OTP if already verified)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: 'Invalid credentials.' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials.' });

    // ✅ Skip OTP if user is already verified
    if (!user.verified) {
      return res.status(403).json({
        message: 'Your account is not verified. Please sign up again or contact support.',
        requiresVerification: true,
        userId: user._id
      });
    }

    const token = jwt.sign(
      { userId: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    await User.findByIdAndUpdate(user._id, { lastLogin: new Date() });

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        preferredNotification: user.preferredNotification,
        notificationThreshold: user.notificationThreshold
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login.' });
  }
});


// Verify OTP
router.post('/verify-otp', async (req, res) => {
  try {
    const { userId, otp, purpose } = req.body;
    if (!userId || !otp || !purpose) {
      return res.status(400).json({ message: 'Missing required fields.' });
    }

    const otpRecord = await OTP.findOne({
      userId,
      otp,
      purpose,
      expiresAt: { $gt: new Date() }
    });

    if (!otpRecord) {
      return res.status(401).json({ message: 'Invalid or expired OTP.' });
    }

    // Mark user as verified if needed
    if (purpose === 'account_verification') {
      await User.findByIdAndUpdate(userId, { verified: true });
    }

    await OTP.deleteOne({ _id: otpRecord._id });

    // ✅ Now generate token and return full user object
    const user = await User.findById(userId);
    const token = jwt.sign(
      { userId: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      success: true,
      message: 'Verification successful.',
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        preferredNotification: user.preferredNotification,
        notificationThreshold: user.notificationThreshold
      }
    });
  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({ message: 'Server error during verification.' });
  }
});


// Reset password
router.post('/reset-password', async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Missing required fields.' });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const otpRecord = await OTP.findOne({
      userId: user._id,
      otp,
      purpose: 'password_reset',
      expiresAt: { $gt: new Date() }
    });

    if (!otpRecord) return res.status(401).json({ message: 'Invalid or expired reset code.' });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await User.findByIdAndUpdate(user._id, { password: hashedPassword });

    await OTP.deleteOne({ _id: otpRecord._id });
    res.json({ message: 'Password reset successful.' });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ message: 'Server error during password reset.' });
  }
});

// =====================
// Protected Routes
// =====================

// Get current user
router.get('/me', protect, async (req, res) => {
  const user = await User.findById(req.user.userId).select('-password');
  res.json({ user });
});

// Update user details
router.put('/updatedetails', protect, async (req, res) => {
  const { fullName, phone } = req.body;
  const updates = {};
  if (fullName) updates.fullName = fullName;
  if (phone) updates.phone = phone;

  const updated = await User.findByIdAndUpdate(req.user.userId, updates, { new: true }).select('-password');
  res.json({ message: 'Details updated', user: updated });
});

// Update password
router.put('/updatepassword', protect, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.userId);
  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) return res.status(401).json({ message: 'Current password is incorrect.' });

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: 'Password updated successfully.' });
});

// Update notification preferences
router.put('/notifications', protect, async (req, res) => {
  const { preferredNotification, notificationThreshold } = req.body;

  const updates = {};
  if (preferredNotification) updates.preferredNotification = preferredNotification;
  if (notificationThreshold) updates.notificationThreshold = parseInt(notificationThreshold);

  const updated = await User.findByIdAndUpdate(req.user.userId, updates, { new: true }).select('-password');
  res.json({ message: 'Notification preferences updated.', user: updated });
});

// Profile routes using verifyToken middleware
router.get('/profile', verifyToken, async (req, res) => {
  const user = await User.findById(req.user.userId).select('-password');
  if (!user) return res.status(404).json({ message: 'User not found.' });
  res.json({ user });
});

router.put('/profile', verifyToken, async (req, res) => {
  const { fullName, phone, preferredNotification, notificationThreshold } = req.body;

  const updates = {};
  if (fullName) updates.fullName = fullName;
  if (phone) updates.phone = phone;
  if (preferredNotification) updates.preferredNotification = preferredNotification;
  if (notificationThreshold) updates.notificationThreshold = parseInt(notificationThreshold);

  const updatedUser = await User.findByIdAndUpdate(req.user.userId, updates, { new: true }).select('-password');
  res.json({ message: 'Profile updated successfully.', user: updatedUser });
});

module.exports = router;
