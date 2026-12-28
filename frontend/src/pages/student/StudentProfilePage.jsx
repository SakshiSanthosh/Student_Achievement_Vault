import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { userService } from '../../services/userService';
import { authService } from '../../services/authService';
import { apiClient } from '../../services/apiClient';
import { PhotoUpload } from '../../components/common/PhotoUpload';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  User,
  KeyRound,
  ShieldCheck,
  Save,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';

export const StudentProfilePage = () => {
  const { user, reloadUser } = useAuth();
  const { success, error: toastError } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [photoUrl, setPhotoUrl] = useState(user?.photo_url || '');
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      if (!selectedPhotoFile) {
        setPhotoUrl(user.photo_url || '');
      }
    }
  }, [user]);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError('Name cannot be empty.');
      return;
    }
    if (!photoUrl && !selectedPhotoFile) {
      toastError('Profile photo is mandatory.');
      return;
    }

    setSavingProfile(true);
    try {
      if (selectedPhotoFile) {
        await apiClient.uploadFile('/files/photo', selectedPhotoFile);
      }
      await userService.updateUser(user.user_id, {
        name: name.trim(),
      });
      setSelectedPhotoFile(null);
      await reloadUser();
      success('Profile details updated successfully!');
    } catch (err) {
      toastError(err.message || 'Profile update failed.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    try {
      await authService.changePassword(user.user_id, currentPassword, newPassword);
      success('Password changed successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err.message);
      toastError(err.message);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
      <div>
        <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
          Student Profile &amp; Settings
        </h2>
        <p className="text-xs text-slate-500">
          Manage your institutional identity, verified photo, and account credentials
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: ID Card Preview */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card flex flex-col items-center text-center">
          <div className="w-28 h-28 rounded-full ring-4 ring-maroon-700/20 overflow-hidden shadow-md mb-4 bg-slate-100">
            <UserAvatar
              src={photoUrl || user?.photo_url}
              name={name || user?.name}
              className="w-full h-full rounded-full"
              fallbackClassName="bg-maroon-100 text-maroon-800 text-2xl font-black"
            />
          </div>

          <h3 className="text-base font-bold text-slate-900">{name}</h3>
          <p className="text-xs font-mono font-bold text-maroon-700 mt-0.5">{user?.usn_or_emp_id}</p>
          <span className="inline-block mt-2 px-3 py-0.5 bg-emerald-50 text-emerald-800 text-[11px] font-bold rounded-full border border-emerald-200">
            Active Student • Year {user?.year_of_study || 3}
          </span>

          <div className="w-full mt-6 pt-5 border-t border-slate-100 text-left space-y-3 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Department</span>
              <span className="font-semibold text-slate-800">{user?.department || user?.dept_name || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Institutional Email</span>
              <span className="font-semibold text-slate-800 break-all">{user?.email}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">College Affiliation</span>
              <span className="font-semibold text-slate-800">SMVITM Bantakal, Udupi</span>
            </div>
          </div>
        </div>

        {/* Right Column: Edit Profile & Password */}
        <div className="md:col-span-2 space-y-6">
          {/* Edit Profile Form */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-card">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
              <User className="w-4 h-4 text-maroon-700" />
              <span>Personal Details &amp; Identification Photo</span>
            </h3>

            <form onSubmit={handleUpdateProfile} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              <div>
                <PhotoUpload
                  value={photoUrl}
                  onChange={(newUrl, file) => {
                    setPhotoUrl(newUrl);
                    setSelectedPhotoFile(file || null);
                  }}
                  label="Update Profile Photo (Circular Identification)"
                  required={true}
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Change Password */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-card">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-maroon-700" />
              <span>Change Account Password</span>
            </h3>

            {passwordError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
