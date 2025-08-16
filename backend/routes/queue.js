// backend/routes/queue.js
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Queue = require('../models/Queue');
const QueueEntry = require('../models/QueueEntry');
const User = require('../models/User');
const OTP = require('../models/OTP');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');
const { sendNotification } = require('../utils/notifications');

// Helper to validate IDs
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

// PUBLIC or PROTECTED: Get all queues with stats (used by joinQueue.js)
router.get('/', verifyToken, async (req, res) => {
  try {
    const queues = await Queue.find().lean();

    const enrichedQueues = await Promise.all(queues.map(async (queue) => {
      const activeCount = await QueueEntry.countDocuments({
        queueId: queue._id,
        status: { $in: ['joined', 'otp_sent', 'verified', 'active'] }
      });

      return {
        ...queue,
        stats: {
          activeEntries: activeCount,
          averageWaitTime: (queue.averageServiceTime || 5) * activeCount
        }
      };
    }));

    res.json({ success: true, data: enrichedQueues });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch queues' });
  }
});


// USER: My entries 
router.get('/my-entries', verifyToken, async (req, res) => {
  try {
    //console.log('=== MY-ENTRIES DEBUG ===');
    //console.log('User ID from token:', req.user.id);
    //console.log('User ID type:', typeof req.user.id);

    // First, let's check all entries for this user (no status filter)
    const allUserEntries = await QueueEntry.find({ 
      userId: req.user.id 
    }).populate('queueId', 'name description currentToken status averageServiceTime');

    //console.log(`Found ${allUserEntries.length} total entries for user`);
    
    // Log each entry for debugging
    allUserEntries.forEach((entry, index) => {
      console.log(`Entry ${index + 1}:`, {
        _id: entry._id,
        tokenNumber: entry.tokenNumber,
        status: entry.status,
        queueName: entry.queueId?.name,
        createdAt: entry.createdAt
      });
    });

    // Now filter for active entries with expanded status list
    const activeStatuses = [
      'pending', 'joined', 'otp_sent', 'verified', 'active', 'waiting',
      // Add more possible statuses that should be considered "active"
      'in_queue', 'queued', 'ready', 'notified'
    ];

   const entries = allUserEntries.filter(
  e => activeStatuses.includes(e.status)
);

const completed = allUserEntries.filter(e => ['completed', 'verified'].includes(e.status)).length;
const cancelled = allUserEntries.filter(e => e.status === 'cancelled').length;
const noShow = allUserEntries.filter(e => e.status === 'no_show').length;


// If no active entries, return early
if (entries.length === 0) {
  return res.json({
    success: true,
    data: [],
    stats: {
      completed,
      cancelled,
      noShow
    }
  });
}

// Prepare active entry data
const data = await Promise.all(entries.map(async (entry) => {
  const tokensAway = Math.max(0, entry.tokenNumber - (entry.queueId?.currentToken || 0));
  
  let otp = null;
  if (['otp_sent', 'joined', 'verified'].includes(entry.status)) {
    const otpRecord = await OTP.findOne({ 
      userId: req.user.id, 
      queueId: entry.queueId._id 
    }).sort({ createdAt: -1 });
    otp = otpRecord ? otpRecord.otp : null;
  }

  return {
    _id: entry._id,
    queueId: entry.queueId,
    customerId: { name: req.user.name, phone: req.user.phone },
    tokenNumber: entry.tokenNumber,
    status: entry.status,
    position: tokensAway,
    otp: otp,
    tokensAway: tokensAway,
    estimatedWaitTime: tokensAway * (entry.queueId?.averageServiceTime || 5),
    createdAt: entry.createdAt
  };
}));

// ✅ NOW it's safe to send the response
res.json({
  success: true,
  data,
  stats: {
    completed,
    cancelled,
    noShow
  }
});


    // Count completed, cancelled, no-show from allUserEntries
    


  } catch (err) {
    console.error('Error in /my-entries:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ADMIN: Get all entries (for admin view)
router.get('/all-entries', verifyToken, isAdmin, async (req, res) => {
  try {
    console.log('Admin fetching all entries');

    const entries = await QueueEntry.find({
      status: { $in: ['pending', 'joined', 'otp_sent', 'verified', 'active', 'waiting'] }
    })
    .populate('queueId', 'name description currentToken status averageServiceTime')
    .populate('userId', 'name phone email')
    .sort({ createdAt: -1 });

    const data = await Promise.all(entries.map(async (entry) => {
      // Safeguard against orphaned entries
      if (!entry.queueId || !entry.userId) {
        console.warn('Skipping entry with missing queueId or userId:', entry._id);
        return null;
      }

      const tokensAway = Math.max(0, entry.tokenNumber - (entry.queueId.currentToken || 0));

      let otp = null;
      if (entry.status === 'otp_sent') {
        try {
          const otpRecord = await OTP.findOne({ 
            userId: entry.userId._id, 
            queueId: entry.queueId._id 
          }).sort({ createdAt: -1 });
          otp = otpRecord ? otpRecord.otp : null;
        } catch (err) {
          console.error('OTP lookup failed for entry:', entry._id, err.message);
        }
      }

      return {
        _id: entry._id,
        queueId: entry.queueId,
        customerId: entry.userId,
        tokenNumber: entry.tokenNumber,
        status: entry.status,
        position: tokensAway,
        otp: otp,
        tokensAway: tokensAway,
        estimatedWaitTime: tokensAway * (entry.queueId.averageServiceTime || 5),
        createdAt: entry.createdAt
      };
    }));

    res.json({ success: true, data: data.filter(e => e !== null) });
  } catch (err) {
    console.error('Error in /all-entries:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});


// ADMIN: Get single queue
router.get('/:id', async (req, res) => {
  if (!isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid ID' });
  const queue = await Queue.findById(req.params.id);
  if (!queue) return res.status(404).json({ success: false, error: 'Queue not found' });
  res.json({ success: true, data: queue });
});

// ADMIN: Update queue
router.put('/:id', verifyToken, isAdmin, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const { currentToken, stats, createdBy, createdAt, ...updates } = req.body;
    const updated = await Queue.findByIdAndUpdate(req.params.id, updates, { new: true });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ADMIN: Delete queue
router.delete('/:id', verifyToken, isAdmin, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid ID' });
    const activeCount = await QueueEntry.countDocuments({
      queueId: req.params.id,
      status: { $in: ['pending', 'joined', 'otp_sent', 'verified', 'active'] }
    });
    if (activeCount > 0) return res.status(400).json({ success: false, error: 'Queue has active users' });

    await Queue.findByIdAndDelete(req.params.id);
    await QueueEntry.deleteMany({ queueId: req.params.id });

    res.json({ success: true, message: 'Queue deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ADMIN: Advance token
router.post('/:id/advance-token', verifyToken, isAdmin, async (req, res) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue || !queue.isOperating()) {
      return res.status(400).json({ success: false, error: 'Queue not active or not found' });
    }

    await queue.advanceToken();

    const nextEntries = await QueueEntry.find({
      queueId: queue._id,
      status: { $in: ['verified', 'joined'] },
      tokenNumber: { $gt: queue.currentToken }
    }).sort({ tokenNumber: 1 }).limit(10).populate('userId', 'name email phone');

    for (const entry of nextEntries) {
      const tokensAway = entry.tokenNumber - queue.currentToken;
      if (tokensAway <= entry.notificationPreference.threshold) {
        await sendNotification({ ...entry._doc, notificationMethod: entry.notificationPreference.method, queueId: queue._id, tokenNumber: entry.tokenNumber, currentToken: queue.currentToken, tokensAway, notificationType: 'threshold' });
        await entry.addNotification('threshold', entry.notificationPreference.method);
      }

      if (entry.tokenNumber === queue.currentToken + 1) {
        await entry.markActive();
        await sendNotification({ ...entry._doc, notificationMethod: entry.notificationPreference.method, queueId: queue._id, tokenNumber: entry.tokenNumber, currentToken: queue.currentToken, tokensAway: 0, notificationType: 'active' });
        await entry.addNotification('active', entry.notificationPreference.method);
      }
    }

    // 🔥 Socket emit
    req.io.to(`queue-${queue._id}`).emit('token-update', {
      currentToken: queue.currentToken,
      nextToken: queue.currentToken + 1
    });

    res.json({ success: true, data: { queue, nextToken: queue.currentToken + 1 } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ADMIN: Stats
router.get('/:id/stats', verifyToken, isAdmin, async (req, res) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue) return res.status(404).json({ success: false, error: 'Queue not found' });

    const today = new Date().toISOString().split('T')[0];
    const activeCount = await QueueEntry.countDocuments({ queueId: req.params.id, status: { $in: ['pending', 'joined', 'otp_sent', 'verified', 'active'] } });

    const dailyStat = queue.stats.dailyStats.find(s => s.date.toISOString().split('T')[0] === today) || { served: 0, noShows: 0, averageWaitTime: 0 };

    res.json({
      success: true,
      data: {
        totalServed: queue.stats.totalServed,
        noShows: queue.stats.noShows,
        averageWaitTime: queue.stats.averageWaitTime,
        todayStats: dailyStat,
        activeEntries: activeCount,
        currentToken: queue.currentToken
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// CRON: Check no-shows
router.post('/check-no-shows', verifyToken, isAdmin, async (req, res) => {
  try {
    const count = await QueueEntry.checkAndMarkNoShows();
    res.json({ success: true, data: { noShowsCount: count } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// USER: Join queue
router.post('/:id/join', verifyToken, async (req, res) => {
  try {
    console.log("Join request body:", req.body);
    console.log("User ID:", req.user.id);
    console.log("Queue ID:", req.params.id);

    const queue = await Queue.findById(req.params.id);
    if (!queue || queue.status !== 'active') {
      console.log("Queue inactive or not found");
      return res.status(400).json({ success: false, error: 'Queue not active or found' });
    }

    const existing = await QueueEntry.findOne({
      queueId: queue._id,
      userId: req.user.id,
      status: { $in: ['pending', 'joined', 'otp_sent', 'verified', 'active'] }
    });

    if (existing) {
      console.log("User already in queue");
      return res.status(400).json({ success: false, error: 'Already in queue' });
    }

    const tokenNumber = await QueueEntry.generateTokenNumber(queue._id);
    console.log("Generated token:", tokenNumber);

    const entry = new QueueEntry({
      userId: req.user.id,
      queueId: queue._id,
      tokenNumber,
      status: queue.requireOtpVerification ? 'otp_sent' : 'joined',
      notificationPreference: {
        method: req.body.notificationMethod || 'web',
        threshold: req.body.notificationThreshold || queue.notificationRules?.defaultThreshold || 5
      }
    });
    await entry.save();
    console.log("Queue entry saved");

    const estimatedWaitTime = await Queue.getEstimatedWaitTime(queue._id, tokenNumber);
    let otp = null;

    if (queue.requireOtpVerification) {
      const otpObj = await OTP.generateOtp(req.user.id, queue._id);
      otp = otpObj.otp;

    await sendNotification({
      userId: req.user.id,
      queueId: queue._id,
      tokenNumber,
      currentToken: queue.currentToken,
      tokensAway: 0,
      notificationMethod: entry.notificationPreference.method,
      notificationType: 'active',
      io: req.io // 👈 this is critical
    });

}


    return res.status(201).json({
      success: true,
      data: {
        tokenNumber,
        estimatedWaitTime,
        otp, // ✅ include the generated OTP
        requireOtpVerification: queue.requireOtpVerification
      }
    });


  } catch (err) {
    console.error("Error in join route:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});


// Cancel token
router.post('/cancel/:entryId', verifyToken, async (req, res) => {
  try {
    const entry = await QueueEntry.findById(req.params.entryId);
    
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    if (entry.userId.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    // Only block final statuses
    if (['cancelled', 'completed', 'no_show', 'served'].includes(entry.status)) {
      return res.status(400).json({ 
        success: false, 
        message: `Cannot cancel token with status: ${entry.status}` 
      });
    }

    entry.status = 'cancelled';
    await entry.save();

    // Clean up OTPs
    await OTP.deleteMany({ userId: req.user.id, queueId: entry.queueId });

    res.json({ success: true, message: 'Token cancelled successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Reschedule token
router.post('/reschedule/:entryId', verifyToken, async (req, res) => {
  try {
    const entry = await QueueEntry.findById(req.params.entryId);
    
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    if (entry.userId.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    // Only block final statuses
    if (['cancelled', 'completed', 'no_show', 'served'].includes(entry.status)) {
      return res.status(400).json({ 
        success: false, 
        message: `Cannot reschedule token with status: ${entry.status}` 
      });
    }

    const queue = await Queue.findById(entry.queueId);
    if (!queue || queue.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Queue not active' });
    }

    // Get new token number
    const lastEntry = await QueueEntry.findOne({ queueId: entry.queueId })
      .sort({ tokenNumber: -1 });
    const newTokenNumber = lastEntry ? lastEntry.tokenNumber + 1 : 1;

    // Update entry
    entry.tokenNumber = newTokenNumber;
    entry.status = queue.requireOtpVerification ? 'otp_sent' : 'joined';
    await entry.save();

    // Generate OTP if needed
    let otp = null;
    if (queue.requireOtpVerification) {
      const otpObj = await OTP.generateOtp(req.user.id, queue._id);
      otp = otpObj.otp;
    }

    res.json({ 
      success: true, 
      message: 'Token rescheduled successfully',
      data: { newTokenNumber, otp }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// USER: Verify OTP
router.post('/:id/verify-otp', verifyToken, async (req, res) => {
  try {
    const entry = await QueueEntry.findOne({ queueId: req.params.id, userId: req.user.id, status: 'otp_sent' });
    if (!entry) return res.status(404).json({ success: false, error: 'OTP not found' });

    const isValid = await OTP.verifyOtp(req.user.id, req.params.id, req.body.otp);
    if (!isValid) {
      await entry.trackOtpAttempt();
      return res.status(400).json({ success: false, error: 'Invalid OTP', attempts: entry.otpAttempts });
    }

    entry.status = 'completed';
    await entry.save();
    await OTP.deleteMany({ userId: entry.userId, queueId: entry.queueId });

    res.json({ success: true, message: 'OTP verified and token marked completed' });


  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
// USER: Verify OTP by entryId (admin interface compatibility)
router.post('/verify-otp/:entryId', verifyToken, async (req, res) => {
  try {
    const entry = await QueueEntry.findById(req.params.entryId);
    if (!entry || entry.status !== 'otp_sent') {
      return res.status(404).json({ success: false, error: 'OTP not found or already verified' });
    }

    const isValid = await OTP.verifyOtp(entry.userId, entry.queueId, req.body.otp);
    if (!isValid) {
      await entry.trackOtpAttempt();
      return res.status(400).json({ success: false, error: 'Invalid OTP', attempts: entry.otpAttempts });
    }

    entry.status = 'completed';
    await entry.save();
    await OTP.deleteMany({ userId: entry.userId, queueId: entry.queueId });

    res.json({ success: true, message: 'OTP verified and token marked completed' });


  } catch (err) {
    console.error('Error in verify-otp/:entryId route:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});




// PUBLIC: Queue status
router.get('/:id/status', async (req, res) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue) return res.status(404).json({ success: false, error: 'Queue not found' });

    const activeCount = await QueueEntry.countDocuments({ queueId: queue._id, status: { $in: ['verified', 'active'] } });

    res.json({
      success: true,
      data: {
        id: queue._id,
        name: queue.name,
        status: queue.status,
        currentToken: queue.currentToken,
        isOperating: queue.isOperating(),
        activeEntries: activeCount,
        averageServiceTime: queue.averageServiceTime,
        estimatedWaitTime: activeCount * queue.averageServiceTime
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
