// backend/utils/notifications.js - Enhanced version with web notifications
const nodemailer = require('nodemailer');
const twilio = require('twilio');
const User = require('../models/User');
const Queue = require('../models/Queue');

// Email transporter config
const emailTransporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  }
});

// Twilio client setup
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

/**
 * Send notifications to users based on their preferences
 * Enhanced with web notification support
 */
const sendNotification = async (options) => {
  try {
    const {
      userId,
      queueId,
      tokenNumber,
      currentToken,
      tokensAway,
      notificationMethod,
      notificationType,
      otp,
      io // Socket.io instance passed from routes
    } = options;

    const user = await User.findById(userId);
    const queue = await Queue.findById(queueId);

    if (!user) throw new Error('User not found');
    if (!queue) throw new Error('Queue not found');

    let subject, message, webNotificationData;

    switch (notificationType) {
      case 'otp':
        subject = `Your OTP for ${queue.name}`;
        message = `Your verification code for ${queue.name} is: ${otp}. This code will expire in 10 minutes.`;
        webNotificationData = {
          title: `OTP for ${queue.name}`,
          body: `Your verification code is: ${otp}`,
          icon: '/assets/icons/otp-icon.png',
          badge: '/assets/icons/badge.png',
          tag: `otp-${queueId}`,
          requireInteraction: true,
          actions: [
            { action: 'view', title: 'View Dashboard' }
          ]
        };
        break;
      case 'threshold':
        subject = `Almost your turn in ${queue.name}`;
        message = `Your token #${tokenNumber} is ${tokensAway} tokens away from being called in ${queue.name}. Current token: #${currentToken}.`;
        webNotificationData = {
          title: `Almost Your Turn! - ${queue.name}`,
          body: `Token #${tokenNumber} - Only ${tokensAway} tokens away!`,
          icon: '/assets/icons/threshold-icon.png',
          badge: '/assets/icons/badge.png',
          tag: `threshold-${queueId}`,
          requireInteraction: true,
          actions: [
            { action: 'view', title: 'Check Status' },
            { action: 'cancel', title: 'Cancel Token' }
          ]
        };
        break;
      case 'active':
        subject = `It's your turn in ${queue.name}`;
        message = `Your token #${tokenNumber} is now active! Please proceed to the service point for ${queue.name}.`;
        webNotificationData = {
          title: `🔔 IT'S YOUR TURN! - ${queue.name}`,
          body: `Token #${tokenNumber} is now active. Please proceed immediately!`,
          icon: '/assets/icons/active-icon.png',
          badge: '/assets/icons/badge.png',
          tag: `active-${queueId}`,
          requireInteraction: true,
          vibrate: [200, 100, 200, 100, 200],
          actions: [
            { action: 'acknowledge', title: 'I\'m Coming!' },
            { action: 'reschedule', title: 'Reschedule' }
          ]
        };
        break;
      case 'reminder':
        subject = `Reminder for ${queue.name}`;
        message = `Reminder: Your token #${tokenNumber} is ${tokensAway} tokens away in ${queue.name}. Current token: #${currentToken}.`;
        webNotificationData = {
          title: `Reminder - ${queue.name}`,
          body: `Token #${tokenNumber} - ${tokensAway} tokens away`,
          icon: '/assets/icons/reminder-icon.png',
          badge: '/assets/icons/badge.png',
          tag: `reminder-${queueId}`,
          actions: [
            { action: 'view', title: 'View Status' }
          ]
        };
        break;
      case 'expiry':
        subject = `Token Expiring Soon - ${queue.name}`;
        message = `Your active token #${tokenNumber} in ${queue.name} will expire in 5 minutes. Please arrive soon to avoid being marked no-show.`;
        webNotificationData = {
          title: `⚠️ Token Expiring Soon! - ${queue.name}`,
          body: `Token #${tokenNumber} expires in 5 minutes!`,
          icon: '/assets/icons/warning-icon.png',
          badge: '/assets/icons/badge.png',
          tag: `expiry-${queueId}`,
          requireInteraction: true,
          vibrate: [300, 100, 300, 100, 300],
          actions: [
            { action: 'acknowledge', title: 'I\'m Here!' }
          ]
        };
        break;
      default:
        subject = `Queue Update - ${queue.name}`;
        message = `Your token #${tokenNumber} in ${queue.name} has been updated. Current token: #${currentToken}.`;
        webNotificationData = {
          title: `Queue Update - ${queue.name}`,
          body: `Token #${tokenNumber} - Current: #${currentToken}`,
          icon: '/assets/icons/update-icon.png',
          badge: '/assets/icons/badge.png',
          tag: `update-${queueId}`
        };
    }

    let result = { success: false };

    switch (notificationMethod) {
      case 'email':
        result = await sendEmail(user.email, subject, message);
        break;
      case 'sms':
        result = await sendSMS(user.phone, message);
        break;
      case 'web':
      default:
        result = await sendWebNotification(userId, webNotificationData, io);
        break;
    }

    // Always send web notification as backup if other methods are primary
    if (notificationMethod !== 'web' && io) {
      await sendWebNotification(userId, webNotificationData, io);
    }

    return result;
  } catch (error) {
    console.error('Error sending notification:', error);
    return { success: false, error: error.message };
  }
};

const sendEmail = async (email, subject, message) => {
  try {
    if (!email || !email.includes('@')) throw new Error('Invalid email address');

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject,
      text: message,
      html: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 5px;">
        <h2 style="color: #333;">${subject}</h2>
        <p style="font-size: 16px; line-height: 1.5;">${message}</p>
        <p style="font-size: 14px; color: #777; margin-top: 20px;">This is an automated message from QTrack Queue Management System. Please do not reply to this email.</p>
      </div>`
    };

    const info = await emailTransporter.sendMail(mailOptions);
    return { success: true, method: 'email', messageId: info.messageId };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, method: 'email', error: error.message };
  }
};

const sendSMS = async (phone, message) => {
  try {
    if (!phone || phone.length < 10) throw new Error('Invalid phone number');

    const result = await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phone
    });

    return { success: true, method: 'sms', messageId: result.sid };
  } catch (error) {
    console.error('Error sending SMS:', error);
    return { success: false, method: 'sms', error: error.message };
  }
};

/**
 * Send web notification via Socket.io
 */
const sendWebNotification = async (userId, notificationData, io) => {
  try {
    if (!io) {
      console.warn('Socket.io instance not available for web notification');
      return { success: false, method: 'web', error: 'Socket.io not available' };
    }

    // Send notification to user's personal room
    io.to(`user-${userId}`).emit('notification', {
      type: 'web-notification',
      data: notificationData,
      timestamp: new Date().toISOString()
    });

    // Also send real-time update
    io.to(`user-${userId}`).emit('queue-update', {
      type: 'notification',
      data: notificationData,
      timestamp: new Date().toISOString()
    });

    console.log(`Web notification sent to user-${userId}:`, notificationData.title);
    return { success: true, method: 'web', data: notificationData };
  } catch (error) {
    console.error('Error sending web notification:', error);
    return { success: false, method: 'web', error: error.message };
  }
};

/**
 * Send bulk notifications to multiple users
 */
const sendBulkNotifications = async (notifications, io) => {
  const results = [];
  //for (const notification of notifications) {
    //const result = await sendNotification({ ...notification, io });
    //results.push({ userId: notification.userId, result });
 // }
  //return results;
};

/**
 * Send queue-wide announcements
 */
const sendQueueAnnouncement = async (queueId, announcement, io) => {
  try {
    if (!io) throw new Error('Socket.io instance not available');

    io.to(`queue-${queueId}`).emit('announcement', {
      type: 'queue-announcement',
      queueId,
      message: announcement.message,
      title: announcement.title || 'Queue Announcement',
      timestamp: new Date().toISOString()
    });

    return { success: true, method: 'announcement' };
  } catch (error) {
    console.error('Error sending queue announcement:', error);
    return { success: false, error: error.message };
  }
};

module.exports = {
  sendNotification,
  sendEmail,
  sendSMS,
  sendWebNotification,
  sendBulkNotifications,
  sendQueueAnnouncement
};