import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllModels, getModelImages, advanceModelStatus, updateModel } from '../api/models';
import { getMyProfile, getNextStageUsers } from '../api/users';
import { getActiveStages } from '../api/stages';
import { upsertStageHistoryNote, getStageHistoriesByModel, createStageHistory } from '../api/stageHistories';
import type { ModelResponseDTO, ModelStatus, UserResponseDTO, StageResponseDTO } from '../types';
import {
  Scissors, LogOut, Calendar,
  Search, X, ChevronDown, Send,
  Palette, Ruler
} from 'lucide-react';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#0a0f1e',
  panel: '#111827',
  card: '#1a2235',
  cardHover: '#1f2a40',
  border: '#1e2d45',
  borderMid: '#2a3f5f',
  text: '#f0f4ff',
  textSub: '#8899bb',
  textDim: '#4a5d7a',
  blue: '#3b82f6',
  blueDark: '#1d4ed8',
  blueBg: 'rgba(59,130,246,0.10)',
  green: '#22c55e',
  greenBg: 'rgba(34,197,94,0.10)',
  red: '#ef4444',
  redBg: 'rgba(239,68,68,0.08)',
  amber: '#f59e0b',
  amberBg: 'rgba(245,158,11,0.10)',
  cyan: '#06b6d4',
  cyanBg: 'rgba(6,182,212,0.10)',
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ModelWithImage extends ModelResponseDTO {
  imageUrl?: string;
  images?: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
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
const DESIGNER_ACTIVE = new Set<ModelStatus>(['IN_DESIGN']);

function isPassedDesignerStage(status: ModelStatus) {
  if (status === 'CANCELLED') return false;
  return STATUS_ORDER.indexOf(status) > STATUS_ORDER.indexOf('IN_DESIGN');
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

const PRIORITY_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  LOW: { label: 'Low', color: '#64748b', bg: 'rgba(100,116,139,0.12)', border: 'rgba(100,116,139,0.25)' },
  NORMAL: { label: 'Normal', color: C.amber, bg: C.amberBg, border: 'rgba(245,158,11,0.25)' },
  HIGH: { label: 'High', color: '#f97316', bg: 'rgba(249,115,22,0.10)', border: 'rgba(249,115,22,0.25)' },
  URGENT: { label: 'Urgent', color: C.red, bg: C.redBg, border: 'rgba(239,68,68,0.25)' },
  CRITICAL: { label: 'Critical', color: '#fca5a5', bg: 'rgba(185,28,28,0.18)', border: 'rgba(185,28,28,0.35)' },
};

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

function ModelCard({ model, onClick }: { model: ModelWithImage; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  const [imgIndex, setImgIndex] = useState(0);

  const images = model.images || (model.imageUrl ? [model.imageUrl] : []);
  const hasMultiple = images.length > 1;
  const pm = PRIORITY_META[model.priority] ?? PRIORITY_META.NORMAL;
  const overdue = isOverdue(model);
  const done = isPassedDesignerStage(model.status);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setImgIndex(0); }}
      style={{
        background: hovered ? C.cardHover : C.card,
        border: `1px solid ${overdue ? 'rgba(239,68,68,0.4)' : C.border}`,
        borderRadius: 16, overflow: 'hidden', cursor: 'pointer',
        transition: 'all 0.2s ease',
        transform: hovered ? 'translateY(-4px)' : 'none',
        opacity: done ? 0.8 : 1,
        display: 'flex', flexDirection: 'column', position: 'relative'
      }}
    >
      <div style={{ position: 'relative', aspectRatio: '3/4', background: '#070a16', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {images.length > 0
          ? <img src={images[imgIndex]} alt={model.modelName}
            style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '8px' }} />
          : <Palette style={{ width: 40, height: 40, color: C.textDim }} />
        }

        {hasMultiple && hovered && (
          <>
            <button onClick={(e) => { e.stopPropagation(); setImgIndex(p => (p - 1 + images.length) % images.length); }} style={miniNavBtn({ left: 5 })}>‹</button>
            <button onClick={(e) => { e.stopPropagation(); setImgIndex(p => (p + 1) % images.length); }} style={miniNavBtn({ right: 5 })}>›</button>
          </>
        )}

        <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6 }}>
          {done && <span style={{ background: C.green, color: '#fff', borderRadius: 6, padding: '3px 8px', fontSize: 10, fontWeight: 800 }}>SENT</span>}
          {overdue && !done && <span style={{ background: C.red, color: '#fff', borderRadius: 6, padding: '3px 8px', fontSize: 10, fontWeight: 800 }}>DELAYED</span>}
        </div>
      </div>

      <div style={{ padding: '14px', flex: 1 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{model.modelName}</h3>
        <p style={{ margin: '4px 0 0', fontSize: 12, color: C.textDim }}>{model.brand} • {model.season}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: overdue ? C.red : C.textSub, marginTop: 4 }}>
          <Calendar size={13} />
          <span>{fmt(model.deadline)}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Model Detail Modal ───────────────────────────────────────────────────────
function ModelDetailModal({ model, open, onClose, onSendToModelist, modelists, loadingModelists }: {
  model: ModelWithImage | null; open: boolean;
  onClose: () => void;
  onSendToModelist: (id: number, modelistId: number, description: string) => Promise<void>;
  modelists: UserResponseDTO[];
  loadingModelists: boolean;
}) {
  const [selectedModelist, setSelectedModelist] = useState<number | null>(null);
  const [designerNote, setDesignerNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [activeImg, setActiveImg] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [handoverNote, setHandoverNote] = useState<string | null>(null);

  useEffect(() => {
    if (open && model) {
      setDesignerNote('');
      setSelectedModelist(null);
      setError('');
      setSubmitting(false);
      setActiveImg(0);
      setIsFullscreen(false);

      getStageHistoriesByModel(model.id)
        .then(histories => {
          const lastCompleted = histories.find(h => h.status === 'COMPLETED' && h.notes);
          setHandoverNote(lastCompleted?.notes ?? null);
        })
        .catch(() => setHandoverNote(null));
    }
  }, [open, model]);

  if (!open || !model) return null;

  const images = model.images || (model.imageUrl ? [model.imageUrl] : []);
  const pm = PRIORITY_META[model.priority] ?? PRIORITY_META.NORMAL;
  const isActive = DESIGNER_ACTIVE.has(model.status);

  const handleSend = async () => {
    if (!selectedModelist) { setError('Please select a modelist.'); return; }
    setSubmitting(true);
    try {
      await onSendToModelist(model.id, selectedModelist, designerNote);
      onClose();
    } catch (err: any) { const _s = err?.response?.status; setError(_s === 401 || _s === 403 ? 'You do not have permission for this action.' : err.message || 'Stage could not be advanced.'); }
    finally { setSubmitting(false); }
  };

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2vh 2vw' }}>
        <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(12px)' }} />

        <div style={{
          position: 'relative', width: '100%', maxWidth: 1300, height: '90vh',
          borderRadius: 24, background: C.card, border: `1px solid ${C.borderMid}`,
          display: 'flex', overflow: 'hidden', boxShadow: '0 50px 100px rgba(0,0,0,0.9)'
        }}>

          {/* LEFT: Image Panel */}
          <div style={{ flex: 1.6, background: '#05040a', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: `1px solid ${C.border}` }}>
            {images.length > 0 ? (
              <div onClick={() => setIsFullscreen(true)} style={{ width: '100%', height: '100%', cursor: 'zoom-in' }}>
                <img src={images[activeImg]} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                <div style={{ position: 'absolute', bottom: 20, right: 20, background: 'rgba(0,0,0,0.6)', padding: 8, borderRadius: '50%', color: '#fff', opacity: 0.7 }}>
                  <Search size={20} />
                </div>
              </div>
            ) : (
              <Palette size={80} color={C.textDim} />
            )}
            {images.length > 1 && (
              <>
                <button onClick={() => setActiveImg(p => (p - 1 + images.length) % images.length)} style={sideNavBtn({ left: 20 })}>‹</button>
                <button onClick={() => setActiveImg(p => (p + 1) % images.length)} style={sideNavBtn({ right: 20 })}>›</button>
              </>
            )}
          </div>

          {/* RIGHT: Detail Panel */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: C.panel, minWidth: 400 }}>
            <div style={{ padding: '32px', borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: C.text }}>{model.modelName}</h2>
                <p style={{ margin: '4px 0 0', fontSize: 14, color: C.textSub }}>{model.brand} • {model.season}</p>
              </div>
              <button onClick={onClose} style={closeBtnStyle}><X size={20} /></button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '32px', display: 'flex', flexDirection: 'column', gap: 24 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <span style={{ background: pm.bg, color: pm.color, border: `1px solid ${pm.border}`, padding: '6px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600 }}>{pm.label} Priority</span>
                <span style={{ background: isActive ? C.blueBg : C.greenBg, color: isActive ? C.blue : C.green, padding: '6px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600 }}>{isActive ? 'In Design Stage' : 'Sent'}</span>
              </div>

              {/* MANAGER / MAIN MODEL DESCRIPTION (Read only) */}
              {model.description && (
                <div style={{ background: 'rgba(255,255,255,0.02)', padding: 20, borderRadius: 16, border: `1px solid ${C.border}` }}>
                  <p style={infoLabelStyle}>GENERAL MODEL DESCRIPTION</p>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, lineHeight: 1.6 }}>{model.description}</p>
                </div>
              )}

              {/* NOTE FROM PREVIOUS STAGE (shown if present) */}
              {handoverNote && (
                <div style={{ background: 'rgba(59,130,246,0.05)', padding: 20, borderRadius: 16, border: `1px solid ${C.blue}44` }}>
                  <p style={infoLabelStyle}>PREVIOUS STAGE NOTE</p>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, lineHeight: 1.6 }}>{handoverNote}</p>
                </div>
              )}

              {/* CURRENT NOTE INPUT */}
              {isActive && (
                <div style={infoCardStyle}>
                  <p style={infoLabelStyle}>DESIGNER NOTE / DESCRIPTION</p>
                  <textarea
                    value={designerNote}
                    onChange={(e) => setDesignerNote(e.target.value)}
                    placeholder="Write technical details for the modelist here..."
                    style={textareaStyle}
                  />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <InfoBox label="Deadline" value={fmt(model.deadline)} icon={Calendar} />
                <InfoBox label="Size" value={model.sizeRange || '-'} icon={Ruler} />
              </div>

              {isActive && (
                <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 20 }}>
                  <p style={infoLabelStyle}>NEXT STAGE SELECTION</p>
                  <ModelistDropdown modelists={modelists} value={selectedModelist} onChange={setSelectedModelist} />
                </div>
              )}

              {error && <div style={{ color: C.red, fontSize: 14 }}>{error}</div>}
            </div>

            <div style={{ padding: '24px 32px', borderTop: `1px solid ${C.border}`, display: 'flex', gap: 12 }}>
              <button onClick={onClose} style={cancelBtnStyle}>Close</button>
              {isActive && (
                <button onClick={handleSend} disabled={submitting || !selectedModelist} style={submitBtnStyle(!!selectedModelist)}>
                  {submitting ? 'Sending...' : <><Send size={20} /> Send to Next Stage</>}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FULLSCREEN LIGHTBOX */}
      {isFullscreen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button onClick={() => setIsFullscreen(false)} style={{ position: 'absolute', top: 30, right: 30, color: '#fff', background: 'none', border: 'none', cursor: 'pointer' }}><X size={40} /></button>
          <img src={images[activeImg]} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          {images.length > 1 && (
            <>
              <button onClick={() => setActiveImg(p => (p - 1 + images.length) % images.length)} style={fullNavBtn({ left: 40 })}>‹</button>
              <button onClick={() => setActiveImg(p => (p + 1) % images.length)} style={fullNavBtn({ right: 40 })}>›</button>
            </>
          )}
        </div>
      )}
    </>
  );
}

// ─── Styles & Helpers ─────────────────────────────────────────────────────────

const textareaStyle: React.CSSProperties = { width: '100%', minHeight: 120, background: C.bg, border: `1px solid ${C.borderMid}`, borderRadius: 10, padding: 12, color: C.text, fontSize: 14, fontFamily: 'inherit', resize: 'vertical', outline: 'none' };
const infoCardStyle = { background: 'rgba(255,255,255,0.02)', padding: 20, borderRadius: 16, border: `1px solid ${C.border}` };
const infoLabelStyle = { margin: '0 0 10px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.05em' };
const closeBtnStyle = { background: 'rgba(255,255,255,0.05)', border: 'none', color: C.textSub, cursor: 'pointer', padding: 8, borderRadius: 10 };
const cancelBtnStyle = { flex: 1, height: 50, borderRadius: 12, border: `1px solid ${C.border}`, background: 'none', color: C.text, cursor: 'pointer', fontSize: 15, fontWeight: 600 };
const submitBtnStyle = (active: boolean) => ({ flex: 2, background: active ? C.blue : C.border, color: active ? '#fff' : C.textDim, border: 'none', borderRadius: 12, fontWeight: 700, cursor: active ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 });
const miniNavBtn = (pos: any) => ({ position: 'absolute' as const, ...pos, top: '50%', transform: 'translateY(-50%)', background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', width: 24, height: 24, borderRadius: '50%', cursor: 'pointer', fontSize: 16, zIndex: 5 });
const sideNavBtn = (pos: any) => ({ position: 'absolute' as const, ...pos, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', width: 44, height: 44, borderRadius: '50%', cursor: 'pointer', fontSize: 24, backdropFilter: 'blur(4px)', zIndex: 10 });
const fullNavBtn = (pos: any) => ({ position: 'absolute' as const, ...pos, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', width: 60, height: 60, borderRadius: '50%', cursor: 'pointer', fontSize: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(8px)', zIndex: 310 });

function InfoBox({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: '14px' }}>
      <p style={{ margin: '0 0 4px', fontSize: 10, color: C.textDim, fontWeight: 700 }}>{label.toUpperCase()}</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon size={14} color={C.blue} /><span style={{ fontSize: 14, fontWeight: 600 }}>{value}</span></div>
    </div>
  );
}

function ModelistDropdown({ modelists, value, onChange }: { modelists: UserResponseDTO[]; value: number | null; onChange: (id: number) => void; }) {
  const [open, setOpen] = useState(false);
  const selected = modelists.find(m => m.id === value);
  return (
    <div style={{ position: 'relative' }}>
      <button onClick={() => setOpen(!open)} style={{ width: '100%', height: 48, background: C.panel, border: `1px solid ${C.borderMid}`, borderRadius: 12, color: C.text, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', cursor: 'pointer' }}>
        <span>{selected ? selected.fullName : 'Select...'}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div style={{ position: 'absolute', top: '105%', left: 0, right: 0, background: C.panel, border: `1px solid ${C.borderMid}`, borderRadius: 12, zIndex: 20, maxHeight: 200, overflowY: 'auto' }}>
          {modelists.map(m => (
            <div key={m.id} onClick={() => { onChange(m.id); setOpen(false); }} style={{ padding: '12px 16px', cursor: 'pointer', borderBottom: `1px solid ${C.border}`, fontSize: 14 }}>{m.fullName}</div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DesignerDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<UserResponseDTO | null>(null);
  const stagesRef = useRef<StageResponseDTO[]>([]);
  const [modelists, setModelists] = useState<UserResponseDTO[]>([]);
  const [models, setModels] = useState<ModelWithImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedModel, setSelectedModel] = useState<ModelWithImage | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeNav, setActiveNav] = useState<'all' | 'active' | 'done'>('all');

  const loadModels = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const allMyModels = await getAllModels();
      const relevant = allMyModels.filter((m) => m.status === 'IN_DESIGN');
      const withImages: ModelWithImage[] = [];
      for (const m of relevant) {
        const imgs = await getModelImages(m.id).catch(() => []);
        withImages.push({
          ...m,
          images: imgs.map(i => i.imageUrl),
          imageUrl: (imgs.find(i => i.isPrimary) || imgs[0])?.imageUrl
        });
      }
      // Completed modeller — backend GET /api/models zaten kullanıcının tüm geçmişini döner
      const completedModels = allMyModels.filter((m) => m.status !== 'IN_DESIGN');
      for (const m of completedModels) {
        const imgs = await getModelImages(m.id).catch(() => []);
        withImages.push({
          ...m,
          images: imgs.map(i => i.imageUrl),
          imageUrl: (imgs.find(i => i.isPrimary) || imgs[0])?.imageUrl,
        });
      }

      setModels(withImages);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [currentUser]);

  useEffect(() => {
    getActiveStages().then(s => { stagesRef.current = s; }).catch(console.error);
  }, []);

  useEffect(() => {
    async function load() {
      if (!user?.email) return;
      try {
        const me = await getMyProfile();
        setCurrentUser(me);
      } catch (e) { console.error(e); return; }
      try {
        const modelistList = await getNextStageUsers();
        setModelists(modelistList.filter(u => u.active));
      } catch { /* 403 when backend restricts role lookup */ }
    }
    load();
  }, [user?.email]);

  useEffect(() => { loadModels(); }, [loadModels]);

  const handleSendToModelist = async (modelId: number, modelistId: number, newDescription: string) => {
    const model = models.find(m => m.id === modelId);
    if (!model) return;
    try {
      await updateModel(modelId, {
        ...model,
        // Ana açıklamayı (model.description) ezmiyoruz, update işleminden çıkardık.
        assignedToUserId: modelistId,
      });
      if (currentUser) {
        const inDesignStage = stagesRef.current.find(s => s.name?.toString() === 'IN_DESIGN');
        if (inDesignStage && newDescription.trim()) {
          await upsertStageHistoryNote(modelId, inDesignStage.id, currentUser.id, newDescription.trim(), 'COMPLETED');
        }
      }
      await advanceModelStatus(modelId, 'TECHNICAL_DESIGN');
      const techStage = stagesRef.current.find(s => s.name?.toString() === 'TECHNICAL_DESIGN');
      if (techStage) {
        await createStageHistory({ modelId, stageId: techStage.id, assignedUserId: modelistId, status: 'IN_PROGRESS', notes: null }).catch(() => {});
      }
      loadModels();
    } catch (e) { console.error(e); }
  };

  const filtered = models.filter(m => {
    const isMatched = !search || m.modelName.toLowerCase().includes(search.toLowerCase());
    if (activeNav === 'active') return isMatched && DESIGNER_ACTIVE.has(m.status);
    if (activeNav === 'done') return isMatched && isPassedDesignerStage(m.status);
    return isMatched;
  });

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex' }}>

      {/* Sidebar */}
      <aside style={{ width: 240, background: C.panel, borderRight: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', position: 'fixed', inset: '0 auto 0 0' }}>
        <div style={{ padding: '24px 20px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, background: `linear-gradient(135deg, ${C.blue}, #8b5cf6)`, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Scissors size={20} color="#fff" />
          </div>
          <div><p style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>MANUSA</p><p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Designer</p></div>
        </div>
        <nav style={{ padding: 16 }}>
          {['all', 'active', 'done'].map(nav => (
            <button key={nav} onClick={() => setActiveNav(nav as any)} style={{ width: '100%', padding: '12px', background: activeNav === nav ? C.blueBg : 'none', color: activeNav === nav ? C.blue : C.textSub, border: 'none', borderRadius: 10, textAlign: 'left', cursor: 'pointer', marginBottom: 4, fontWeight: 600 }}>{nav.toUpperCase()}</button>
          ))}
        </nav>
        <button onClick={() => { logout(); navigate('/login'); }} style={{ marginTop: 'auto', padding: 20, background: 'none', border: 'none', color: C.red, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}><LogOut size={16} /> Sign Out</button>
      </aside>

      {/* Main Content */}
      <main style={{ marginLeft: 240, flex: 1, padding: 32 }}>
        <header style={{ marginBottom: 32, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Welcome, {currentUser?.fullName?.split(' ')[0]}</h1>
            <p style={{ color: C.textSub, margin: '4px 0 0' }}>What models are we working on today?</p>
          </div>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: C.textDim }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search Model..." style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 20px 10px 36px', color: '#fff', width: 250 }} />
          </div>
        </header>

        {loading ? <div style={{ textAlign: 'center', padding: 100 }}>Loading...</div> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 24 }}>
            {filtered.map(m => <ModelCard key={m.id} model={m} onClick={() => { setSelectedModel(m); setModalOpen(true); }} />)}
          </div>
        )}
      </main>

      <ModelDetailModal
        model={selectedModel}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSendToModelist={handleSendToModelist}
        modelists={modelists}
        loadingModelists={false}
      />
    </div>
  );
}