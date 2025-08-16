//backend/middleware/authMiddleware.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ✅ Middleware to verify JWT and attach user
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ message: 'Authentication required.' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) return res.status(401).json({ message: 'User not found.' });
        req.user = {
        ...decoded,
        _id: decoded.userId,
        id: decoded.userId,
        role: user.role  // 👈 CRITICAL
      };


    next();
  } catch (error) {
    return res.status(401).json({ message: 'Unauthorized. Invalid or expired token.' });
  }
};

// ✅ Middleware to check for roles
const authorize = (roles = []) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    next();
  };
};

// Export everything needed
module.exports = {
  protect,
  authorize,
  verifyToken: protect,  // alias for consistency
  isAdmin: authorize(['admin'])  // optional alias
};
