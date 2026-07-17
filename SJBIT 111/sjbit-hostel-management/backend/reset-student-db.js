const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'hostel.db');

// Delete existing database file
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log('🗑️ Old database file deleted');
}

const db = new sqlite3.Database(dbPath);

console.log('🔄 Creating fresh database with student data...');

db.serialize(() => {
  // Create all tables
  db.run(`CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('student', 'warden', 'admin')),
    full_name TEXT NOT NULL,
    phone TEXT,
    department TEXT,
    photo TEXT,
    usn_number TEXT UNIQUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE,
    roll_number TEXT UNIQUE,
    room_number TEXT,
    guardian_name TEXT,
    guardian_phone TEXT,
    address TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_number TEXT UNIQUE NOT NULL,
    type TEXT NOT NULL,
    capacity INTEGER DEFAULT 2,
    floor INTEGER NOT NULL,
    rent_amount DECIMAL(10,2) NOT NULL,
    status TEXT DEFAULT 'available' CHECK(status IN ('available', 'occupied', 'maintenance')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'in_progress', 'resolved')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME,
    resolved_by INTEGER,
    FOREIGN KEY(student_id) REFERENCES students(id),
    FOREIGN KEY(resolved_by) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE leave_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    reason TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    emergency_contact TEXT,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    approved_at DATETIME,
    approved_by INTEGER,
    FOREIGN KEY(student_id) REFERENCES students(id),
    FOREIGN KEY(approved_by) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    date DATE NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('present', 'absent')),
    marked_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES students(id),
    FOREIGN KEY(marked_by) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE fees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    amount DECIMAL(10,2) NOT NULL,
    due_date DATE NOT NULL,
    paid_date DATE,
    payment_method TEXT,
    transaction_id TEXT,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'overdue')),
    semester TEXT,
    academic_year TEXT DEFAULT '2024-2025',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES students(id)
  )`);

  // Insert default users
  const hashedAdminPassword = bcrypt.hashSync('admin123', 10);
  db.run(`INSERT INTO users (username, email, password, role, full_name, phone, department, usn_number) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, 
          ['admin', 'admin@sjbit.edu.in', hashedAdminPassword, 'admin', 'System Administrator', '9876543210', 'Administration', 'ADMIN001']);

  const hashedWardenPassword = bcrypt.hashSync('warden123', 10);
  db.run(`INSERT INTO users (username, email, password, role, full_name, phone, department, usn_number) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, 
          ['warden', 'warden@sjbit.edu.in', hashedWardenPassword, 'warden', 'Hostel Warden', '9876543211', 'Hostel Management', 'WARDEN001']);

  // Create a sample student for testing
  const hashedStudentPassword = bcrypt.hashSync('student123', 10);
  db.run(`INSERT INTO users (username, email, password, role, full_name, phone, department, usn_number) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, 
          ['student', 'student@sjbit.edu.in', hashedStudentPassword, 'student', 'John Doe', '9876543212', 'Computer Science', 'SJBIT001'], function(err) {
    if (!err) {
      const studentUserId = this.lastID;
      db.run(`INSERT INTO students (user_id, roll_number, room_number, guardian_name, guardian_phone, address) 
              VALUES (?, ?, ?, ?, ?, ?)`, 
             [studentUserId, 'CS2024001', '101', 'Robert Doe', '9876543213', 'Bangalore, Karnataka']);
      
      // Add sample fee for the student
      db.run(`INSERT INTO fees (student_id, amount, due_date, semester) 
              VALUES (?, ?, ?, ?)`, 
             [1, 5000, '2024-12-31', 'Fall 2024']);
      
      // Add sample attendance
      db.run(`INSERT INTO attendance (student_id, date, status, marked_by) 
              VALUES (?, ?, ?, ?)`, 
             [1, '2024-01-15', 'present', 2]);
    }
  });

  // Insert sample rooms
  for (let i = 1; i <= 20; i++) {
    const floor = Math.ceil(i / 10);
    const type = i % 3 === 0 ? 'Single' : i % 3 === 1 ? 'Double' : 'Triple';
    const capacity = type === 'Single' ? 1 : type === 'Double' ? 2 : 3;
    const rent = type === 'Single' ? 8000 : type === 'Double' ? 6000 : 5000;
    
    db.run(`INSERT INTO rooms (room_number, type, capacity, floor, rent_amount) 
            VALUES (?, ?, ?, ?, ?)`, 
           [`${floor}${i.toString().padStart(2, '0')}`, type, capacity, floor, rent]);
  }

  console.log('✅ Database created with sample student data');
  console.log('📊 Test Credentials:');
  console.log('   Admin  - username: admin, password: admin123');
  console.log('   Warden - username: warden, password: warden123');
  console.log('   Student- username: student, password: student123');
  
  db.close();
  process.exit(0);
});