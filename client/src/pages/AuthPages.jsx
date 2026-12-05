import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../lib/api.js';

const DEMO_ACCOUNTS = [
  { label: 'Player (Arjun)', email: 'player@nexusarena.in', role: 'Player · NX-IND-000108' },
  { label: 'Team Captain', email: 'captain@nexusarena.in', role: 'Deccan Five Captain' },
  { label: 'College Rep (IITB)', email: 'iitb.club@nexusarena.in', role: 'College Admin' },
  { label: 'Organiser', email: 'organiser@nexusarena.in', role: 'Tournament Host' },
  { label: 'Reviewer', email: 'reviewer@nexusarena.in', role: 'Verification Reviewer' },
  { label: 'Admin', email: 'admin@nexusarena.in', role: 'Platform Admin' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const [devResetInfo, setDevResetInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await login(email, password);
      showToast(`Welcome back, ${user.displayName}.`);
      navigate('/dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail });
      showToast(res.message, 'info');
      if (res.devPreviewResetUrl) {
        setDevResetInfo(res.devPreviewResetUrl);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 editorial-panel p-6 sm:p-8 space-y-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Nexus Arena Account</p>
          <h1 className="font-display text-3xl font-bold">Sign In</h1>
          <p className="text-sm text-[#77776D] mt-1">
            Access your Universal Gamer ID, team rosters, verification status, and tournaments.
          </p>
        </div>

        {!showForgot ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.in"
                className="input-editorial"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-editorial"
                required
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setShowForgot(true)}
                className="text-[#A65E3C] hover:underline"
              >
                Forgot password?
              </button>
              <Link to="/register" className="text-[#252923] hover:underline">
                Need a Universal Gamer ID?
              </Link>
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-sm">
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Account Email</label>
              <input
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="input-editorial"
                required
              />
            </div>
            {devResetInfo && (
              <div className="p-3 bg-[#E9E2D3] border border-[#777B63] text-xs space-y-1">
                <p className="font-semibold">Local Dev Mail Preview (SMTP not configured):</p>
                <a href={devResetInfo} className="underline text-[#A65E3C] break-all">
                  {devResetInfo}
                </a>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForgot(false)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Back
              </button>
              <button type="submit" disabled={busy} className="btn-primary flex-1 py-2 text-sm">
                Send Reset Link
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Seeded Test Accounts Reference */}
      <div className="lg:col-span-5 editorial-panel-sand p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold">Seeded Role Accounts</h2>
          <p className="text-xs text-[#77776D] mt-1">
            Click any role below to fill credentials (password:{' '}
            <code className="font-mono text-[#252923]">NexusArena@2026</code>) and authenticate
            via the real session API.
          </p>
        </div>
        <div className="space-y-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => {
                setEmail(acc.email);
                setPassword('NexusArena@2026');
                setShowForgot(false);
              }}
              className="w-full text-left p-3 bg-[#F6F2E9] border border-[#D4CCBD] hover:border-[#252923] rounded-[3px] transition-colors"
            >
              <div className="flex justify-between items-center">
                <span className="text-sm font-semibold">{acc.label}</span>
                <span className="text-[11px] text-[#A65E3C] font-medium">{acc.role}</span>
              </div>
              <p className="font-mono text-xs text-[#77776D] mt-0.5">{acc.email}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    displayName: '',
    email: '',
    password: '',
    city: '',
    state: '',
    roles: ['player'],
  });
  const [busy, setBusy] = useState(false);
  const [verifyPreview, setVerifyPreview] = useState('');

  const toggleRole = (role) => {
    if (role === 'player') return; // always included
    setForm((prev) => ({
      ...prev,
      roles: prev.roles.includes(role)
        ? prev.roles.filter((r) => r !== role)
        : [...prev.roles, role],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await register(form);
      showToast(`Universal Gamer ID ${res.user.playerProfile?.gamerId} created.`);
      if (res.devPreviewVerificationUrl) {
        setVerifyPreview(res.devPreviewVerificationUrl);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (verifyPreview) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="editorial-panel p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold">Account &amp; Gamer ID Created</h1>
          <p className="text-sm text-[#77776D]">
            Your Universal Gamer ID has been assigned. Confirm your email using the verification
            link below (shown here because local SMTP is not configured):
          </p>
          <a
            href={verifyPreview}
            className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] text-xs font-mono text-[#A65E3C] break-all underline"
          >
            {verifyPreview}
          </a>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="btn-primary w-full py-2.5 text-sm"
          >
            Continue to Player Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
      <div className="editorial-panel p-6 sm:p-8 space-y-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Universal Gamer ID</p>
          <h1 className="font-display text-3xl font-bold">Create Your Nexus Arena Account</h1>
          <p className="text-sm text-[#77776D] mt-1">
            Every player receives a permanent <span className="font-mono">NX-IND</span> identifier.
            You can also enable captain, college representative, or organiser capabilities.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Display Name / Full Name</label>
            <input
              type="text"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              placeholder="e.g. Rohan Verma"
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email Address</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="rohan@example.in"
              className="input-editorial"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password (min 8 characters)</label>
            <input
              type="password"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="input-editorial"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Mumbai"
                className="input-editorial"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">State</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                placeholder="Maharashtra"
                className="input-editorial"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="block text-xs font-medium">Account Roles</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[
                { id: 'player', label: 'Individual Player (Required)', locked: true },
                { id: 'team_captain', label: 'Independent Team Captain' },
                { id: 'college_rep', label: 'College Representative' },
                { id: 'organiser', label: 'Tournament Organiser' },
              ].map((r) => (
                <label
                  key={r.id}
                  className="flex items-center gap-2 p-2.5 border border-[#D4CCBD] bg-[#E9E2D3]/60 rounded-[2px] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={form.roles.includes(r.id)}
                    disabled={r.locked}
                    onChange={() => toggleRole(r.id)}
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
          </div>

          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-sm">
            {busy ? 'Creating Gamer ID...' : 'Create Account & Generate Gamer ID'}
          </button>

          <p className="text-xs text-center text-[#77776D]">
            Already registered?{' '}
            <Link to="/login" className="text-[#A65E3C] font-medium hover:underline">
              Sign in here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');

  const handleVerify = async () => {
    setStatus('loading');
    try {
      const res = await api.post('/auth/verify-email', { token: params.get('token') || '' });
      setStatus('done');
      setMessage(res.message);
      await refreshUser();
    } catch (err) {
      setStatus('error');
      setMessage(err.message);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="editorial-panel p-6 space-y-4">
        <h1 className="font-display text-2xl font-bold">Verify Your Email</h1>
        {status === 'idle' && (
          <>
            <p className="text-sm text-[#77776D]">
              Click below to confirm your email address for your Nexus Arena account.
            </p>
            <button type="button" onClick={handleVerify} className="btn-primary w-full py-2.5 text-sm">
              Confirm Email Address
            </button>
          </>
        )}
        {status === 'loading' && <p className="text-sm text-[#77776D]">Verifying token...</p>}
        {status === 'done' && (
          <div className="space-y-3">
            <p className="text-sm text-[#777B63] font-medium">{message}</p>
            <Link to="/dashboard" className="btn-primary inline-block px-4 py-2 text-sm">
              Go to Dashboard
            </Link>
          </div>
        )}
        {status === 'error' && <p className="text-sm text-[#A65E3C]">{message}</p>}
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/auth/reset-password', {
        token: params.get('token') || '',
        password,
      });
      showToast(res.message);
      navigate('/login');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <form onSubmit={handleSubmit} className="editorial-panel p-6 space-y-4">
        <h1 className="font-display text-2xl font-bold">Set New Password</h1>
        <div>
          <label className="block text-xs font-medium mb-1">New Password (min 8 characters)</label>
          <input
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input-editorial"
            required
          />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-sm">
          {busy ? 'Updating...' : 'Reset Password'}
        </button>
      </form>
    </div>
  );
}
