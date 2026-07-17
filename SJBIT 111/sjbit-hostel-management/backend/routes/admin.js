const express = require('express');
const db = require('../database');
const { authenticateToken, hashPassword } = require('../middleware/auth');
const router = express.Router();

// Get all wardens
router.get('/wardens', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  db.all('SELECT id, username, email, full_name, phone, department, usn_number, created_at FROM users WHERE role = "warden" ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Create new warden
router.post('/wardens', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { username, email, password, full_name, phone, department, usn_number } = req.body;

  if (!username || !email || !password || !full_name || !usn_number) {
    return res.status(400).json({ error: 'All required fields must be filled' });
  }

  // Check if username or email already exists
  db.get('SELECT id FROM users WHERE username = ? OR email = ? OR usn_number = ?', [username, email, usn_number], (err, existingUser) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    if (existingUser) {
      return res.status(400).json({ error: 'Username, email or USN number already exists' });
    }

    const hashedPassword = hashPassword(password);

    db.run('INSERT INTO users (username, email, password, role, full_name, phone, department, usn_number) VALUES (?, ?, ?, "warden", ?, ?, ?, ?)',
      [username, email, hashedPassword, full_name, phone, department, usn_number], function(err) {
        if (err) {
          return res.status(500).json({ error: 'Failed to create warden' });
        }
        res.json({ success: true, message: 'Warden created successfully', id: this.lastID });
      }
    );
  });
});

// Get all students with details
router.get('/students', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  db.all(`
    SELECT u.id, u.username, u.email, u.full_name, u.phone, u.department, u.usn_number, u.photo,
           s.roll_number, s.room_number, s.guardian_name, s.guardian_phone, s.address
    FROM users u
    JOIN students s ON u.id = s.user_id
    ORDER BY s.roll_number
  `, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Update student USN number
router.put('/students/:id/usn', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { usn_number } = req.body;
  const studentId = req.params.id;

  if (!usn_number) {
    return res.status(400).json({ error: 'USN number is required' });
  }

  db.run('UPDATE users SET usn_number = ? WHERE id = ?', [usn_number, studentId], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to update USN number' });
    }
    res.json({ success: true, message: 'USN number updated successfully' });
  });
});

// Get all rooms
router.get('/rooms', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  db.all('SELECT * FROM rooms ORDER BY room_number', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Create new room
router.post('/rooms', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { room_number, type, capacity, floor, rent_amount } = req.body;

  if (!room_number || !type || !capacity || !floor || !rent_amount) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  db.run('INSERT INTO rooms (room_number, type, capacity, floor, rent_amount) VALUES (?, ?, ?, ?, ?)',
    [room_number, type, capacity, floor, rent_amount], function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to create room' });
      }
      res.json({ success: true, message: 'Room created successfully', id: this.lastID });
    }
  );
});

// Assign room to student
router.put('/students/:id/assign-room', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { room_number } = req.body;
  const studentId = req.params.id;

  if (!room_number) {
    return res.status(400).json({ error: 'Room number is required' });
  }

  // Check if room exists and is available
  db.get('SELECT * FROM rooms WHERE room_number = ?', [room_number], (err, room) => {
    if (err || !room) {
      return res.status(400).json({ error: 'Room does not exist' });
    }

    // Check if room is available
    if (room.status !== 'available') {
      return res.status(400).json({ error: 'Room is not available' });
    }

    // Update student room
    db.run('UPDATE students SET room_number = ? WHERE id = ?', [room_number, studentId], function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to assign room' });
      }

      // Update room status to occupied
      db.run('UPDATE rooms SET status = "occupied" WHERE room_number = ?', [room_number], (err) => {
        if (err) {
          console.error('Error updating room status:', err);
        }
        
        res.json({ 
          success: true, 
          message: 'Room assigned successfully',
          room_number: room_number
        });
      });
    });
  });
});

// Add fee for student - FIXED VERSION
router.post('/students/:id/fees', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { amount, due_date, semester } = req.body;
  const studentId = req.params.id;

  if (!amount || !due_date || !semester) {
    return res.status(400).json({ error: 'Amount, due date, and semester are required' });
  }

  console.log('💰 Adding fee for student:', studentId, 'Amount:', amount);

  db.run('INSERT INTO fees (student_id, amount, due_date, semester) VALUES (?, ?, ?, ?)',
    [studentId, amount, due_date, semester], function(err) {
      if (err) {
        console.error('❌ Error adding fee:', err);
        return res.status(500).json({ error: 'Failed to add fee' });
      }
      console.log('✅ Fee added successfully with ID:', this.lastID);
      res.json({ success: true, message: 'Fee added successfully', id: this.lastID });
    }
  );
});

// Get system statistics
router.get('/stats', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const stats = {};

  // Get user counts
  db.get('SELECT COUNT(*) as total FROM users', (err, userRow) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    stats.totalUsers = userRow.total;

    db.get('SELECT COUNT(*) as total FROM users WHERE role = "student"', (err, studentRow) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      stats.totalStudents = studentRow.total;

      db.get('SELECT COUNT(*) as total FROM rooms', (err, roomRow) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        stats.totalRooms = roomRow.total;

        db.get('SELECT COUNT(*) as total FROM complaints WHERE status = "pending"', (err, complaintRow) => {
          if (err) return res.status(500).json({ error: 'Database error' });
          stats.pendingComplaints = complaintRow.total;

          db.get('SELECT COUNT(*) as total FROM leave_requests WHERE status = "pending"', (err, leaveRow) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            stats.pendingLeaveRequests = leaveRow.total;

            res.json(stats);
          });
        });
      });
    });
  });
});

// Get hostel reports
router.get('/reports', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const reports = {};

  // Get basic statistics
  db.get('SELECT COUNT(*) as total FROM users WHERE role = "student"', (err, studentRow) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    reports.totalStudents = studentRow.total;

    db.get('SELECT COUNT(*) as total FROM users WHERE role = "warden"', (err, wardenRow) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      reports.totalWardens = wardenRow.total;

      db.get('SELECT COUNT(*) as total FROM rooms', (err, roomRow) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        reports.totalRooms = roomRow.total;

        db.get('SELECT COUNT(*) as total FROM rooms WHERE status = "occupied"', (err, occupiedRow) => {
          if (err) return res.status(500).json({ error: 'Database error' });
          reports.occupiedRooms = occupiedRow.total;

          db.get('SELECT COUNT(*) as total FROM complaints WHERE status = "pending"', (err, complaintRow) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            reports.pendingComplaints = complaintRow.total;

            db.get('SELECT SUM(amount) as total FROM fees WHERE status = "paid"', (err, feeRow) => {
              if (err) return res.status(500).json({ error: 'Database error' });
              reports.totalRevenue = feeRow.total || 0;

              res.json(reports);
            });
          });
        });
      });
    });
  });
});

// Get system settings
router.get('/settings', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  // Return default settings
  res.json({
    hostel_name: "SJBIT Hostel",
    academic_year: "2024-2025",
    max_room_capacity: 3,
    fee_due_days: 15
  });
});

// Update system settings
router.put('/settings', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  // In a real application, you would save these to a settings table
  res.json({ success: true, message: 'Settings updated successfully' });
});

module.exports = router;