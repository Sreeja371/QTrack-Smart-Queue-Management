// backend/routes/notifications.js
const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification'); // You'll need to create this model
const { verifyToken } = require('../middleware/authMiddleware');

// Get user notifications
router.get('/', verifyToken, async (req, res) => {
  try {
    const { filter = 'all', limit = 50 } = req.query;
    
    let query = { userId: req.user.id };
    
    if (filter === 'unread') {
      query.read = false;
    } else if (filter === 'queue') {
      query.type = { $in: ['queue_update', 'token_ready', 'token_advanced'] };
    } else if (filter === 'system') {
      query.type = { $in: ['system', 'maintenance'] };
    }
    
    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .populate('queueId', 'name');
    
    res.json({ success: true, data: notifications });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mark notification as read
router.patch('/:id/read', verifyToken, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { read: true, readAt: new Date() },
      { new: true }
    );
    
    if (!notification) {
      return res.status(404).json({ success: false, error: 'Notification not found' });
    }
    
    res.json({ success: true, data: notification });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mark all notifications as read
router.patch('/mark-all-read', verifyToken, async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.user.id, read: false },
      { read: true, readAt: new Date() }
    );
    
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get unread count
router.get('/unread-count', verifyToken, async (req, res) => {
  try {
    const count = await Notification.countDocuments({
      userId: req.user.id,
      read: false
    });
    
    res.json({ success: true, count });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;