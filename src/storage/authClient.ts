import { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';

export interface TeamMember {
  email: string;
  name: string | null;
  role: 'admin' | 'tester';
  createdAt: number;
}

export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ?? null;
}

export function onAuthChanged(
  cb: (session: Session | null, event: AuthChangeEvent) => void
) {
  if (!supabase) return () => {};
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    cb(session, event);
  });
  return () => subscription.unsubscribe();
}

export async function signInWithEmailPassword(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  return data.session;
}

export async function verifyCurrentUserPassword(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  if (!password) throw new Error('Password is required.');
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    throw new Error('Incorrect password.');
  }
}

export async function sendMagicPasswordLink(email: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const normalized = email.trim().toLowerCase();

  const { data: invited, error: rpcErr } = await supabase.rpc('is_email_invited', {
    p_email: normalized,
  });
  if (rpcErr) throw rpcErr;
  if (!invited) {
    throw new Error(
      'This email is not approved yet. Ask your admin to add it in Settings → Team Access.'
    );
  }

  const redirectUrl = new URL(window.location.origin);
  redirectUrl.searchParams.set('set_password', '1');

  const { error } = await supabase.auth.signInWithOtp({
    email: normalized,
    options: {
      emailRedirectTo: redirectUrl.toString(),
      shouldCreateUser: true,
    },
  });
  if (error) throw error;
}

export async function updateMyPassword(newPassword: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function signOutUser() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchMyMembership(email: string): Promise<TeamMember | null> {
  if (!supabase || !email) return null;
  const { data, error } = await supabase
    .from('qa_team_members')
    .select('*')
    .eq('email', email.trim().toLowerCase())
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) return null;
  return {
    email: data.email as string,
    name: (data.name as string | null) ?? null,
    role: (data.role as 'admin' | 'tester') || 'tester',
    createdAt: Number(data.created_at),
  };
}

export async function fetchTeamMembers(): Promise<TeamMember[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('qa_team_members')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) return [];
  return (data ?? []).map((r) => ({
    email: r.email as string,
    name: (r.name as string | null) ?? null,
    role: (r.role as 'admin' | 'tester') || 'tester',
    createdAt: Number(r.created_at),
  }));
}

export async function upsertTeamMember(
  email: string,
  name: string,
  role: 'admin' | 'tester'
): Promise<void> {
  if (!supabase) throw new Error('Supabase not configured');
  const { error } = await supabase.from('qa_team_members').upsert({
    email: email.trim().toLowerCase(),
    name: name.trim() || null,
    role,
    created_at: Date.now(),
  });
  if (error) throw error;
}

export async function removeTeamMember(email: string): Promise<void> {
  if (!supabase) throw new Error('Supabase not configured');
  const { error } = await supabase
    .from('qa_team_members')
    .delete()
    .eq('email', email.trim().toLowerCase());
  if (error) throw error;
}
