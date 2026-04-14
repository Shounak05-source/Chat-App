const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { sendOTPEmail } = require('../utils/mailer');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const JWT_EXPIRES = '7d';
const OTP_EXPIRY_MINUTES = 10;

function signToken(user) {
  return jwt.sign(
    { userId: user._id, username: user.username, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Generates a random 6-digit number as a string e.g. "048271"
function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ─────────────────────────────────────────────
// STEP 1 — Register: create account + send OTP
// POST /api/auth/register
// ─────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password)
      return res.status(400).json({ message: 'All fields are required' });

    if (!isValidEmail(email))
      return res.status(400).json({ message: 'Please enter a valid email address' });

    if (username.trim().length < 3)
      return res.status(400).json({ message: 'Username must be at least 3 characters' });

    if (password.length < 6)
      return res.status(400).json({ message: 'Password must be at least 6 characters' });

    // Check if email/username already taken
    const existing = await User.findOne({ $or: [{ email }, { username }] });
    if (existing) {
      // If user exists but never verified, allow re-registering (resend OTP)
      if (!existing.isVerified && existing.email === email) {
        const otp = generateOTP();
        existing.otp = await bcrypt.hash(otp, 10); // hash the OTP before storing
        existing.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
        await existing.save();
        await sendOTPEmail(email, otp);
        return res.status(200).json({ message: 'OTP resent', email });
      }
      return res.status(409).json({
        message: existing.email === email ? 'Email already in use' : 'Username taken',
      });
    }

    // Generate OTP
    const otp = generateOTP();
    const hashedOtp = await bcrypt.hash(otp, 10); // never store plain OTP

    // Create user as UNVERIFIED
    await User.create({
      username,
      email,
      password,
      isVerified: false,
      otp: hashedOtp,
      otpExpiresAt: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000),
    });

    // Send OTP email
    await sendOTPEmail(email, otp);

    // Tell the client to show the OTP screen
    res.status(201).json({ message: 'OTP sent', email });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// STEP 2 — Verify OTP: mark verified + issue JWT
// POST /api/auth/verify-otp
// ─────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp)
      return res.status(400).json({ message: 'Email and OTP are required' });

    const user = await User.findOne({ email });
    if (!user)
      return res.status(404).json({ message: 'User not found' });

    if (user.isVerified)
      return res.status(400).json({ message: 'Email already verified' });

    // Check OTP expiry
    if (!user.otpExpiresAt || new Date() > user.otpExpiresAt)
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });

    // Compare submitted OTP against the hashed one in DB
    const isMatch = await bcrypt.compare(otp, user.otp);
    if (!isMatch)
      return res.status(400).json({ message: 'Incorrect OTP. Please try again.' });

    // Mark verified and clear OTP fields
    user.isVerified = true;
    user.otp = null;
    user.otpExpiresAt = null;
    await user.save();

    // Issue JWT — user is now fully registered and logged in
    const token = signToken(user);
    res.json({
      token,
      user: { id: user._id, username: user.username, email: user.email },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// RESEND OTP
// POST /api/auth/resend-otp
// ─────────────────────────────────────────────
router.post('/resend-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email is required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.isVerified) return res.status(400).json({ message: 'Already verified' });

    const otp = generateOTP();
    user.otp = await bcrypt.hash(otp, 10);
    user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    await user.save();

    await sendOTPEmail(email, otp);
    res.json({ message: 'OTP resent successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────────
// LOGIN — only verified accounts can log in
// POST /api/auth/login
// ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res.status(400).json({ message: 'Email and password are required' });

    if (!isValidEmail(email))
      return res.status(400).json({ message: 'Please enter a valid email address' });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    // Block unverified users from logging in
    if (!user.isVerified)
      return res.status(403).json({
        message: 'Email not verified. Please check your inbox.',
        needsVerification: true, // client uses this to redirect to OTP screen
        email,
      });

    const match = await user.comparePassword(password);
    if (!match) return res.status(401).json({ message: 'Invalid credentials' });

    const token = signToken(user);
    res.json({
      token,
      user: { id: user._id, username: user.username, email: user.email },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password -otp');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
