import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllModels, getModelImages, advanceModelStatus, updateModel } from '../api/models';
import { getMyProfile, getNextStageUsers } from '../api/users';
import { getAllStages } from '../api/stages';
import { getStageHistoriesByModel, upsertStageHistoryNote, createStageHistory } from '../api/stageHistories';
import type { ModelResponseDTO, ModelStatus, UserResponseDTO, StageResponseDTO } from '../types';
import {
  Package, CheckCircle2, AlertTriangle, LogOut, Calendar,
  TrendingUp, Bell, Search, X, User, ArrowRight, Clock,
  LayoutGrid, List, Ruler, History, Send, ChevronDown,
} from 'lucide-react';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#f7fbf8',
  panel: '#ffffff',
  card: '#ffffff',
  border: '#e5e7eb',
  borderMid: '#d1d5db',
  text: '#111827',
  textSub: '#6b7280',
  textDim: '#9ca3af',
  teal: '#0d9488',
  tealDark: '#0f766e',
  tealBg: 'rgba(13,148,136,0.08)',
  emerald: '#059669',
  green: '#16a34a',
  greenBg: 'rgba(22,163,74,0.08)',
  red: '#dc2626',
  redBg: 'rgba(220,38,38,0.06)',
  amber: '#d97706',
  amberBg: 'rgba(217,119,6,0.08)',
  blue: '#2563eb',
  blueBg: 'rgba(37,99,235,0.08)',
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ModelWithImage extends Omit<ModelResponseDTO, 'images' | 'imageUrl'> {
  images?: string[];
  imageUrl?: string;
  handoverNote?: string;
  handoverUserName?: string;
  handoverStageName?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUS_ORDER: ModelStatus[] = [
  'IN_DESIGN', 'TECHNICAL_DESIGN', 'IN_PRODUCTION', 'IN_CUTTING',
  'MATERIAL_PREPARATION', 'SERIAL_PRODUCTION', 'IN_WAREHOUSE', 'COMPLETED',
];

const MP_ACTIVE = new Set<ModelStatus>(['MATERIAL_PREPARATION']);

const NEXT_STATUS: Partial<Record<ModelStatus, ModelStatus>> = {
  MATERIAL_PREPARATION: 'SERIAL_PRODUCTION',
};

const NEXT_STATUS_LABEL: Partial<Record<ModelStatus, string>> = {
  MATERIAL_PREPARATION: 'Send to Next Stage',
};

const PRIORITY_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  LOW:      { label: 'Low',  color: '#6b7280', bg: 'rgba(107,114,128,0.10)', border: 'rgba(107,114,128,0.25)' },
  NORMAL:   { label: 'Normal', color: C.amber,   bg: C.amberBg,               border: 'rgba(217,119,6,0.25)'   },
  HIGH:     { label: 'High', color: '#f97316', bg: 'rgba(249,115,22,0.10)', border: 'rgba(249,115,22,0.25)'  },
  URGENT:   { label: 'Urgent',   color: C.red,     bg: C.redBg,                 border: 'rgba(220,38,38,0.25)'   },
  CRITICAL: { label: 'Critical', color: '#b91c1c', bg: 'rgba(185,28,28,0.12)',  border: 'rgba(185,28,28,0.30)'   },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function isPassedMPStage(status: ModelStatus) {
  if (status === 'CANCELLED') return false;
  const maxActive = Math.max(...[...MP_ACTIVE].map((s) => STATUS_ORDER.indexOf(s)));
  return STATUS_ORDER.indexOf(status) > maxActive;
}
function isOverdue(m: ModelResponseDTO) {
  if (!m.deadline) return false;
  if (m.status === 'COMPLETED' || m.status === 'CANCELLED') return false;
  return new Date(m.deadline) < new Date();
}
function fmt(date: string | null) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ─── StatCard ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, accent, bg }: {
  label: string; value: number; icon: React.ElementType; accent: string; bg: string;
}) {
  return (
    <div style={{
      background: C.card, border: `1px solid ${C.border}`, borderRadius: 14,
      padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 16,
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ width: 4, position: 'absolute', left: 0, top: 0, bottom: 0, background: accent, borderRadius: '14px 0 0 14px' }} />
      <div style={{ background: bg, borderRadius: 10, padding: 10, flexShrink: 0 }}>
        <Icon style={{ width: 20, height: 20, color: accent }} />
      </div>
      <div>
        <p style={{ margin: 0, fontSize: 12, color: C.textSub, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</p>
        <p style={{ margin: '3px 0 0', fontSize: 28, fontWeight: 700, color: C.text, lineHeight: 1 }}>{value}</p>
      </div>
    </div>
  );
}

// ─── FasonDropdown ────────────────────────────────────────────────────────────
function FasonDropdown({ users, value, onChange }: {
  users: UserResponseDTO[];
  value: number | null;
  onChange: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = users.find((u) => u.id === value);
  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: '100%', height: 48, background: C.panel,
          border: `1px solid ${C.borderMid}`, borderRadius: 12,
          color: C.text, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', padding: '0 16px', cursor: 'pointer',
          fontSize: 14,
        }}
      >
        <span style={{ color: selected ? C.text : C.textDim }}>
          {selected ? selected.fullName : 'Select a subcontractor...'}
        </span>
        <ChevronDown size={16} color={C.textDim} />
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '105%', left: 0, right: 0,
          background: C.panel, border: `1px solid ${C.borderMid}`,
          borderRadius: 12, zIndex: 20, maxHeight: 200, overflowY: 'auto',
          boxShadow: '0 8px 24px rgba(0,0,0,0.10)',
        }}>
          {users.map((u) => (
            <div
              key={u.id}
              onClick={() => { onChange(u.id); setOpen(false); }}
              style={{
                padding: '12px 16px', cursor: 'pointer',
                borderBottom: `1px solid ${C.border}`, fontSize: 14,
                color: C.text, background: value === u.id ? C.tealBg : 'transparent',
                transition: 'background 0.12s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = C.tealBg)}
              onMouseLeave={(e) => (e.currentTarget.style.background = value === u.id ? C.tealBg : 'transparent')}
            >
              {u.fullName}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── ModelCard ────────────────────────────────────────────────────────────────
function ModelCard({ model, onClick, onSaveNote }: {
  model: ModelWithImage;
  onClick: () => void;
  onSaveNote: (id: number, note: string) => Promise<void>;
}) {
  const [hovered, setHovered] = useState(false);
  const [imgIndex, setImgIndex] = useState(0);
  const [localNote, setLocalNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const images = model.images || (model.imageUrl ? [model.imageUrl] : []);
  const hasMultiple = images.length > 1;
  const overdue = isOverdue(model);
  const done = isPassedMPStage(model.status);
  const inMP = model.status === 'MATERIAL_PREPARATION';
  const incomingLabel = model.handoverStageName ? `${model.handoverStageName} Note` : 'Previous Stage Note';

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!localNote.trim()) return;
    setIsSaving(true);
    try {
      await onSaveNote(model.id, localNote);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setImgIndex(0); }}
      style={{
        background: C.card,
        border: `1px solid ${overdue ? 'rgba(220,38,38,0.4)' : inMP ? 'rgba(13,148,136,0.3)' : C.border}`,
        borderRadius: 14, overflow: 'hidden', cursor: 'pointer',
        transition: 'transform 0.2s, box-shadow 0.2s',
        transform: hovered ? 'translateY(-4px)' : 'none',
        boxShadow: hovered ? '0 8px 24px rgba(13,148,136,0.12)' : 'none',
        display: 'flex', flexDirection: 'column',
      }}
    >
      {/* Görsel */}
      <div style={{ position: 'relative', aspectRatio: '3/4', background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {images.length > 0 ? (
          <img src={images[imgIndex]} alt={model.modelName}
            style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 10 }} />
        ) : (
          <Package style={{ width: 32, height: 32, color: '#9ca3af' }} />
        )}
        {hasMultiple && hovered && (
          <>
            <button onClick={(e) => { e.stopPropagation(); setImgIndex(p => (p - 1 + images.length) % images.length); }} style={navBtnStyle({ left: 5 })}>‹</button>
            <button onClick={(e) => { e.stopPropagation(); setImgIndex(p => (p + 1) % images.length); }} style={navBtnStyle({ right: 5 })}>›</button>
            <div style={{ position: 'absolute', bottom: 8, display: 'flex', gap: 4 }}>
              {images.map((_, i) => <div key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: i === imgIndex ? C.teal : 'rgba(0,0,0,0.2)' }} />)}
            </div>
          </>
        )}
        <div style={{ position: 'absolute', top: 8, left: 8 }}>
          {done
            ? <span style={badge(C.green)}>COMPLETED</span>
            : inMP
              ? <span style={badge(C.teal)}>HAZIRLIKTA</span>
              : overdue && <span style={badge(C.red)}>OVERDUE</span>}
        </div>
      </div>

      {/* Bilgi */}
      <div style={{ padding: '12px 12px 8px' }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: C.text }}>{model.modelName}</h3>
        <p style={{ margin: '4px 0', fontSize: 12, color: C.textSub }}>{model.brand} • {model.season}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4, fontSize: 12, color: overdue ? C.red : C.textSub }}>
          <Calendar size={12} />
          <span>{fmt(model.deadline)}</span>
        </div>
      </div>

      {/* Not alanı */}
      <div onClick={(e) => e.stopPropagation()} style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {model.handoverNote && (
          <div style={{ background: 'rgba(13,148,136,0.05)', borderLeft: `3px solid ${C.teal}`, borderRadius: '0 8px 8px 0', padding: '8px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
              <History size={11} color={C.teal} />
              <span style={{ fontSize: 10, fontWeight: 700, color: C.teal, textTransform: 'uppercase' }}>{incomingLabel}</span>
              {model.handoverUserName && <span style={{ fontSize: 10, color: C.textDim }}>— {model.handoverUserName}</span>}
            </div>
            <p style={{ margin: 0, fontSize: 11, color: C.textSub, fontStyle: 'italic', lineHeight: 1.4 }}>"{model.handoverNote}"</p>
          </div>
        )}

        {!done && (
          <div style={{ position: 'relative' }}>
            <textarea
              value={localNote}
              onChange={(e) => setLocalNote(e.target.value)}
              placeholder="Leave a note for serial production..."
              style={{
                width: '100%', height: 68, borderRadius: 10,
                border: `1px solid ${saved ? C.green : C.borderMid}`,
                padding: '8px 10px', paddingBottom: 28, fontSize: 12, resize: 'none',
                outline: 'none', background: '#fff', color: C.text,
                boxSizing: 'border-box', fontFamily: 'inherit', transition: 'border-color 0.2s',
              }}
              onFocus={(e) => e.target.style.borderColor = C.teal}
              onBlur={(e) => e.target.style.borderColor = saved ? C.green : C.borderMid}
            />
            <button
              onClick={handleSave}
              disabled={isSaving || !localNote.trim()}
              style={{
                position: 'absolute', bottom: 6, right: 6,
                background: saved ? C.green : C.teal, color: '#fff',
                border: 'none', borderRadius: 7, padding: '5px 10px',
                cursor: localNote.trim() && !isSaving ? 'pointer' : 'not-allowed',
                display: 'flex', alignItems: 'center', gap: 5,
                fontSize: 11, fontWeight: 600,
                opacity: !localNote.trim() ? 0.5 : 1,
                transition: 'background 0.2s, opacity 0.2s',
              }}
            >
              {isSaving ? '...' : saved ? '✓ Saved' : <><Send size={11} /> Kaydet</>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const badge = (color: string): React.CSSProperties => ({
  background: color, color: '#fff', borderRadius: 6, padding: '3px 8px', fontSize: 10, fontWeight: 700,
});

const navBtnStyle = (pos: object): React.CSSProperties => ({
  position: 'absolute', ...pos, top: '50%', transform: 'translateY(-50%)',
  background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none',
  width: 28, height: 28, borderRadius: '50%', cursor: 'pointer', fontSize: 20,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
});

// ─── InfoBox ──────────────────────────────────────────────────────────────────
function InfoBox({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <Icon style={{ width: 13, height: 13, color: C.textDim }} />
        <p style={{ margin: 0, fontSize: 11, color: C.textDim, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</p>
      </div>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text }}>{value}</p>
    </div>
  );
}

// ─── Model Detail Modal ───────────────────────────────────────────────────────
function ModelDetailModal({ model, open, onClose, onSendToSerialProduction, serialProductionUsers, loadingUsers, stages, currentUser }: {
  model: ModelWithImage | null;
  open: boolean;
  stages: StageResponseDTO[];
  currentUser: UserResponseDTO | null;
  loadingUsers: boolean;
  serialProductionUsers: UserResponseDTO[];
  onClose: () => void;
  onSendToSerialProduction: (id: number, userId: number, note: string) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [activeImg, setActiveImg] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [note, setNote] = useState('');
  const [selectedUser, setSelectedUser] = useState<number | null>(null);

  useEffect(() => {
    if (open && model) {
      setError(''); setSubmitting(false); setActiveImg(0);
      setIsFullscreen(false); setNote(''); setSelectedUser(null);
    }
  }, [open, model]);

  if (!open || !model) return null;

  const images = model.images || (model.imageUrl ? [model.imageUrl] : []);
  const hasMultiple = images.length > 1;
  const pm = PRIORITY_META[model.priority] ?? PRIORITY_META.NORMAL;
  const nextStatus = NEXT_STATUS[model.status];
  const nextLabel = NEXT_STATUS_LABEL[model.status];
  const done = isPassedMPStage(model.status);
  const overdue = isOverdue(model);
  const inMP = model.status === 'MATERIAL_PREPARATION';
  const hasIncoming = !!model.handoverNote;
  const incomingLabel = model.handoverStageName ? `${model.handoverStageName} Note` : 'Previous Stage Note';

  const handleSend = async () => {
    if (!selectedUser) { setError('Please select a subcontractor.'); return; }
    setSubmitting(true);
    setError('');
    try {
      await onSendToSerialProduction(model.id, selectedUser, note);
      onClose();
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        setError('You do not have permission for this action. Please contact your manager.');
      } else {
        setError(err.message || 'Could not advance stage, please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2vh 2vw' }}>
        <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(17,24,39,0.4)', backdropFilter: 'blur(4px)' }} />
        <div style={{
          position: 'relative', width: '100%', maxWidth: 1300, height: '90vh',
          borderRadius: 24, background: C.card, border: `1px solid ${C.borderMid}`,
          display: 'flex', overflow: 'hidden', boxShadow: '0 40px 80px rgba(0,0,0,0.18)',
        }}>
          {/* LEFT: Image */}
          <div style={{ flex: 1.6, background: '#f3f4f6', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: `1px solid ${C.border}` }}>
            {images.length > 0 ? (
              <div onClick={() => setIsFullscreen(true)} style={{ width: '100%', height: '100%', cursor: 'zoom-in', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={images[activeImg]} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                <div style={{ position: 'absolute', bottom: 20, right: 20, background: 'rgba(0,0,0,0.5)', padding: 8, borderRadius: '50%', color: '#fff', opacity: 0.7 }}>
                  <Search size={20} />
                </div>
              </div>
            ) : (
              <Package style={{ width: 80, height: 80, color: C.textDim }} />
            )}
            {hasMultiple && (
              <>
                <button onClick={(e) => { e.stopPropagation(); setActiveImg((p) => (p - 1 + images.length) % images.length); }} style={modalNavBtn({ left: 20 })}>‹</button>
                <button onClick={(e) => { e.stopPropagation(); setActiveImg((p) => (p + 1) % images.length); }} style={modalNavBtn({ right: 20 })}>›</button>
              </>
            )}
          </div>

          {/* RIGHT: Detail */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: C.panel, minWidth: 400 }}>
            <div style={{ padding: '32px 32px 24px', borderBottom: `1px solid ${C.border}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: C.text, lineHeight: 1.2 }}>{model.modelName}</h2>
                  <p style={{ margin: '8px 0 0', fontSize: 15, color: C.textSub }}>{[model.brand, model.season, model.category].filter(Boolean).join(' · ')}</p>
                </div>
                <button onClick={onClose} style={{ background: '#f3f4f6', border: 'none', color: C.textSub, cursor: 'pointer', padding: 8, borderRadius: 10 }}><X size={20} /></button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>

              {/* Note from previous stage */}
              {hasIncoming && (
                <div style={{ background: 'rgba(13,148,136,0.04)', border: `1px solid rgba(13,148,136,0.18)`, borderRadius: 14, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div style={{ width: 30, height: 30, borderRadius: '50%', background: `linear-gradient(135deg, ${C.teal}, ${C.emerald})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: '#fff' }}>
                      {model.handoverUserName?.charAt(0).toUpperCase() || 'K'}
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>{model.handoverUserName || 'Previous Staff'}</p>
                      <p style={{ margin: 0, fontSize: 11, color: C.teal, fontWeight: 600 }}>{incomingLabel}</p>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, fontStyle: 'italic', lineHeight: 1.5 }}>"{model.handoverNote}"</p>
                </div>
              )}

              {/* Rozetler */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <span style={{ background: pm.bg, color: pm.color, border: `1px solid ${pm.border}`, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>
                  {pm.label}  Priority
                </span>
                {inMP && !done && <span style={{ background: C.tealBg, color: C.teal, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>In Material Preparation</span>}
                {done && <span style={{ background: C.greenBg, color: C.green, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>Completed</span>}
                {overdue && !done && <span style={{ background: C.redBg, color: C.red, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>Overdue</span>}
              </div>

              {/* Bilgi */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <InfoBox label="Delivery Date" value={fmt(model.deadline)} icon={Calendar} />
                <InfoBox label="Size Range" value={model.sizeRange || 'Not specified'} icon={Ruler} />
              </div>

              {model.description && (
                <div style={{ background: '#f9fafb', padding: 18, borderRadius: 14, border: `1px solid ${C.border}` }}>
                  <p style={{ margin: '0 0 8px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Description</p>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, lineHeight: 1.6 }}>{model.description}</p>
                </div>
              )}

              {/* Not girişi — sadece aktif MATERIAL_PREPARATION modelleri için */}
              {inMP && (
                <div style={{ background: '#f9fafb', padding: 20, borderRadius: 16, border: `1px solid ${C.border}` }}>
                  <p style={{ margin: '0 0 10px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    MATERIAL SPECIALIST NOTE / DESCRIPTION
                  </p>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Enter technical details for the subcontractor..."
                    rows={4}
                    style={{
                      width: '100%', resize: 'vertical', border: `1px solid ${C.borderMid}`,
                      borderRadius: 10, padding: '10px 12px', fontSize: 13, color: C.text,
                      background: '#fff', outline: 'none', boxSizing: 'border-box',
                      fontFamily: 'inherit', lineHeight: 1.5,
                    }}
                    onFocus={(e) => e.target.style.borderColor = C.teal}
                    onBlur={(e) => e.target.style.borderColor = C.borderMid}
                  />
                </div>
              )}

              {/* Seri üretim personeli seçimi */}
              {inMP && (
                <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 20 }}>
                  <p style={{ margin: '0 0 10px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    SELECT SUBCONTRACTOR
                  </p>
                  {loadingUsers ? (
                    <p style={{ color: C.textSub, fontSize: 13 }}>Loading...</p>
                  ) : (
                    <FasonDropdown
                      users={serialProductionUsers}
                      value={selectedUser}
                      onChange={setSelectedUser}
                    />
                  )}
                </div>
              )}

              {error && (
                <div style={{ color: C.red, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={16} /> {error}
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '20px 32px', borderTop: `1px solid ${C.border}`, display: 'flex', gap: 12 }}>
              <button onClick={onClose} style={{ flex: 1, height: 50, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSub, cursor: 'pointer', fontSize: 15, fontWeight: 600 }}>
                Kapat
              </button>
              {inMP && nextStatus && (
                <button
                  onClick={handleSend}
                  disabled={submitting || !selectedUser}
                  style={{
                    flex: 2, height: 50, borderRadius: 12, border: 'none',
                    background: selectedUser
                      ? `linear-gradient(135deg, ${C.teal}, ${C.emerald})`
                      : C.border,
                    color: selectedUser ? '#fff' : C.textDim,
                    cursor: submitting || !selectedUser ? 'not-allowed' : 'pointer',
                    fontSize: 15, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                    opacity: submitting ? 0.7 : 1,
                    transition: 'background 0.2s',
                  }}
                >
                  {submitting ? 'Processing...' : <><Send size={18} /> {nextLabel}</>}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {isFullscreen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button onClick={() => setIsFullscreen(false)} style={{ position: 'absolute', top: 30, right: 30, background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', padding: 12, borderRadius: '50%', cursor: 'pointer' }}><X size={32} /></button>
          <img src={images[activeImg]} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          {hasMultiple && (
            <>
              <button onClick={() => setActiveImg((p) => (p - 1 + images.length) % images.length)} style={fullNavBtn({ left: 40 })}>‹</button>
              <button onClick={() => setActiveImg((p) => (p + 1) % images.length)} style={fullNavBtn({ right: 40 })}>›</button>
            </>
          )}
        </div>
      )}
    </>
  );
}

const modalNavBtn = (pos: object): React.CSSProperties => ({
  position: 'absolute', ...pos, top: '50%', transform: 'translateY(-50%)',
  background: 'rgba(0,0,0,0.12)', border: 'none', color: C.text,
  width: 40, height: 40, borderRadius: '50%', cursor: 'pointer', fontSize: 24,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
});

const fullNavBtn = (pos: object): React.CSSProperties => ({
  position: 'absolute', ...pos, top: '50%', transform: 'translateY(-50%)',
  background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: '#fff',
  width: 60, height: 60, borderRadius: '50%', cursor: 'pointer', fontSize: 40,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
});

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function MaterialPreparationDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState<UserResponseDTO | null>(null);
  const allUsersRef = useRef<UserResponseDTO[]>([]);
  const stagesRef = useRef<StageResponseDTO[]>([]);
  const stageByNameRef = useRef<Record<string, StageResponseDTO>>({});
  const [models, setModels] = useState<ModelWithImage[]>([]);
  const [stages, setStages] = useState<StageResponseDTO[]>([]);
  const [serialProductionUsers, setSerialProductionUsers] = useState<UserResponseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedModel, setSelectedModel] = useState<ModelWithImage | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activeNav, setActiveNav] = useState<'all' | 'active' | 'overdue' | 'done'>('all');

  useEffect(() => {
    const prev = document.body.style.backgroundColor;
    document.body.style.backgroundColor = C.bg;
    return () => { document.body.style.backgroundColor = prev; };
  }, []);

  useEffect(() => {
    getAllStages().then((s) => {
      stagesRef.current = s;
      setStages(s);
      stageByNameRef.current = Object.fromEntries(s.map((st) => [String(st.name), st]));
    }).catch(console.error);
  }, []);

  useEffect(() => {
    async function load() {
      if (!user?.email) return;
      try {
        const [me, fasonList] = await Promise.all([
          getMyProfile(),
          getNextStageUsers(),
        ]);
        allUsersRef.current = fasonList;
        setCurrentUser(me);
        setSerialProductionUsers(fasonList.filter((u) => u.active));
      } catch (e) { console.error(e); }
    }
    load();
  }, [user?.email]);

  const loadModels = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const allMyModels = await getAllModels();
      const myModels = allMyModels.filter((m) => m.status === 'MATERIAL_PREPARATION');

      const withImages: ModelWithImage[] = [];
      const batchSize = 5;
      for (let i = 0; i < myModels.length; i += batchSize) {
        const batch = myModels.slice(i, i + batchSize);
        const res = await Promise.all(
          batch.map(async (m) => {
            let images: string[] = [];
            let imageUrl: string | undefined;
            let handoverNote = '';
            let handoverUserName = '';
            let handoverStageName = '';

            try {
              const imgs = await getModelImages(m.id);
              if (imgs && imgs.length > 0) {
                images = imgs.map((img) => img.imageUrl);
                imageUrl = (imgs.find((img) => img.isPrimary) ?? imgs[0]).imageUrl;
              }
            } catch { /* skip if no image */ }

            // Bir önceki aşamanın notunu çek
            try {
              const histories = await getStageHistoriesByModel(m.id);
              const currentIdx = STATUS_ORDER.indexOf(m.status);
              const prevStatus = currentIdx > 0 ? STATUS_ORDER[currentIdx - 1] : null;
              const prevStageObj = prevStatus ? stageByNameRef.current[prevStatus] : null;
              const handoverHistory = prevStageObj
                ? histories.find((h) => h.stageId === prevStageObj.id && h.notes)
                : histories.find((h) => h.status === 'COMPLETED' && h.notes);
              if (handoverHistory) {
                handoverNote = handoverHistory.notes || '';
                const noteUser = allUsersRef.current.find((u) => u.id === handoverHistory.assignedUserId);
                handoverUserName = noteUser?.fullName || '';
                const noteStage = stagesRef.current.find((s) => s.id === handoverHistory.stageId);
                handoverStageName = noteStage?.displayName || noteStage?.name?.toString() || '';
              }
            } catch { /* silently skip if handover note unavailable */ }

            return { ...m, images, imageUrl, handoverNote, handoverUserName, handoverStageName };
          })
        );
        withImages.push(...res);
      }

      // Completed modeller — backend GET /api/models zaten kullanıcının tüm geçmişini döner
      const completedModels = allMyModels.filter((m) => m.status !== 'MATERIAL_PREPARATION');
      for (const m of completedModels) {
        const imgs = await getModelImages(m.id).catch(() => []);
        withImages.push({
          ...m,
          images: imgs.map(i => i.imageUrl),
          imageUrl: (imgs.find(i => i.isPrimary) || imgs[0])?.imageUrl,
          handoverNote: '',
          handoverUserName: '',
          handoverStageName: '',
        });
      }

      setModels(withImages);
    } catch (e) {
      console.error('Error loading models:', e);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => { loadModels(); }, [loadModels]);

  const handleSaveNote = async (modelId: number, note: string) => {
    if (!note.trim() || !currentUser) return;
    const model = models.find((m) => m.id === modelId);
    if (!model) return;
    const stage = stageByNameRef.current[model.status];
    if (stage) await upsertStageHistoryNote(modelId, stage.id, currentUser.id, note.trim());
  };

  // Designer sayfasındakiyle aynı mantık: önce updateModel, sonra stageHistory notu, sonra advanceModelStatus
  const handleSendToSerialProduction = async (modelId: number, serialUserId: number, note: string) => {
    const model = models.find((m) => m.id === modelId);
    if (!model) return;

    // 1. Modeli seri üretim personeline ata
    await updateModel(modelId, {
      ...model,
      assignedToUserId: serialUserId,
    });

    // 2. Mevcut aşamanın notunu kaydet (varsa)
    if (note.trim() && currentUser) {
      const mpStage = stageByNameRef.current['MATERIAL_PREPARATION'];
      if (mpStage) {
        await upsertStageHistoryNote(modelId, mpStage.id, currentUser.id, note.trim());
      }
    }

    // 3. Aşamayı ilerlet
    await advanceModelStatus(modelId, 'SERIAL_PRODUCTION');
    const serialStage = stageByNameRef.current['SERIAL_PRODUCTION'];
    if (serialStage) {
      await createStageHistory({ modelId, stageId: serialStage.id, assignedUserId: serialUserId, status: 'IN_PROGRESS', notes: null }).catch(() => {});
    }
    await loadModels();
  };

  const filtered = models.filter((m) => {
    const q = search.toLowerCase();
    return !q || m.modelName.toLowerCase().includes(q) || m.brand?.toLowerCase().includes(q);
  });

  const overdueModels = filtered.filter((m) => !isPassedMPStage(m.status) && m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && isOverdue(m));
  const activeModels  = filtered.filter((m) => !isPassedMPStage(m.status) && m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && !isOverdue(m));
  const doneModels    = filtered.filter((m) => isPassedMPStage(m.status));
  const thisMonth     = doneModels.filter((m) => {
    const d = new Date(m.updatedAt), n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  }).length;

  const displayModels = activeNav === 'active'  ? activeModels
    : activeNav === 'overdue' ? overdueModels
    : activeNav === 'done'    ? doneModels
    : filtered;

  const handleLogout = () => { logout(); navigate('/login'); };
  const initials = (currentUser?.fullName ?? user?.email ?? 'M')
    .split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const openModal = (m: ModelWithImage) => { setSelectedModel(m); setModalOpen(true); };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', fontFamily: 'Inter, system-ui, sans-serif' }}>

      {/* ── Sidebar ── */}
      <aside style={{ width: 240, position: 'fixed', top: 0, left: 0, bottom: 0, display: 'flex', flexDirection: 'column', background: C.panel, borderRight: `1px solid ${C.border}`, zIndex: 30 }}>
        <div style={{ padding: '20px 20px 16px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, background: `linear-gradient(135deg, ${C.teal}, ${C.emerald})`, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Package style={{ width: 18, height: 18, color: '#fff' }} />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>MANUSA</p>
              <p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Material Preparation Panel</p>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '12px 10px' }}>
          {([
            { key: 'all',     label: 'All Jobs',    icon: LayoutGrid,    count: filtered.length      },
            { key: 'active',  label: 'Active Jobs',   icon: Package,       count: activeModels.length  },
            { key: 'overdue', label: 'Overdue',    icon: AlertTriangle, count: overdueModels.length },
            { key: 'done',    label: 'Completed', icon: CheckCircle2,  count: doneModels.length    },
          ] as const).map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              onClick={() => setActiveNav(key)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '9px 12px', borderRadius: 8, border: 'none', marginBottom: 2,
                background: activeNav === key ? C.tealBg : 'transparent',
                color: activeNav === key ? C.teal : C.textSub,
                cursor: 'pointer', fontSize: 13, fontWeight: activeNav === key ? 600 : 400,
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icon style={{ width: 16, height: 16 }} />
                {label}
              </div>
              {count > 0 && (
                <span style={{ background: activeNav === key ? C.teal : C.border, color: activeNav === key ? '#fff' : C.textSub, borderRadius: 20, padding: '1px 8px', fontSize: 11, fontWeight: 600 }}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ padding: '12px 10px', borderTop: `1px solid ${C.border}` }}>
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: `linear-gradient(135deg, ${C.teal}, ${C.emerald})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentUser?.fullName ?? user?.email}</p>
              <p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Material Specialist</p>
            </div>
            <button onClick={handleLogout} title="Logout" style={{ padding: 6, borderRadius: 6, border: 'none', background: 'transparent', color: C.textSub, cursor: 'pointer' }}>
              <LogOut style={{ width: 15, height: 15 }} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={{ marginLeft: 240, flex: 1, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <header style={{
          position: 'sticky', top: 0, zIndex: 20, height: 64, padding: '0 28px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: '#ffffff', borderBottom: `1px solid ${C.border}`, flexShrink: 0,
        }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: C.text }}>
              Welcome, {currentUser?.fullName?.split(' ')[0] ?? 'Material Specialist'}
            </h1>
            <p style={{ margin: 0, fontSize: 12, color: C.textSub }}>Material preparation jobs</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: C.textDim }} />
              <input
                value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search models..."
                style={{ height: 36, width: 200, paddingLeft: 32, paddingRight: 12, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 13, outline: 'none' }}
              />
            </div>
            <div style={{ display: 'flex', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
              {([['grid', LayoutGrid], ['list', List]] as const).map(([mode, Icon]) => (
                <button key={mode} onClick={() => setViewMode(mode)} style={{ width: 36, height: 36, border: 'none', background: viewMode === mode ? C.tealBg : 'transparent', color: viewMode === mode ? C.teal : C.textSub, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon style={{ width: 16, height: 16 }} />
                </button>
              ))}
            </div>
            <button style={{ position: 'relative', width: 36, height: 36, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.textSub, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bell style={{ width: 17, height: 17 }} />
              {overdueModels.length > 0 && (
                <span style={{ position: 'absolute', top: -4, right: -4, width: 18, height: 18, background: C.red, borderRadius: '50%', fontSize: 10, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {overdueModels.length}
                </span>
              )}
            </button>
          </div>
        </header>

        <div style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
            <StatCard label="Active Jobs"      value={activeModels.length}  icon={Package}       accent={C.teal}  bg={C.tealBg}   />
            <StatCard label="Completed"    value={doneModels.length}    icon={CheckCircle2}  accent={C.green} bg={C.greenBg}  />
            <StatCard label="Overdue Jobs"    value={overdueModels.length} icon={AlertTriangle} accent={C.red}   bg={C.redBg}    />
            <StatCard label="Completed This Month" value={thisMonth}            icon={TrendingUp}    accent={C.blue}  bg={C.blueBg}   />
          </div>

          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 80 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ width: 36, height: 36, border: `3px solid ${C.border}`, borderTopColor: C.teal, borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 14px' }} />
                <p style={{ color: C.textSub, fontSize: 13 }}>Loading...</p>
              </div>
            </div>
          ) : (
            <>
              {overdueModels.length > 0 && activeNav !== 'done' && (
                <div style={{ background: C.redBg, border: `1px solid rgba(220,38,38,0.22)`, borderRadius: 12, padding: '16px 20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <div style={{ background: C.redBg, border: `1px solid rgba(220,38,38,0.3)`, borderRadius: 8, padding: 7 }}>
                      <AlertTriangle style={{ width: 18, height: 18, color: C.red }} />
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: C.text }}>Overdue Jobs</h2>
                      <p style={{ margin: 0, fontSize: 12, color: C.textSub }}>Past deadline • {overdueModels.length} job(s)</p>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
                    {overdueModels.map((m) => <ModelCard key={m.id} model={m} onClick={() => openModal(m)} onSaveNote={handleSaveNote} />)}
                  </div>
                </div>
              )}

              {displayModels.length === 0 ? (
                <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 60, textAlign: 'center' }}>
                  <Clock style={{ width: 40, height: 40, color: C.textDim, margin: '0 auto 14px', display: 'block' }} />
                  <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: C.text }}>
                    {activeNav === 'active' ? 'No active jobs' : activeNav === 'overdue' ? 'No overdue jobs' : activeNav === 'done' ? 'No completed jobs' : 'No jobs found'}
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: 13, color: C.textSub }}>
                    {search
                      ? `No results for "${search}"`
                      : activeNav === 'all'
                        ? 'No material preparation jobs yet.'
                        : 'No jobs in this category yet.'}
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: C.text }}>
                      {activeNav === 'active' ? 'Active Jobs' : activeNav === 'overdue' ? 'Overdue Jobs' : activeNav === 'done' ? 'Completed' : 'All Jobs'}
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: C.textSub }}>{displayModels.length} job(s)</p>
                  </div>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(210px, 1fr))' : '1fr',
                    gap: viewMode === 'grid' ? 14 : 10,
                  }}>
                    {displayModels.map((m) => <ModelCard key={m.id} model={m} onClick={() => openModal(m)} onSaveNote={handleSaveNote} />)}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>

      <ModelDetailModal
        model={selectedModel}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSendToSerialProduction={handleSendToSerialProduction}
        serialProductionUsers={serialProductionUsers}
        loadingUsers={false}
        stages={stages}
        currentUser={currentUser}
      />

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        button:focus-visible { outline: 2px solid ${C.teal}; outline-offset: 2px; }
      `}</style>
    </div>
  );
}