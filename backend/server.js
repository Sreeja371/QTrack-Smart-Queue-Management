// backend/server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const dotenv = require('dotenv');
const cron = require('node-cron');

// Load environment variables
dotenv.config();

// Import routes
const authRoutes = require('./routes/auth');
const queueRoutes = require('./routes/queue');

// Import models
const Queue = require('./models/Queue');
const QueueEntry = require('./models/QueueEntry');

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: process.env.FRONTEND_URL || '*', methods: ['GET', 'POST'] }
});
app.use((req, res, next) => {
  req.io = io; // 🔥 Make io available in req
  next();
});


// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files (if needed)
app.use(express.static(path.join(__dirname, '../frontend')));

// Database connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/qtrack')
.then(() => console.log('Connected to MongoDB'))
.catch(err => console.error('MongoDB connection error:', err));

// Socket.io setup
io.on('connection', (socket) => {
  if (process.env.NODE_ENV !== 'production') {
    console.log('New client connected');  
  }

  // Join queue room (for updates on specific queue)
  socket.on('join-queue', (queueId) => {
    socket.join(`queue-${queueId}`);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`Client joined queue-${queueId}`);
    }
  });
  
  // Join user room (for personal notifications)
  socket.on('join-user', (userId) => {
    socket.join(`user-${userId}`);
    if (process.env.NODE_ENV !== 'production') {
      //console.log(`Client joined user-${userId}`);
    }
  });

  socket.on('disconnect', () => {
    if (process.env.NODE_ENV !== 'production') {
      console.log('Client disconnected');
    }
  });
});


// Make io available in request object for routes
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/queues', queueRoutes);
const accessRequests = require('./routes/accessRequests');
app.use('/api/access-requests', accessRequests);


// Root route
app.get('/', (req, res) => {
  res.send('QTrack API is running');
});

// Setup cron jobs
// 1. Check for no-shows every minute
cron.schedule('* * * * *', async () => {
  try {
    const noShowsCount = await QueueEntry.checkAndMarkNoShows();
    if (noShowsCount > 0) {
      console.log(`Marked ${noShowsCount} entries as no-show`);
    }
  } catch (error) {
    console.error('Error checking for no-shows:', error);
  }
});

// 2. Reset queue tokens at midnight if dailyTokenReset is true
cron.schedule('0 0 * * *', async () => {
  try {
    const queues = await Queue.find({ dailyTokenReset: true });
    for(const queue of queues) {
      await queue.resetDailyTokens();
      console.log(`Reset tokens for queue: ${queue.name}`);
      
      // Notify via socket.io that queue tokens have been reset
      io.to(`queue-${queue._id}`).emit('queue-reset', {
        queueId: queue._id,
        message: 'Queue tokens have been reset for a new day'
      });
    }
  } catch (error) {
    console.error('Error resetting daily tokens:', error);
  }
});

app.get('/manageQueues.html', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/manageQueues.html'));
});

app.get('/adminDashboard.html', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/adminDashboard.html'));
});


// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    error: process.env.NODE_ENV === 'production' ? 'Server error' : err.message
  });
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});