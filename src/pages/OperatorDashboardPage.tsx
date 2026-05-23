import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllModels, getModelImages, advanceModelStatus, updateModel } from '../api/models';
import { getMyProfile, getNextStageUsers } from '../api/users';
import { getAllStages } from '../api/stages';
import { getStageHistoriesByModel, upsertStageHistoryNote, createStageHistory } from '../api/stageHistories';
import { getMeasurements, saveMeasurements, type MeasurementDTO } from '../api/measurements';
import type { ModelResponseDTO, ModelStatus, UserResponseDTO, StageResponseDTO } from '../types';
import {
  Settings, CheckCircle2, AlertTriangle, LogOut, Calendar,
  TrendingUp, Bell, Search, X, User, ArrowRight, Clock,
  LayoutGrid, List, Ruler, History, Send, ChevronDown,
} from 'lucide-react';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  bg: '#fafaf7',
  panel: '#ffffff',
  card: '#ffffff',
  border: '#e5e7eb',
  borderMid: '#d1d5db',
  text: '#111827',
  textSub: '#6b7280',
  textDim: '#9ca3af',
  orange: '#ea580c',
  orangeDark: '#c2410c',
  orangeBg: 'rgba(234,88,12,0.08)',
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
interface TableData {
  id: string;
  title: string;
  rows: string[];
  cols: string[];
  cells: Record<string, string>;
  isDefault?: boolean;
}

const DEFAULT_TABLE_TITLE = 'Measurement Table';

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

const OPERATOR_ACTIVE = new Set<ModelStatus>(['IN_PRODUCTION']);

const NEXT_STATUS: Partial<Record<ModelStatus, ModelStatus>> = {
  IN_PRODUCTION: 'IN_CUTTING',
};

const NEXT_STATUS_LABEL: Partial<Record<ModelStatus, string>> = {
  IN_PRODUCTION: 'Send to Cutting',
};

const PRIORITY_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  LOW:      { label: 'Low',  color: '#6b7280', bg: 'rgba(107,114,128,0.10)', border: 'rgba(107,114,128,0.25)' },
  NORMAL:   { label: 'Normal', color: C.amber,   bg: C.amberBg,               border: 'rgba(217,119,6,0.25)'   },
  HIGH:     { label: 'High', color: '#f97316', bg: 'rgba(249,115,22,0.10)', border: 'rgba(249,115,22,0.25)'  },
  URGENT:   { label: 'Urgent',   color: C.red,     bg: C.redBg,                 border: 'rgba(220,38,38,0.25)'   },
  CRITICAL: { label: 'Critical', color: '#b91c1c', bg: 'rgba(185,28,28,0.12)',  border: 'rgba(185,28,28,0.30)'   },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function isPassedOperatorStage(status: ModelStatus) {
  if (status === 'CANCELLED') return false;
  const maxActive = Math.max(...[...OPERATOR_ACTIVE].map((s) => STATUS_ORDER.indexOf(s)));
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

// ─── API helper ───────────────────────────────────────────────────────────────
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

function ModelCard({
  model, onClick, onSaveNote,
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
  const done = isPassedOperatorStage(model.status);
  const incomingLabel = model.handoverStageName ? `${model.handoverStageName} Note` : 'Modelist Note';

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
        border: `1px solid ${overdue ? 'rgba(220,38,38,0.4)' : C.border}`,
        borderRadius: 16, overflow: 'hidden', cursor: 'pointer',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        transform: hovered ? 'translateY(-5px)' : 'none',
        boxShadow: hovered ? '0 12px 24px rgba(234,88,12,0.12)' : 'none',
        display: 'flex', flexDirection: 'column',
        opacity: done ? 0.7 : 1,
      }}
    >
      <div style={{ position: 'relative', aspectRatio: '3/4', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1px solid ${C.border}` }}>
        {images.length > 0 ? (
          <img src={images[imgIndex]} alt={model.modelName} style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 12 }} />
        ) : (
          <Settings style={{ width: 32, height: 32, color: C.textDim }} />
        )}
        {hasMultiple && hovered && (
          <>
            <button onClick={handlePrev} style={navBtnStyle({ left: 8 })}>‹</button>
            <button onClick={handleNext} style={navBtnStyle({ right: 8 })}>›</button>
          </>
        )}
        <div style={{ position: 'absolute', top: 10, left: 10 }}>
          {done ? <span style={badge(C.green)}>COMPLETED</span> : overdue && <span style={badge(C.red)}>OVERDUE</span>}
        </div>
      </div>

      <div style={{ padding: '14px 14px 10px' }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{model.modelName}</h3>
        <p style={{ margin: '4px 0 0', fontSize: 12, color: C.textSub }}>{model.brand} • {model.season}</p>
      </div>

      <div onClick={(e) => e.stopPropagation()} style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {model.handoverNote && (
          <div style={{ background: 'rgba(234,88,12,0.05)', borderLeft: `3px solid ${C.orange}`, borderRadius: '0 8px 8px 0', padding: '8px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
              <History size={11} color={C.orange} />
              <span style={{ fontSize: 10, fontWeight: 700, color: C.orange, textTransform: 'uppercase' }}>{incomingLabel}</span>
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
              placeholder="Leave a note for cutting..."
              style={{
                width: '100%', height: 68, borderRadius: 10,
                border: `1px solid ${saved ? C.green : C.borderMid}`,
                padding: '8px 10px', paddingBottom: 28, fontSize: 12, resize: 'none',
                outline: 'none', background: '#fff', color: C.text,
                boxSizing: 'border-box', fontFamily: 'inherit', transition: 'border-color 0.2s',
              }}
              onFocus={(e) => e.target.style.borderColor = C.orange}
              onBlur={(e) => e.target.style.borderColor = saved ? C.green : C.borderMid}
            />
            <button
              onClick={handleSave}
              disabled={isSaving || !localNote.trim()}
              style={{
                position: 'absolute', bottom: 6, right: 6,
                background: saved ? C.green : C.orange, color: '#fff',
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
function ModelDetailModal({ model, open, onClose, onAdvance, isMyTask, stages, currentUser, stageByName, cutters }: {
  model: ModelWithImage | null;
  open: boolean;
  isMyTask: boolean;
  stages: StageResponseDTO[];
  stageByName: Record<string, StageResponseDTO>;
  cutters: UserResponseDTO[];
  currentUser: UserResponseDTO | null;
  onClose: () => void;
  onAdvance: (id: number, currentStatus: ModelStatus, note: string, cutterId?: number) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [activeImg, setActiveImg] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [selectedCutterId, setSelectedCutterId] = useState<number | null>(null);
  const [cutterDropdownOpen, setCutterDropdownOpen] = useState(false);
  const [tables, setTables] = useState<TableData[]>([]);
  const [savingTableId, setSavingTableId] = useState<string | null>(null);

  useEffect(() => {
    if (open && model) {
      setError(''); setSubmitting(false); setActiveImg(0);
      setIsFullscreen(false); setNote(''); setNoteSaved(false);
      setSelectedCutterId(null); setCutterDropdownOpen(false);
      setTables([]);
      getMeasurements(model.id).then((measurements: MeasurementDTO[]) => {
        const tableMap: Record<string, TableData> = {};
        measurements.forEach(m => {
          const key = m.tableLabel ?? DEFAULT_TABLE_TITLE;
          if (!tableMap[key]) tableMap[key] = { id: key, title: key, rows: [], cols: [], cells: {}, isDefault: key === DEFAULT_TABLE_TITLE };
          const t = tableMap[key];
          if (!t.rows.includes(m.rowLabel)) t.rows.push(m.rowLabel);
          if (!t.cols.includes(m.colLabel)) t.cols.push(m.colLabel);
          t.cells[`${m.rowLabel}__${m.colLabel}`] = m.value;
        });
        const loaded = Object.values(tableMap);
        const hasDefault = loaded.some(t => t.title === DEFAULT_TABLE_TITLE);
        const defaultTable: TableData = { id: DEFAULT_TABLE_TITLE, title: DEFAULT_TABLE_TITLE, rows: [], cols: [], cells: {}, isDefault: true };
        setTables(hasDefault ? loaded : [defaultTable, ...loaded]);
      }).catch(() => {
        setTables([{ id: DEFAULT_TABLE_TITLE, title: DEFAULT_TABLE_TITLE, rows: [], cols: [], cells: {}, isDefault: true }]);
      });
    }
  }, [open, model]);

  const handleAddTable = () => {
    const title = window.prompt('Table name:');
    if (!title?.trim()) return;
    setTables(prev => [...prev, { id: Date.now().toString(), title: title.trim(), rows: [], cols: [], cells: {} }]);
  };

  const handleSaveTable = async (table: TableData) => {
    if (!model) return;
    setSavingTableId(table.id);
    try {
      const existing = await getMeasurements(model.id).catch(() => [] as MeasurementDTO[]);
      const otherDtos = existing.filter((m: MeasurementDTO) => (m.tableLabel ?? 'Genel') !== table.title);
      const thisDtos = table.rows.flatMap(row =>
        table.cols.flatMap(col => {
          const value = table.cells[`${row}__${col}`];
          return value?.trim() ? [{ tableLabel: table.title, rowLabel: row, colLabel: col, value: value.trim() }] : [];
        })
      );
      await saveMeasurements(model.id, [...otherDtos, ...thisDtos]);
    } finally {
      setSavingTableId(null);
    }
  };

  if (!open || !model) return null;

  const images = model.images || (model.imageUrl ? [model.imageUrl] : []);
  const hasMultiple = images.length > 1;
  const pm = PRIORITY_META[model.priority] ?? PRIORITY_META.NORMAL;
  const nextStatus = NEXT_STATUS[model.status];
  const nextLabel = NEXT_STATUS_LABEL[model.status];
  const done = isPassedOperatorStage(model.status);
  const overdue = isOverdue(model);
  const hasIncoming = !!model.handoverNote;
  const incomingLabel = model.handoverStageName ? `${model.handoverStageName} Note` : 'Modelist Note';

  const handleSaveNoteOnly = async () => {
    if (!note.trim() || !currentUser) return;
    setIsSavingNote(true);
    try {
      const stage = stageByName[model.status];
      await saveNote(model.id, note, stage, currentUser.id);
      setNoteSaved(true);
    } catch (e: any) {
      setError(e.message || 'Could not save note');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleAdvance = async () => {
    if (!model || !nextStatus || !isMyTask) return;
    if (model.status === 'IN_PRODUCTION' && !selectedCutterId) {
      setError('Please select a cutter.');
      return;
    }
    setSubmitting(true);
    try {
      if (note.trim() && !noteSaved) {
        const stage = stageByName[model.status];
        if (currentUser) await saveNote(model.id, note, stage, currentUser.id, 'COMPLETED');
      }
      await onAdvance(model.id, model.status, note, selectedCutterId ?? undefined);
      onClose();
    } catch (err: any) {
      const _s = err?.response?.status; setError(_s === 401 || _s === 403 ? 'You do not have permission for this action.' : err.message || 'Could not advance stage.');
    } finally {
      setSubmitting(false);
    }
  };

  const canAdvance = model.status !== 'IN_PRODUCTION' || !!selectedCutterId;

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2vh 2vw' }}>
        <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(17,24,39,0.4)', backdropFilter: 'blur(4px)' }} />
        <div style={{
          position: 'relative', width: '100%', maxWidth: 1480, height: '92vh',
          borderRadius: 24, background: C.card, border: `1px solid ${C.borderMid}`,
          display: 'flex', overflow: 'hidden', boxShadow: '0 40px 80px rgba(0,0,0,0.18)',
        }}>
          {/* LEFT: Image */}
          <div style={{ flex: 1, background: '#f3f4f6', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: `1px solid ${C.border}` }}>
            {images.length > 0 ? (
              <div onClick={() => setIsFullscreen(true)} style={{ width: '100%', height: '100%', cursor: 'zoom-in', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={images[activeImg]} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                <div style={{ position: 'absolute', bottom: 20, right: 20, background: 'rgba(0,0,0,0.5)', padding: 8, borderRadius: '50%', color: '#fff', opacity: 0.7 }}>
                  <Search size={20} />
                </div>
              </div>
            ) : (
              <Settings style={{ width: 80, height: 80, color: C.textDim }} />
            )}
            {hasMultiple && (
              <>
                <button onClick={(e) => { e.stopPropagation(); setActiveImg((p) => (p - 1 + images.length) % images.length); }} style={modalNavBtn({ left: 20 })}>‹</button>
                <button onClick={(e) => { e.stopPropagation(); setActiveImg((p) => (p + 1) % images.length); }} style={modalNavBtn({ right: 20 })}>›</button>
              </>
            )}
          </div>

          {/* RIGHT: Detail */}
          <div style={{ flex: 1.4, display: 'flex', flexDirection: 'column', background: C.panel, minWidth: 480 }}>
            <div style={{ padding: '32px 32px 24px', borderBottom: `1px solid ${C.border}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: C.text, lineHeight: 1.2 }}>{model.modelName}</h2>
                  <p style={{ margin: '8px 0 0', fontSize: 15, color: C.textSub }}>{[model.brand, model.season, model.category].filter(Boolean).join(' · ')}</p>
                </div>
                <button onClick={onClose} style={{ background: '#f3f4f6', border: 'none', color: C.textSub, cursor: 'pointer', padding: 8, borderRadius: 10 }}>
                  <X size={20} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>

              {/* Note from previous stage */}
              {hasIncoming && (
                <div style={{ background: 'rgba(234,88,12,0.04)', border: `1px solid rgba(234,88,12,0.18)`, borderRadius: 14, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div style={{ width: 30, height: 30, borderRadius: '50%', background: `linear-gradient(135deg,${C.orange},${C.amber})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: '#fff' }}>
                      {model.handoverUserName?.charAt(0).toUpperCase() || 'M'}
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>{model.handoverUserName || 'Modelist'}</p>
                      <p style={{ margin: 0, fontSize: 11, color: C.orange, fontWeight: 600 }}>{incomingLabel}</p>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 14, color: C.textSub, fontStyle: 'italic', lineHeight: 1.5 }}>"{model.handoverNote}"</p>
                </div>
              )}

              {/* Rozetler */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <span style={{ background: pm.bg, color: pm.color, border: `1px solid ${pm.border}`, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>{pm.label}  Priority</span>
                {!done && model.status === 'IN_PRODUCTION' && <span style={{ background: C.orangeBg, color: C.orange, borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 600 }}>With Operator</span>}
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

              {/* ── Measurement Tables ── */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <p style={{ margin: 0, fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Measurement Tables</p>
                  <button
                    type="button"
                    onClick={handleAddTable}
                    style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600, color: C.orange, background: C.orangeBg, border: `1px solid rgba(234,88,12,0.25)`, cursor: 'pointer' }}
                  >
                    + New Table
                  </button>
                </div>

                {tables.map(table => (
                  <div key={table.id} style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' }}>
                    {/* Tablo başlığı */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#f9fafb', borderBottom: `1px solid ${C.border}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: C.text }}>{table.title}</span>
                        {table.isDefault && (
                          <span style={{ fontSize: 10, fontWeight: 700, color: C.orange, background: C.orangeBg, border: `1px solid rgba(234,88,12,0.25)`, borderRadius: 5, padding: '2px 7px', letterSpacing: '0.04em' }}>
                            DEFAULT
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {!table.isDefault && (
                        <button
                          type="button"
                          onClick={() => setTables(prev => prev.filter(t => t.id !== table.id))}
                          style={{ fontSize: 11, fontWeight: 600, color: C.red, background: 'transparent', border: `1px solid rgba(220,38,38,0.3)`, borderRadius: 6, padding: '4px 8px', cursor: 'pointer' }}
                        >
                          Delete
                        </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSaveTable(table)}
                          disabled={savingTableId === table.id}
                          style={{ fontSize: 11, fontWeight: 600, color: '#fff', background: savingTableId === table.id ? C.textDim : C.orange, border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', opacity: savingTableId === table.id ? 0.7 : 1 }}
                        >
                          {savingTableId === table.id ? '...' : 'Save'}
                        </button>
                      </div>
                    </div>

                    {/* Tablo içeriği */}
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead>
                          <tr style={{ background: '#f3f4f6' }}>
                            <th style={{ padding: '6px 10px', textAlign: 'left', borderBottom: `1px solid ${C.border}`, color: C.textDim, fontWeight: 700, fontSize: 11, whiteSpace: 'nowrap', minWidth: 120 }}>
                              {table.isDefault ? 'MEASUREMENT / SIZE' : ''}
                            </th>
                            {table.cols.map(col => (
                              <th key={col} style={{ padding: '6px 10px', textAlign: 'center', borderBottom: `1px solid ${C.border}`, borderLeft: `1px solid ${C.border}`, color: C.textSub, fontWeight: 700, fontSize: 11, whiteSpace: 'nowrap', minWidth: 60 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                                  {col}
                                  <button
                                    type="button"
                                    onClick={() => setTables(prev => prev.map(t => {
                                      if (t.id !== table.id) return t;
                                      const cells = { ...t.cells };
                                      t.rows.forEach(row => delete cells[`${row}__${col}`]);
                                      return { ...t, cols: t.cols.filter(c => c !== col), cells };
                                    }))}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.textDim, padding: 0, fontSize: 11, lineHeight: 1 }}
                                  >✕</button>
                                </div>
                              </th>
                            ))}
                            <th style={{ padding: '6px 8px', borderBottom: `1px solid ${C.border}`, borderLeft: `1px solid ${C.border}` }}>
                              <button
                                type="button"
                                onClick={() => {
                                  const val = window.prompt('New column name:');
                                  if (!val?.trim() || table.cols.includes(val.trim())) return;
                                  setTables(prev => prev.map(t => t.id === table.id ? { ...t, cols: [...t.cols, val.trim()] } : t));
                                }}
                                style={{ fontSize: 11, fontWeight: 600, color: C.orange, background: C.orangeBg, border: 'none', borderRadius: 5, padding: '3px 8px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                              >+ Column</button>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row, rowIdx) => (
                            <tr key={row} style={{ background: rowIdx % 2 === 0 ? '#fff' : '#fafaf7' }}>
                              <td style={{ padding: '5px 10px', borderBottom: `1px solid ${C.border}`, fontWeight: 600, color: C.textSub, fontSize: 12, whiteSpace: 'nowrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <button
                                    type="button"
                                    onClick={() => setTables(prev => prev.map(t => {
                                      if (t.id !== table.id) return t;
                                      const cells = { ...t.cells };
                                      t.cols.forEach(col => delete cells[`${row}__${col}`]);
                                      return { ...t, rows: t.rows.filter(r => r !== row), cells };
                                    }))}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.textDim, padding: 0, fontSize: 11, lineHeight: 1, flexShrink: 0 }}
                                  >✕</button>
                                  {row}
                                </div>
                              </td>
                              {table.cols.map(col => {
                                const key = `${row}__${col}`;
                                return (
                                  <td key={col} style={{ borderBottom: `1px solid ${C.border}`, borderLeft: `1px solid ${C.border}`, padding: 3 }}>
                                    <input
                                      type="text"
                                      value={table.cells[key] ?? ''}
                                      onChange={e => {
                                        const val = e.target.value;
                                        setTables(prev => prev.map(t => t.id === table.id ? { ...t, cells: { ...t.cells, [key]: val } } : t));
                                      }}
                                      style={{ width: '100%', padding: '4px 6px', textAlign: 'center', fontSize: 12, color: C.text, background: 'transparent', border: '1px solid transparent', borderRadius: 4, outline: 'none', boxSizing: 'border-box' }}
                                      onFocus={e => (e.currentTarget.style.borderColor = C.orange)}
                                      onBlur={e => (e.currentTarget.style.borderColor = 'transparent')}
                                    />
                                  </td>
                                );
                              })}
                              <td style={{ borderBottom: `1px solid ${C.border}`, borderLeft: `1px solid ${C.border}` }} />
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colSpan={table.cols.length + 2} style={{ padding: '6px 10px', borderTop: `1px solid ${C.border}` }}>
                              <button
                                type="button"
                                onClick={() => {
                                  const val = window.prompt('Row name:');
                                  if (!val?.trim() || table.rows.includes(val.trim())) return;
                                  setTables(prev => prev.map(t => t.id === table.id ? { ...t, rows: [...t.rows, val.trim()] } : t));
                                }}
                                style={{ fontSize: 11, fontWeight: 600, color: C.textSub, background: '#f3f4f6', border: `1px dashed ${C.border}`, borderRadius: 5, padding: '4px 10px', cursor: 'pointer' }}
                              >+ Add Row</button>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              {/* Kesimhaneye not */}
              {isMyTask && nextStatus && (
                <div style={{ background: C.orangeBg, border: `1px solid rgba(234,88,12,0.2)`, borderRadius: 14, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <p style={{ margin: 0, fontSize: 11, color: C.orange, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Note for Cutting</p>
                    {noteSaved && <span style={{ fontSize: 11, color: C.green, fontWeight: 600 }}>✓ Note saved</span>}
                  </div>
                  <textarea
                    value={note}
                    onChange={(e) => { setNote(e.target.value); setNoteSaved(false); }}
                    placeholder="Note for cutting... (optional)"
                    rows={3}
                    style={{
                      width: '100%', resize: 'none', border: `1px solid ${noteSaved ? C.green : 'rgba(234,88,12,0.25)'}`,
                      borderRadius: 10, padding: '10px 12px', fontSize: 13, color: C.text,
                      background: '#fff', outline: 'none', boxSizing: 'border-box',
                      fontFamily: 'inherit', lineHeight: 1.5, transition: 'border-color 0.2s',
                    }}
                  />
                  {note.trim() && !noteSaved && (
                    <button
                      onClick={handleSaveNoteOnly}
                      disabled={isSavingNote}
                      style={{
                        marginTop: 8, background: 'transparent', border: `1px solid rgba(234,88,12,0.3)`,
                        color: C.orange, borderRadius: 8, padding: '6px 14px', cursor: 'pointer',
                        fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6,
                      }}
                    >
                      {isSavingNote ? '...' : <><Send size={12} /> Save Only (without sending)</>}
                    </button>
                  )}
                </div>
              )}

              {/* Kesimci seçimi */}
              {isMyTask && model.status === 'IN_PRODUCTION' && (
                <div style={{ background: '#f9fafb', border: `1px solid ${C.borderMid}`, borderRadius: 14, padding: 18 }}>
                  <p style={{ margin: '0 0 10px', fontSize: 11, color: C.textDim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Select Cutter <span style={{ color: C.red }}>*</span>
                  </p>
                  <div style={{ position: 'relative' }}>
                    <button
                      onClick={() => setCutterDropdownOpen((o) => !o)}
                      style={{
                        width: '100%', height: 46, background: '#fff',
                        border: `1px solid ${selectedCutterId ? C.orange : C.borderMid}`,
                        borderRadius: 10, color: C.text, display: 'flex',
                        alignItems: 'center', justifyContent: 'space-between',
                        padding: '0 14px', cursor: 'pointer', fontSize: 14,
                      }}
                    >
                      <span style={{ color: selectedCutterId ? C.text : C.textDim }}>
                        {selectedCutterId
                          ? cutters.find((c) => c.id === selectedCutterId)?.fullName ?? 'Selected'
                          : 'Select a cutter...'}
                      </span>
                      <ChevronDown size={16} style={{ color: C.textDim, transform: cutterDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                    </button>
                    {cutterDropdownOpen && (
                      <div style={{
                        position: 'absolute', top: '105%', left: 0, right: 0,
                        background: C.panel, border: `1px solid ${C.borderMid}`,
                        borderRadius: 10, zIndex: 50, maxHeight: 200, overflowY: 'auto',
                        boxShadow: '0 8px 24px rgba(0,0,0,0.10)',
                      }}>
                        {cutters.length === 0
                          ? <div style={{ padding: '12px 16px', fontSize: 13, color: C.textDim }}>No active cutters found</div>
                          : cutters.map((c) => (
                            <div
                              key={c.id}
                              onClick={() => { setSelectedCutterId(c.id); setCutterDropdownOpen(false); setError(''); }}
                              style={{
                                padding: '11px 16px', cursor: 'pointer', fontSize: 14,
                                borderBottom: `1px solid ${C.border}`,
                                background: selectedCutterId === c.id ? C.orangeBg : 'transparent',
                                color: selectedCutterId === c.id ? C.orange : C.text,
                                fontWeight: selectedCutterId === c.id ? 600 : 400,
                                display: 'flex', alignItems: 'center', gap: 10,
                              }}
                            >
                              <div style={{ width: 28, height: 28, borderRadius: '50%', background: C.orangeBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: C.orange, flexShrink: 0 }}>
                                {c.fullName.charAt(0).toUpperCase()}
                              </div>
                              {c.fullName}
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
                  disabled={submitting || !canAdvance}
                  style={{
                    flex: 2, height: 50, borderRadius: 12, border: 'none',
                    background: !canAdvance ? C.border : `linear-gradient(135deg,${C.orange},${C.amber})`,
                    color: !canAdvance ? C.textDim : '#fff',
                    cursor: (submitting || !canAdvance) ? 'not-allowed' : 'pointer',
                    fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                    opacity: submitting ? 0.7 : 1,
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
  background: 'rgba(0,0,0,0.12)', border: 'none', color: C.text,
  width: 40, height: 40, borderRadius: '50%', cursor: 'pointer', fontSize: 24,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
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
export default function OperatorDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState<UserResponseDTO | null>(null);
  const allUsersRef = useRef<UserResponseDTO[]>([]);
  const stagesRef = useRef<StageResponseDTO[]>([]);
  const stageByNameRef = useRef<Record<string, StageResponseDTO>>({});
  const [models, setModels] = useState<ModelWithImage[]>([]);
  const [stages, setStages] = useState<StageResponseDTO[]>([]);
  const [cutters, setCutters] = useState<UserResponseDTO[]>([]);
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
      stageByNameRef.current = Object.fromEntries(s.map((stage) => [String(stage.name), stage]));
    }).catch(console.error);
  }, []);

  useEffect(() => {
    async function load() {
      if (!user?.email) return;
      try {
       const me = await getMyProfile();
       setCurrentUser(me);
       const cutterList = await getNextStageUsers();
        setCutters(cutterList.filter(u => u.active));
       
      } catch (e) { console.error(e); }
    }
    load();
  }, [user?.email]);

  const loadModels = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const allMyModels = await getAllModels();
      const myModels = allMyModels.filter((m) => m.status === 'IN_PRODUCTION');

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
          }),
        );
        withImages.push(...res);
      }

      // Completed modeller — backend GET /api/models zaten kullanıcının tüm geçmişini döner
      const completedModels = allMyModels.filter((m) => m.status !== 'IN_PRODUCTION');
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
    await saveNote(modelId, note, stage, currentUser.id);
  };

  const handleAdvance = async (modelId: number, currentStatus: ModelStatus, _note: string, cutterId?: number) => {
    const next = NEXT_STATUS[currentStatus];
    if (!next) return;
    if (cutterId) {
      const model = models.find((m) => m.id === modelId);
      if (model) await updateModel(modelId, { ...model, assignedToUserId: cutterId } as any);
    }
    await advanceModelStatus(modelId, next);
    if (cutterId) {
      const nextStage = stageByNameRef.current[next];
      if (nextStage) {
        await createStageHistory({ modelId, stageId: nextStage.id, assignedUserId: cutterId, status: 'IN_PROGRESS', notes: null }).catch(() => {});
      }
    }
    await loadModels();
  };

  const filtered = models.filter((m) => {
    const q = search.toLowerCase();
    return !q || m.modelName.toLowerCase().includes(q) || m.brand?.toLowerCase().includes(q);
  });

  const activeModels  = filtered.filter((m) => OPERATOR_ACTIVE.has(m.status) && !isOverdue(m));
  const overdueModels = filtered.filter((m) => OPERATOR_ACTIVE.has(m.status) && isOverdue(m));
  const doneModels    = filtered.filter((m) => isPassedOperatorStage(m.status));
  const thisMonth     = filtered.filter((m) => m.status === 'COMPLETED' && (() => {
    const d = new Date(m.updatedAt), n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  })()).length;

  const displayModels = activeNav === 'active'  ? activeModels
    : activeNav === 'overdue' ? overdueModels
    : activeNav === 'done'    ? doneModels
    : filtered;

  const handleLogout = () => { logout(); navigate('/login'); };
  const initials = (currentUser?.fullName ?? user?.email ?? 'O').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const openModal = (m: ModelWithImage) => { setSelectedModel(m); setModalOpen(true); };

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', fontFamily: 'Inter, system-ui, sans-serif' }}>

      {/* ── Sidebar ── */}
      <aside style={{ width: 240, position: 'fixed', top: 0, left: 0, bottom: 0, display: 'flex', flexDirection: 'column', background: C.panel, borderRight: `1px solid ${C.border}`, zIndex: 30 }}>
        <div style={{ padding: '20px 20px 16px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, background: `linear-gradient(135deg,${C.orange},${C.amber})`, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Settings style={{ width: 18, height: 18, color: '#fff' }} />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>MANUSA</p>
              <p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Operator Panel</p>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '12px 10px' }}>
          {([
            { key: 'all',     label: 'All Jobs',    icon: LayoutGrid,    count: filtered.length       },
            { key: 'active',  label: 'Active Jobs',   icon: Settings,      count: activeModels.length   },
            { key: 'overdue', label: 'Overdue',        icon: AlertTriangle, count: overdueModels.length  },
            { key: 'done',    label: 'Completed', icon: CheckCircle2,  count: doneModels.length     },
          ] as const).map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              onClick={() => setActiveNav(key)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '9px 12px', borderRadius: 8, border: 'none', marginBottom: 2,
                background: activeNav === key ? C.orangeBg : 'transparent',
                color: activeNav === key ? C.orange : C.textSub,
                cursor: 'pointer', fontSize: 13, fontWeight: activeNav === key ? 600 : 400,
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icon style={{ width: 16, height: 16 }} /> {label}
              </div>
              {count > 0 && (
                <span style={{ background: activeNav === key ? C.orange : C.border, color: activeNav === key ? '#fff' : C.textSub, borderRadius: 20, padding: '1px 8px', fontSize: 11, fontWeight: 600 }}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {currentUser && (
          <div style={{ margin: '0 10px 10px', padding: '10px 12px', background: C.orangeBg, border: `1px solid rgba(234,88,12,0.2)`, borderRadius: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <User style={{ width: 14, height: 14, color: C.orange, flexShrink: 0 }} />
              <p style={{ margin: 0, fontSize: 12, color: C.textSub, lineHeight: 1.4 }}>
                Only models <strong style={{ color: C.orange }}>assigned to you</strong> are shown.
              </p>
            </div>
          </div>
        )}

        <div style={{ padding: '12px 10px', borderTop: `1px solid ${C.border}` }}>
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: `linear-gradient(135deg,${C.orange},${C.amber})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentUser?.fullName ?? user?.email}</p>
              <p style={{ margin: 0, fontSize: 11, color: C.textSub }}>Operator</p>
            </div>
            <button onClick={handleLogout} title="Logout" style={{ padding: 6, borderRadius: 6, border: 'none', background: 'transparent', color: C.textSub, cursor: 'pointer' }}>
              <LogOut style={{ width: 15, height: 15 }} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={{ marginLeft: 240, flex: 1, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <header style={{ position: 'sticky', top: 0, zIndex: 20, height: 64, padding: '0 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff', borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: C.text }}>
              Welcome, {currentUser?.fullName?.split(' ')[0] ?? 'Operator'}
            </h1>
            <p style={{ margin: 0, fontSize: 12, color: C.textSub }}>Production jobs assigned to you</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: C.textDim }} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search models..." style={{ height: 36, width: 200, paddingLeft: 32, paddingRight: 12, borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 13, outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
              {([['grid', LayoutGrid], ['list', List]] as const).map(([mode, Icon]) => (
                <button key={mode} onClick={() => setViewMode(mode)} style={{ width: 36, height: 36, border: 'none', background: viewMode === mode ? C.orangeBg : 'transparent', color: viewMode === mode ? C.orange : C.textSub, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
            <StatCard label="Active Jobs"      value={activeModels.length}  icon={Settings}      accent={C.orange} bg={C.orangeBg} />
            <StatCard label="Completed"    value={doneModels.length}    icon={CheckCircle2}  accent={C.green}  bg={C.greenBg}  />
            <StatCard label="Overdue Jobs"    value={overdueModels.length} icon={AlertTriangle} accent={C.red}    bg={C.redBg}    />
            <StatCard label="Completed This Month" value={thisMonth}       icon={TrendingUp}    accent={C.blue}   bg={C.blueBg}   />
          </div>

          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 80 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ width: 36, height: 36, border: `3px solid ${C.border}`, borderTopColor: C.orange, borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 14px' }} />
                <p style={{ color: C.textSub, fontSize: 13 }}>Loading...</p>
              </div>
            </div>
          ) : (
            <>
              {overdueModels.length > 0 && activeNav !== 'done' && (
                <div style={{ background: C.redBg, border: `1px solid rgba(220,38,38,0.22)`, borderRadius: 12, padding: '16px 20px' }}>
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
                    {search ? `No results for "${search}"` : activeNav === 'all' ? 'No production jobs assigned to you yet.' : 'No jobs in this category yet.'}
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
        isMyTask={selectedModel ? selectedModel.assignedToUserId === currentUser?.id : false}
        stages={stages}
        stageByName={stageByNameRef.current}
        cutters={cutters}
        currentUser={currentUser}
      />

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        button:focus-visible { outline: 2px solid ${C.orange}; outline-offset: 2px; }
      `}</style>
    </div>
  );
}