const express = require('express');
const db = require('../database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Get student profile
router.get('/profile', authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.get(`
    SELECT u.*, s.id as student_id, s.roll_number, s.room_number, s.guardian_name, s.guardian_phone, s.address 
    FROM users u 
    LEFT JOIN students s ON u.id = s.user_id 
    WHERE u.id = ? AND u.role = 'student'
  `, [userId], (err, row) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    
    if (!row) {
      return res.status(404).json({ error: 'Student profile not found' });
    }
    
    res.json({ 
      success: true, 
      profile: row 
    });
  });
});

// Update student profile - FIXED PHOTO UPLOAD
router.put('/profile', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { phone, guardian_name, guardian_phone, address, photo } = req.body;

  if (!phone) {
    return res.status(400).json({ error: 'Phone number is required' });
  }

  console.log('🔄 Updating profile for user:', userId);
  console.log('📸 Photo data length:', photo ? photo.length : 0);

  // Update user information
  db.run('UPDATE users SET phone = ?, photo = ? WHERE id = ?', 
         [phone, photo || null, userId], function(err) {
    if (err) {
      console.error('❌ Error updating user:', err);
      return res.status(500).json({ error: 'Database error updating user information' });
    }

    // Update student information
    db.run(`UPDATE students SET guardian_name = ?, guardian_phone = ?, address = ? WHERE user_id = ?`, 
           [guardian_name || null, guardian_phone || null, address || null, userId], function(err) {
      if (err) {
        console.error('❌ Error updating student:', err);
        return res.status(500).json({ error: 'Database error updating student information' });
      }
      
      console.log('✅ Profile updated successfully for user:', userId);
      res.json({ 
        success: true, 
        message: 'Profile updated successfully' 
      });
    });
  });
});

// Get student complaints
router.get('/complaints', authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.all(`
    SELECT c.* 
    FROM complaints c
    JOIN students s ON c.student_id = s.id
    WHERE s.user_id = ?
    ORDER BY c.created_at DESC
  `, [userId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Submit complaint
router.post('/complaint', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { title, description, category } = req.body;

  if (!title || !description || !category) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  // Get student ID from user ID
  db.get('SELECT id FROM students WHERE user_id = ?', [userId], (err, student) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    
    if (!student) {
      return res.status(404).json({ error: 'Student profile not found' });
    }

    db.run('INSERT INTO complaints (student_id, title, description, category) VALUES (?, ?, ?, ?)',
      [student.id, title, description, category], function(err) {
        if (err) {
          return res.status(500).json({ error: 'Failed to submit complaint' });
        }
        res.json({ 
          success: true, 
          message: 'Complaint submitted successfully', 
          id: this.lastID 
        });
      }
    );
  });
});

// Get student leave requests
router.get('/leave-requests', authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.all(`
    SELECT lr.* 
    FROM leave_requests lr
    JOIN students s ON lr.student_id = s.id
    WHERE s.user_id = ?
    ORDER BY lr.created_at DESC
  `, [userId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Submit leave request
router.post('/leave-request', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { reason, startDate, endDate, emergencyContact } = req.body;

  if (!reason || !startDate || !endDate) {
    return res.status(400).json({ error: 'Reason, start date, and end date are required' });
  }

  // Get student ID from user ID
  db.get('SELECT id FROM students WHERE user_id = ?', [userId], (err, student) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    
    if (!student) {
      return res.status(404).json({ error: 'Student profile not found' });
    }

    db.run('INSERT INTO leave_requests (student_id, reason, start_date, end_date, emergency_contact) VALUES (?, ?, ?, ?, ?)',
      [student.id, reason, startDate, endDate, emergencyContact || ''], function(err) {
        if (err) {
          return res.status(500).json({ error: 'Failed to submit leave request' });
        }
        res.json({ 
          success: true, 
          message: 'Leave request submitted successfully', 
          id: this.lastID 
        });
      }
    );
  });
});

// Get student fees
router.get('/fees', authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.all(`
    SELECT f.* 
    FROM fees f
    JOIN students s ON f.student_id = s.id
    WHERE s.user_id = ?
    ORDER BY f.due_date DESC
  `, [userId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Pay fee
router.post('/pay-fee', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { fee_id, payment_method, transaction_id } = req.body;

  if (!fee_id) {
    return res.status(400).json({ error: 'Fee ID is required' });
  }

  // Get student ID
  db.get('SELECT id FROM students WHERE user_id = ?', [userId], (err, student) => {
    if (err || !student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Verify fee belongs to student
    db.get('SELECT * FROM fees WHERE id = ? AND student_id = ?', [fee_id, student.id], (err, fee) => {
      if (err || !fee) {
        return res.status(404).json({ error: 'Fee not found' });
      }

      if (fee.status === 'paid') {
        return res.status(400).json({ error: 'Fee already paid' });
      }

      const paidDate = new Date().toISOString().split('T')[0];
      db.run('UPDATE fees SET status = "paid", paid_date = ?, payment_method = ?, transaction_id = ? WHERE id = ?',
        [paidDate, payment_method, transaction_id, fee_id], function(err) {
          if (err) {
            return res.status(500).json({ error: 'Payment failed' });
          }
          res.json({ 
            success: true, 
            message: 'Payment successful' 
          });
        }
      );
    });
  });
});

// Get student attendance
router.get('/attendance', authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.all(`
    SELECT a.* 
    FROM attendance a
    JOIN students s ON a.student_id = s.id
    WHERE s.user_id = ?
    ORDER BY a.date DESC
  `, [userId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

module.exports = router;