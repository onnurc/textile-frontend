import { useEffect, useState, useMemo } from 'react';
import { getAllUsers, updateUser, deleteUser, deactivateUser, activateUser } from '../api/users';
import { register } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import type { UserResponseDTO, Role } from '../types';

const ROLE_LABELS: Record<Role, string> = {
  COMPANY_MANAGER: 'Manager',
  STYLIST: 'Designer',
  MODELIST: 'Modelist',
  OPERATOR: 'Operator',
  CUTTER: 'Cutting',
  TRIM_SPECIALIST: 'Trim Specialist',
  ATOLYE_MANAGER: 'Workshop',
  PACKAGING_SPECIALIST: 'Packaging',
  PENDING: 'Pending',
};

const ROLE_STYLE: Record<Role, { bg: string; text: string }> = {
  COMPANY_MANAGER: { bg: '#d8e2ff', text: '#004395' },
  STYLIST: { bg: '#f3e8ff', text: '#7c3aed' },
  MODELIST: { bg: '#d6e0f1', text: '#596372' },
  OPERATOR: { bg: '#dcfce7', text: '#166534' },
  CUTTER: { bg: '#ffedd5', text: '#c2410c' },
  TRIM_SPECIALIST: { bg: '#e0f2fe', text: '#0369a1' },
  ATOLYE_MANAGER: { bg: '#fef9c3', text: '#854d0e' },
  PACKAGING_SPECIALIST: { bg: '#fce7f3', text: '#9d174d' },
  PENDING: { bg: '#f1f3ff', text: '#424754' },
};

const ALL_ROLES: Role[] = [
  'COMPANY_MANAGER',
  'STYLIST',
  'MODELIST',
  'OPERATOR',
  'CUTTER',
  'TRIM_SPECIALIST',
  'ATOLYE_MANAGER',
  'PACKAGING_SPECIALIST',
];

const ROLE_PERMISSIONS: { area: string; roles: Partial<Record<Role, boolean>> }[] = [
  { area: 'Model Creation & Editing', roles: { COMPANY_MANAGER: true, STYLIST: true, MODELIST: true } },
  { area: 'Stage Transitions', roles: { COMPANY_MANAGER: true, ATOLYE_MANAGER: true, OPERATOR: true, CUTTER: true } },
  { area: 'User Management', roles: { COMPANY_MANAGER: true } },
  { area: 'Reports Access', roles: { COMPANY_MANAGER: true, ATOLYE_MANAGER: true } },
  { area: 'Quality Control', roles: { COMPANY_MANAGER: true, ATOLYE_MANAGER: true, OPERATOR: true } },
  { area: 'Packaging & Delivery', roles: { COMPANY_MANAGER: true, PACKAGING_SPECIALIST: true, ATOLYE_MANAGER: true } },
];

const MATRIX_ROLES_DESKTOP: Role[] = ['COMPANY_MANAGER', 'ATOLYE_MANAGER', 'MODELIST', 'OPERATOR'];
const MATRIX_ROLES_MOBILE: Role[] = ['COMPANY_MANAGER', 'ATOLYE_MANAGER'];

interface ConfirmModal {
  type: 'role' | 'deactivate' | 'delete' | 'approve' | 'deactivate_suggest';
  user: UserResponseDTO;
  newRole?: Role;
}

function UserCard({
  u,
  editingRoleId,
  setEditingRoleId,
  setConfirm,
  currentUserEmail,
}: {
  u: UserResponseDTO;
  editingRoleId: number | null;
  setEditingRoleId: (id: number | null) => void;
  setConfirm: (c: ConfirmModal) => void;
  currentUserEmail: string | undefined;
}) {
  const rStyle = ROLE_STYLE[u.role] ?? ROLE_STYLE.PENDING;
  const initials =
    u.fullName?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const isEditing = editingRoleId === u.id;

  return (
    <div
      className="p-3 rounded-2xl transition-opacity"
      style={{
        background: 'var(--c-surface-lowest)',
        border: '1px solid var(--c-surface-low)',
        opacity: u.active ? 1 : 0.55,
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs font-manrope flex-shrink-0"
          style={{
            background: u.active ? rStyle.bg : 'var(--c-surface-high)',
            color: u.active ? rStyle.text : 'var(--c-on-surface-var)',
          }}
        >
          {initials}
        </div>

        <div className="flex-1 min-w-0">
          <p
            className="font-bold text-sm leading-tight truncate"
            style={{
              color: 'var(--c-on-bg)',
              textDecoration: u.active ? 'none' : 'line-through',
            }}
          >
            {u.fullName}
          </p>
          <p className="text-[11px] leading-tight truncate mt-0.5" style={{ color: 'var(--c-on-surface-var)' }}>
            {u.email}
          </p>

          <div className="mt-2 flex items-center gap-2 flex-wrap">
            {isEditing ? (
              <select
                autoFocus
                defaultValue={u.role}
                onChange={e => {
                  const newRole = e.target.value as Role;
                  if (newRole !== u.role) setConfirm({ type: 'role', user: u, newRole });
                  else setEditingRoleId(null);
                }}
                onBlur={() => setTimeout(() => setEditingRoleId(null), 200)}
                style={{
                  padding: '4px 8px',
                  border: '1px solid var(--c-primary)',
                  borderRadius: 8,
                  fontSize: 12,
                  color: 'var(--c-primary)',
                  background: 'var(--c-surface-lowest)',
                  outline: 'none',
                }}
              >
                {ALL_ROLES.map(r => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            ) : (
              <span
                onClick={() => setEditingRoleId(u.id)}
                className="px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                style={{ background: rStyle.bg, color: rStyle.text }}
                title="Click to change role"
              >
                {ROLE_LABELS[u.role]}
              </span>
            )}

            {u.active ? (
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#006947' }} />
                <span className="text-[11px]" style={{ color: '#006947' }}>Active</span>
              </div>
            ) : (
              <span style={{ background: '#fee2e2', color: '#dc2626', borderRadius: 6, padding: '2px 7px', fontSize: 10, fontWeight: 800, letterSpacing: '0.03em' }}>
                INACTIVE
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0 pt-0.5">
          {u.email !== currentUserEmail && (
            u.active ? (
              <button
                onClick={() => setConfirm({ type: 'deactivate', user: u })}
                className="p-1.5 rounded-lg"
                style={{ color: 'var(--c-on-surface-var)' }}
              >
                <span className="icon" style={{ fontSize: 18 }}>
                  person_off
                </span>
              </button>
            ) : (
              <button
                onClick={() => setConfirm({ type: 'deactivate', user: u })}
                className="text-[11px] font-bold px-2 py-1 rounded-lg"
                style={{ color: 'var(--c-primary)', background: '#d8e2ff' }}
              >
                Activate
              </button>
            )
          )}

          {u.email !== currentUserEmail && (
            <button
              onClick={() => setConfirm({ type: 'delete', user: u })}
              className="p-1.5 rounded-lg"
              style={{ color: 'var(--c-error)' }}
            >
              <span className="icon" style={{ fontSize: 18 }}>
                delete
              </span>
            </button>
          )}
        </div>
      </div>

      {u.createdAt && (
        <div className="mt-2 text-[11px] text-right" style={{ color: 'var(--c-on-surface-var)' }}>
          {new Date(u.createdAt).toLocaleDateString('en-US')}
        </div>
      )}
    </div>
  );
}

export default function UsersPage() {
  const { user: authUser } = useAuth();
  const [users, setUsers] = useState<UserResponseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [editingRoleId, setEditingRoleId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<ConfirmModal | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [approveRole, setApproveRole] = useState<Role>('STYLIST');
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('MODELIST');
  const [invitePassword, setInvitePassword] = useState('Atelier2024!');
  const [inviteSending, setInviteSending] = useState(false);
  const [toast, setToast] = useState('');
  const [showAllMatrixRoles, setShowAllMatrixRoles] = useState(false);

  useEffect(() => {
    getAllUsers()
      .then(d => setUsers(Array.isArray(d) ? d : []))
      .catch(() => setUsers([]))
      .finally(() => setLoading(false));
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const filtered = useMemo(
    () =>
      users.filter(u => {
        const q = search.toLowerCase();
        if (q && !u.fullName?.toLowerCase().includes(q) && !u.email?.toLowerCase().includes(q)) return false;
        if (filterRole && u.role !== filterRole) return false;
        if (filterStatus === 'active' && !u.active) return false;
        if (filterStatus === 'inactive' && u.active) return false;
        return true;
      }),
    [users, search, filterRole, filterStatus]
  );

  const stats = useMemo(
    () => ({
      total: users.length,
      active: users.filter(u => u.active && u.role !== 'PENDING').length,
      inactive: users.filter(u => !u.active).length,
      pending: users.filter(u => u.role === 'PENDING').length,
    }),
    [users]
  );

  const handleConfirm = async () => {
    if (!confirm) return;
    setSaving(true);
    setConfirmError('');
    const u = confirm.user;

    try {
      let updated: UserResponseDTO;

      if (confirm.type === 'approve' && confirm.newRole) {
        updated = await updateUser(u.id, {
          email: u.email,
          fullName: u.fullName,
          role: confirm.newRole,
          active: true,
        });
        setUsers(prev => prev.map(x => (x.id === updated.id ? updated : x)));
        showToast(`${u.fullName} approved — assigned as ${ROLE_LABELS[confirm.newRole]}`);
        setConfirm(null);
        setEditingRoleId(null);
      } else if (confirm.type === 'role' && confirm.newRole) {
        updated = await updateUser(u.id, {
          email: u.email,
          fullName: u.fullName,
          role: confirm.newRole,
          active: u.active,
        });
        setUsers(prev => prev.map(x => (x.id === updated.id ? updated : x)));
        showToast(`${u.fullName}'s role updated to ${ROLE_LABELS[confirm.newRole]}`);
        setConfirm(null);
        setEditingRoleId(null);
      } else if (confirm.type === 'deactivate') {
        if (u.active) {
          updated = await deactivateUser(u.id);        // PATCH /api/users/{id}/deactivate
        } else {
          updated = await activateUser(u);              // PATCH /api/users/{id} with active:true
        }
        setUsers(prev => prev.map(x => (x.id === updated.id ? updated : x)));
        showToast(`${u.fullName} ${updated.active ? 'activated' : 'deactivated'}`);
        setConfirm(null);
        setEditingRoleId(null);
      } else if (confirm.type === 'deactivate_suggest') {
        updated = await deactivateUser(u.id);           // PATCH /api/users/{id}/deactivate
        setUsers(prev => prev.map(x => (x.id === updated.id ? updated : x)));
        showToast(`${u.fullName} deactivated`);
        setConfirm(null);
        setEditingRoleId(null);
      } else if (confirm.type === 'delete') {
        await deleteUser(u.id);
        setUsers(prev => prev.filter(x => x.id !== u.id));
        showToast(`${u.fullName} deleted`);
        setConfirm(null);
        setEditingRoleId(null);
      }
    } catch (err: any) {
      const statusCode = err?.response?.status;

      if (confirm?.type === 'delete' && (statusCode === 400 || statusCode === 409)) {
        setConfirm(null);
        setConfirmError('');
        setSaving(false);
        const shouldDeactivate = window.confirm(
          'This user cannot be deleted because they have model history records.\n\nDo you want to deactivate instead?'
        );
        if (shouldDeactivate) {
          try {
            const deactivated = await deactivateUser(u.id);
            setUsers(prev => prev.map(x => (x.id === deactivated.id ? deactivated : x)));
            showToast(`${u.fullName} deactivated`);
          } catch {
            showToast('An error occurred while deactivating');
          }
        }
        return;
      }

      const backendMsg =
        err?.response?.data?.message ??
        err?.response?.data?.error ??
        (typeof err?.response?.data === 'string' ? err?.response?.data : null);
      const displayMsg =
        backendMsg ??
        (statusCode === 403
          ? 'You do not have permission for this action.'
          : statusCode === 404
            ? 'User not found.'
            : 'An error occurred. Please try again.');
      setConfirmError(displayMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async () => {
    if (!inviteEmail.trim() || !inviteFullName.trim()) return;
    setInviteSending(true);
    const email = inviteEmail.trim();
    const fullName = inviteFullName.trim();
    const password = invitePassword.trim() || 'Atelier2024!';
    try {
      // Single step: /register endpoint BCrypt-hashes the password,
      // saves role and active=true directly.
      // No admin token is sent because it is in PUBLIC_PATHS.
      await register({ email, fullName, password, role: inviteRole });

      const fresh = await getAllUsers();
      setUsers(Array.isArray(fresh) ? fresh : []);
      showToast(`${fullName} added to the system`);
      setShowInvite(false);
      setInviteEmail('');
      setInviteFullName('');
      setInvitePassword('Atelier2024!');
    } catch (err: any) {
      const status = err?.response?.status;
      const backendMsg =
        err?.response?.data?.message ??
        err?.response?.data?.error ??
        (typeof err?.response?.data === 'string' ? err.response.data : null);
      const msg =
        backendMsg ??
        (status === 409 ? 'This email address is already registered.' : 'An error occurred while adding the user.');
      showToast(msg);
    } finally {
      setInviteSending(false);
    }
  };

  const cardStyle = {
    background: 'var(--c-surface-lowest)',
    borderRadius: 16,
    boxShadow: '0 2px 12px -2px rgba(20,27,43,0.06)',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 gap-3" style={{ color: 'var(--c-on-surface-var)' }}>
        <span className="icon animate-spin" style={{ fontSize: 28, color: 'var(--c-primary)' }}>
          progress_activity
        </span>
        <span className="font-medium">Loading users...</span>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 px-3 sm:px-4 lg:px-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-1">
        <div>
          <h1 className="font-manrope font-extrabold text-2xl sm:text-3xl tracking-tight" style={{ color: 'var(--c-on-bg)' }}>
            User Management
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--c-on-surface-var)' }}>
            Workshop employees and role assignments
          </p>
        </div>

        <button
          onClick={() => setShowInvite(true)}
          className="silk-gradient text-white px-4 py-2 rounded-xl flex items-center gap-2 font-bold text-sm active:scale-95 transition-transform self-start"
          style={{ boxShadow: '0 4px 14px -4px rgba(0,88,190,0.4)' }}
        >
          <span className="icon" style={{ fontSize: 20 }}>
            person_add
          </span>
          Add User
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-5">
        {[
          { label: 'Total', value: stats.total, icon: 'groups', iconBg: '#d8e2ff', iconColor: '#004395' },
          { label: 'Active', value: stats.active, icon: 'how_to_reg', iconBg: '#d1fae5', iconColor: '#006947' },
          { label: 'Pending Approval', value: stats.pending, icon: 'pending_actions', iconBg: '#fef9c3', iconColor: '#b45309' },
          { label: 'Inactive', value: stats.inactive, icon: 'person_off', iconBg: '#f1f3ff', iconColor: '#424754' },
        ].map(({ label, value, icon, iconBg, iconColor }) => (
          <div key={label} style={cardStyle} className="p-3 sm:p-6 flex items-center justify-between">
            <div>
              <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--c-on-surface-var)' }}>
                {label}
              </p>
              <h3 className="font-manrope font-extrabold text-2xl sm:text-4xl leading-none" style={{ color: 'var(--c-on-bg)' }}>
                {value}
              </h3>
            </div>
            <div
              className="w-9 h-9 sm:w-12 sm:h-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: iconBg }}
            >
              <span className="icon" style={{ fontSize: 18, color: iconColor }}>
                {icon}
              </span>
            </div>
          </div>
        ))}
      </div>

      {users.filter(u => u.role === 'PENDING').length > 0 && (
        <div
          className="rounded-2xl overflow-hidden"
          style={{ border: '1.5px solid rgba(234,179,8,0.4)', background: 'rgba(254,252,232,0.5)' }}
        >
          <div
            className="flex items-center gap-3 px-4 py-3"
            style={{ borderBottom: '1px solid rgba(234,179,8,0.25)', background: 'rgba(254,252,232,0.8)' }}
          >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(234,179,8,0.2)' }}>
              <span className="icon" style={{ fontSize: 18, color: '#b45309' }}>
                pending_actions
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-manrope font-extrabold text-sm sm:text-base" style={{ color: '#92400e' }}>
                Pending Approval
              </h2>
              <p className="text-[11px] sm:text-xs leading-tight" style={{ color: '#a16207' }}>
                {users.filter(u => u.role === 'PENDING').length} user(s) awaiting approval to join your platform
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black whitespace-nowrap" style={{ background: '#fef08a', color: '#92400e' }}>
              {users.filter(u => u.role === 'PENDING').length} waiting
            </span>
          </div>

          <div className="p-3 space-y-2">
            {users.filter(u => u.role === 'PENDING').map(u => {
              const initials =
                u.fullName?.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
              const registeredAt = u.createdAt
                ? new Date(u.createdAt).toLocaleDateString('en-US', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : '—';

              return (
                <div
                  key={u.id}
                  className="flex items-center gap-3 p-3 rounded-xl"
                  style={{ background: 'rgba(255,255,255,0.8)', border: '1px solid rgba(234,179,8,0.2)' }}
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm flex-shrink-0" style={{ background: '#fef9c3', color: '#92400e' }}>
                    {initials}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm leading-tight" style={{ color: '#1c1917' }}>
                      {u.fullName}
                    </p>
                    <p className="text-[11px] truncate" style={{ color: '#78716c' }}>
                      {u.email}
                    </p>
                    <p className="text-[11px] mt-0.5" style={{ color: '#a8a29e' }}>
                      Registered: {registeredAt}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => {
                        setApproveRole('STYLIST');
                        setConfirm({ type: 'approve', user: u, newRole: 'STYLIST' });
                      }}
                      className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold transition-all active:scale-95"
                      style={{ background: 'linear-gradient(135deg,#16a34a,#15803d)', color: '#fff', boxShadow: '0 2px 8px rgba(22,163,74,0.3)' }}
                    >
                      <span className="icon" style={{ fontSize: 15 }}>
                        check_circle
                      </span>
                      Approve
                    </button>

                    {u.email !== authUser?.email && (
                      <button
                        onClick={() => setConfirm({ type: 'delete', user: u })}
                        className="p-2 rounded-xl transition-colors"
                        style={{ color: '#dc2626' }}
                        onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = '#fee2e2')}
                        onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                      >
                        <span className="icon" style={{ fontSize: 18 }}>
                          delete
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 p-3 rounded-2xl" style={{ background: 'var(--c-surface-low)' }}>
        <div className="relative">
          <span className="icon absolute left-3 top-1/2 -translate-y-1/2" style={{ fontSize: 18, color: 'var(--c-outline)' }}>
            search
          </span>
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              paddingLeft: 40,
              paddingRight: 14,
              paddingTop: 9,
              paddingBottom: 9,
              background: 'var(--c-surface-lowest)',
              border: '1px solid var(--c-outline-var)',
              borderRadius: 12,
              fontSize: 13,
              color: 'var(--c-on-bg)',
              outline: 'none',
              width: '100%',
            }}
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {[
            {
              value: filterRole,
              set: setFilterRole,
              placeholder: 'All Roles',
              options: ALL_ROLES.map(r => ({ v: r, l: ROLE_LABELS[r] })),
            },
            {
              value: filterStatus,
              set: setFilterStatus,
              placeholder: 'All Statuses',
              options: [
                { v: 'active', l: 'Active' },
                { v: 'inactive', l: 'Inactive' },
              ],
            },
          ].map(({ value, set, placeholder, options }, i) => (
            <select
              key={i}
              value={value}
              onChange={e => set(e.target.value)}
              className="flex-1"
              style={{
                padding: '9px 12px',
                background: 'var(--c-surface-lowest)',
                border: '1px solid var(--c-outline-var)',
                borderRadius: 12,
                fontSize: 13,
                color: 'var(--c-on-bg)',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="">{placeholder}</option>
              {options.map(o => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          ))}
        </div>

        <span className="text-xs font-semibold" style={{ color: 'var(--c-on-surface-var)' }}>
          {filtered.length} user(s) listed
        </span>
      </div>

      <div className="sm:hidden space-y-2">
        {filtered.length === 0 ? (
          <p className="text-sm text-center py-8" style={{ color: 'var(--c-on-surface-var)' }}>
            No users found
          </p>
        ) : (
          filtered.map(u => (
            <UserCard
              key={u.id}
              u={u}
              editingRoleId={editingRoleId}
              setEditingRoleId={setEditingRoleId}
              setConfirm={setConfirm}
              currentUserEmail={authUser?.email}
            />
          ))
        )}
      </div>

      <div className="hidden sm:grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-9 overflow-hidden" style={cardStyle}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" style={{ minWidth: 560 }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-low)' }}>
                  {['User', 'Role', 'Status', 'Registration Date', 'Actions'].map((label, i) => (
                    <th
                      key={label}
                      className="px-4 lg:px-6 py-4 text-[10px] font-black uppercase tracking-widest"
                      style={{ color: 'var(--c-on-surface-var)', textAlign: i === 4 ? 'right' : 'left' }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-sm" style={{ color: 'var(--c-on-surface-var)' }}>
                      No users found
                    </td>
                  </tr>
                )}

                {filtered.map(u => {
                  const rStyle = ROLE_STYLE[u.role] ?? ROLE_STYLE.PENDING;
                  const initials =
                    u.fullName?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
                  const isEditing = editingRoleId === u.id;

                  return (
                    <tr
                      key={u.id}
                      className="transition-colors"
                      style={{
                        borderTop: '1px solid var(--c-surface-low)',
                        opacity: u.active ? 1 : 0.55,
                        background: u.active ? 'transparent' : 'var(--c-surface-low)',
                      }}
                      onMouseEnter={e => {
                        if (u.active) (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)';
                      }}
                      onMouseLeave={e => {
                        if (u.active) (e.currentTarget as HTMLElement).style.background = 'transparent';
                      }}
                    >
                      <td className="px-4 lg:px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm font-manrope flex-shrink-0"
                            style={{
                              background: u.active ? rStyle.bg : 'var(--c-surface-high)',
                              color: u.active ? rStyle.text : 'var(--c-on-surface-var)',
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <p
                              className="font-bold text-sm"
                              style={{ color: 'var(--c-on-bg)', textDecoration: u.active ? 'none' : 'line-through' }}
                            >
                              {u.fullName}
                            </p>
                            <p className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 lg:px-6 py-4">
                        {isEditing ? (
                          <select
                            autoFocus
                            defaultValue={u.role}
                            onChange={e => {
                              const newRole = e.target.value as Role;
                              if (newRole !== u.role) setConfirm({ type: 'role', user: u, newRole });
                              else setEditingRoleId(null);
                            }}
                            onBlur={() => setTimeout(() => setEditingRoleId(null), 200)}
                            style={{
                              padding: '4px 8px',
                              border: '1px solid var(--c-primary)',
                              borderRadius: 8,
                              fontSize: 12,
                              color: 'var(--c-primary)',
                              background: 'var(--c-surface-lowest)',
                              outline: 'none',
                              cursor: 'pointer',
                            }}
                          >
                            {ALL_ROLES.map(r => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            onClick={() => setEditingRoleId(u.id)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer"
                            style={{ background: rStyle.bg, color: rStyle.text }}
                          >
                            {ROLE_LABELS[u.role]}
                          </span>
                        )}
                      </td>

                      <td className="px-4 lg:px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ background: u.active ? '#006947' : 'var(--c-on-surface-var)' }}
                          />
                          {u.active ? (
                            <span className="text-sm font-medium" style={{ color: '#006947' }}>Active</span>
                          ) : (
                            <span style={{ background: '#fee2e2', color: '#dc2626', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 800, letterSpacing: '0.03em' }}>INACTIVE</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 lg:px-6 py-4 text-sm" style={{ color: 'var(--c-on-surface-var)' }}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-US') : '—'}
                      </td>

                      <td className="px-4 lg:px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          {u.email !== authUser?.email && (
                            u.active ? (
                              <button
                                onClick={() => setConfirm({ type: 'deactivate', user: u })}
                                className="p-1 rounded-lg transition-colors"
                                style={{ color: 'var(--c-on-surface-var)' }}
                                onMouseEnter={e => {
                                  (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-med)';
                                }}
                                onMouseLeave={e => {
                                  (e.currentTarget as HTMLElement).style.background = 'transparent';
                                }}
                              >
                                <span className="icon" style={{ fontSize: 18 }}>
                                  person_off
                                </span>
                              </button>
                            ) : (
                              <button
                                onClick={() => setConfirm({ type: 'deactivate', user: u })}
                                className="text-xs font-bold uppercase"
                                style={{ color: 'var(--c-primary)' }}
                              >
                                Activate
                              </button>
                            )
                          )}

                          {u.email !== authUser?.email && (
                            <button
                              onClick={() => setConfirm({ type: 'delete', user: u })}
                              className="p-1 rounded-lg transition-colors"
                              style={{ color: 'var(--c-error)' }}
                              onMouseEnter={e => {
                                (e.currentTarget as HTMLElement).style.background = 'var(--c-error-container)';
                              }}
                              onMouseLeave={e => {
                                (e.currentTarget as HTMLElement).style.background = 'transparent';
                              }}
                            >
                              <span className="icon" style={{ fontSize: 18 }}>
                                delete
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="col-span-12 lg:col-span-3">
          <div className="rounded-2xl p-6 h-full" style={{ background: 'var(--c-surface-low)' }}>
            <h3 className="font-manrope font-bold mb-5" style={{ color: 'var(--c-on-bg)' }}>
              Role Distribution
            </h3>
            <div className="space-y-3">
              {ALL_ROLES.map(r => {
                const count = users.filter(u => u.role === r).length;
                if (count === 0) return null;
                const s = ROLE_STYLE[r];
                return (
                  <div
                    key={r}
                    className="flex items-center justify-between py-2 px-3 rounded-xl"
                    style={{ background: 'var(--c-surface-lowest)' }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{ background: s.text }} />
                      <span className="text-xs font-semibold" style={{ color: 'var(--c-on-bg)' }}>
                        {ROLE_LABELS[r]}
                      </span>
                    </div>
                    <span className="text-xs font-black px-2 py-0.5 rounded-md" style={{ background: s.bg, color: s.text }}>
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="sm:hidden">
        <h3 className="font-manrope font-bold text-sm mb-3" style={{ color: 'var(--c-on-bg)' }}>
          Role Distribution
        </h3>
        <div className="flex gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
          {ALL_ROLES.map(r => {
            const count = users.filter(u => u.role === r).length;
            if (count === 0) return null;
            const s = ROLE_STYLE[r];
            return (
              <div
                key={r}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl flex-shrink-0"
                style={{ background: s.bg }}
              >
                <span className="text-xs font-bold" style={{ color: s.text }}>
                  {ROLE_LABELS[r]}
                </span>
                <span className="text-xs font-black px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.08)', color: s.text }}>
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div style={cardStyle} className="overflow-hidden">
        <div
          className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5"
          style={{ borderBottom: '1px solid var(--c-surface-low)' }}
        >
          <div className="flex items-center gap-3">
            <span className="icon" style={{ fontSize: 22, color: 'var(--c-primary)' }}>
              security
            </span>
            <h3 className="font-manrope font-bold text-base sm:text-lg" style={{ color: 'var(--c-on-bg)' }}>
              Role Permissions
            </h3>
          </div>

          <button
            className="sm:hidden text-xs font-bold px-3 py-1.5 rounded-lg"
            style={{ color: 'var(--c-primary)', background: '#d8e2ff' }}
            onClick={() => setShowAllMatrixRoles(v => !v)}
          >
            {showAllMatrixRoles ? 'Show Less' : 'All Roles'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr style={{ background: 'var(--c-surface-low)' }}>
                <th className="px-4 sm:px-6 py-3 sm:py-4 text-xs font-black uppercase tracking-wider" style={{ color: 'var(--c-on-surface-var)' }}>
                  Permission
                </th>
                {(showAllMatrixRoles ? MATRIX_ROLES_DESKTOP : MATRIX_ROLES_MOBILE).map(r => (
                  <th
                    key={r}
                    className="px-2 sm:px-6 py-3 sm:py-4 text-[10px] sm:text-xs font-black uppercase tracking-wider text-center"
                    style={{ color: 'var(--c-on-surface-var)', minWidth: 70 }}
                  >
                    <span className="hidden sm:inline">{ROLE_LABELS[r]}</span>
                    <span className="sm:hidden">{ROLE_LABELS[r].split(' ')[0]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLE_PERMISSIONS.map(({ area, roles }) => (
                <tr
                  key={area}
                  style={{ borderTop: '1px solid var(--c-surface-low)' }}
                  onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)')}
                  onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                >
                  <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-medium" style={{ color: 'var(--c-on-surface-var)' }}>
                    {area}
                  </td>
                  {(showAllMatrixRoles ? MATRIX_ROLES_DESKTOP : MATRIX_ROLES_MOBILE).map(r => (
                    <td key={r} className="px-2 sm:px-6 py-3 sm:py-4 text-center">
                      <span
                        className="icon"
                        style={{
                          fontSize: 18,
                          color: roles[r] ? '#006947' : 'var(--c-outline-var)',
                          fontVariationSettings: roles[r] ? "'FILL' 1" : "'FILL' 0",
                        }}
                      >
                        {roles[r] ? 'check_circle' : 'cancel'}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ background: 'rgba(20,27,43,0.4)', backdropFilter: 'blur(4px)' }}
          onClick={e => {
            if (e.target === e.currentTarget) {
              setConfirm(null);
              setConfirmError('');
            }
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl" style={{ background: 'var(--c-surface-lowest)' }}>
            <div className="sm:hidden flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full" style={{ background: 'var(--c-outline-var)' }} />
            </div>

            {confirm.type === 'approve' ? (
              <>
                <div className="p-6 sm:p-8">
                  <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5" style={{ background: '#dcfce7' }}>
                    <span className="icon" style={{ fontSize: 28, color: '#16a34a' }}>
                      how_to_reg
                    </span>
                  </div>

                  <h2 className="font-manrope font-extrabold text-lg sm:text-xl mb-1 text-center" style={{ color: 'var(--c-on-bg)' }}>
                    Approve User
                  </h2>

                  <p className="text-sm text-center mb-6" style={{ color: 'var(--c-on-surface-var)' }}>
                    You are accepting{' '}
                    <span className="font-bold" style={{ color: 'var(--c-on-bg)' }}>
                      {confirm.user.fullName}
                    </span>{' '}
                    to the platform. Select a role:
                  </p>

                  {confirmError && (
                    <div className="mb-4 flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm text-left" style={{ background: 'var(--c-error-container)', color: 'var(--c-error)' }}>
                      <span className="icon flex-shrink-0 mt-0.5" style={{ fontSize: 18 }}>
                        error
                      </span>
                      <span className="leading-snug">{confirmError}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    {ALL_ROLES.map(r => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setApproveRole(r);
                          setConfirm(prev => (prev ? { ...prev, newRole: r } : prev));
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all"
                        style={{
                          border: `2px solid ${approveRole === r ? 'var(--c-primary)' : 'var(--c-outline-var)'}`,
                          background: approveRole === r ? '#d8e2ff' : 'var(--c-surface-low)',
                        }}
                      >
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: ROLE_STYLE[r]?.text ?? '#6b7280' }} />
                        <div>
                          <p className="text-sm font-bold" style={{ color: approveRole === r ? 'var(--c-primary)' : 'var(--c-on-bg)' }}>
                            {ROLE_LABELS[r]}
                          </p>
                        </div>
                        {approveRole === r && (
                          <span className="icon ml-auto" style={{ fontSize: 20, color: 'var(--c-primary)' }}>
                            check_circle
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 p-4 sm:p-6" style={{ background: 'var(--c-surface-low)' }}>
                  <button
                    onClick={() => {
                      setConfirm(null);
                      setConfirmError('');
                      setEditingRoleId(null);
                    }}
                    className="flex-1 py-3 rounded-xl font-bold text-sm transition-colors"
                    style={{ color: 'var(--c-on-surface-var)' }}
                    onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'var(--c-surface-high)')}
                    onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirm}
                    disabled={saving}
                    className="flex-1 py-3 rounded-xl font-bold text-sm text-white active:scale-95 transition-transform disabled:opacity-60 flex items-center justify-center gap-2"
                    style={{ background: 'linear-gradient(135deg,#16a34a,#15803d)', boxShadow: '0 4px 12px -2px rgba(22,163,74,0.35)' }}
                  >
                    {saving ? (
                      <span className="icon animate-spin" style={{ fontSize: 18 }}>
                        progress_activity
                      </span>
                    ) : (
                      <span className="icon" style={{ fontSize: 18 }}>
                        check_circle
                      </span>
                    )}
                    Approve as {ROLE_LABELS[approveRole]}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="p-6 sm:p-8 text-center">
                  <div
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center mx-auto mb-4 sm:mb-6"
                    style={{ background: confirm.type === 'delete' ? 'var(--c-error-container)' : confirm.type === 'deactivate_suggest' ? '#fff7ed' : '#d8e2ff' }}
                  >
                    <span
                      className="icon"
                      style={{ fontSize: 28, color: confirm.type === 'delete' ? 'var(--c-error)' : confirm.type === 'deactivate_suggest' ? '#d97706' : 'var(--c-primary)' }}
                    >
                      {confirm.type === 'delete' ? 'delete_forever' : confirm.type === 'deactivate_suggest' ? 'warning' : confirm.type === 'role' ? 'rule_settings' : 'person_off'}
                    </span>
                  </div>

                  <h2 className="font-manrope font-extrabold text-lg sm:text-xl mb-2 sm:mb-3" style={{ color: 'var(--c-on-bg)' }}>
                    {confirm.type === 'delete'
                      ? 'Delete User'
                      : confirm.type === 'deactivate_suggest'
                        ? 'This User Cannot Be Deleted'
                        : confirm.type === 'role'
                          ? 'Confirm Role Change'
                          : confirm.user.active
                            ? 'Deactivate User'
                            : 'Activate User'}
                  </h2>

                  <p className="text-sm leading-relaxed" style={{ color: 'var(--c-on-surface-var)' }}>
                    {confirm.type === 'delete' && (
                      <>
                        Are you sure you want to permanently delete{' '}
                        <span className="font-bold" style={{ color: 'var(--c-on-bg)' }}>
                          {confirm.user.fullName}
                        </span>?
                      </>
                    )}

                    {confirm.type === 'deactivate_suggest' && (
                      <>
                        <span className="font-bold" style={{ color: 'var(--c-on-bg)' }}>
                          {confirm.user.fullName}
                        </span>{' '}
                        cannot be deleted because they have history records. Do you want to deactivate instead?
                      </>
                    )}

                    {confirm.type === 'role' && confirm.newRole && (
                      <>
                        Do you want to change{' '}
                        <span className="font-bold" style={{ color: 'var(--c-on-bg)' }}>
                          {confirm.user.fullName}
                        </span>
                        's role from{' '}
                        <span style={{ textDecoration: 'line-through' }}>{ROLE_LABELS[confirm.user.role]}</span> to{' '}
                        <span className="font-bold" style={{ color: 'var(--c-primary)' }}>
                          {ROLE_LABELS[confirm.newRole]}
                        </span>?
                      </>
                    )}

                    {confirm.type === 'deactivate' && (
                      <>
                        Are you sure you want to {confirm.user.active ? 'deactivate' : 'activate'}{' '}
                        <span className="font-bold" style={{ color: 'var(--c-on-bg)' }}>
                          {confirm.user.fullName}
                        </span>?
                      </>
                    )}
                  </p>

                  {confirmError && (
                    <div className="mt-4 flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm text-left" style={{ background: 'var(--c-error-container)', color: 'var(--c-error)' }}>
                      <span className="icon flex-shrink-0 mt-0.5" style={{ fontSize: 18 }}>
                        error
                      </span>
                      <span className="leading-snug">{confirmError}</span>
                    </div>
                  )}
                </div>

                <div className="flex gap-3 p-4 sm:p-6" style={{ background: 'var(--c-surface-low)' }}>
                  <button
                    onClick={() => {
                      setConfirm(null);
                      setConfirmError('');
                      setEditingRoleId(null);
                    }}
                    className="flex-1 py-3 rounded-xl font-bold text-sm transition-colors"
                    style={{ color: 'var(--c-on-surface-var)' }}
                    onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'var(--c-surface-high)')}
                    onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirm}
                    disabled={saving}
                    className="flex-1 py-3 rounded-xl font-bold text-sm text-white active:scale-95 transition-transform disabled:opacity-60 flex items-center justify-center gap-2"
                    style={{
                      background: confirm.type === 'delete' ? 'var(--c-error)' : confirm.type === 'deactivate_suggest' ? '#d97706' : 'linear-gradient(135deg,#0058be,#2170e4)',
                      boxShadow: '0 4px 12px -2px rgba(0,88,190,0.3)',
                    }}
                  >
                    {saving ? <span className="icon animate-spin" style={{ fontSize: 18 }}>progress_activity</span> : null}
                    {confirm.type === 'delete' ? 'Delete' : confirm.type === 'deactivate_suggest' ? 'Deactivate' : 'Confirm & Save'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showInvite && (
        <div
          className="fixed inset-0 z-50 overflow-hidden"
          onClick={e => {
            if (e.target === e.currentTarget) { setShowInvite(false); setInviteEmail(''); setInviteFullName(''); setInvitePassword('Atelier2024!'); }
          }}
          style={{ background: 'rgba(20,27,43,0.3)', backdropFilter: 'blur(3px)' }}
        >
          <div
            className="absolute inset-x-0 bottom-0 sm:inset-y-0 sm:inset-x-auto sm:right-0 w-full sm:max-w-md flex flex-col shadow-2xl"
            style={{
              background: 'var(--c-surface-lowest)',
              borderLeft: '1px solid var(--c-outline-var)',
              borderRadius: '24px 24px 0 0',
              maxHeight: '92vh',
            }}
          >
            <div className="sm:hidden flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-10 h-1 rounded-full" style={{ background: 'var(--c-outline-var)' }} />
            </div>

            <div
              className="flex items-start justify-between p-5 sm:p-6 flex-shrink-0"
              style={{ borderBottom: '1px solid var(--c-surface-low)' }}
            >
              <div>
                <h2 className="font-manrope font-bold text-lg sm:text-xl" style={{ color: 'var(--c-on-bg)' }}>
                  Add New User
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--c-on-surface-var)' }}>
                  Add a new member to your workshop team.
                </p>
              </div>

              <button onClick={() => { setShowInvite(false); setInviteEmail(''); setInviteFullName(''); setInvitePassword('Atelier2024!'); }} className="p-2 rounded-xl" style={{ color: 'var(--c-on-surface-var)' }}>
                <span className="icon" style={{ fontSize: 22 }}>
                  close
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--c-on-surface-var)' }}>
                    Full Name
                  </label>
                  <input
                    type="text"
                    placeholder="John Smith"
                    value={inviteFullName}
                    onChange={e => setInviteFullName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      background: 'var(--c-surface-low)',
                      border: '1px solid var(--c-outline-var)',
                      borderRadius: 12,
                      fontSize: 14,
                      color: 'var(--c-on-bg)',
                      outline: 'none',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--c-on-surface-var)' }}>
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="example@atelier.com"
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      background: 'var(--c-surface-low)',
                      border: '1px solid var(--c-outline-var)',
                      borderRadius: 12,
                      fontSize: 14,
                      color: 'var(--c-on-bg)',
                      outline: 'none',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--c-on-surface-var)' }}>
                    Initial Password
                  </label>
                  <input
                    type="text"
                    placeholder="Atelier2024!"
                    value={invitePassword}
                    onChange={e => setInvitePassword(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      background: 'var(--c-surface-low)',
                      border: '1px solid var(--c-outline-var)',
                      borderRadius: 12,
                      fontSize: 14,
                      color: 'var(--c-on-bg)',
                      outline: 'none',
                      fontFamily: 'monospace',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider mb-1.5" style={{ color: 'var(--c-on-surface-var)' }}>
                    User Role
                  </label>
                  <select
                    value={inviteRole}
                    onChange={e => setInviteRole(e.target.value as Role)}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      background: 'var(--c-surface-low)',
                      border: '1px solid var(--c-outline-var)',
                      borderRadius: 12,
                      fontSize: 14,
                      color: 'var(--c-on-bg)',
                      outline: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    {ALL_ROLES.map(r => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-2xl space-y-3" style={{ background: 'var(--c-surface-low)' }}>
                <h4 className="text-sm font-bold" style={{ color: 'var(--c-on-bg)' }}>
                  About Selected Role
                </h4>

                <div className="flex items-start gap-3">
                  <span className="icon" style={{ fontSize: 22, color: 'var(--c-primary)' }}>
                    badge
                  </span>
                  <div>
                    <p className="text-sm font-bold" style={{ color: 'var(--c-on-bg)' }}>
                      {ROLE_LABELS[inviteRole]}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--c-on-surface-var)' }}>
                      The user can log in with the password you set above after being added to the system.
                    </p>
                  </div>
                </div>

                <div
                  className="flex items-center gap-2 p-3 rounded-xl"
                  style={{ background: 'rgba(0,88,190,0.06)', border: '1px solid rgba(0,88,190,0.12)' }}
                >
                  <span className="icon" style={{ fontSize: 16, color: 'var(--c-primary)' }}>
                    info
                  </span>
                  <p className="text-xs" style={{ color: 'var(--c-primary)' }}>
                    Password: <strong>{invitePassword || 'Atelier2024!'}</strong> — Recommended to change on first login.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 flex-shrink-0" style={{ borderTop: '1px solid var(--c-surface-low)' }}>
              <button
                onClick={handleInvite}
                disabled={inviteSending || !inviteEmail.trim() || !inviteFullName.trim()}
                className="w-full py-4 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 silk-gradient active:scale-95 transition-transform disabled:opacity-50"
                style={{ boxShadow: '0 4px 20px -4px rgba(0,88,190,0.5)' }}
              >
                {inviteSending ? (
                  <span className="icon animate-spin" style={{ fontSize: 20 }}>
                    progress_activity
                  </span>
                ) : (
                  <>
                    <span className="icon" style={{ fontSize: 20 }}>
                      person_add
                    </span>
                    Add User
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="fixed bottom-8 left-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-full shadow-xl text-sm font-semibold"
          style={{
            transform: 'translateX(-50%)',
            background: 'rgba(41,48,64,0.95)',
            color: '#edf0ff',
            backdropFilter: 'blur(12px)',
            maxWidth: 'calc(100vw - 48px)',
          }}
        >
          <span className="icon" style={{ fontSize: 18, color: '#4edea3' }}>
            check_circle
          </span>
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}