const express = require('express');
const db = require('../database');
const { generateToken, comparePassword, hashPassword } = require('../middleware/auth');
const router = express.Router();

// Login endpoint
router.post('/login', async (req, res) => {
  const { username, password, role } = req.body;

  if (!username || !password || !role) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  db.get('SELECT * FROM users WHERE username = ? AND role = ?', [username, role], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!comparePassword(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(user);
    
    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        department: user.department,
        usn_number: user.usn_number,
        photo: user.photo
      }
    });
  });
});

// Register endpoint
router.post('/register', async (req, res) => {
  const { username, email, password, role, fullName, phone, department } = req.body;

  if (!username || !email || !password || !role || !fullName) {
    return res.status(400).json({ error: 'All required fields must be filled' });
  }

  // Check if username or email already exists
  db.get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email], (err, existingUser) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    const hashedPassword = hashPassword(password);

    db.run('INSERT INTO users (username, email, password, role, full_name, phone, department) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [username, email, hashedPassword, role, fullName, phone, department], 
      function(err) {
        if (err) {
          return res.status(500).json({ error: 'Failed to create user' });
        }

        const userId = this.lastID;

        // If student, create student record
        if (role === 'student') {
          const rollNumber = 'SJBIT' + Date.now().toString().slice(-6);
          db.run('INSERT INTO students (user_id, roll_number) VALUES (?, ?)', [userId, rollNumber], (err) => {
            if (err) {
              console.error('Error creating student record:', err);
            }
          });
        }

        res.json({ 
          success: true, 
          message: 'Registration successful',
          user: {
            id: userId,
            username,
            role,
            full_name: fullName,
            email,
            phone,
            department
          }
        });
      }
    );
  });
});

// Verify token endpoint
router.get('/verify', (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Token required' });
  }

  const jwt = require('jsonwebtoken');
  const { JWT_SECRET } = require('../middleware/auth');

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    res.json({ valid: true, user });
  });
});

module.exports = router;