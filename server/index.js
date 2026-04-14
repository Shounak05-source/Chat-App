require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const authRoutes = require('./routes/auth');
const authMiddleware = require('./middleware/auth');
const Message = require('./models/Message');
const User = require('./models/User');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// GET all users except self (for sidebar list)
app.get('/api/users', authMiddleware, async (req, res) => {
  try {
    const users = await User.find({ _id: { $ne: req.user.userId } })
      .select('_id username')
      .lean();
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET conversation history between two users
app.get('/api/messages/:otherUserId', authMiddleware, async (req, res) => {
  try {
    const myId = req.user.userId;
    const otherId = req.params.otherUserId;
    const roomId = getRoomId(myId, otherId);

    const messages = await Message.find({ room: roomId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ messages: messages.reverse() });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

mongoose
  .connect(process.env.MONGO_URI || 'mongodb://localhost:27017/chatapp')
  .then(() => console.log('✅ MongoDB connected'))
  .catch((err) => console.error('MongoDB error:', err));

// Deterministic room ID from two user IDs (sorted so A↔B = B↔A)
function getRoomId(a, b) {
  return [a.toString(), b.toString()].sort().join('_');
}

// Track online users: userId -> socketId
const onlineUsers = new Map();

// Socket.io auth
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) return next(new Error('No token provided'));
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    socket.user = decoded;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const { userId, username } = socket.user;
  console.log(`🔌 ${username} connected`);

  // Register online presence
  onlineUsers.set(userId.toString(), socket.id);

  // Join a personal room so others can DM this user by userId
  socket.join(userId.toString());

  // Broadcast updated online list to everyone
  io.emit('onlineUsers', Array.from(onlineUsers.keys()));

  // Send a DM to another user
  socket.on('sendDM', async ({ toUserId, content }) => {
    if (!toUserId || !content?.trim()) return;

    const roomId = getRoomId(userId, toUserId);

    try {
      const message = await Message.create({
        content: content.trim(),
        sender: userId,
        senderName: username,
        room: roomId,
        toUser: toUserId,
      });

      const payload = {
        _id: message._id,
        content: message.content,
        sender: userId.toString(),
        senderName: username,
        toUser: toUserId.toString(),
        room: roomId,
        createdAt: message.createdAt,
      };

      // Deliver to recipient's personal room (if online)
      socket.to(toUserId.toString()).emit('newDM', payload);
      // Echo back to sender
      socket.emit('newDM', payload);
    } catch (err) {
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  socket.on('disconnect', () => {
    console.log(`🔌 ${username} disconnected`);
    onlineUsers.delete(userId.toString());
    io.emit('onlineUsers', Array.from(onlineUsers.keys()));
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
