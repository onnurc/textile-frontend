import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createModel } from '../api/models';
import { getAllUsers } from '../api/users';
import type { ModelRequestDTO, ModelStatus, Priority, UserResponseDTO } from '../types';

const STATUS_LABELS: Record<ModelStatus, string> = {
  IN_DESIGN: 'Design',
  TECHNICAL_DESIGN: 'Technical Design',
  IN_PRODUCTION: 'Production Sewing',
  IN_CUTTING: 'Cutting',
  MATERIAL_PREPARATION: 'Material Preparation',
  SERIAL_PRODUCTION: 'Sample Production',
  IN_WAREHOUSE: 'In Warehouse',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  URGENT: 'Urgent',
  CRITICAL: 'Critical',
};

const INITIAL: ModelRequestDTO = {
  modelName: '',
  brand: '',
  season: '',
  category: '',
  description: '',
  priority: 'NORMAL',
  sizeRange: '',
  deadline: '',
  notes: '',
  status: 'IN_DESIGN',
  assignedToUserId: null,
};

export default function ModelCreatePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<ModelRequestDTO>(INITIAL);
  const [users, setUsers] = useState<UserResponseDTO[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getAllUsers().then(d => setUsers(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  const set = (key: keyof ModelRequestDTO, value: string | number | null) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.modelName.trim() || !form.brand.trim()) {
      setError('Model name and brand are required.');
      return;
    }
    if (!form.season.trim() || form.season.trim().length < 5) {
      setError('Season must be at least 5 characters (e.g. "2025 Spring/Summer").');
      return;
    }
    if (!form.category.trim() || form.category.trim().length < 5) {
      setError('Category must be at least 5 characters (e.g. "Outerwear").');
      return;
    }
    if (!form.sizeRange.trim()) {
      setError('Size range is required (e.g. "XS-XL").');
      return;
    }
    setSaving(true);
    setError('');
    const payload: any = {
      modelName: form.modelName,
      brand: form.brand,
      season: form.season,
      category: form.category,
      priority: form.priority,
      sizeRange: form.sizeRange,
      ...(form.description && { description: form.description }),
      ...(form.notes && { notes: form.notes }),
      ...(form.deadline && { deadline: `${form.deadline}T00:00:00` }),
      ...(form.assignedToUserId && { assignedToUserId: form.assignedToUserId }),
    };
    try {
      const created = await createModel(payload);
      navigate(`/models/${created.id}`);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.response?.data || err?.message || 'Unknown error';
      setError(`Error: ${msg}`);
      console.error('createModel error:', err?.response?.data);
      setSaving(false);
    }
  };

  const inputCls = "w-full px-4 py-3 rounded-xl text-sm outline-none transition-all";
  const inputStyle = {
    background: 'var(--c-surface-low)',
    border: '1.5px solid var(--c-outline-var)',
    color: 'var(--c-on-bg)',
  };
  const focusStyle = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    (e.target as HTMLElement).style.borderColor = 'var(--c-primary)';
  };
  const blurStyle = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    (e.target as HTMLElement).style.borderColor = 'var(--c-outline-var)';
  };

  const labelCls = "block text-xs font-bold uppercase tracking-wider mb-1.5";
  const labelStyle = { color: 'var(--c-on-surface-var)' };

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <button
          onClick={() => navigate('/models')}
          className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors flex-shrink-0"
          style={{ background: 'var(--c-surface-low)', color: 'var(--c-on-surface-var)' }}
          onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-med)'}
          onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)'}
        >
          <span className="icon" style={{ fontSize: 22 }}>arrow_back</span>
        </button>
        <div>
          <nav className="flex items-center gap-1 text-xs mb-1" style={{ color: 'var(--c-on-surface-var)' }}>
            <span>Models</span>
            <span className="icon" style={{ fontSize: 14 }}>chevron_right</span>
            <span style={{ color: 'var(--c-primary)' }} className="font-medium">New Model</span>
          </nav>
          <h1 className="font-manrope font-extrabold text-2xl lg:text-3xl tracking-tight" style={{ color: 'var(--c-on-bg)' }}>
            Create New Model
          </h1>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <div className="rounded-2xl p-6" style={{ background: 'var(--c-surface-lowest)', boxShadow: '0 2px 12px -2px rgba(20,27,43,0.06)' }}>
          <h2 className="font-manrope font-bold text-base mb-5" style={{ color: 'var(--c-on-bg)' }}>
            Basic Information
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label className={labelCls} style={labelStyle}>Model Name *</label>
              <input
                className={inputCls}
                style={inputStyle}
                placeholder="Ex: Women's Trench Coat"
                value={form.modelName}
                onChange={e => set('modelName', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
                required
              />
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Brand *</label>
              <input
                className={inputCls}
                style={inputStyle}
                placeholder="Brand name"
                value={form.brand}
                onChange={e => set('brand', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
                required
              />
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Season *</label>
              <input
                className={inputCls}
                style={inputStyle}
                placeholder="Ex: 2025 Spring/Summer"
                value={form.season}
                onChange={e => set('season', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              />
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Category *</label>
              <input
                className={inputCls}
                style={inputStyle}
                placeholder="Ex: Outerwear, Dress..."
                value={form.category}
                onChange={e => set('category', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              />
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Size Range *</label>
              <input
                className={inputCls}
                style={inputStyle}
                placeholder="Ex: XS-XL"
                value={form.sizeRange}
                onChange={e => set('sizeRange', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              />
            </div>
          </div>
        </div>

        {/* Production Details */}
        <div className="rounded-2xl p-6" style={{ background: 'var(--c-surface-lowest)', boxShadow: '0 2px 12px -2px rgba(20,27,43,0.06)' }}>
          <h2 className="font-manrope font-bold text-base mb-5" style={{ color: 'var(--c-on-bg)' }}>
            Production Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className={labelCls} style={labelStyle}>Starting Stage</label>
              <select
                className={inputCls}
                style={{ ...inputStyle, cursor: 'pointer' }}
                value={form.status}
                onChange={e => set('status', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              >
                {(Object.entries(STATUS_LABELS) as [ModelStatus, string][]).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Priority</label>
              <select
                className={inputCls}
                style={{ ...inputStyle, cursor: 'pointer' }}
                value={form.priority}
                onChange={e => set('priority', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              >
                {(Object.entries(PRIORITY_LABELS) as [Priority, string][]).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Deadline</label>
              <input
                type="date"
                className={inputCls}
                style={inputStyle}
                value={form.deadline ?? ''}
                onChange={e => set('deadline', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              />
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Assigned Person</label>
              <select
                className={inputCls}
                style={{ ...inputStyle, cursor: 'pointer' }}
                value={form.assignedToUserId ?? ''}
                onChange={e => set('assignedToUserId', e.target.value ? Number(e.target.value) : null)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              >
                <option value="">Unassigned</option>
                {users.filter(u => u.active).map(u => (
                  <option key={u.id} value={u.id}>{u.fullName}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Description & Notes */}
        <div className="rounded-2xl p-6" style={{ background: 'var(--c-surface-lowest)', boxShadow: '0 2px 12px -2px rgba(20,27,43,0.06)' }}>
          <h2 className="font-manrope font-bold text-base mb-5" style={{ color: 'var(--c-on-bg)' }}>
            Description & Notes
          </h2>
          <div className="space-y-5">
            <div>
              <label className={labelCls} style={labelStyle}>Description</label>
              <textarea
                rows={3}
                className={inputCls}
                style={{ ...inputStyle, resize: 'vertical' }}
                placeholder="Detailed description about the model..."
                value={form.description}
                onChange={e => set('description', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              />
            </div>
            <div>
              <label className={labelCls} style={labelStyle}>Notes</label>
              <textarea
                rows={2}
                className={inputCls}
                style={{ ...inputStyle, resize: 'vertical' }}
                placeholder="Additional notes, special instructions..."
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
                onFocus={focusStyle}
                onBlur={blurStyle}
              />
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: 'var(--c-error-container)', color: 'var(--c-on-error-container)' }}>
            <span className="icon flex-shrink-0" style={{ fontSize: 20 }}>error</span>
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 pb-8">
          <button
            type="button"
            onClick={() => navigate('/models')}
            className="flex-1 sm:flex-none px-6 py-3 rounded-xl font-bold text-sm transition-colors"
            style={{ background: 'var(--c-surface-low)', color: 'var(--c-on-surface-var)' }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-med)'}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)'}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 sm:flex-none px-8 py-3 rounded-xl font-bold text-sm text-white silk-gradient flex items-center justify-center gap-2 disabled:opacity-60 active:scale-95 transition-transform"
            style={{ boxShadow: '0 4px 14px -4px rgba(0,88,190,0.4)' }}
          >
            {saving ? (
              <span className="icon animate-spin" style={{ fontSize: 18 }}>progress_activity</span>
            ) : (
              <span className="icon" style={{ fontSize: 18 }}>check</span>
            )}
            {saving ? 'Creating...' : 'Create Model'}
          </button>
        </div>
      </form>
    </div>
  );
}
