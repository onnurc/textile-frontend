import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle } from 'lucide-react';
import { login } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import ManusaFabricLogo from '../components/ManusaFabricLogo';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login: setAuth } = useAuth();

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await login(form);
      setAuth(data);
      const roleRoutes: Partial<Record<typeof data.role, string>> = {
        STYLIST:              '/designer-dashboard',
        MODELIST:             '/modelist-dashboard',
        OPERATOR:             '/operator-dashboard',
        CUTTER:               '/cutter-dashboard',
        TRIM_SPECIALIST:      '/material-preparation-dashboard',
        ATOLYE_MANAGER:       '/fason-dashboard',
        PACKAGING_SPECIALIST: '/packaging-dashboard',
        PENDING:              '/pending-approval',
      };
      navigate(roleRoutes[data.role] ?? '/dashboard');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      if (!err.response) {
        setError('Cannot connect to server. Check your internet connection or try again later.');
      } else if (err.response.status === 401 || err.response.status === 403) {
        const msg: string = err.response?.data?.message || err.response?.data || '';
        if (typeof msg === 'string' && msg.toLowerCase().includes('disabled')) {
          setError('Your account has been disabled. Please contact your administrator.');
        } else {
          setError(typeof msg === 'string' && msg ? msg : 'Incorrect email or password.');
        }
      } else {
        const msg = err.response?.data?.message || err.response?.data;
        setError(typeof msg === 'string' ? msg : `Server error (${err.response.status}). Please try again later.`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: '#0a0a0a' }}>
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <ManusaFabricLogo height={32} color="#ffffff" className="mx-auto" />
          <p className="text-slate-500 mt-3 text-sm">Sign in to the atelier tracking system</p>
        </div>

        {/* Card */}
        <div className="border border-white/[0.08] rounded-2xl p-8 shadow-2xl" style={{ backgroundColor: '#111111' }}>
          <h2 className="text-lg font-semibold text-white mb-6">Sign In</h2>

          {error && (
            <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg p-3 mb-5">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ornek@manusafabric.com"
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-400 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-sm pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-3.5 h-3.5 accent-blue-500 cursor-pointer"
                />
                Remember me
              </label>
              <Link to="/forgot-password" className="text-sm text-blue-400 hover:text-blue-300 transition-colors">
                Forgot my password
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium rounded-lg py-3 transition-colors mt-2"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
