import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllModels, getModelImages, advanceModelStatus, updateModel } from '../api/models';
import { getMyProfile, getNextStageUsers } from '../api/users';
import { getAllStages} from '../api/stages';
import { upsertStageHistoryNote, getStageHistoriesByModel, createStageHistory } from '../api/stageHistories';
import type { ModelResponseDTO, ModelStatus, UserResponseDTO, StageResponseDTO } from '../types';
import {
  Ruler, CheckCircle2, AlertTriangle, LogOut, Calendar,
  TrendingUp, Bell, Search, X, User, ArrowRight, Clock,
  LayoutGrid, List, ChevronDown,
  History, Send,
} from 'lucide-react';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#f8fafc',
  panel: '#ffffff',
  card: '#ffffff',
  cardHover: '#f1f5f9',
  border: '#e2e8f0',
  borderMid: '#cbd5e1',
  text: '#0f172a',
  textSub: '#475569',
  textDim: '#94a3b8',
  purple: '#7c3aed',
  purpleDark: '#6d28d9',
  purpleBg: 'rgba(124,58,237,0.08)',
  green: '#10b981',
  greenBg: 'rgba(16,185,129,0.08)',
  red: '#ef4444',
  redBg: 'rgba(239,68,68,0.05)',
  amber: '#f59e0b',
  amberBg: 'rgba(245,158,11,0.08)',
  cyan: '#0ea5e9',
  cyanBg: 'rgba(14,165,233,0.08)',
  blue: '#3b82f6',
  blueBg: 'rgba(59,130,246,0.08)',
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ModelWithImage extends Omit<ModelResponseDTO, 'images' | 'imageUrl'> {
  images?: string[];
  imageUrl?: string;
  // Önceki aşamadan (tasarımcıdan) gelen handover notu
  handoverNote?: string;
  handoverUserName?: string;
  handoverStageName?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const STATUS_ORDER: ModelStatus[] = [
  'IN_DESIGN',
  'TECHNICAL_DESIGN',
  'IN_PRODUCTION',
  'IN_CUTTING',
  'MATERIAL_PREPARATION',
  'SERIAL_PRODUCTION',
  'IN_WAREHOUSE',
  'COMPLETED',
];

const MODELIST_ACTIVE = new Set<ModelStatus>(['TECHNICAL_DESIGN']);

const STATUS_LABEL: Partial<Record<ModelStatus, string>> = {
  TECHNICAL_DESIGN: 'Technical Design',
};

const NEXT_STATUS: Partial<Record<ModelStatus, ModelStatus>> = {
  TECHNICAL_DESIGN: 'IN_PRODUCTION',
};

const NEXT_STATUS_LABEL: Partial<Record<ModelStatus, string>> = {
  TECHNICAL_DESIGN: 'Send to Next Stage',
};

const PRIORITY_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  LOW:      { label: 'Low',  color: '#64748b', bg: 'rgba(100,116,139,0.12)', border: 'rgba(100,116,139,0.25)' },
  NORMAL:   { label: 'Normal', color: C.amber,   bg: C.amberBg,               border: 'rgba(245,158,11,0.25)'  },
  HIGH:     { label: 'High', color: '#f97316', bg: 'rgba(249,115,22,0.10)', border: 'rgba(249,115,22,0.25)'  },
  URGENT:   { label: 'Urgent',   color: C.red,     bg: C.redBg,                 border: 'rgba(239,68,68,0.25)'   },
  CRITICAL: { label: 'Critical', color: '#fca5a5', bg: 'rgba(185,28,28,0.18)',  border: 'rgba(185,28,28,0.35)'   },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function isPassedModelistStage(status: ModelStatus) {
  if (status === 'CANCELLED') return false;
  const maxActive = Math.max(...[...MODELIST_ACTIVE].map((s) => STATUS_ORDER.indexOf(s)));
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

// ─── API helper: not kaydet (upsert — duplicate sorunu olmaz) ────────────────
async function saveNote(
  modelId: number,
  note: string,
  stage: StageResponseDTO | undefined,
  userId: number,
  status: 'IN_PROGRESS' | 'COMPLETED' = 'IN_PROGRESS',
): Promise<void> {
  if (!note.trim() || !stage) return;
  await upsertStageHistoryNote(modelId, stage.id, userId, note.trim(), status);
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, accent, bg }: {
  label: string; value: number; icon: React.ElementType; accent: string; bg: string;
}) {
  return (
    <div style={{
      background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px',
      display: 'flex', alignItems: 'center', gap: 16, position: 'relative', overflow: 'hidden',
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

function ModelCard({
  model,
  onClick,
  onSaveNote,
}: {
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
  const done = isPassedModelistStage(model.status);

  // Önceki aşamadan (tasarımcıdan) gelen not
  const incomingLabel = model.handoverStageName
    ? `${model.handoverStageName} Note`
    : 'Previous Stage Note';

  const handleNext = (e: React.MouseEvent) => { e.stopPropagation(); setImgIndex((p) => (p + 1) % images.length); };
  const handlePrev = (e: React.MouseEvent) => { e.stopPropagation(); setImgIndex((p) => (p - 1 + images.length) % images.length); };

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
        border: `1px solid ${overdue ? 'rgba(239,68,68,0.4)' : C.border}`,
        borderRadius: 16, overflow: 'hidden', cursor: 'pointer',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        transform: hovered ? 'translateY(-5px)' : 'none',
        boxShadow: hovered ? '0 12px 24px rgba(0,0,0,0.08)' : 'none',
        display: 'flex', flexDirection: 'column',
        opacity: done ? 0.7 : 1,
      }}
    >
      {/* ── Görsel ── */}
      <div style={{
        position: 'relative', aspectRatio: '3/4', background: '#f8fafc',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderBottom: `1px solid ${C.border}`,
      }}>
        {images.length > 0 ? (
          <img src={images[imgIndex]} alt={model.modelName} style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 12 }} />
        ) : (
          <Ruler style={{ width: 32, height: 32, color: C.textDim }} />
        )}
        {hasMultiple && hovered && (
          <>
            <button onClick={handlePrev} style={navBtnStyle({ left: 8 })}>‹</button>
            <button onClick={handleNext} style={navBtnStyle({ right: 8 })}>›</button>
          </>
        )}
        <div style={{ position: 'absolute', top: 10, left: 10 }}>
          {done
            ? <span style={badge(C.green)}>COMPLETED</span>
            : overdue && <span style={badge(C.red)}>OVERDUE</span>}
        </div>
      </div>

      {/* ── Bilgi ── */}
      <div style={{ padding: '14px 14px 10px' }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{model.modelName}</h3>
        <p style={{ margin: '4px 0 0', fontSize: 12, color: C.textSub }}>{model.brand} • {model.season}</p>
      </div>

      {/* ── Not Alanı (tıklama kesmeli) ── */}
      <div onClick={(e) => e.stopPropagation()} style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>

        {/* Note from previous stage — sadece not varsa göster */}
        {model.handoverNote && (
          <div style={{ background: 'rgba(124,58,237,0.04)', borderLeft: `3px solid ${C.purple}`, borderRadius: '0 8px 8px 0', padding: '8px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
              <History size={11} color={C.purple} />
              <span style={{ fontSize: 10, fontWeight: 700, color: C.purple, textTransform: 'uppercase' }}>{incomingLabel}</span>
            </div>
            <p style={{ margin: 0, fontSize: 11, color: C.textSub, fontStyle: 'italic', lineHeight: 1.4 }}>"{model.handoverNote}"</p>
          </div>
        )}

        {/* Modelistin operatöre bırakacağı not */}
        {!done && (
          <div style={{ position: 'relative' }}>
            <textarea
              value={localNote}
              onChange={(e) => setLocalNote(e.target.value)}
              placeholder="Leave a note for the operator..."
              style={{
                width: '100%', height: 68, borderRadius: 10,
                border: `1px solid ${saved ? C.green : C.borderMid}`,
                padding: '8px 10px', paddingBottom: 28, fontSize: 12, resize: 'none',
                outline: 'none', background: '#fff', color: C.text,
                boxSizing: 'border-box', fontFamily: 'inherit', transition: 'border-color 0.2s',
              }}
              onFocus={(e) => e.target.style.borderColor = C.purple}
              onBlur={(e) => e.target.style.borderColor = saved ? C.green : C.borderMid}
            />
            <button
              onClick={handleSave}
              disabled={isSaving || !localNote.trim()}
              style={{
                position: 'absolute', bottom: 6, right: 6,
                background: saved ? C.green : C.purple, color: '#fff',
                border: 'none', borderRadius: 7, padding: '5px 10px',
                cursor: localNote.trim() && !isSaving ? 'pointer' : 'not-allowed',
                display: 'flex', alignItems: 'center', gap: 5,
                fontSize: 11, fontWeight: 600,
                opacity: !localNote.trim() ? 0.5 : 1,
                transition: 'background 0.2s, opacity 0.2s',
              }}
            >
              {isSaving ? '...' : saved ? '✓ Saved' : <><Send size={11} /> Save</>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const badge = (color: string): React.CSSProperties => ({
  background: color, color: '#fff', borderRadius: 6, padding: '4px 8px',
  fontSize: 10, fontWeight: 800, boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
});

const navBtnStyle = (pos: object): React.CSSProperties => ({
  position: 'absolute', ...pos, top: '50%', transform: 'translateY(-50%)',
  background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none',
  width: 28, height: 28, borderRadius: '50%', cursor: 'pointer', fontSize: 20,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
});

// ─── Model Detail Modal ───────────────────────────────────────────────────────
function ModelDetailModal({ model, open, onClose, onAdvance, isMyTask, operators, stages, currentUser }: {
  model: ModelWithImage | null;
  open: boolean;
  isMyTask: boolean;
  onClose: () => void;
  onAdvance: (id: number, currentStatus: ModelStatus, note: string, operatorId?: number) => Promise<void>;
  operators: UserResponseDTO[];
  stages: StageResponseDTO[];
  currentUser: UserResponseDTO | null;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [activeImg, setActiveImg] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [modelistNote, setModelistNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [selectedOperatorId, setSelectedOperatorId] = useState<number | null>(null);
  const [operatorDropdownOpen, setOperatorDropdownOpen] = useState(false);

  useEffect(() => {
    if (open && model) {
      setError(''); setSubmitting(false); setActiveImg(0); setIsFullscreen(false);
      setModelistNote(''); setNoteSaved(false); setSelectedOperatorId(null);
      setOperatorDropdownOpen(false);
    }
  }, [open, model]);

  if (!open || !model) return null;

  const images = model.images || (model.imageUrl ? [model.imageUrl] : []);
  const hasMultiple = images.length > 1;
  const pm = PRIORITY_META[model.priority] ?? PRIORITY_META.NORMAL;
  const nextStatus = NEXT_STATUS[model.status];
  const nextLabel = NEXT_STATUS_LABEL[model.status];
  const stageLabel = STATUS_LABEL[model.status];
  const done = isPassedModelistStage(model.status);

  // Tasarımcıdan gelen not — loadModels'de zaten çekilmiş, model nesnesinde mevcut
  const hasIncoming = !!model.handoverNote;
  const incomingLabel = model.handoverStageName
    ? `${model.handoverStageName} Note`
    : 'Previous Stage Note';

  // "Sadece kaydet" — aşamayı ilerletmeden notu kayıt et
  const handleSaveNoteOnly = async () => {
    if (!modelistNote.trim() || !currentUser) return;
    setIsSavingNote(true);
    try {
      const stage = stages.find((s) => s.name === model.status);
      await saveNote(model.id, modelistNote, stage, currentUser.id);
      setNoteSaved(true);
    } catch (e: any) {
      setError(e.message || 'Could not save note');
    } finally {
      setIsSavingNote(false);
    }
  };

  // "Operatöre Gönder" — notu kaydet + aşamayı ilerlet
  const handleAdvance = async () => {
    if (!model || !nextStatus || !isMyTask) return;
    if (model.status === 'TECHNICAL_DESIGN' && !selectedOperatorId) {
      setError('Please select an operator.');
      return;
    }
    setSubmitting(true);
    try {
      // Henüz kaydedilmediyse notu şimdi kaydet
      if (modelistNote.trim() && !noteSaved) {
        const stage = stages.find((s) => s.name === model.status);
        if (currentUser) await saveNote(model.id, modelistNote, stage, currentUser.id, 'COMPLETED');
      }
      await onAdvance(model.id, model.status, modelistNote, selectedOperatorId ?? undefined);
      onClose();
    } catch (err: any) {
      const _s = err?.response?.status; setError(_s === 401 || _s === 403 ? 'You do not have permission for this action.' : err.message || 'Could not advance stage.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2vh 2vw' }}>
        <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)' }} />
        <div style={{
          position: 'relative', width: '100%', maxWidth: 1300, height: '90vh',
          borderRadius: 24, background: C.card, border: `1px solid ${C.borderMid}`,
          display: 'flex', overflow: 'hidden', boxShadow: '0 50px 100px rgba(0,0,0,0.25)',
        }}>
          {/* LEFT: Image */}
          <div style={{ flex: 1.6, background: '#f1f5f9', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: `1px solid ${C.border}` }}>
            {images.length > 0 ? (
              <div onClick={() => setIsFullscreen(true)} style={{ width: '100%', height: '100%', cursor: 'zoom-in', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={images[activeImg]} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                <div style={{ position: 'absolute', bottom: 20, right: 20, background: 'rgba(0,0,0,0.6)', padding: 8, borderRadius: '50%', color: '#fff', opacity: 0.7 }}>
                  <Search size={20} />
                </div>
              </div>
            ) : (
              <Ruler style={{ width: 80, height: 80, color: C.textDim }} />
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
                <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: C.textSub, cursor: 'pointer', padding: 8, borderRadius: 10 }}>
                  <X size={20} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>

              {/* Note from previous stage */}
              {hasIncoming && (
                <div style={{ background: 'rgba(124,58,237,0.04)', border: `1px solid rgba(124,58,237,0.18)`, borderRadius: 14, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'linear-gradient(135deg,#a855f7,#06b6d4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: '#fff' }}>
                      {model.handoverUserName?.charAt(0).toUpperCase() || 'T'}
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>{model.handoverUserName || 'Designer'}</p>
                      <p style={{ margin: 0, fontSize: 11, color: C.purple, fontWeight: 600 }}>{incomingLabel}</p>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, fontStyle: 'italic', lineHeight: 1.5 }}>"{model.handoverNote}"</p>
                </div>
              )}

              {/* Rozetler */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <span style={{ background: pm.bg, color: pm.color, border: `1px solid ${pm.border}`, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>{pm.label}  Priority</span>
                {stageLabel && !done && <span style={{ background: C.purpleBg, color: C.purple, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>{stageLabel}</span>}
                {done && <span style={{ background: C.greenBg, color: C.green, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>Completed</span>}
              </div>

              {/* Bilgi */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <InfoBox label="Delivery Date" value={fmt(model.deadline)} icon={Calendar} />
                <InfoBox label="Size Range" value={model.sizeRange || 'Not specified'} icon={Ruler} />
              </div>

              {model.description && (
                <div style={{ background: '#f8fafc', padding: 18, borderRadius: 14, border: `1px solid ${C.border}` }}>
                  <p style={{ margin: '0 0 8px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Description</p>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, lineHeight: 1.6 }}>{model.description}</p>
                </div>
              )}

              {/* Modelistin notu — kaydet butonu ile aşamayı ilerletmeden kayıt */}
              {isMyTask && !done && (
                <div style={{ background: '#f8fafc', border: `1px solid ${C.borderMid}`, borderRadius: 14, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <p style={{ margin: 0, fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Note for Operator</p>
                    {noteSaved && (
                      <span style={{ fontSize: 11, color: C.green, fontWeight: 600 }}>✓ Note saved</span>
                    )}
                  </div>
                  <textarea
                    value={modelistNote}
                    onChange={(e) => { setModelistNote(e.target.value); setNoteSaved(false); }}
                    placeholder="Enter the note you want to leave for the operator..."
                    style={{
                      width: '100%', minHeight: 90, borderRadius: 10, border: `1px solid ${noteSaved ? C.green : C.borderMid}`,
                      padding: 12, fontSize: 14, resize: 'vertical', outline: 'none',
                      background: '#fff', color: C.text, boxSizing: 'border-box',
                      fontFamily: 'inherit', lineHeight: 1.5, transition: 'border-color 0.2s',
                    }}
                    onFocus={(e) => e.target.style.borderColor = C.purple}
                    onBlur={(e) => e.target.style.borderColor = noteSaved ? C.green : C.borderMid}
                  />
                  {modelistNote.trim() && !noteSaved && (
                    <button
                      onClick={handleSaveNoteOnly}
                      disabled={isSavingNote}
                      style={{
                        marginTop: 8, background: 'transparent', border: `1px solid ${C.borderMid}`,
                        color: C.textSub, borderRadius: 8, padding: '6px 14px', cursor: 'pointer',
                        fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6,
                      }}
                    >
                      {isSavingNote ? '...' : <><Send size={12} /> Save Only (without sending)</>}
                    </button>
                  )}
                </div>
              )}

              {/* Operatör seçimi */}
              {isMyTask && model.status === 'TECHNICAL_DESIGN' && (
                <div style={{ background: '#f8fafc', border: `1px solid ${C.borderMid}`, borderRadius: 14, padding: 18 }}>
                  <p style={{ margin: '0 0 10px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Select Next Stage <span style={{ color: C.red }}>*</span>
                  </p>
                  <div style={{ position: 'relative' }}>
                    <button
                      onClick={() => setOperatorDropdownOpen((o) => !o)}
                      style={{
                        width: '100%', height: 46, background: '#fff',
                        border: `1px solid ${selectedOperatorId ? C.purple : C.borderMid}`,
                        borderRadius: 10, color: C.text, display: 'flex',
                        alignItems: 'center', justifyContent: 'space-between',
                        padding: '0 14px', cursor: 'pointer', fontSize: 14,
                      }}
                    >
                      <span style={{ color: selectedOperatorId ? C.text : C.textDim }}>
                        {selectedOperatorId
                          ? operators.find((o) => o.id === selectedOperatorId)?.fullName ?? 'Selected'
                          : 'Select...'}
                      </span>
                      <ChevronDown size={16} style={{ color: C.textDim, transform: operatorDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                    </button>
                    {operatorDropdownOpen && (
                      <div style={{
                        position: 'absolute', top: '105%', left: 0, right: 0,
                        background: C.panel, border: `1px solid ${C.borderMid}`,
                        borderRadius: 10, zIndex: 50, maxHeight: 200, overflowY: 'auto',
                        boxShadow: '0 8px 24px rgba(0,0,0,0.10)',
                      }}>
                        {operators.length === 0
                          ? <div style={{ padding: '12px 16px', fontSize: 13, color: C.textDim }}>No active operators found</div>
                          : operators.map((op) => (
                            <div
                              key={op.id}
                              onClick={() => { setSelectedOperatorId(op.id); setOperatorDropdownOpen(false); setError(''); }}
                              style={{
                                padding: '11px 16px', cursor: 'pointer', fontSize: 14,
                                borderBottom: `1px solid ${C.border}`,
                                background: selectedOperatorId === op.id ? C.purpleBg : 'transparent',
                                color: selectedOperatorId === op.id ? C.purple : C.text,
                                fontWeight: selectedOperatorId === op.id ? 600 : 400,
                                display: 'flex', alignItems: 'center', gap: 10,
                              }}
                            >
                              <div style={{ width: 28, height: 28, borderRadius: '50%', background: C.purpleBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: C.purple, flexShrink: 0 }}>
                                {op.fullName.charAt(0).toUpperCase()}
                              </div>
                              {op.fullName}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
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
                Close
              </button>
              {isMyTask && nextStatus && (
                <button
                  onClick={handleAdvance}
                  disabled={submitting || (model.status === 'TECHNICAL_DESIGN' && !selectedOperatorId)}
                  style={{
                    flex: 2, height: 50, borderRadius: 12, border: 'none',
                    background: (model.status === 'TECHNICAL_DESIGN' && !selectedOperatorId) ? C.border : C.purple,
                    color: (model.status === 'TECHNICAL_DESIGN' && !selectedOperatorId) ? C.textDim : '#fff',
                    cursor: (submitting || (model.status === 'TECHNICAL_DESIGN' && !selectedOperatorId)) ? 'not-allowed' : 'pointer',
                    fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                    transition: 'background 0.2s, color 0.2s',
                  }}
                >
                  {submitting ? 'Processing...' : <><ArrowRight size={20} /> {nextLabel}</>}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen */}
      {isFullscreen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button onClick={() => setIsFullscreen(false)} style={{ position: 'absolute', top: 30, right: 30, background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', padding: 12, borderRadius: '50%', cursor: 'pointer' }}>
            <X size={32} />
          </button>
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
  background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff',
  width: 40, height: 40, borderRadius: '50%', cursor: 'pointer', fontSize: 24,
  display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)',
});

const fullNavBtn = (pos: object): React.CSSProperties => ({
  position: 'absolute', ...pos, top: '50%', transform: 'translateY(-50%)',
  background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: '#fff',
  width: 60, height: 60, borderRadius: '50%', cursor: 'pointer', fontSize: 40,
});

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

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ModelistDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState<UserResponseDTO | null>(null);
  const allUsersRef = useRef<UserResponseDTO[]>([]);
  const stagesRef = useRef<StageResponseDTO[]>([]);
  const stageByNameRef = useRef<Record<string, StageResponseDTO>>({});  // ← BURAYA
  const [operators, setOperators] = useState<UserResponseDTO[]>([]);
  const [models, setModels] = useState<ModelWithImage[]>([]);
  const [stages, setStages] = useState<StageResponseDTO[]>([]);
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
    stageByNameRef.current = Object.fromEntries(
      s.map((stage) => [String(stage.name), stage])
    );
  }).catch(console.error);
}, []);

  useEffect(() => {
    async function load() {
      if (!user?.email) return;
      try {
        const me = await getMyProfile();
        setCurrentUser(me);
      } catch (e) { console.error(e); return; }
      try {
        const operatorList = await getNextStageUsers();
        allUsersRef.current = operatorList;
        setOperators(operatorList.filter(u => u.active));
      } catch { /* 403 when backend restricts role lookup */ }
    }
    load();
  }, [user?.email]);

  const loadModels = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const allMyModels = await getAllModels();
      const myModels = allMyModels.filter((m) => m.status === 'TECHNICAL_DESIGN');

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

            // Bir önceki aşamanın (IN_DESIGN) stageHistory notunu çek
            try {
  const histories = await getStageHistoriesByModel(m.id);
  const currentIdx = STATUS_ORDER.indexOf(m.status);
  const prevStatus = currentIdx > 0 ? STATUS_ORDER[currentIdx - 1] : null;
  const prevStageObj = prevStatus
    ? stageByNameRef.current[prevStatus]
    : null;
  const handoverHistory = prevStageObj
    ? histories.find((h) => h.stageId === prevStageObj.id && h.notes)
    : histories.find((h) => h.status === 'COMPLETED' && h.notes);



      // ── GEÇİCİ LOGLAR ──────────────────────────────
  console.log('─── MODEL:', m.modelName);
  console.log('prevStatus:', prevStatus);
  console.log('prevStageObj:', prevStageObj);
  console.log('histories:', histories);
  console.log('handoverHistory:', handoverHistory);
  // ───────────────────────────────────────────────


  if (handoverHistory) {
    handoverNote = handoverHistory.notes || '';
    const noteUser = allUsersRef.current.find((u) => u.id === handoverHistory.assignedUserId);
    handoverUserName = noteUser?.fullName || '';
    const noteStage = stagesRef.current.find((s) => s.id === handoverHistory.stageId);
    handoverStageName = noteStage?.displayName || noteStage?.name?.toString() || '';
  }
} catch { /* silently skip if handover note unavailable */ }

            return { ...m, images, imageUrl, handoverNote, handoverUserName, handoverStageName };
          }),
        );
        withImages.push(...res);
      }

      // Completed modeller — backend GET /api/models zaten kullanıcının tüm geçmişini döner
      const completedModels = allMyModels.filter((m) => m.status !== 'TECHNICAL_DESIGN');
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

  // Kart üzerindeki "Kaydet" butonunu implement eden handler
  const handleSaveNote = async (modelId: number, note: string) => {
    if (!note.trim() || !currentUser) return;
    const model = models.find((m) => m.id === modelId);
    if (!model) return;
    const stage = stages.find((s) => s.name === model.status);
    await saveNote(modelId, note, stage, currentUser.id);
  };

  const handleAdvance = async (modelId: number, currentStatus: ModelStatus, _note: string, operatorId?: number) => {
    const next = NEXT_STATUS[currentStatus];
    if (!next) return;
    if (currentStatus === 'TECHNICAL_DESIGN' && operatorId) {
      const model = models.find((m) => m.id === modelId);
      if (model) await updateModel(modelId, { ...model, assignedToUserId: operatorId } as any);
    }
    await advanceModelStatus(modelId, next);
    if (operatorId) {
      const nextStage = stageByNameRef.current[next];
      if (nextStage) {
        await createStageHistory({ modelId, stageId: nextStage.id, assignedUserId: operatorId, status: 'IN_PROGRESS', notes: null }).catch(() => {});
      }
    }
    await loadModels();
  };

  const filtered = models.filter((m) => {
    const q = search.toLowerCase();
    return !q || m.modelName.toLowerCase().includes(q) || m.brand?.toLowerCase().includes(q);
  });

  const overdueModels = filtered.filter((m) => m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && isOverdue(m));
  const activeModels  = filtered.filter((m) => m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && !isOverdue(m));
  const doneModels    = filtered.filter((m) => m.status === 'COMPLETED');
  const thisMonth     = doneModels.filter((m) => {
    const d = new Date(m.updatedAt), n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  }).length;

  const displayModels = activeNav === 'active'  ? activeModels
    : activeNav === 'overdue' ? overdueModels
    : activeNav === 'done'    ? doneModels
    : filtered;

  const handleLogout = () => { logout(); navigate('/login'); };
  const initials = (currentUser?.fullName ?? user?.email ?? 'M').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const openModal = (m: ModelWithImage) => { setSelectedModel(m); setModalOpen(true); };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', fontFamily: 'Inter, system-ui, sans-serif' }}>

      {/* ── Sidebar ── */}
      <aside style={{ width: 240, position: 'fixed', top: 0, left: 0, bottom: 0, display: 'flex', flexDirection: 'column', background: C.panel, borderRight: `1px solid ${C.border}`, zIndex: 30 }}>
        <div style={{ padding: '20px 20px 16px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, background: `linear-gradient(135deg,${C.purple},#06b6d4)`, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Ruler style={{ width: 18, height: 18, color: '#fff' }} />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>MANUSA</p>
              <p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Modelist Panel</p>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '12px 10px' }}>
          {([
            { key: 'all',     label: 'All Jobs',    icon: LayoutGrid,   count: filtered.length       },
            { key: 'active',  label: 'Active Jobs',   icon: Ruler,        count: activeModels.length   },
            { key: 'overdue', label: 'Overdue',        icon: AlertTriangle, count: overdueModels.length },
            { key: 'done',    label: 'Completed', icon: CheckCircle2, count: doneModels.length     },
          ] as const).map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              onClick={() => setActiveNav(key)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '9px 12px', borderRadius: 8, border: 'none', marginBottom: 2,
                background: activeNav === key ? C.purpleBg : 'transparent',
                color: activeNav === key ? C.purple : C.textSub,
                cursor: 'pointer', fontSize: 13, fontWeight: activeNav === key ? 600 : 400,
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icon style={{ width: 16, height: 16 }} /> {label}
              </div>
              {count > 0 && (
                <span style={{ background: activeNav === key ? C.purple : C.border, color: activeNav === key ? '#fff' : C.textSub, borderRadius: 20, padding: '1px 8px', fontSize: 11, fontWeight: 600 }}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {currentUser && (
          <div style={{ margin: '0 10px 10px', padding: '10px 12px', background: C.purpleBg, border: `1px solid rgba(168,85,247,0.2)`, borderRadius: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <User style={{ width: 14, height: 14, color: C.purple, flexShrink: 0 }} />
              <p style={{ margin: 0, fontSize: 12, color: C.textSub, lineHeight: 1.4 }}>
                Only models <strong style={{ color: C.purple }}>assigned to you</strong> are shown.
              </p>
            </div>
          </div>
        )}

        <div style={{ padding: '12px 10px', borderTop: `1px solid ${C.border}` }}>
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: `linear-gradient(135deg,${C.purple},#06b6d4)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentUser?.fullName ?? user?.email}</p>
              <p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Modelist</p>
            </div>
            <button onClick={handleLogout} title="Logout" style={{ padding: 6, borderRadius: 6, border: 'none', background: 'transparent', color: C.textSub, cursor: 'pointer' }}>
              <LogOut style={{ width: 15, height: 15 }} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={{ marginLeft: 240, flex: 1, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <header style={{ position: 'sticky', top: 0, zIndex: 20, height: 64, padding: '0 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fff', borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: C.text }}>
              Welcome, {currentUser?.fullName?.split(' ')[0] ?? 'Modelist'}
            </h1>
            <p style={{ margin: 0, fontSize: 12, color: C.textSub }}>Technical design jobs assigned to you</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: C.textDim }} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search models..." style={{ height: 36, width: 200, paddingLeft: 32, paddingRight: 12, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 13, outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
              {([['grid', LayoutGrid], ['list', List]] as const).map(([mode, Icon]) => (
                <button key={mode} onClick={() => setViewMode(mode)} style={{ width: 36, height: 36, border: 'none', background: viewMode === mode ? C.purpleBg : 'transparent', color: viewMode === mode ? C.purple : C.textSub, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
            <StatCard label="Active Jobs"      value={activeModels.length}  icon={Ruler}        accent={C.purple} bg={C.purpleBg} />
            <StatCard label="Completed"    value={doneModels.length}    icon={CheckCircle2} accent={C.green}  bg={C.greenBg}  />
            <StatCard label="Overdue Jobs"    value={overdueModels.length} icon={AlertTriangle} accent={C.red}   bg={C.redBg}    />
            <StatCard label="Completed This Month" value={thisMonth}            icon={TrendingUp}   accent={C.cyan}   bg={C.cyanBg}   />
          </div>

          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 80 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ width: 36, height: 36, border: `3px solid ${C.border}`, borderTopColor: C.purple, borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 14px' }} />
                <p style={{ color: C.textSub, fontSize: 13 }}>Loading...</p>
              </div>
            </div>
          ) : (
            <>
              {overdueModels.length > 0 && activeNav !== 'done' && (
                <div style={{ background: C.redBg, border: `1px solid rgba(239,68,68,0.25)`, borderRadius: 12, padding: '16px 20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                    <AlertTriangle style={{ width: 18, height: 18, color: C.red }} />
                    <div>
                      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: C.text }}>Overdue Jobs</h2>
                      <p style={{ margin: 0, fontSize: 12, color: C.textSub }}>Past deadline • {overdueModels.length} job(s)</p>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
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
                    {search ? `No results for "${search}"` : activeNav === 'all' ? 'No jobs assigned to you yet.' : 'No jobs in this category yet.'}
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
                  <div style={{ display: 'grid', gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(210px, 1fr))' : '1fr', gap: viewMode === 'grid' ? 14 : 10 }}>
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
        onAdvance={handleAdvance}
        operators={operators}
        isMyTask={selectedModel ? selectedModel.assignedToUserId === currentUser?.id : false}
        stages={stages}
        currentUser={currentUser}
      />

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        button:focus-visible { outline: 2px solid ${C.purple}; outline-offset: 2px; }
      `}</style>
    </div>
  );
}