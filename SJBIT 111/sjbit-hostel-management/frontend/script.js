const API_BASE = 'http://localhost:3000/api';

// Authentication helpers
const getToken = () => localStorage.getItem('token');
const setToken = (token) => localStorage.setItem('token', token);
const removeToken = () => localStorage.removeItem('token');
const getCurrentUser = () => JSON.parse(localStorage.getItem('currentUser'));

// Login
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const role = document.getElementById("role").value;
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();

    if (!role) {
      alert("Please select your role!");
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role }),
      });

      const data = await response.json();

      if (response.ok) {
        setToken(data.token);
        localStorage.setItem('currentUser', JSON.stringify(data.user));
        
        alert(`Welcome ${data.user.full_name || username}!`);
        
        if (role === "student") {
          window.location.href = "student-dashboard.html";
        } else if (role === "warden") {
          window.location.href = "warden-dashboard.html";
        } else if (role === "admin") {
          window.location.href = "admin-dashboard.html";
        }
      } else {
        alert(data.error || "Login failed!");
      }
    } catch (error) {
      alert("Server error! Please check if backend is running.");
    }
  });
}

// Register
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const role = document.getElementById("regRole").value;
    const username = document.getElementById("regUsername").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value.trim();
    const fullName = document.getElementById("regFullName").value.trim();
    const phone = document.getElementById("regPhone").value.trim();
    const department = document.getElementById("regDepartment").value.trim();

    if (!role) {
      alert("Please select your role!");
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, role, fullName, phone, department }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(`Registration successful for ${fullName}!`);
        window.location.href = "login.html";
      } else {
        alert(data.error || "Registration failed!");
      }
    } catch (error) {
      alert("Server error! Please check if backend is running.");
    }
  });
}

// Dashboard functionality
document.addEventListener("DOMContentLoaded", function () {
  const currentUser = getCurrentUser();
  
  // Redirect to login if not authenticated
  if (!currentUser && (window.location.pathname.includes('dashboard.html'))) {
    window.location.href = 'login.html';
    return;
  }

  // Load dashboard data based on role
  if (currentUser) {
    if (window.location.pathname.includes('student-dashboard.html') && currentUser.role === 'student') {
      loadStudentDashboard();
    } else if (window.location.pathname.includes('warden-dashboard.html') && currentUser.role === 'warden') {
      loadWardenDashboard();
    } else if (window.location.pathname.includes('admin-dashboard.html') && currentUser.role === 'admin') {
      loadAdminDashboard();
    }
  }
});

// Student Dashboard Functions
async function loadStudentDashboard() {
  try {
    // Load student data
    const [profile, complaints, leaveRequests, rooms, fees] = await Promise.all([
      fetchStudentProfile(),
      fetchStudentComplaints(),
      fetchStudentLeaveRequests(),
      fetchAvailableRooms(),
      fetchStudentFees()
    ]);

    updateStudentDashboard(profile, complaints, leaveRequests, rooms, fees);
  } catch (error) {
    console.error('Error loading student dashboard:', error);
  }
}

async function fetchStudentProfile() {
  const response = await fetch(`${API_BASE}/student/profile`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : null;
}

async function fetchStudentComplaints() {
  const response = await fetch(`${API_BASE}/student/complaints`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchStudentLeaveRequests() {
  const response = await fetch(`${API_BASE}/student/leave-requests`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchAvailableRooms() {
  const response = await fetch(`${API_BASE}/student/rooms`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchStudentFees() {
  const response = await fetch(`${API_BASE}/student/fees`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

function updateStudentDashboard(profile, complaints, leaveRequests, rooms, fees) {
  // Update welcome message with student name
  const welcomeElement = document.querySelector('.dashboard-content h2');
  if (welcomeElement && profile) {
    welcomeElement.textContent = `Welcome, ${profile.profile.full_name || 'Student'}!`;
  }

  // You can add more UI updates here based on the data
  console.log('Student Data:', { profile, complaints, leaveRequests, rooms, fees });
}

// Warden Dashboard Functions
async function loadWardenDashboard() {
  try {
    const [complaints, leaveRequests, students] = await Promise.all([
      fetchWardenComplaints(),
      fetchWardenLeaveRequests(),
      fetchWardenStudents()
    ]);

    updateWardenDashboard(complaints, leaveRequests, students);
  } catch (error) {
    console.error('Error loading warden dashboard:', error);
  }
}

async function fetchWardenComplaints() {
  const response = await fetch(`${API_BASE}/warden/complaints`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchWardenLeaveRequests() {
  const response = await fetch(`${API_BASE}/warden/leave-requests`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchWardenStudents() {
  const response = await fetch(`${API_BASE}/warden/students`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

function updateWardenDashboard(complaints, leaveRequests, students) {
  console.log('Warden Data:', { complaints, leaveRequests, students });
  
  // Update card content with actual data
  updateCardContent('warden-complaints-count', complaints.length);
  updateCardContent('warden-leave-requests-count', leaveRequests.length);
  updateCardContent('warden-students-count', students.length);
}

// Admin Dashboard Functions
async function loadAdminDashboard() {
  try {
    const [users, rooms, students, stats] = await Promise.all([
      fetchAdminUsers(),
      fetchAdminRooms(),
      fetchAdminStudents(),
      fetchAdminStats()
    ]);

    updateAdminDashboard(users, rooms, students, stats);
  } catch (error) {
    console.error('Error loading admin dashboard:', error);
  }
}

async function fetchAdminUsers() {
  const response = await fetch(`${API_BASE}/admin/users`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchAdminRooms() {
  const response = await fetch(`${API_BASE}/admin/rooms`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchAdminStudents() {
  const response = await fetch(`${API_BASE}/admin/students`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : [];
}

async function fetchAdminStats() {
  const response = await fetch(`${API_BASE}/admin/stats`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  });
  return response.ok ? response.json() : {};
}

function updateAdminDashboard(users, rooms, students, stats) {
  console.log('Admin Data:', { users, rooms, students, stats });
  
  // Update card content with actual data
  updateCardContent('admin-users-count', users.length);
  updateCardContent('admin-rooms-count', rooms.length);
  updateCardContent('admin-students-count', students.length);
}

// Helper function to update card content
function updateCardContent(cardId, count) {
  const card = document.getElementById(cardId);
  if (card) {
    card.textContent = count;
  }
}

// Form submissions
async function submitComplaint(title, description, category) {
  try {
    const response = await fetch(`${API_BASE}/student/complaint`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ title, description, category })
    });

    if (response.ok) {
      alert('Complaint submitted successfully!');
      return true;
    } else {
      alert('Failed to submit complaint!');
      return false;
    }
  } catch (error) {
    alert('Error submitting complaint!');
    return false;
  }
}

async function submitLeaveRequest(reason, startDate, endDate, emergencyContact) {
  try {
    const response = await fetch(`${API_BASE}/student/leave-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ reason, startDate, endDate, emergencyContact })
    });

    if (response.ok) {
      alert('Leave request submitted successfully!');
      return true;
    } else {
      alert('Failed to submit leave request!');
      return false;
    }
  } catch (error) {
    alert('Error submitting leave request!');
    return false;
  }
}

// Warden actions
async function updateComplaintStatus(complaintId, status) {
  try {
    const response = await fetch(`${API_BASE}/warden/complaints/${complaintId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ status })
    });

    if (response.ok) {
      alert('Complaint status updated!');
      loadWardenDashboard();
    } else {
      alert('Failed to update complaint!');
    }
  } catch (error) {
    alert('Error updating complaint!');
  }
}

async function updateLeaveRequestStatus(leaveRequestId, status) {
  try {
    const response = await fetch(`${API_BASE}/warden/leave-requests/${leaveRequestId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ status })
    });

    if (response.ok) {
      alert('Leave request status updated!');
      loadWardenDashboard();
    } else {
      alert('Failed to update leave request!');
    }
  } catch (error) {
    alert('Error updating leave request!');
  }
}

// Admin actions
async function createRoom(roomData) {
  try {
    const response = await fetch(`${API_BASE}/admin/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify(roomData)
    });

    if (response.ok) {
      alert('Room created successfully!');
      return true;
    } else {
      alert('Failed to create room!');
      return false;
    }
  } catch (error) {
    alert('Error creating room!');
    return false;
  }
}

async function assignRoomToStudent(studentId, roomNumber) {
  try {
    const response = await fetch(`${API_BASE}/admin/students/${studentId}/assign-room`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ room_number: roomNumber })
    });

    if (response.ok) {
      alert('Room assigned successfully!');
      return true;
    } else {
      alert('Failed to assign room!');
      return false;
    }
  } catch (error) {
    alert('Error assigning room!');
    return false;
  }
}

// Logout function
function logout() {
  removeToken();
  localStorage.removeItem('currentUser');
  window.location.href = 'login.html';
}

// Add logout event listeners
document.addEventListener('DOMContentLoaded', function() {
  const logoutLinks = document.querySelectorAll('a[href="login.html"]');
  logoutLinks.forEach(link => {
    link.addEventListener('click', function(e) {
      e.preventDefault();
      logout();
    });
  });
});

