import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PendingApprovalPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Desired role — stored as "— Request: X" format in fullName
  const desiredRole = user ? extractDesiredRole(user.email) : null;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 24, fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{ width: '100%', maxWidth: 480, textAlign: 'center' }}>

        {/* İkon */}
        <div style={{
          width: 96, height: 96, borderRadius: 28,
          background: 'linear-gradient(135deg, rgba(99,102,241,0.3), rgba(139,92,246,0.3))',
          border: '1px solid rgba(99,102,241,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 32px',
          boxShadow: '0 0 60px rgba(99,102,241,0.2)',
        }}>
          <HourglassIcon />
        </div>

        {/* Başlık */}
        <h1 style={{
          margin: '0 0 16px', fontSize: 28, fontWeight: 800,
          color: '#f1f5f9', lineHeight: 1.2,
        }}>
          Awaiting Approval
        </h1>

        <p style={{
          margin: '0 0 32px', fontSize: 15, color: '#94a3b8', lineHeight: 1.7,
        }}>
          Your account has not been approved yet.{' '}
          <span style={{ color: '#a5b4fc', fontWeight: 600 }}>
            You will be able to access the system once your administrator assigns you a role.
          </span>
        </p>

        {/* Durum kartı */}
        <div style={{
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 20, padding: '24px 28px',
          marginBottom: 32, textAlign: 'left',
        }}>
          <p style={{ margin: '0 0 16px', fontSize: 12, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Account Information
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Row icon="✉️" label="Email" value={user?.email ?? '—'} />
            <Row icon="🔒" label="Status" value="Awaiting admin approval" valueColor="#fbbf24" />
            {desiredRole && (
              <Row icon="🏷️" label="Requested Role" value={desiredRole} valueColor="#a5b4fc" />
            )}
          </div>
        </div>

        {/* Adımlar */}
        <div style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 16, padding: '20px 24px',
          marginBottom: 32, textAlign: 'left',
        }}>
          <p style={{ margin: '0 0 14px', fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Process
          </p>
          {[
            { step: 1, label: 'Your account was created',       done: true  },
            { step: 2, label: 'Admin is reviewing and approving', done: false },
            { step: 3, label: 'You gain access to the panel',  done: false },
          ].map(({ step, label, done }) => (
            <div key={step} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: step < 3 ? 10 : 0 }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                background: done ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.07)',
                border: `1px solid ${done ? 'rgba(34,197,94,0.5)' : 'rgba(255,255,255,0.12)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700,
                color: done ? '#4ade80' : '#475569',
              }}>
                {done ? '✓' : step}
              </div>
              <span style={{ fontSize: 13, color: done ? '#cbd5e1' : '#475569', fontWeight: done ? 500 : 400 }}>
                {label}
              </span>
            </div>
          ))}
        </div>

        {/* Çıkış butonu */}

        <button
  onClick={handleLogout}
  style={{
    width: '100%', height: 52, borderRadius: 14, cursor: 'pointer',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.12)',
    color: '#94a3b8', fontSize: 15, fontWeight: 600,
    transition: 'all 0.2s',
  } as React.CSSProperties}
  onMouseEnter={e => {
    (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.13)';
    (e.currentTarget as HTMLElement).style.color = '#f1f5f9';
  }}
  onMouseLeave={e => {
    (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.08)';
    (e.currentTarget as HTMLElement).style.color = '#94a3b8';
  }}
>
  Sign Out
</button>


        <p style={{ margin: '20px 0 0', fontSize: 12, color: '#334155' }}>
          You can sign in again after approval.
        </p>
      </div>
    </div>
  );
}

// ─── Helper components ────────────────────────────────────────────────────────
function Row({ icon, label, value, valueColor }: { icon: string; label: string; value: string; valueColor?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 14 }}>{icon}</span>
      <span style={{ fontSize: 12, color: '#475569', minWidth: 120 }}>{label}:</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: valueColor ?? '#e2e8f0' }}>{value}</span>
    </div>
  );
}

function HourglassIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2C8.69 2 6 4.69 6 8v1.5l2 2V8c0-2.21 1.79-4 4-4s4 1.79 4 4v3.5l2-2V8c0-3.31-2.69-6-6-6z" fill="rgba(139,92,246,0.9)" />
      <path d="M6 14.5V16c0 3.31 2.69 6 6 6s6-2.69 6-6v-1.5l-2-2V16c0 2.21-1.79 4-4 4s-4-1.79-4-4v-3.5l-2 2z" fill="rgba(99,102,241,0.9)" />
      <path d="M8 11.5L12 15l4-3.5" stroke="rgba(196,181,253,0.8)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <style>{`
        @keyframes pendingSpin {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(180deg); }
        }
        .hourglass-anim { animation: pendingSpin 3s ease-in-out infinite; transform-origin: center; }
      `}</style>
    </svg>
  );
}

// Extract the "— Request: X" portion from fullName
function extractDesiredRole(email: string): string | null {
  // We read this from localStorage (stored during registration)
  const stored = localStorage.getItem('pendingDesiredRole');
  return stored || null;
}
