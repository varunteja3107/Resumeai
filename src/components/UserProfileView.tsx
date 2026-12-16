import React, { useState } from 'react';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { LogOut, Moon, Save, Sun } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { UserProfile } from '../types/resume';
import { PWAInstallButton } from './PWAInstallButton';

interface UserProfileViewProps {
  userProfile: UserProfile | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateProfile: (name: string) => Promise<void>;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  userProfile,
  darkMode,
  onToggleDarkMode,
  onUpdateProfile,
}) => {
  const [name, setName] = useState(userProfile?.name || auth.currentUser?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: name.trim() });
      }
      await onUpdateProfile(name.trim());
      setMsg('Profile updated.');
      window.setTimeout(() => setMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    const email = auth.currentUser?.email;
    if (!email) return;
    await sendPasswordResetEmail(auth, email);
    setMsg(`Password reset link sent to ${email}.`);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
          Account & Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, theme, and mobile app installation.
        </p>
      </div>

      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex items-center gap-4">
          <img
            src={
              userProfile?.profile_image ||
              auth.currentUser?.photoURL ||
              '/src/assets/images/avatar_career_profile_1797428901245.jpg'
            }
            alt="Profile avatar"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-[#E5E7EB] dark:border-slate-700"
          />
          <div>
            <div className="font-semibold text-base text-[#111827] dark:text-white">
              {userProfile?.name || auth.currentUser?.displayName || 'Resumify Member'}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              {userProfile?.email || auth.currentUser?.email}
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
          </div>

          {msg && (
            <div className="rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
              {msg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleResetPassword()}
              className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
            >
              Send Password Reset Email
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#111827] dark:text-white">
            Appearance & Mobile App
          </h2>
          <p className="text-xs text-slate-500">
            Switch between light and dark mode or install Resumify AI on iOS / Android.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3.5 py-2 text-xs font-medium min-h-[40px]"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <PWAInstallButton />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void signOut(auth)}
          className="inline-flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/60 px-4 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 min-h-[44px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
