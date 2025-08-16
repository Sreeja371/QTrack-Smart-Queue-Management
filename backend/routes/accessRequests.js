	// backend/routes/accessRequests.js
const express = require('express');
const router = express.Router();
const AccessRequest = require('../models/AccessRequest');

// POST /api/access-requests
router.post('/', async (req, res) => {
  try {
    const { orgName, contactName, email, phone, message } = req.body;
    if (!orgName || !contactName || !email || !phone) {
      return res.status(400).json({ success: false, error: 'All required fields must be filled' });
    }

    const newRequest = new AccessRequest({ orgName, contactName, email, phone, message });
    await newRequest.save();

    res.status(201).json({ success: true, message: 'Access request submitted' });
  } catch (err) {
    console.error('Error saving access request:', err);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

module.exports = router;
