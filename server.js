import express from 'express';
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'crickconnect_local_secret_key_12345';
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = 'cricket_connect';

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Setup static files serving for uploaded files
const publicDir = path.join(__dirname, 'public');
const uploadDir = path.join(publicDir, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, uploadDir); },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

let db;
let client;

async function connectDB() {
  try {
    client = new MongoClient(MONGO_URI);
    await client.connect();
    db = client.db(DB_NAME);
    console.log(`✅ Connected to MongoDB: ${DB_NAME}`);

    // Migration: ensure all Notification docs have read: false if field is missing
    await db.collection('Notification').updateMany(
      { read: { $exists: false } },
      { $set: { read: false } }
    );

    // Seed admin user (always verified)
    const adminEmail = 'admin@cricket.com';
    const adminExists = await db.collection('users').findOne({ email: adminEmail });
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash('prajin@cricket', 10);
      const _id = new ObjectId();
      const adminDoc = {
        _id,
        id: _id.toString(),
        email: adminEmail,
        password: hashedPassword,
        full_name: 'System Admin',
        username: 'admin',
        role: 'admin',
        otp: null,
        verified: true,
        created_date: new Date().toISOString()
      };
      await db.collection('users').insertOne(adminDoc);
      console.log('✅ Seeded admin user: admin@cricket.com / prajin@cricket');
    } else if (!adminExists.verified) {
      await db.collection('users').updateOne({ email: adminEmail }, { $set: { verified: true } });
    }
  } catch (error) {
    console.error('❌ Failed to connect to MongoDB:', error.message);
    process.exit(1);
  }
}
connectDB();

// --- EMAIL CONFIGURATION ---
const EMAIL_USER = process.env.EMAIL_USER || '';
const EMAIL_PASS = process.env.EMAIL_PASS || '';
let transporter = null;

if (EMAIL_USER && EMAIL_PASS) {
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: EMAIL_USER, pass: EMAIL_PASS }
  });
  console.log('📧 Email transporter configured.');
} else {
  console.log('⚠️  No email credentials — OTP will be printed to console.');
}

async function sendOtpEmail(email, otpCode, subject = 'Your CrickConnect OTP') {
  if (!transporter) {
    console.log(`📬 [DEV] OTP for ${email}: ${otpCode}`);
    return;
  }
  try {
    await transporter.sendMail({
      from: `"CrickConnect" <${EMAIL_USER}>`,
      to: email,
      subject,
      text: `Your verification code is: ${otpCode}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0f172a;color:#e2e8f0;border-radius:16px;">
          <div style="text-align:center;margin-bottom:24px;">
            <h2 style="color:#22c55e;margin:0;font-size:24px;letter-spacing:-0.5px;">CrickConnect</h2>
          </div>
          <div style="background:#1e293b;border-radius:12px;padding:24px;">
            <h3 style="color:#f1f5f9;margin-top:0;">${subject}</h3>
            <p style="color:#94a3b8;line-height:1.6;">Use the code below to complete your request. It expires in 10 minutes.</p>
            <div style="text-align:center;margin:28px 0;">
              <span style="display:inline-block;padding:16px 36px;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a;background:#22c55e;border-radius:10px;">${otpCode}</span>
            </div>
            <p style="color:#64748b;font-size:13px;">If you didn't request this, ignore this email.</p>
          </div>
          <p style="text-align:center;color:#334155;font-size:12px;margin-top:20px;">© ${new Date().getFullYear()} CrickConnect</p>
        </div>
      `
    });
  } catch (err) {
    console.error('📧 Email send failed:', err.message);
    console.log(`📬 [FALLBACK] OTP for ${email}: ${otpCode}`);
  }
}

// SSE Clients for real-time subscriptions
let sseClients = [];

function broadcast(entityName, data) {
  const payload = JSON.stringify({ data });
  sseClients.forEach(client => {
    if (client.entityName === entityName) {
      client.res.write(`data: ${payload}\n\n`);
    }
  });
}

// Authentication Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) { req.user = null; return next(); }
  jwt.verify(token, JWT_SECRET, (err, user) => {
    req.user = err ? null : user;
    next();
  });
}

function requireAuth(req, res, next) {
  authenticateToken(req, res, () => {
    if (!req.user) return res.status(401).json({ message: 'Authentication required' });
    next();
  });
}

// --- AUTHENTICATION ENDPOINTS ---

// Register
app.post('/api/auth/register', async (req, res) => {
  const { email, password, fullName } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });
  if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });

  try {
    const collection = db.collection('users');
    const existing = await collection.findOne({ email: email.toLowerCase().trim() });
    if (existing) return res.status(400).json({ message: 'An account with this email already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const username = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_');
    const displayName = fullName?.trim() || username;
    const userCount = await collection.countDocuments();
    const role = userCount === 0 ? 'admin' : 'user';
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    const _id = new ObjectId();
    const userDoc = {
      _id,
      id: _id.toString(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      full_name: displayName,
      username,
      role,
      otp,
      verified: false,
      created_date: new Date().toISOString()
    };

    await collection.insertOne(userDoc);
    await sendOtpEmail(userDoc.email, otp, 'Verify your CrickConnect account');
    res.json({ message: 'Account created! Check your email for the verification code.' });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: 'Registration failed. Please try again.' });
  }
});

// Verify OTP (email verification)
app.post('/api/auth/verify-otp', async (req, res) => {
  const { email, otpCode } = req.body;
  if (!email || !otpCode) return res.status(400).json({ message: 'Email and code are required' });

  try {
    const collection = db.collection('users');
    const user = await collection.findOne({ email: email.toLowerCase().trim() });

    if (!user) return res.status(400).json({ message: 'Account not found' });
    if (user.otp !== otpCode) return res.status(400).json({ message: 'Invalid verification code' });

    // Mark as verified & clear OTP
    await collection.updateOne(
      { _id: user._id },
      { $set: { verified: true }, $unset: { otp: '' } }
    );

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password, otp, ...safeUser } = user;
    safeUser.verified = true;
    res.json({ access_token: token, user: safeUser });
  } catch (error) {
    console.error('OTP verify error:', error);
    res.status(500).json({ message: 'Verification failed' });
  }
});

// Resend OTP
app.post('/api/auth/resend-otp', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email is required' });

  try {
    const collection = db.collection('users');
    const user = await collection.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (user.verified) return res.status(400).json({ message: 'Account is already verified' });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await collection.updateOne({ _id: user._id }, { $set: { otp } });
    await sendOtpEmail(user.email, otp, 'Your new CrickConnect verification code');
    res.json({ message: 'Verification code resent. Check your email.' });
  } catch (error) {
    console.error('Resend OTP error:', error);
    res.status(500).json({ message: 'Failed to resend code' });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });

  try {
    const collection = db.collection('users');
    const user = await collection.findOne({ email: email.toLowerCase().trim() });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.verified) {
      // Resend OTP silently and tell user to verify
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      await collection.updateOne({ _id: user._id }, { $set: { otp } });
      await sendOtpEmail(user.email, otp, 'Complete your CrickConnect registration');
      return res.status(403).json({
        message: 'Please verify your email first. A new code has been sent.',
        needsVerification: true,
        email: user.email
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password: _, otp, ...safeUser } = user;
    res.json({ access_token: token, user: safeUser });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Login failed. Please try again.' });
  }
});

// Get current user
app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await db.collection('users').findOne({ id: req.user.id });
    if (!user) return res.status(404).json({ message: 'User not found' });
    const { password, otp, ...safeUser } = user;
    res.json(safeUser);
  } catch {
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Update user profile (password change etc.)
app.put('/api/auth/profile', requireAuth, async (req, res) => {
  const { full_name, username, currentPassword, newPassword } = req.body;
  try {
    const user = await db.collection('users').findOne({ id: req.user.id });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const updates = {};
    if (full_name) updates.full_name = full_name;
    if (username) updates.username = username;

    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ message: 'Current password is required' });
      const valid = await bcrypt.compare(currentPassword, user.password);
      if (!valid) return res.status(400).json({ message: 'Current password is incorrect' });
      if (newPassword.length < 6) return res.status(400).json({ message: 'New password must be at least 6 characters' });
      updates.password = await bcrypt.hash(newPassword, 10);
    }

    await db.collection('users').updateOne({ id: req.user.id }, { $set: updates });
    const updated = await db.collection('users').findOne({ id: req.user.id });
    const { password, otp, ...safeUser } = updated;
    res.json(safeUser);
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ message: 'Update failed' });
  }
});

// Reset Password Request
app.post('/api/auth/reset-password-request', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email is required' });
  try {
    const user = await db.collection('users').findOne({ email: email.toLowerCase().trim() });
    if (user) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
      await db.collection('users').updateOne(
        { id: user.id },
        { $set: { reset_otp: otpCode, reset_otp_expiry: otpExpiry } }
      );
      await sendOtpEmail(email, otpCode, 'CrickConnect — Password Reset Code');
    }
    res.json({ message: 'If an account exists, a reset code has been sent.' });
  } catch (error) {
    console.error('Reset password request error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Reset Password
app.post('/api/auth/reset-password', async (req, res) => {
  const { email, otp, newPassword } = req.body;
  if (!email || !otp || !newPassword) return res.status(400).json({ message: 'Email, code, and new password are required' });
  if (newPassword.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });

  try {
    const user = await db.collection('users').findOne({ email: email.toLowerCase().trim() });
    if (!user || !user.reset_otp || user.reset_otp !== otp) {
      return res.status(400).json({ message: 'Invalid or expired reset code' });
    }
    if (user.reset_otp_expiry && new Date(user.reset_otp_expiry) < new Date()) {
      return res.status(400).json({ message: 'Reset code has expired. Please request a new one.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.collection('users').updateOne(
      { id: user.id },
      { $set: { password: hashedPassword, verified: true }, $unset: { reset_otp: '', reset_otp_expiry: '' } }
    );
    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// --- FILE UPLOAD ---
app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
  res.json({ file_url: `/uploads/${req.file.filename}` });
});

// --- SSE SUBSCRIPTION ---
app.get('/api/entities/:entityName/subscribe', (req, res) => {
  const { entityName } = req.params;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const client = { entityName, res };
  sseClients.push(client);
  req.on('close', () => { sseClients = sseClients.filter(c => c !== client); });
});

// --- GENERIC ENTITY ENDPOINTS ---

// Query
app.post('/api/entities/:entityName/query', authenticateToken, async (req, res) => {
  const { entityName } = req.params;
  const { filter, sort, limit, offset } = req.body;
  const actualCollection = entityName === 'User' ? 'users' : entityName;

  try {
    const collection = db.collection(actualCollection);
    let cursor = collection.find(filter || {});

    if (sort) {
      const isDesc = sort.startsWith('-');
      const fieldName = isDesc ? sort.substring(1) : sort;
      cursor = cursor.sort({ [fieldName]: isDesc ? -1 : 1 });
    } else {
      cursor = cursor.sort({ created_date: -1 });
    }

    if (offset) cursor = cursor.skip(parseInt(offset));
    if (limit) cursor = cursor.limit(parseInt(limit));

    const results = await cursor.toArray();
    const mapped = results.map(doc => {
      const { password, otp, reset_otp, reset_otp_expiry, ...safeDoc } = doc;
      safeDoc.id = doc._id.toString();
      return safeDoc;
    });

    res.json(mapped);
  } catch (error) {
    console.error(`Query failed for ${entityName}:`, error.message);
    res.status(500).json({ message: 'Query failed' });
  }
});

// Get single
app.get('/api/entities/:entityName/:id', authenticateToken, async (req, res) => {
  const { entityName, id } = req.params;
  const actualCollection = entityName === 'User' ? 'users' : entityName;

  try {
    const collection = db.collection(actualCollection);
    let doc;
    if (ObjectId.isValid(id)) {
      doc = await collection.findOne({ $or: [{ _id: new ObjectId(id) }, { id }] });
    } else {
      doc = await collection.findOne({ id });
    }

    if (!doc) return res.status(404).json({ message: `${entityName} not found` });
    const { password, otp, reset_otp, reset_otp_expiry, ...safeDoc } = doc;
    safeDoc.id = doc._id.toString();
    res.json(safeDoc);
  } catch (error) {
    console.error(`Get failed for ${entityName}:`, error.message);
    res.status(500).json({ message: 'Fetch failed' });
  }
});

// Create
app.post('/api/entities/:entityName', requireAuth, async (req, res) => {
  const { entityName } = req.params;
  const actualCollection = entityName === 'User' ? 'users' : entityName;

  try {
    const collection = db.collection(actualCollection);
    const docData = { ...req.body };
    const _id = new ObjectId();
    docData._id = _id;
    docData.id = _id.toString();
    docData.created_date = new Date().toISOString();
    docData.created_by_id = req.user.id;

    // Ensure notifications always have read: false by default
    if (entityName === 'Notification' && docData.read === undefined) {
      docData.read = false;
    }

    await collection.insertOne(docData);

    if (entityName === 'Profile' && docData.display_name) {
      await db.collection('users').updateOne(
        { id: req.user.id },
        { $set: { full_name: docData.display_name } }
      );
    }

    const { password, otp, ...safeDoc } = docData;
    broadcast(entityName, safeDoc);
    res.status(201).json(safeDoc);
  } catch (error) {
    console.error(`Create failed for ${entityName}:`, error.message);
    res.status(500).json({ message: 'Creation failed' });
  }
});

// Update
app.put('/api/entities/:entityName/:id', requireAuth, async (req, res) => {
  const { entityName, id } = req.params;
  const actualCollection = entityName === 'User' ? 'users' : entityName;

  try {
    const collection = db.collection(actualCollection);
    const updateData = { ...req.body };
    delete updateData._id;
    delete updateData.id;
    updateData.updated_date = new Date().toISOString();

    let query = ObjectId.isValid(id)
      ? { $or: [{ _id: new ObjectId(id) }, { id }] }
      : { id };

    const result = await collection.findOneAndUpdate(
      query,
      { $set: updateData },
      { returnDocument: 'after' }
    );

    const updatedDoc = result || await collection.findOne(query);
    if (!updatedDoc) return res.status(404).json({ message: `${entityName} not found` });

    if (entityName === 'Profile' && updateData.display_name) {
      await db.collection('users').updateOne(
        { id: req.user.id },
        { $set: { full_name: updateData.display_name } }
      );
    }

    const { password, otp, reset_otp, reset_otp_expiry, ...safeDoc } = updatedDoc;
    safeDoc.id = updatedDoc._id.toString();
    broadcast(entityName, safeDoc);
    res.json(safeDoc);
  } catch (error) {
    console.error(`Update failed for ${entityName}:`, error.message);
    res.status(500).json({ message: 'Update failed' });
  }
});

// Delete
app.delete('/api/entities/:entityName/:id', requireAuth, async (req, res) => {
  const { entityName, id } = req.params;
  const actualCollection = entityName === 'User' ? 'users' : entityName;

  try {
    const collection = db.collection(actualCollection);
    const query = ObjectId.isValid(id)
      ? { $or: [{ _id: new ObjectId(id) }, { id }] }
      : { id };

    const docToDelete = await collection.findOne(query);
    if (!docToDelete) return res.status(404).json({ message: `${entityName} not found` });

    await collection.deleteOne(query);

    if (entityName === 'User') {
      const userStringId = docToDelete.id || docToDelete._id.toString();
      await Promise.all([
        db.collection('Profile').deleteMany({ created_by_id: userStringId }),
        db.collection('PlayerCareerStats').deleteMany({ user_id: userStringId }),
        db.collection('TeamMember').deleteMany({ user_id: userStringId }),
        db.collection('TeamJoinRequest').deleteMany({ user_id: userStringId }),
      ]);
    }

    broadcast(entityName, { id: docToDelete._id.toString(), deleted: true });
    res.json({ message: 'Deleted successfully' });
  } catch (error) {
    console.error(`Delete failed for ${entityName}:`, error.message);
    res.status(500).json({ message: 'Deletion failed' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', db: db ? 'connected' : 'disconnected', timestamp: new Date().toISOString() });
});

// ── POST-MATCH STATS CALCULATION ───────────────────────────────
app.post('/api/matches/:matchId/calculate-stats', requireAuth, async (req, res) => {
  const { matchId } = req.params;
  try {
    const match = await db.collection('Match').findOne({ $or: [{ _id: new ObjectId(matchId) }, { id: matchId }] });
    if (!match) return res.status(404).json({ message: 'Match not found' });

    const innings = await db.collection('Innings').find({ match_id: matchId }).toArray();
    if (innings.length === 0) return res.json({ message: 'No innings found' });

    const inningsIds = innings.map(i => i.id || i._id.toString());
    const ballEvents = await db.collection('BallEvent').find({ innings_id: { $in: inningsIds } }).toArray();

    // Helper: compute batting stats from events for a specific innings
    const computeBatting = (events) => {
      const stats = {};
      events.forEach(b => {
        const bid = b.batsman_id;
        if (!bid) return;
        if (!stats[bid]) stats[bid] = { runs: 0, balls: 0, fours: 0, sixes: 0, dismissed: false, wicketType: null };
        const s = stats[bid];
        if (!['wide', 'bye', 'leg_bye'].includes(b.event_type)) s.runs += (b.runs || 0);
        if (!['wide', 'no_ball'].includes(b.event_type)) s.balls++;
        if (!['wide', 'no_ball', 'bye', 'leg_bye', 'wicket'].includes(b.event_type)) {
          if (b.runs === 4) s.fours++;
          if (b.runs === 6) s.sixes++;
        }
        if (b.event_type === 'wicket' && b.dismissed_batsman_id === bid) {
          s.dismissed = true;
          s.wicketType = b.wicket_type || 'out';
        }
      });
      return stats;
    };

    // Helper: compute bowling stats
    const computeBowling = (events) => {
      const stats = {};
      const oversByBowler = {};
      events.forEach(b => {
        const bid = b.bowler_id;
        if (!bid) return;
        if (!stats[bid]) { stats[bid] = { balls: 0, runs: 0, wickets: 0, maidens: 0 }; oversByBowler[bid] = {}; }
        const s = stats[bid];
        if (!['bye', 'leg_bye'].includes(b.event_type)) s.runs += (b.runs || 0);
        if (!['wide', 'no_ball'].includes(b.event_type)) {
          s.balls++;
          const ovKey = b.over_number;
          if (!oversByBowler[bid][ovKey]) oversByBowler[bid][ovKey] = { runs: 0, wickets: 0 };
          if (!['bye', 'leg_bye'].includes(b.event_type)) oversByBowler[bid][ovKey].runs += (b.runs || 0);
        }
        if (b.event_type === 'wicket' && !['run_out', 'handled_ball', 'obstructing_field'].includes(b.wicket_type)) s.wickets++;
      });
      // Count maiden overs
      Object.keys(oversByBowler).forEach(bid => {
        const overs = oversByBowler[bid];
        Object.values(overs).forEach(ov => { if (ov.runs === 0) stats[bid].maidens++; });
      });
      return stats;
    };

    // Clear existing stats for this match
    await Promise.all([
      db.collection('BattingStats').deleteMany({ match_id: matchId }),
      db.collection('BowlingStats').deleteMany({ match_id: matchId }),
    ]);

    const allPlayerIds = new Set();
    const playerMatchStats = {};

    for (const inn of innings) {
      const innId = inn.id || inn._id.toString();
      const events = ballEvents.filter(b => b.innings_id === innId);

      const batStats = computeBatting(events);
      const bowlStats = computeBowling(events);

      // Determine team members
      const membersA = await db.collection('TeamMember').find({ team_id: match.team_a_id }).toArray();
      const membersB = await db.collection('TeamMember').find({ team_id: match.team_b_id }).toArray();
      const battingTeamIds = inn.batting_team_id === match.team_a_id
        ? membersA.map(m => m.user_id) : membersB.map(m => m.user_id);
      const bowlingTeamIds = inn.bowling_team_id === match.team_a_id
        ? membersA.map(m => m.user_id) : membersB.map(m => m.user_id);

      // Persist BattingStats
      for (const [uid, s] of Object.entries(batStats)) {
        allPlayerIds.add(uid);
        if (!playerMatchStats[uid]) playerMatchStats[uid] = { batted: false, bowled: false, batRuns: 0, batBalls: 0, batFours: 0, batSixes: 0, notOut: false, wickets: 0, runsConceded: 0, ballsBowled: 0, maidens: 0, team_id: battingTeamIds.includes(uid) ? inn.batting_team_id : inn.bowling_team_id };
        playerMatchStats[uid].batted = true;
        playerMatchStats[uid].batRuns = s.runs;
        playerMatchStats[uid].batBalls = s.balls;
        playerMatchStats[uid].batFours = s.fours;
        playerMatchStats[uid].batSixes = s.sixes;
        playerMatchStats[uid].notOut = !s.dismissed;

        const _id = new ObjectId();
        await db.collection('BattingStats').insertOne({
          _id, id: _id.toString(),
          match_id: matchId, innings_id: innId, user_id: uid,
          runs: s.runs, balls_faced: s.balls, fours: s.fours, sixes: s.sixes,
          dismissal_type: s.wicketType, is_not_out: !s.dismissed,
          created_date: new Date().toISOString(),
        });
      }

      // Persist BowlingStats
      for (const [uid, s] of Object.entries(bowlStats)) {
        allPlayerIds.add(uid);
        const overs = Math.floor(s.balls / 6);
        const rem = s.balls % 6;
        if (!playerMatchStats[uid]) playerMatchStats[uid] = { batted: false, bowled: false, batRuns: 0, batBalls: 0, batFours: 0, batSixes: 0, notOut: false, wickets: 0, runsConceded: 0, ballsBowled: 0, maidens: 0, team_id: bowlingTeamIds.includes(uid) ? inn.bowling_team_id : inn.batting_team_id };
        playerMatchStats[uid].bowled = true;
        playerMatchStats[uid].wickets += s.wickets;
        playerMatchStats[uid].runsConceded += s.runs;
        playerMatchStats[uid].ballsBowled += s.balls;
        playerMatchStats[uid].maidens += s.maidens;

        const _id = new ObjectId();
        await db.collection('BowlingStats').insertOne({
          _id, id: _id.toString(),
          match_id: matchId, innings_id: innId, user_id: uid,
          overs_bowled: `${overs}.${rem}`, balls_bowled: s.balls,
          runs_conceded: s.runs, wickets: s.wickets, maidens: s.maidens,
          created_date: new Date().toISOString(),
        });
      }
    }

    // Determine winner
    let winnerTeamId = match.winner_team_id || null;
    let resultDesc = match.result_description || '';
    if (innings.length === 2) {
      const inn1 = innings.find(i => i.innings_number === 1);
      const inn2 = innings.find(i => i.innings_number === 2);
      if (inn1 && inn2 && !winnerTeamId) {
        if (inn2.total_runs > inn1.total_runs) {
          winnerTeamId = inn2.batting_team_id;
          const wktsLeft = 10 - (inn2.total_wickets || 0);
          resultDesc = `${winnerTeamId} won by ${wktsLeft} wicket${wktsLeft !== 1 ? 's' : ''}`;
        } else if (inn1.total_runs > inn2.total_runs) {
          winnerTeamId = inn1.batting_team_id;
          const runsDiff = inn1.total_runs - inn2.total_runs;
          resultDesc = `${winnerTeamId} won by ${runsDiff} run${runsDiff !== 1 ? 's' : ''}`;
        } else {
          resultDesc = 'Match tied';
        }
      }
    }

    // Update PlayerCareerStats for all players
    const allTeamMembers = await Promise.all([
      db.collection('TeamMember').find({ team_id: match.team_a_id }).toArray(),
      db.collection('TeamMember').find({ team_id: match.team_b_id }).toArray(),
    ]);
    const teamAIds = new Set(allTeamMembers[0].map(m => m.user_id));
    const teamBIds = new Set(allTeamMembers[1].map(m => m.user_id));

    for (const uid of allPlayerIds) {
      const pms = playerMatchStats[uid] || {};
      const isWinner = winnerTeamId && (
        (teamAIds.has(uid) && match.team_a_id === winnerTeamId) ||
        (teamBIds.has(uid) && match.team_b_id === winnerTeamId)
      );

      const existing = await db.collection('PlayerCareerStats').findOne({ user_id: uid });
      if (existing) {
        const newMatches = (existing.matches_played || 0) + 1;
        const newInnings = (existing.innings_batted || 0) + (pms.batted ? 1 : 0);
        const newRuns = (existing.total_runs || 0) + (pms.batRuns || 0);
        const newBalls = (existing.total_balls_faced || 0) + (pms.batBalls || 0);
        const newFours = (existing.total_fours || 0) + (pms.batFours || 0);
        const newSixes = (existing.total_sixes || 0) + (pms.batSixes || 0);
        const newNotOuts = (existing.not_outs || 0) + (pms.notOut ? 1 : 0);
        const newWickets = (existing.total_wickets || 0) + (pms.wickets || 0);
        const newRunsConceded = (existing.total_runs_conceded || 0) + (pms.runsConceded || 0);
        const newBallsBowled = (existing.total_balls_bowled || 0) + (pms.ballsBowled || 0);
        const newMaidens = (existing.total_maidens || 0) + (pms.maidens || 0);
        const newWins = (existing.matches_won || 0) + (isWinner ? 1 : 0);
        const newLosses = (existing.matches_lost || 0) + (!isWinner && winnerTeamId ? 1 : 0);
        const dismissals = newInnings - newNotOuts;
        const batAvg = dismissals > 0 ? parseFloat((newRuns / dismissals).toFixed(2)) : newRuns;
        const batSR = newBalls > 0 ? parseFloat(((newRuns / newBalls) * 100).toFixed(2)) : 0;
        const overs = newBallsBowled / 6;
        const bowlEco = overs > 0 ? parseFloat((newRunsConceded / overs).toFixed(2)) : 0;
        const bowlAvg = newWickets > 0 ? parseFloat((newRunsConceded / newWickets).toFixed(2)) : 0;
        const newHighest = Math.max(existing.highest_score || 0, pms.batRuns || 0);

        await db.collection('PlayerCareerStats').updateOne(
          { user_id: uid },
          { $set: {
            matches_played: newMatches, innings_batted: newInnings,
            total_runs: newRuns, total_balls_faced: newBalls, total_fours: newFours, total_sixes: newSixes,
            highest_score: newHighest, not_outs: newNotOuts, batting_average: batAvg, batting_strike_rate: batSR,
            total_balls_bowled: newBallsBowled, total_maidens: newMaidens, total_wickets: newWickets,
            total_runs_conceded: newRunsConceded, bowling_economy: bowlEco, bowling_average: bowlAvg,
            matches_won: newWins, matches_lost: newLosses,
            win_percentage: newMatches > 0 ? parseFloat(((newWins / newMatches) * 100).toFixed(1)) : 0,
            updated_date: new Date().toISOString(),
          }}
        );
      } else {
        const _id = new ObjectId();
        const dismissals = (pms.batted ? 1 : 0) - (pms.notOut ? 1 : 0);
        const batAvg = dismissals > 0 ? parseFloat(((pms.batRuns || 0) / dismissals).toFixed(2)) : (pms.batRuns || 0);
        const batSR = (pms.batBalls || 0) > 0 ? parseFloat((((pms.batRuns || 0) / (pms.batBalls || 0)) * 100).toFixed(2)) : 0;
        const overs = (pms.ballsBowled || 0) / 6;
        const bowlEco = overs > 0 ? parseFloat(((pms.runsConceded || 0) / overs).toFixed(2)) : 0;
        const bowlAvg = (pms.wickets || 0) > 0 ? parseFloat(((pms.runsConceded || 0) / (pms.wickets || 0)).toFixed(2)) : 0;

        await db.collection('PlayerCareerStats').insertOne({
          _id, id: _id.toString(), user_id: uid,
          matches_played: 1, innings_batted: pms.batted ? 1 : 0,
          total_runs: pms.batRuns || 0, total_balls_faced: pms.batBalls || 0,
          total_fours: pms.batFours || 0, total_sixes: pms.batSixes || 0,
          highest_score: pms.batRuns || 0, not_outs: pms.notOut ? 1 : 0,
          batting_average: batAvg, batting_strike_rate: batSR,
          total_balls_bowled: pms.ballsBowled || 0, total_maidens: pms.maidens || 0,
          total_wickets: pms.wickets || 0, total_runs_conceded: pms.runsConceded || 0,
          bowling_economy: bowlEco, bowling_average: bowlAvg,
          matches_won: isWinner ? 1 : 0, matches_lost: !isWinner && winnerTeamId ? 1 : 0,
          win_percentage: isWinner ? 100 : 0,
          created_date: new Date().toISOString(), updated_date: new Date().toISOString(),
        });
      }
    }

    res.json({ message: 'Stats calculated successfully', players: allPlayerIds.size, innings: innings.length });
  } catch (error) {
    console.error('Stats calculation error:', error);
    res.status(500).json({ message: 'Failed to calculate stats', error: error.message });
  }
});

// ── Production static file serving ────────────────────────────
// In production the React app is pre-built into ./dist by `npm run build`.
// Express serves those files and falls back to index.html for all
// non-API routes so that React Router handles client-side navigation.
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`🚀 CrickConnect API running on port ${PORT}`);
});
