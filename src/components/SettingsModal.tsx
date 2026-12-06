import React, { useEffect, useState } from 'react';
import {
  Loader2,
  Lock,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppSettings, DEFAULT_SETTINGS, TableDensity, ThemeMode } from '../types/settings';
import {
  TeamMember,
  fetchTeamMembers,
  removeTeamMember,
  upsertTeamMember,
  verifyCurrentUserPassword,
} from '../storage/authClient';

interface SettingsModalProps {
  settings: AppSettings;
  userName: string;
  currentEmail: string;
  isAdmin: boolean;
  onChangeUserName: (name: string) => void;
  onChangeSettings: (next: AppSettings) => void;
  onClose: () => void;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
    <div className="min-w-0">
      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  userName,
  currentEmail,
  isAdmin,
  onChangeUserName,
  onChangeSettings,
  onClose,
}) => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'tester' | 'admin'>('tester');
  const [memberErr, setMemberErr] = useState<string | null>(null);
  const [pendingRemoveMember, setPendingRemoveMember] = useState<TeamMember | null>(null);
  const [removePassword, setRemovePassword] = useState('');
  const [removingMember, setRemovingMember] = useState(false);
  const [removeErr, setRemoveErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    void fetchTeamMembers().then(setMembers);
  }, [isAdmin]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberErr(null);
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setMemberErr('Enter a valid email address.');
      return;
    }
    try {
      await upsertTeamMember(trimmed, '', newRole);
      setNewEmail('');
      setMembers(await fetchTeamMembers());
    } catch (err) {
      setMemberErr(err instanceof Error ? err.message : 'Failed to add member');
    }
  };

  const handleConfirmRemoveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRemoveMember) return;
    if (pendingRemoveMember.email.toLowerCase() === currentEmail.toLowerCase()) return;
    setRemoveErr(null);
    if (!removePassword) {
      setRemoveErr('Please enter your admin password.');
      return;
    }
    setRemovingMember(true);
    try {
      await verifyCurrentUserPassword(currentEmail, removePassword);
      await removeTeamMember(pendingRemoveMember.email);
      setMembers(await fetchTeamMembers());
      setPendingRemoveMember(null);
      setRemovePassword('');
    } catch (err) {
      setRemoveErr(err instanceof Error ? err.message : 'Failed to remove member');
    } finally {
      setRemovingMember(false);
    }
  };
  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  const themes: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: 'light', label: 'Light', icon: <Sun className="h-4 w-4" /> },
    { id: 'dark', label: 'Dark', icon: <Moon className="h-4 w-4" /> },
    { id: 'system', label: 'System', icon: <Monitor className="h-4 w-4" /> },
  ];

  const densities: { id: TableDensity; label: string; hint: string }[] = [
    { id: 'comfortable', label: 'Comfortable', hint: 'Spacious rows & thumbnails' },
    { id: 'compact', label: 'Compact', hint: 'Fit more bugs on screen' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize theme, cloud auto-save, and table behavior.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Theme */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Theme
            </label>
            <div className="grid grid-cols-3 gap-2">
              {themes.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update('theme', t.id)}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600 dark:border-indigo-500 dark:bg-indigo-500/20 dark:text-indigo-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {t.icon}
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row Density */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Table Density
            </label>
            <div className="grid grid-cols-2 gap-2">
              {densities.map((d) => {
                const active = settings.density === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => update('density', d.id)}
                    className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600 dark:border-indigo-500 dark:bg-indigo-500/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        active
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {d.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {d.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sync & Auto-Save */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Sync & Saving
            </label>

            <ToggleRow
              label="Auto-Save to Cloud (Supabase)"
              description="Sync every edit live. Turn OFF to save locally first and sync manually via Push Sheet."
              checked={settings.autoSaveCloud}
              onChange={(val) => update('autoSaveCloud', val)}
            />

            <ToggleRow
              label="Auto-Upload Pasted Images"
              description="Upload screenshots to Cloudinary (qa-sheet-studio) immediately when pasted."
              checked={settings.autoUploadImages}
              onChange={(val) => update('autoUploadImages', val)}
            />

            <ToggleRow
              label="Show Live Presence Badge"
              description="Display online teammate count in the top toolbar."
              checked={settings.showPresence}
              onChange={(val) => update('showPresence', val)}
            />
          </div>

          {/* Tester & Defaults */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Tester & Row Defaults
            </label>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tester Display Name
              </label>
              <input
                type="text"
                value={userName}
                onChange={(e) => onChangeUserName(e.target.value)}
                placeholder="Your name..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <ToggleRow
              label="Auto-Select First Status Tag"
              description="New rows automatically start with the first tag (e.g., Pending)."
              checked={settings.defaultFirstStatusTag}
              onChange={(val) => update('defaultFirstStatusTag', val)}
            />
          </div>

          {isAdmin && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                <Users className="h-3.5 w-3.5" />
                <span>Team Access ({members.length})</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Add a teammate&apos;s email here, then share the app link — they can click{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Forgot / Set password?
                </span>{' '}
                on the login screen to receive a magic link and set their password.
              </p>

              <div className="space-y-1.5">
                {members.map((m) => (
                  <div
                    key={m.email}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {m.email}
                      </span>
                      <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {m.role}
                      </span>
                    </div>
                    {m.email.toLowerCase() !== currentEmail.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingRemoveMember(m);
                          setRemovePassword('');
                          setRemoveErr(null);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                        title={`Delete ${m.role} access (Password required)`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {pendingRemoveMember && (
                <form
                  onSubmit={handleConfirmRemoveMember}
                  className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        Confirm removing {pendingRemoveMember.role}:{' '}
                        {pendingRemoveMember.email}
                      </span>
                    </div>
                  </div>
                  <input
                    type="password"
                    autoFocus
                    value={removePassword}
                    onChange={(e) => setRemovePassword(e.target.value)}
                    placeholder="Enter your admin password..."
                    className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-rose-500 dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {removeErr && (
                    <div className="text-xs font-medium text-rose-700 dark:text-rose-300">
                      {removeErr}
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={removingMember}
                      onClick={() => {
                        setPendingRemoveMember(null);
                        setRemovePassword('');
                        setRemoveErr(null);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={removingMember}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {removingMember && <Loader2 className="h-3 w-3 animate-spin" />}
                      Confirm Delete
                    </button>
                  </div>
                </form>
              )}

              <form onSubmit={handleAddMember} className="flex items-center gap-2">
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'tester' | 'admin')}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="tester">Tester</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Allow
                </button>
              </form>
              {memberErr && (
                <div className="text-xs text-rose-600 dark:text-rose-400">{memberErr}</div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => onChangeSettings(DEFAULT_SETTINGS)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
