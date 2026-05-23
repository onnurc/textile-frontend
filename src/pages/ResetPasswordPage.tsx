import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import ManusaFabricLogo from '../components/ManusaFabricLogo';
import { resetPassword } from '../api/auth';

export default function ResetPasswordPage() {
  const navigate                     = useNavigate();
  const [searchParams]               = useSearchParams();
  const token                        = searchParams.get('token') ?? '';

  const [newPassword, setNewPassword]         = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew]                 = useState(false);
  const [showConfirm, setShowConfirm]         = useState(false);
  const [loading, setLoading]                 = useState(false);
  const [error, setError]                     = useState('');
  const [done, setDone]                       = useState(false);

  /* Show error if no token */
  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: '#0a0a0a' }}>
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <ManusaFabricLogo height={32} color="#ffffff" className="mx-auto" />
          </div>
          <div className="border border-white/[0.08] rounded-2xl p-8 shadow-2xl text-center" style={{ backgroundColor: '#111111' }}>
            <div className="inline-flex items-center justify-center w-16 h-16 bg-red-500/10 rounded-full mb-4">
              <AlertCircle className="w-8 h-8 text-red-400" />
            </div>
            <h2 className="text-lg font-semibold text-white mb-2">Invalid Link</h2>
            <p className="text-slate-400 text-sm mb-6">
              This password reset link is invalid or has expired.
            </p>
            <Link to="/forgot-password"
              className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 text-sm font-medium transition-colors">
              <ArrowLeft className="w-4 h-4" />
              Request a new link
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(token, newPassword);
      setDone(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err: any) {
      const msg = err.response?.data?.message || err.response?.data;
      if (typeof msg === 'string' && msg.toLowerCase().includes('token')) {
        setError('This link is invalid or has expired. Please request a new link.');
      } else {
        setError(typeof msg === 'string' ? msg : 'An error occurred. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const strength = (() => {
    if (newPassword.length === 0) return null;
    if (newPassword.length < 6)  return { label: 'Too short', color: '#ef4444', w: '25%' };
    if (newPassword.length < 8)  return { label: 'Weak',      color: '#f97316', w: '50%' };
    if (!/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword))
                                 return { label: 'Fair',      color: '#eab308', w: '75%' };
    return                              { label: 'Strong',    color: '#22c55e', w: '100%' };
  })();

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: '#0a0a0a' }}>
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <ManusaFabricLogo height={32} color="#ffffff" className="mx-auto" />
          <p className="text-slate-500 mt-3 text-sm">Set a new password</p>
        </div>

        {/* Card */}
        <div className="border border-white/[0.08] rounded-2xl p-8 shadow-2xl" style={{ backgroundColor: '#111111' }}>

          {done ? (
            /* ── Success ── */
            <div className="text-center space-y-4">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-green-500/10 rounded-full mb-2">
                <CheckCircle className="w-8 h-8 text-green-400" />
              </div>
              <h2 className="text-lg font-semibold text-white">Password Updated!</h2>
              <p className="text-slate-400 text-sm">
                Your password has been changed successfully. Redirecting you to the login page...
              </p>
              <Link to="/login"
                className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 text-sm font-medium transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Sign in now
              </Link>
            </div>
          ) : (
            /* ── Form ── */
            <>
              <h2 className="text-lg font-semibold text-white mb-6">Reset Password</h2>

              {error && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg p-3 mb-5">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                  <p className="text-red-400 text-sm">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* New password */}
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1.5">New Password</label>
                  <div className="relative">
                    <input
                      type={showNew ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-sm pr-12"
                    />
                    <button type="button" onClick={() => setShowNew(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Strength bar */}
                  {strength && (
                    <div className="mt-2 space-y-1">
                      <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div style={{ width: strength.w, background: strength.color, height: '100%',
                          borderRadius: 99, transition: 'all 0.3s' }} />
                      </div>
                      <p className="text-xs" style={{ color: strength.color }}>{strength.label}</p>
                    </div>
                  )}
                </div>

                {/* Confirm password */}
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1.5">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-sm pr-12"
                      style={{
                        borderColor: confirmPassword && newPassword !== confirmPassword
                          ? 'rgba(239,68,68,0.5)' : undefined,
                      }}
                    />
                    <button type="button" onClick={() => setShowConfirm(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPassword && newPassword !== confirmPassword && (
                    <p className="text-red-400 text-xs mt-1">Passwords do not match</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading || (!!confirmPassword && newPassword !== confirmPassword)}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium rounded-lg py-3 transition-colors mt-2"
                >
                  {loading ? 'Saving...' : 'Update Password'}
                </button>
              </form>

              <Link to="/login"
                className="flex items-center justify-center gap-2 text-slate-400 hover:text-slate-300 text-sm mt-6 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Back to login
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
