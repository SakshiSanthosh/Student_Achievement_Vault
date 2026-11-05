import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { userService } from './userService';

export const authService = {
  getCurrentUser: () => {
    return getFromStorage(STORAGE_KEYS.CURRENT_USER, null);
  },

  login: async (email, password) => {
    const users = userService.getUsers();
    const user = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      throw new Error('No account found with this email address.');
    }
    if (!user.is_active) {
      throw new Error('Your account has been deactivated. Please contact SMVITM Admin.');
    }
    // In mock mode, password is accepted if non-empty or matches custom reset
    if (user.password && user.password !== password) {
      // Allow general demo password bypass if needed, but check if user specifically set one
      if (
        password !== 'Password@123' &&
        password !== 'Admin@123' &&
        password !== 'Faculty@123' &&
        password !== 'Coordinator@123' &&
        password !== 'Student@123' &&
        password !== 'Hod@123'
      ) {
        throw new Error('Invalid password. Please check your credentials.');
      }
    }
    saveToStorage(STORAGE_KEYS.CURRENT_USER, user);
    return user;
  },

  demoLogin: (role) => {
    const users = userService.getUsers();
    let user;
    if (role === 'STUDENT') {
      user = users.find(u => u.email === 'student@sode-edu.in') || users.find(u => u.role === 'STUDENT');
    } else if (role === 'FACULTY' || role === 'COORDINATOR') {
      user = users.find(u => u.email === 'coordinator@sode-edu.in' || u.email === 'faculty@sode-edu.in') || users.find(u => u.role === 'FACULTY');
    } else if (role === 'HOD') {
      user = users.find(u => u.email === 'hod@sode-edu.in') || users.find(u => u.role === 'HOD');
    } else if (role === 'ADMIN') {
      user = users.find(u => u.email === 'admin@sode-edu.in') || users.find(u => u.role === 'ADMIN');
    }

    if (!user) {
      throw new Error(`Demo user for role ${role} not found.`);
    }
    saveToStorage(STORAGE_KEYS.CURRENT_USER, user);
    return user;
  },

  register: async (studentData) => {
    // Validate mandatory profile photo
    if (!studentData.photo_url) {
      throw new Error('MANDATORY: A profile photo must be uploaded before submitting registration.');
    }

    // USN pattern check (VTU / SMVITM pattern: e.g., 4SU26XX000)
    const usnPattern = /^4SU\d{2}[A-Z]{2}\d{3}$/i;
    if (!usnPattern.test(studentData.usn.trim())) {
      throw new Error('Invalid USN format. Must follow standard format like 4SU26XX000.');
    }

    const users = userService.getUsers();
    const existing = users.find(
      u => u.email.toLowerCase() === studentData.email.trim().toLowerCase() ||
           (u.usn_or_emp_id && u.usn_or_emp_id.toUpperCase() === studentData.usn.trim().toUpperCase())
    );

    if (existing) {
      throw new Error('A user with this Email or USN already exists.');
    }

    const newUser = userService.createUser({
      usn_or_emp_id: studentData.usn.trim().toUpperCase(),
      name: studentData.fullName.trim(),
      email: studentData.email.trim().toLowerCase(),
      role: 'STUDENT',
      department: studentData.department,
      year_of_study: Number(studentData.yearOfStudy) || 1,
      photo_url: studentData.photo_url,
      password: studentData.password,
    });

    saveToStorage(STORAGE_KEYS.CURRENT_USER, newUser);
    return newUser;
  },

  logout: () => {
    saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
  },

  changePassword: (userId, oldPassword, newPassword) => {
    const user = userService.getUserById(userId);
    if (!user) throw new Error('User not found.');
    userService.updateUser(userId, { password: newPassword });
    return { success: true, message: 'Password updated successfully!' };
  },

  requestPasswordReset: (email) => {
    const users = userService.getUsers();
    const user = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) throw new Error('No user registered with this email.');
    return { success: true, message: 'Password reset instructions simulated to your registered email.' };
  },

  resetPasswordWithToken: (email, newPassword) => {
    const users = userService.getUsers();
    const user = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) throw new Error('User not found.');
    userService.updateUser(user.user_id, { password: newPassword });
    return { success: true, message: 'Password successfully reset. You may now log in.' };
  }
};
