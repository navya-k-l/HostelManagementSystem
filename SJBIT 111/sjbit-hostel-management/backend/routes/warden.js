const express = require('express');
const db = require('../database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Get all students for warden
router.get('/students', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  db.all(`
    SELECT u.id, u.full_name, u.email, u.phone, u.usn_number, u.photo,
           s.roll_number, s.room_number, s.guardian_name, s.guardian_phone, s.address
    FROM users u
    JOIN students s ON u.id = s.user_id
    ORDER BY s.room_number, u.full_name
  `, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Get room requests for approval
router.get('/room-requests', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  db.all(`
    SELECT rr.*, u.full_name as student_name, s.roll_number, s.room_number
    FROM room_requests rr
    JOIN students s ON rr.student_id = s.id
    JOIN users u ON s.user_id = u.id
    WHERE rr.status = 'pending'
    ORDER BY rr.created_at DESC
  `, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Approve/reject room request
router.put('/room-requests/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  const { status, room_number } = req.body;
  const requestId = req.params.id;

  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  if (status === 'approved' && !room_number) {
    return res.status(400).json({ error: 'Room number is required for approval' });
  }

  const query = status === 'approved' 
    ? 'UPDATE room_requests SET status = ?, approved_at = CURRENT_TIMESTAMP, approved_by = ? WHERE id = ?'
    : 'UPDATE room_requests SET status = ? WHERE id = ?';

  const params = status === 'approved' 
    ? [status, req.user.id, requestId]
    : [status, requestId];

  db.run(query, params, function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to update room request' });
    }

    // If approved, assign room to student
    if (status === 'approved') {
      db.get('SELECT student_id FROM room_requests WHERE id = ?', [requestId], (err, request) => {
        if (!err && request) {
          db.run('UPDATE students SET room_number = ? WHERE id = ?', [room_number, request.student_id]);
          db.run('UPDATE rooms SET status = "occupied" WHERE room_number = ?', [room_number]);
        }
      });
    }

    res.json({ success: true, message: `Room request ${status} successfully` });
  });
});

// Get all complaints for warden
router.get('/complaints', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  db.all(`
    SELECT c.*, u.full_name as student_name, s.roll_number, s.room_number
    FROM complaints c
    JOIN students s ON c.student_id = s.id
    JOIN users u ON s.user_id = u.id
    ORDER BY c.created_at DESC
  `, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Update complaint status
router.put('/complaints/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  const { status } = req.body;
  const complaintId = req.params.id;

  if (!['pending', 'in_progress', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const query = status === 'resolved'
    ? 'UPDATE complaints SET status = ?, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE id = ?'
    : 'UPDATE complaints SET status = ? WHERE id = ?';

  const params = status === 'resolved' 
    ? [status, req.user.id, complaintId]
    : [status, complaintId];

  db.run(query, params, function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to update complaint' });
    }
    res.json({ success: true, message: 'Complaint status updated successfully' });
  });
});

// Get attendance records
router.get('/attendance', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  db.all(`
    SELECT a.*, u.full_name as student_name, s.roll_number, s.room_number
    FROM attendance a
    JOIN students s ON a.student_id = s.id
    JOIN users u ON s.user_id = u.id
    ORDER BY a.date DESC, u.full_name
  `, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Mark attendance - FIXED VERSION
router.post('/attendance', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  const { student_id, date, status } = req.body;

  if (!student_id || !date || !status) {
    return res.status(400).json({ error: 'Student ID, date, and status are required' });
  }

  console.log('📝 Marking attendance for student:', student_id, 'Date:', date, 'Status:', status);

  // Check if attendance already exists for this student on this date
  db.get('SELECT id FROM attendance WHERE student_id = ? AND date = ?', [student_id, date], (err, existing) => {
    if (err) {
      console.error('❌ Database error:', err);
      return res.status(500).json({ error: 'Database error' });
    }

    if (existing) {
      // Update existing attendance
      db.run('UPDATE attendance SET status = ?, marked_by = ? WHERE id = ?',
        [status, req.user.id, existing.id], function(err) {
          if (err) {
            console.error('❌ Error updating attendance:', err);
            return res.status(500).json({ error: 'Failed to update attendance' });
          }
          console.log('✅ Attendance updated for student:', student_id);
          res.json({ success: true, message: 'Attendance updated successfully' });
        }
      );
    } else {
      // Create new attendance record
      db.run('INSERT INTO attendance (student_id, date, status, marked_by) VALUES (?, ?, ?, ?)',
        [student_id, date, status, req.user.id], function(err) {
          if (err) {
            console.error('❌ Error marking attendance:', err);
            return res.status(500).json({ error: 'Failed to mark attendance' });
          }
          console.log('✅ Attendance marked for student:', student_id, 'with ID:', this.lastID);
          res.json({ success: true, message: 'Attendance marked successfully' });
        }
      );
    }
  });
});

// Get all leave requests for warden
router.get('/leave-requests', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  db.all(`
    SELECT lr.*, u.full_name as student_name, s.roll_number, s.room_number
    FROM leave_requests lr
    JOIN students s ON lr.student_id = s.id
    JOIN users u ON s.user_id = u.id
    ORDER BY lr.created_at DESC
  `, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(rows || []);
  });
});

// Update leave request status
router.put('/leave-requests/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'warden') {
    return res.status(403).json({ error: 'Warden access required' });
  }

  const { status } = req.body;
  const leaveRequestId = req.params.id;

  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const query = status !== 'pending'
    ? 'UPDATE leave_requests SET status = ?, approved_at = CURRENT_TIMESTAMP, approved_by = ? WHERE id = ?'
    : 'UPDATE leave_requests SET status = ? WHERE id = ?';

  const params = status !== 'pending' 
    ? [status, req.user.id, leaveRequestId]
    : [status, leaveRequestId];

  db.run(query, params, function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to update leave request' });
    }
    res.json({ success: true, message: 'Leave request status updated successfully' });
  });
});

module.exports = router;