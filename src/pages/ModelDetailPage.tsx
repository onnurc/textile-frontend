import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import heic2any from 'heic2any';
import { useParams, useNavigate } from 'react-router-dom';
import { getModelById, advanceModelStatus, updateModel, deleteModel, getModelImages, uploadModelImage, deleteModelImage } from '../api/models';
import { getActiveStages } from '../api/stages';
import { getStageHistoriesByModel, updateStageHistory, createStageHistory, upsertStageHistoryNote } from '../api/stageHistories';
import { useAuth } from '../context/AuthContext';
import { getAllUsers } from '../api/users';
import { getMeasurements, saveMeasurements, type MeasurementDTO } from '../api/measurements';
import type {
  ModelResponseDTO, ModelRequestDTO, ModelStatus,
  StageResponseDTO, StageHistoryResponseDTO, UserResponseDTO, ImageDTO,
} from '../types';

/* ═══════════════════════════════════════════════════════════
   RESPONSIVE STYLE INJECTION
   ═══════════════════════════════════════════════════════════ */

const RESPONSIVE_CSS = `
  .mdp-layout {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: 24px;
  }
  .mdp-image-col {
    width: 400px;
    flex-shrink: 0;
    position: sticky;
    top: 16px;
  }
  .mdp-stages-col {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .mdp-info-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 12px;
  }
  .mdp-notes-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }
  .mdp-header-row {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 24px;
  }
  .mdp-header-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 24px;
  }
  .mdp-active-meta {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  @media (max-width: 1024px) {
    .mdp-layout {
      flex-direction: column;
    }
    .mdp-image-col {
      width: 100%;
      position: static;
    }
    .mdp-info-grid {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  @media (max-width: 768px) {
    .mdp-header-row {
      flex-direction: column;
      align-items: flex-start;
      gap: 16px;
    }
    .mdp-header-actions {
      width: 100%;
      justify-content: space-between;
      gap: 12px;
    }
    .mdp-info-grid {
      grid-template-columns: repeat(2, 1fr);
    }
    .mdp-notes-grid {
      grid-template-columns: 1fr;
    }
    .mdp-active-meta {
      grid-template-columns: repeat(2, 1fr);
    }
    .mdp-footer-inner {
      flex-direction: column !important;
      align-items: stretch !important;
    }
    .mdp-footer-inner > * {
      justify-content: center;
    }
  }

  @media (max-width: 480px) {
    .mdp-info-grid {
      grid-template-columns: 1fr 1fr;
    }
    .mdp-header-actions {
      flex-direction: column;
      align-items: stretch;
    }
    .mdp-header-meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
    .mdp-active-meta {
      grid-template-columns: 1fr 1fr;
    }
    .mdp-edit-row {
      grid-template-columns: 1fr !important;
    }
  }
`;

function useResponsiveStyles() {
  useEffect(() => {
    const id = 'mdp-responsive-styles';
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = RESPONSIVE_CSS;
    document.head.appendChild(style);
    return () => { document.getElementById(id)?.remove(); };
  }, []);
}

/* ═══════════════════════════════════════════════════════════
   DESIGN TOKENS — 60-30-10, 8px grid, 1.25 modular type scale
   ═══════════════════════════════════════════════════════════ */

const T = {
  color: {
    bg:          '#fafafa',
    surface:     '#ffffff',
    surfaceAlt:  '#f6f7f9',
    border:      '#e5e7eb',
    borderSoft:  '#eef0f3',
    text:        '#0f172a',
    textMuted:   '#64748b',
    textSubtle:  '#94a3b8',
    accent:      '#4f46e5',
    accentSoft:  '#eef2ff',
    success:     '#10b981',
    successSoft: '#ecfdf5',
    warning:     '#f59e0b',
    warningSoft: '#fff7ed',
    danger:      '#e11d48',
    dangerSoft:  '#fef2f2',
  },
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, '2xl': 32, '3xl': 48, '4xl': 64 },
  radius: { sm: 6, md: 8, lg: 12, xl: 16, full: 9999 },
  font: { xs: 11, sm: 12, base: 14, md: 16, lg: 20, xl: 24, '2xl': 30, '3xl': 36 },
  shadow: {
    md: '0 1px 2px rgba(15,23,42,0.04), 0 4px 12px -4px rgba(15,23,42,0.08)',
    lg: '0 20px 60px -20px rgba(15,23,42,0.3)',
  },
} as const;

/* ═══════════════════════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════════════════════ */

const STATUS_ORDER: ModelStatus[] = [
  'IN_DESIGN','TECHNICAL_DESIGN','IN_PRODUCTION','IN_CUTTING',
  'MATERIAL_PREPARATION','SERIAL_PRODUCTION','IN_WAREHOUSE','COMPLETED',
];

const NEXT_STATUS: Partial<Record<ModelStatus, ModelStatus>> = {
  IN_DESIGN:           'TECHNICAL_DESIGN',
  TECHNICAL_DESIGN:    'IN_PRODUCTION',
  IN_PRODUCTION:       'IN_CUTTING',
  IN_CUTTING:          'MATERIAL_PREPARATION',
  MATERIAL_PREPARATION:'SERIAL_PRODUCTION',
  SERIAL_PRODUCTION:   'IN_WAREHOUSE',
  IN_WAREHOUSE:        'COMPLETED',
};

const STATUS_LABELS: Record<ModelStatus, string> = {
  IN_DESIGN:            'Design',
  TECHNICAL_DESIGN:     'Technical Design',
  IN_PRODUCTION:        'Operator',
  IN_CUTTING:           'Cutting',
  MATERIAL_PREPARATION: 'Material Preparation',
  SERIAL_PRODUCTION:    'Serial Production',
  IN_WAREHOUSE:         'Warehouse',
  COMPLETED:            'Completed',
  CANCELLED:            'Cancelled',
};

const STATUS_ICONS: Record<ModelStatus, string> = {
  IN_DESIGN:            'design_services',
  TECHNICAL_DESIGN:     'straighten',
  IN_PRODUCTION:        'precision_manufacturing',
  IN_CUTTING:           'content_cut',
  MATERIAL_PREPARATION: 'inventory_2',
  SERIAL_PRODUCTION:    'factory',
  IN_WAREHOUSE:         'warehouse',
  COMPLETED:            'local_shipping',
  CANCELLED:            'cancel',
};

const STATUS_PROGRESS: Partial<Record<ModelStatus, number>> = {
  IN_DESIGN:11, TECHNICAL_DESIGN:22, IN_PRODUCTION:33, IN_CUTTING:44,
  MATERIAL_PREPARATION:55, SERIAL_PRODUCTION:66, IN_WAREHOUSE:77,
  COMPLETED:100, CANCELLED:0,
};

type PriorityKey = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT' | 'CRITICAL';

const PRIORITY_LABELS: Record<PriorityKey, string> = {
  LOW:'Low', NORMAL:'Normal', HIGH:'High', URGENT:'Urgent', CRITICAL:'Critical',
};

const PRIORITY_STYLE: Record<PriorityKey, { bg: string; text: string; dot: string }> = {
  LOW:      { bg:'#f1f5f9', text:'#475569', dot:'#94a3b8' },
  NORMAL:   { bg:'#eff6ff', text:'#1d4ed8', dot:'#3b82f6' },
  HIGH:     { bg:'#fff7ed', text:'#c2410c', dot:'#f97316' },
  URGENT:   { bg:'#fef2f2', text:'#b91c1c', dot:'#ef4444' },
  CRITICAL: { bg:'#fdf2f8', text:'#9f1239', dot:'#e11d48' },
};

const DISPLAY_STAGES: ModelStatus[] = [
  'IN_DESIGN','TECHNICAL_DESIGN','IN_PRODUCTION','IN_CUTTING',
  'MATERIAL_PREPARATION','SERIAL_PRODUCTION','IN_WAREHOUSE','COMPLETED',
];

/* ═══════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════ */


function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('load'));
    img.src = src;
  });
}
function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
}
async function compressImage(file: File, maxPx = 1600, quality = 0.75): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    URL.revokeObjectURL(url);
    let { width, height } = img;
    if (width <= maxPx && height <= maxPx && file.size < 400 * 1024) return file;
    if (width > height) {
      if (width > maxPx) { height = Math.round(height * maxPx / width); width = maxPx; }
    } else {
      if (height > maxPx) { width = Math.round(width * maxPx / height); height = maxPx; }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
    let blob = await canvasToBlob(canvas, quality);
    if (!blob || blob.size > 900 * 1024) blob = await canvasToBlob(canvas, 0.55);
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
  } catch {
    URL.revokeObjectURL(url);
    return file;
  }
}

function initials(name: string | null | undefined): string {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ═══════════════════════════════════════════════════════════
   PRIMITIVES
   ═══════════════════════════════════════════════════════════ */

interface BadgeProps { children: React.ReactNode; bg?: string; color?: string; dot?: string }
function Badge({ children, bg = T.color.surfaceAlt, color = T.color.textMuted, dot }: BadgeProps) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold uppercase"
      style={{ fontSize: T.font.xs, padding: '2px 8px', borderRadius: T.radius.sm, background: bg, color, letterSpacing: '0.02em' }}>
      {dot && <span style={{ width: 6, height: 6, borderRadius: T.radius.full, background: dot }} />}
      {children}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════
   TIMELINE CARDS
   ═══════════════════════════════════════════════════════════ */

interface DoneCardProps {
  stage: ModelStatus; history: StageHistoryResponseDTO | undefined;
  stageObj: StageResponseDTO | undefined; users: UserResponseDTO[];
}
function DoneCard({ stage, history, stageObj, users }: DoneCardProps) {
  const user  = history?.assignedUserId ? users.find(u => u.id === history.assignedUserId) : null;
  const label = stageObj?.displayName || STATUS_LABELS[stage];

  return (
    <article style={{
      background: T.color.surface,
      border: `1px solid ${T.color.border}`,
      borderRadius: T.radius.md,
      display: 'flex',
      alignItems: 'stretch',
      minHeight: 72,
      flexWrap: 'wrap',
    }}>
      <div style={{
        width: 130,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: `${T.space.sm}px ${T.space.md}px`,
        borderRight: `1px solid ${T.color.borderSoft}`,
        background: T.color.surfaceAlt,
        borderTopLeftRadius: T.radius.md - 1,
        borderBottomLeftRadius: T.radius.md - 1,
      }}>
        <div className="flex items-center gap-2">
          <span className="icon" style={{ fontSize: 16, color: T.color.success }}>{STATUS_ICONS[stage]}</span>
          <h4 className="font-manrope font-bold" style={{ fontSize: T.font.sm, color: T.color.text }}>{label}</h4>
        </div>
        {user && (
          <span style={{ fontSize: T.font.xs, color: T.color.textMuted, paddingLeft: 24, marginTop: 2, fontWeight: 500 }}>
            {user.fullName.split(' ')[0]}
          </span>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 120, padding: T.space.md, display: 'flex', alignItems: 'center' }}>
        {history?.notes ? (
          <div style={{
            width: '100%',
            padding: '10px 14px',
            borderRadius: T.radius.sm,
            border: `1px solid ${T.color.border}`,
            background: T.color.surface,
            fontSize: T.font.sm,
            color: T.color.text,
            lineHeight: 1.5,
            boxShadow: '0 1px 2px rgba(15,23,42,0.03)'
          }}>
            {history.notes}
          </div>
        ) : (
          <div style={{
            width: '100%',
            padding: '10px 14px',
            borderRadius: T.radius.sm,
            border: `1px dashed ${T.color.borderSoft}`,
            fontSize: T.font.sm,
            color: T.color.textSubtle,
            fontStyle: 'italic'
          }}>
            No notes left for this stage
          </div>
        )}
      </div>
    </article>
  );
}

interface ActiveCardProps {
  stage: ModelStatus; history: StageHistoryResponseDTO | undefined;
  stageObj: StageResponseDTO | undefined; model: ModelResponseDTO;
  users: UserResponseDTO[]; deadlineDiff: number | null;
  noteValue: string; onNoteChange: (v: string) => void;
  onSaveNote: () => void; savingNote: boolean;
  noteSaved: boolean; noteSaveError: string;
  prevNote: string | null; prevStageLabel: string | null;
}
function ActiveCard({ stage, history, stageObj, model, users, deadlineDiff, noteValue, onNoteChange, onSaveNote, savingNote, noteSaved, noteSaveError, prevNote, prevStageLabel }: ActiveCardProps) {
  const user  = history?.assignedUserId ? users.find(u => u.id === history.assignedUserId) : null;
  const name  = user?.fullName ?? model.assignedToFullName ?? null;
  const label = stageObj?.displayName || STATUS_LABELS[stage];

  return (
    <article style={{ background: T.color.surface, borderRadius: T.radius.lg, overflow: 'hidden',
      border: `1px solid ${T.color.border}`, boxShadow: T.shadow.md, marginTop: T.space.sm }}>
      <header className="flex flex-wrap items-start justify-between"
        style={{ padding: T.space.xl, gap: T.space.md, borderBottom: `1px solid ${T.color.borderSoft}` }}>
        <div className="flex items-start" style={{ gap: T.space.md }}>
          <div className="flex items-center justify-center flex-shrink-0"
            style={{ width: 40, height: 40, borderRadius: T.radius.md, background: T.color.accentSoft, color: T.color.accent }}>
            <span className="icon" style={{ fontSize: 20 }}>{STATUS_ICONS[stage]}</span>
          </div>
          <div>
            <Badge bg={T.color.accentSoft} color={T.color.accent}>Active</Badge>
            <h4 className="font-manrope font-bold"
              style={{ fontSize: T.font.lg, color: T.color.text, letterSpacing: '-0.02em', marginTop: T.space.xs }}>
              {label}
            </h4>
            <div className="flex items-center" style={{ gap: T.space.sm, marginTop: T.space.xs }}>
              <span className="flex items-center justify-center text-white font-bold"
                style={{ width: 20, height: 20, borderRadius: T.radius.full, background: T.color.accent, fontSize: 9 }}>
                {initials(name)}
              </span>
              <span style={{ fontSize: T.font.sm, color: T.color.textMuted, fontWeight: 500 }}>{name || 'Unassigned'}</span>
            </div>
          </div>
        </div>
        {deadlineDiff !== null && (
          <div className="text-right">
            <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em' }}>DEADLINE</p>
            <p style={{ fontSize: T.font.base, marginTop: 2, fontWeight: 700,
              color: deadlineDiff < 0 ? T.color.danger : T.color.text }}>
              {deadlineDiff < 0 ? `${Math.abs(deadlineDiff)} days overdue` : `${deadlineDiff} days left`}
            </p>
          </div>
        )}
      </header>

      {history?.waitingReason && history.waitingReason !== 'None' && (
        <div className="flex items-center" role="alert"
          style={{ gap: T.space.sm, padding: `${T.space.md}px ${T.space.xl}px`,
            background: '#fef3c7', color: '#92400e', fontSize: T.font.sm, fontWeight: 500 }}>
          <span className="icon" style={{ fontSize: 15 }}>warning</span>
          Waiting Reason: {history.waitingReason}
        </div>
      )}

      <div style={{ padding: T.space.xl, display: 'flex', flexDirection: 'column', gap: T.space.xl }}>
        <dl className="mdp-active-meta">
          {[
{ label: 'ESTIMATED END', value: fmtDate(history?.estimatedEndDate) },
    { label: 'ESTIMATED DURATION', value: stageObj?.estimatedDurationHours ? `${stageObj.estimatedDurationHours} hours` : '—' },
    { label: 'STATUS', value: model.status === 'COMPLETED' ? 'Completed' : 'In Progress' },
          ].map(({ label: l, value }) => (
            <div key={l}>
              <dt style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 4 }}>{l}</dt>
              <dd style={{ fontSize: T.font.base, color: T.color.text, fontWeight: 600 }}>{value}</dd>
            </div>
          ))}
        </dl>

        {prevNote && (
          <div style={{ borderTop: `1px solid ${T.color.borderSoft}`, paddingTop: T.space.lg }}>
            <div className="flex items-center" style={{ gap: T.space.sm, marginBottom: T.space.sm }}>
              <span className="icon" style={{ fontSize: 15, color: T.color.warning }}>drive_file_rename_outline</span>
              <span style={{ fontSize: T.font.xs, color: T.color.warning, fontWeight: 700, letterSpacing: '0.05em' }}>
                {prevStageLabel ? `${prevStageLabel.toUpperCase()} NOTE` : 'PREVIOUS STAGE NOTE'}
              </span>
            </div>
            <div style={{ padding: `${T.space.md}px ${T.space.lg}px`, borderRadius: T.radius.md,
              background: T.color.warningSoft, border: `1px solid #fde68a` }}>
              <p style={{ fontSize: T.font.sm, color: '#92400e', lineHeight: 1.7, margin: 0 }}>{prevNote}</p>
            </div>
          </div>
        )}

        <div style={{ borderTop: `1px solid ${T.color.borderSoft}`, paddingTop: T.space.lg }}>
          <div className="flex items-center justify-between" style={{ marginBottom: T.space.sm }}>
            <span style={{ fontSize: T.font.xs, color: T.color.textMuted, fontWeight: 600, letterSpacing: '0.05em' }}>
              Stage Note
            </span>
            <span style={{ fontSize: T.font.xs, color: T.color.textSubtle }}>{noteValue.length} / 1000</span>
          </div>

          <>
              <textarea
                rows={3}
                placeholder="Leave a note for this stage… (will be forwarded to the next stage)"
                value={noteValue}
                onChange={e => onNoteChange(e.target.value)}
                maxLength={1000}
                className="w-full resize-none"
                style={{ fontSize: T.font.sm, padding: '10px 12px', borderRadius: T.radius.md,
                  background: T.color.surfaceAlt, border: `1px solid ${T.color.border}`,
                  color: T.color.text, outline: 'none', lineHeight: 1.6, display: 'block', width: '100%' }}
                onFocus={e => (e.currentTarget.style.borderColor = T.color.accent)}
                onBlur={e => (e.currentTarget.style.borderColor = T.color.border)}
              />
              <div className="flex items-center justify-between" style={{ marginTop: T.space.sm }}>
                <div style={{ fontSize: T.font.xs }}>
                  {noteSaveError && (
                    <span className="flex items-center" style={{ gap: 4, color: T.color.danger }}>
                      <span className="icon" style={{ fontSize: 13 }}>error_outline</span>
                      {noteSaveError}
                    </span>
                  )}
                  {noteSaved && (
                    <span className="flex items-center" style={{ gap: 4, color: T.color.success }}>
                      <span className="icon" style={{ fontSize: 13, fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                      Note saved
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onSaveNote}
                  disabled={savingNote}
                  className="flex items-center font-semibold disabled:opacity-60"
                  style={{ gap: 6, padding: '6px 14px', borderRadius: T.radius.md, fontSize: T.font.xs,
                    color: '#fff', background: T.color.accent, border: 'none', cursor: 'pointer' }}>
                  {savingNote
                    ? <span className="icon animate-spin" style={{ fontSize: 14 }}>progress_activity</span>
                    : <><span className="icon" style={{ fontSize: 14 }}>save</span>Save Note</>}
                </button>
              </div>
            </>
        </div>
      </div>
    </article>
  );
}

interface PendingCardProps { stage: ModelStatus; stageObj: StageResponseDTO | undefined }
function PendingCard({ stage, stageObj }: PendingCardProps) {
  const label = stageObj?.displayName || STATUS_LABELS[stage];
  return (
    <article className="flex items-center justify-between"
      style={{ padding: `${T.space.md}px ${T.space.lg}px`, borderRadius: T.radius.md,
        background: T.color.surface, border: `1px dashed ${T.color.border}` }}>
      <div className="flex items-center" style={{ gap: T.space.md }}>
        <span className="icon" style={{ fontSize: 18, color: T.color.textSubtle }}>{STATUS_ICONS[stage]}</span>
        <span className="font-manrope font-medium" style={{ fontSize: T.font.base, color: T.color.textMuted, letterSpacing: '-0.01em' }}>{label}</span>
      </div>
      {stageObj?.estimatedDurationHours && (
        <span className="flex items-center" style={{ gap: 4, fontSize: T.font.xs, color: T.color.textSubtle }}>
          <span className="icon" style={{ fontSize: 13 }}>schedule</span>
          ~{stageObj.estimatedDurationHours}s
        </span>
      )}
    </article>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════════════ */

export default function ModelDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();

  useResponsiveStyles();

  const [model, setModel] = useState<ModelResponseDTO | null>(null);
  const [stages, setStages] = useState<StageResponseDTO[]>([]);
  const [histories, setHistories] = useState<StageHistoryResponseDTO[]>([]);
  const [users, setUsers] = useState<UserResponseDTO[]>([]);
  const currentUserId = users.find(u => u.email === authUser?.email)?.id ?? null;
  const [images, setImages] = useState<ImageDTO[]>([]);
  const [brokenImageIds, setBrokenImageIds] = useState<Set<number>>(new Set());
  const [refreshingImages, setRefreshingImages] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [deletingImgId, setDeletingImgId] = useState<number | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [error, setError] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editForm, setEditForm] = useState<Partial<ModelRequestDTO>>({});
  const [showAdvanceNote, setShowAdvanceNote] = useState(false);
  const [advanceNote, setAdvanceNote] = useState('');
  const [activeNote, setActiveNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaveError, setNoteSaveError] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [heroBase64, setHeroBase64] = useState<string | null>(null);
  interface TableData {
    id: string;
    title: string;
    rows: string[];
    cols: string[];
    cells: Record<string, string>;
  }
  const [tables, setTables] = useState<TableData[]>([]);
  const [savingTableId, setSavingTableId] = useState<string | null>(null);
  const [measRefreshing, setMeasRefreshing] = useState(false);
  const modelIdRef = useRef<number | null>(null);

  // SCROLL DETECTION STATE & LOGIC
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
  const lastScrollY = useRef(0);

  const handleMainScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;

    if (currentScrollY === 0) {
      setIsHeaderCollapsed(false);
    }
    else if (currentScrollY > lastScrollY.current && currentScrollY > 60) {
      setIsHeaderCollapsed(true);
    }
    else if (currentScrollY < lastScrollY.current - 10) {
      setIsHeaderCollapsed(false);
    }

    lastScrollY.current = currentScrollY;
  }, []);

  // Pre-convert hero image to base64 as soon as images load so PDF is always ready
  useEffect(() => {
    const heroImg = images.find(i => i.isPrimary) ?? images[0];
    if (!heroImg) { setHeroBase64(null); return; }
    let cancelled = false;
    (async () => {
      // Add a unique param to force a fresh CORS-aware response (bypasses tainted cache)
const url = heroImg.imageUrl;
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error('fetch failed');
        const blob = await res.blob();
        const b64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (!cancelled) setHeroBase64(b64);
      } catch {
        try {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = reject;
            img.src = url;
          });
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.getContext('2d')!.drawImage(img, 0, 0);
          if (!cancelled) setHeroBase64(canvas.toDataURL('image/jpeg', 0.95));
        } catch {
          if (!cancelled) setHeroBase64(null);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [images]);

  useEffect(() => {
    if (!id) return;
    const numId = parseInt(id);
    Promise.all([
      getModelById(numId),
      getActiveStages(),
      getStageHistoriesByModel(numId).catch(() => [] as StageHistoryResponseDTO[]),
      getAllUsers().catch(() => [] as UserResponseDTO[]),
      getModelImages(numId).catch(() => [] as ImageDTO[]),
      getMeasurements(numId).catch(() => [] as MeasurementDTO[]),
    ])
      .then(([m, s, h, u, imgs, measurements]) => {
        setModel(m); setStages(s);
        const hs = Array.isArray(h) ? h : [];
        setHistories(hs);
        setUsers(Array.isArray(u) ? u : []);
        setImages(Array.isArray(imgs) ? imgs : []);
        const activeStageObj = s.find(st => st.name === m.status);
        const activeHistory = activeStageObj ? hs.find(hh => hh.stageId === activeStageObj.id) : undefined;
        setActiveNote(activeHistory?.notes || '');
        // Ölçü tablolarını yükle
        if (Array.isArray(measurements) && measurements.length > 0) {
          const tableMap: Record<string, TableData> = {};
          measurements.forEach(m => {
            const key = m.tableLabel ?? 'General';
            if (!tableMap[key]) {
              tableMap[key] = { id: key, title: key, rows: [], cols: [], cells: {} };
            }
            const t = tableMap[key];
            if (!t.rows.includes(m.rowLabel)) t.rows.push(m.rowLabel);
            if (!t.cols.includes(m.colLabel)) t.cols.push(m.colLabel);
            t.cells[`${m.rowLabel}__${m.colLabel}`] = m.value;
          });
          setTables(Object.values(tableMap));
        }
      })
      .catch(() => setError('An error occurred while loading the model.'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (model) modelIdRef.current = model.id;
  }, [model]);

  const loadMeasurements = useCallback(async (showSpinner = false) => {
    const mid = modelIdRef.current;
    if (!mid) return;
    if (showSpinner) setMeasRefreshing(true);
    try {
      const measurements = await getMeasurements(mid).catch(() => [] as MeasurementDTO[]);
      const tableMap: Record<string, TableData> = {};
      if (Array.isArray(measurements)) {
        measurements.forEach(m => {
          const key = m.tableLabel ?? 'General';
          if (!tableMap[key]) tableMap[key] = { id: key, title: key, rows: [], cols: [], cells: {} };
          const t = tableMap[key];
          if (!t.rows.includes(m.rowLabel)) t.rows.push(m.rowLabel);
          if (!t.cols.includes(m.colLabel)) t.cols.push(m.colLabel);
          t.cells[`${m.rowLabel}__${m.colLabel}`] = m.value;
        });
      }
      setTables(Object.values(tableMap));
    } catch { /* silently ignore error */ }
    finally { if (showSpinner) setMeasRefreshing(false); }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!savingTableId) loadMeasurements();
    }, 30_000);
    return () => clearInterval(timer);
  }, [savingTableId, loadMeasurements]);

  const handleRefreshImages = useCallback(async () => {
    if (!model) return;
    setRefreshingImages(true);
    try {
      const fresh = await getModelImages(model.id);
      setImages(Array.isArray(fresh) ? fresh : []);
      setBrokenImageIds(new Set());
    } finally { setRefreshingImages(false); }
  }, [model]);

  const handleImageError = useCallback((imgId: number) => {
    setBrokenImageIds(prev => new Set([...prev, imgId]));
  }, []);

  const handleAddTable = useCallback(() => {
    const title = window.prompt('Table Name :');
    if (!title?.trim()) return;
    setTables(prev => [...prev, { id: Date.now().toString(), title: title.trim(), rows: [], cols: [], cells: {} }]);
  }, []);

  const handleDeleteTable = useCallback((tableId: string) => {
    setTables(prev => prev.filter(t => t.id !== tableId));
  }, []);

  const handleSaveTable = useCallback(async (table: TableData) => {
    if (!model) return;
    setSavingTableId(table.id);
    try {
      const existing = await getMeasurements(model.id).catch(() => []);
      const otherDtos = existing.filter(m => (m.tableLabel ?? 'General') !== table.title);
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
  }, [model]);

  const generatePDF = useCallback(async () => {
  if (!model) return;
  setPdfGenerating(true);
  try {
    // @ts-ignore
    const html2pdf = (await import('html2pdf.js')).default;
    const source = document.getElementById('foy-content');
    if (!source) return;

    const clone = source.cloneNode(true) as HTMLElement;
    clone.style.position = 'static';
    clone.style.left = '0';
    clone.style.top = '0';
    clone.style.zIndex = '1';
    clone.style.pointerEvents = 'none';
    clone.style.visibility = 'visible';
    clone.style.width = '794px';

    // Görseli base64 olarak yerleştir — sayfa açılışında önceden dönüştürüldü
    const imgEl = clone.querySelector('#foy-hero-image') as HTMLImageElement;
    if (imgEl) {
      if (heroBase64) {
        imgEl.src = heroBase64;
        imgEl.removeAttribute('crossOrigin');
      } else {
        const heroImg = images.find(i => i.isPrimary) ?? images[0];
        if (heroImg) {
          try {
const url = heroImg.imageUrl;
            const res = await fetch(url, { mode: 'cors' });
            if (!res.ok) throw new Error('fetch failed');
            const blob = await res.blob();
            const b64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            imgEl.src = b64;
            imgEl.removeAttribute('crossOrigin');
          } catch {
            imgEl.style.display = 'none';
          }
        } else {
          imgEl.style.display = 'none';
        }
      }
    }

    document.body.appendChild(clone);

    const opt = {
      margin: [0.5, 0.5, 0.5, 0.5] as [number, number, number, number],
      filename: `${model.modelName}-foy.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: false, allowTaint: false, logging: false },
      jsPDF: { unit: 'cm' as const, format: 'a4', orientation: 'portrait' as const },
    };

    await html2pdf().set(opt).from(clone).save();
    document.body.removeChild(clone);
  } finally {
    setPdfGenerating(false);
  }
}, [model, images]);

  const handleAdvance = useCallback(() => {
    if (!model) return;
    if (!NEXT_STATUS[model.status]) return;
    const currentStageObj = stages.find(s => s.name === model.status);
    const currentHistory = currentStageObj ? histories.find(h => h.stageId === currentStageObj.id) : undefined;
    setAdvanceNote(currentHistory?.notes || '');
    setShowAdvanceNote(true);
  }, [model, stages, histories]);

  const handleSaveNote = useCallback(async () => {
    if (!model) return;
    if (!activeNote.trim()) return;
    const currentStageObj = stages.find(s => s.name === model.status);
    if (!currentStageObj) return;
    const currentHistory = histories.find(h => h.stageId === currentStageObj.id);
    const assignedUserId = currentHistory?.assignedUserId ?? model.assignedToUserId ?? currentUserId;
    if (!assignedUserId) return;
    setSavingNote(true);
    setNoteSaveError('');
    setNoteSaved(false);
    try {
      if (currentHistory) {
        await updateStageHistory(currentHistory.id, {
          modelId: currentHistory.modelId,
          stageId: currentHistory.stageId,
          assignedUserId: currentHistory.assignedUserId,
          status: currentHistory.status,
          notes: activeNote.trim(),
        });
      } else {
        await createStageHistory({
          modelId: model.id,
          stageId: currentStageObj.id,
          assignedUserId: assignedUserId,
          status: 'IN_PROGRESS',
          notes: activeNote.trim(),
        });
        const updated = await getStageHistoriesByModel(model.id).catch(() => histories);
        setHistories(Array.isArray(updated) ? updated : histories);
      }
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 3000);
    } catch {
      setNoteSaveError('Note could not save. Please try again');
    } finally {
      setSavingNote(false);
    }
  }, [model, stages, histories, activeNote, currentUserId]);

  const handleConfirmAdvance = useCallback(async () => {
    if (!model) return;
    const next = NEXT_STATUS[model.status];
    if (!next) return;
    setAdvancing(true);
    try {
      const currentStageObj = stages.find(s => s.name === model.status);
      const currentHistory = currentStageObj ? histories.find(h => h.stageId === currentStageObj.id) : undefined;
      if (currentHistory && advanceNote.trim()) {
        await updateStageHistory(currentHistory.id, {
          modelId: currentHistory.modelId,
          stageId: currentHistory.stageId,
          assignedUserId: currentHistory.assignedUserId || null,
          status: currentHistory.status,
          notes: advanceNote.trim(),
        });
      }
      const updated = await advanceModelStatus(model.id, next);
      setModel(updated);
      const nextStageObj = stages.find(s => s.name === next);
      if (nextStageObj) {
        await createStageHistory({
          modelId: model.id,
          stageId: nextStageObj.id,
          assignedUserId: updated.assignedToUserId ?? null,
          status: 'IN_PROGRESS',
          notes: null,
        }).catch(() => {});
      }
      const h = await getStageHistoriesByModel(model.id).catch(() => [] as StageHistoryResponseDTO[]);
      const hs = Array.isArray(h) ? h : [];
      setHistories(hs);
      const newStageObj = stages.find(s => s.name === next);
      const newHistory = newStageObj ? hs.find(hh => hh.stageId === newStageObj.id) : undefined;
      setActiveNote(newHistory?.notes || '');
      setShowAdvanceNote(false);
    } finally { setAdvancing(false); }
  }, [model, stages, histories, advanceNote]);

  const openEdit = useCallback(() => {
    if (!model) return;
    setEditForm({
      modelName: model.modelName, brand: model.brand, season: model.season,
      category: model.category, description: model.description, priority: model.priority,
      sizeRange: model.sizeRange,
      deadline: model.deadline ? model.deadline.slice(0, 16) : '',
      notes: model.notes, status: model.status,
      assignedToUserId: model.assignedToUserId ?? null,
    });
    setShowEdit(true);
  }, [model]);

  const handleSave = useCallback(async () => {
    if (!model) return;
    setSaving(true);
    try {
      const payload: Partial<ModelRequestDTO> = {
        modelName: editForm.modelName, brand: editForm.brand, season: editForm.season,
        category: editForm.category, priority: editForm.priority, sizeRange: editForm.sizeRange,
        status: editForm.status,
        ...(editForm.description && { description: editForm.description }),
        ...(editForm.notes       && { notes: editForm.notes }),
        ...(editForm.deadline    && { deadline: editForm.deadline.length === 10 ? `${editForm.deadline}T00:00:00` : editForm.deadline }),
        assignedToUserId: editForm.assignedToUserId ?? null,
      };
      const updated = await updateModel(model.id, payload as ModelRequestDTO);
      setModel(updated); setShowEdit(false);
    } finally { setSaving(false); }
  }, [model, editForm]);

  const handleDelete = useCallback(async () => {
    if (!model) return;
    setDeleting(true);
    try { await deleteModel(model.id); navigate('/models'); }
    catch { setDeleting(false); }
  }, [model, navigate]);

  const handleImageUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!model || !e.target.files?.length) return;
    const raw = e.target.files[0];
    e.target.value = '';
    setUploading(true);
    setUploadError('');
    try {
      const isHeic = raw.type === 'image/heic' || raw.type === 'image/heif'
        || /\.(heic|heif)$/i.test(raw.name);
      let input = raw;
      if (isHeic) {
        const jpegName = raw.name.replace(/\.(heic|heif)$/i, '.jpg');
        let converted: File | null = null;

        // 1. Tarayıcı native desteği (Safari, macOS Chrome)
        try {
          const bitmap = await createImageBitmap(raw);
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
          bitmap.close();
          const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.9));
          if (blob) converted = new File([blob], jpegName, { type: 'image/jpeg' });
        } catch { /* native desteklenmiyor, heic2any'e düş */ }

        // 2. heic2any fallback
        if (!converted) {
          try {
            const result = await heic2any({ blob: raw, toType: 'image/jpeg', quality: 0.9 });
            const blob = Array.isArray(result) ? result[0] : result;
            converted = new File([blob], jpegName, { type: 'image/jpeg' });
          } catch (heicErr) {
            console.error('[HEIC conversion error]', heicErr);
            setUploadError('This HEIC file could not be converted. Try saving the photo as a JPEG.');
            setUploading(false);
            return;
          }
        }

        input = converted;
      }
      const file = await compressImage(input);
      const isPrimary = images.length === 0;
      const img = await uploadModelImage(model.id, file, isPrimary);
      setImages(prev => [...prev, img]);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) setUploadError('Session expired. Please log in again.');
      else if (status === 403) setUploadError('You do not have permission for this action.');
      else if (status === 413) setUploadError('File size is too large. (413)');
      else setUploadError(`Image upload failed (${status ?? 'connection error'})`);
    } finally {
      setUploading(false);
    }
  }, [model, images.length]);

  const handleImageDelete = useCallback(async (imgId: number) => {
    if (!model) return;
    setDeletingImgId(imgId);
    try {
      await deleteModelImage(model.id, imgId);
      setImages(prev => {
        const newImages = prev.filter(i => i.id !== imgId);
        setLightboxIdx(currentIdx => {
          if (currentIdx === null) return null;
          if (newImages.length === 0) return null;
          return Math.min(currentIdx, newImages.length - 1);
        });
        return newImages;
      });
    } catch { /* silent */ }
    finally { setDeletingImgId(null); }
  }, [model]);

  const derived = useMemo(() => {
    if (!model) return null;
    const currentIdx = STATUS_ORDER.indexOf(model.status);
    return {
      currentIdx,
      nextStatus: NEXT_STATUS[model.status],
      deadlineDiff: model.deadline ? Math.ceil((new Date(model.deadline).getTime() - Date.now()) / 86400000) : null,
      progress: STATUS_PROGRESS[model.status] ?? 0,
      code: `MDL-${new Date().getFullYear()}-${String(model.id).padStart(3, '0')}`,
      completedCount: histories.filter(h => h.status === 'COMPLETED').length,
    };
  }, [model, histories]);

  if (loading) return (
    <div className="flex items-center justify-center" style={{ height: 256, gap: T.space.md, color: T.color.textMuted }}>
      <span className="icon animate-spin" style={{ fontSize: 24, color: T.color.accent }}>progress_activity</span>
      <span style={{ fontSize: T.font.sm, fontWeight: 500 }}>Loading...</span>
    </div>
  );
  if (error || !model || !derived) return (
    <div className="flex flex-col items-center justify-center" style={{ height: 256, gap: T.space.md, color: T.color.textMuted }}>
      <span className="icon" style={{ fontSize: 40, color: T.color.danger }}>error_outline</span>
      <p style={{ fontSize: T.font.sm, fontWeight: 600 }}>{error || 'Model not found.'}</p>
      <button type="button" onClick={() => navigate('/models')}
        style={{ fontSize: T.font.sm, color: T.color.accent, textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}>
        Back to models list
      </button>
    </div>
  );

  const priority = (model.priority as PriorityKey) ?? 'NORMAL';
  const priorityStyle = PRIORITY_STYLE[priority] ?? PRIORITY_STYLE.NORMAL;

  return (
    <div className="flex flex-col flex-1" style={{ minHeight: 0, background: T.color.bg }}>

      {/* ══ HEADER ══ */}
      <header className="flex-shrink-0"
        style={{ padding: `${T.space.md}px ${T.space['2xl']}px`,
          background: T.color.surface, borderBottom: `1px solid ${T.color.borderSoft}` }}>
        
        {/* Geri butonu ve Rozetler aynı satıra alındı */}
        <div className="flex items-center flex-wrap" style={{ gap: T.space.md, marginBottom: T.space.xs }}>
          <button type="button" onClick={() => navigate('/models')}
            className="flex items-center font-medium transition-colors"
            style={{ gap: 4, fontSize: T.font.xs, color: T.color.textMuted,
              background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}>
            <span className="icon" style={{ fontSize: 16 }}>arrow_back</span>
            Models
          </button>
          
          <div style={{ width: 1, height: 16, background: T.color.borderSoft }} /> {/* Ayırıcı Dikey Çizgi */}
          
          <div className="flex items-center" style={{ gap: T.space.sm }}>
            <Badge bg={T.color.surfaceAlt} color={T.color.textMuted}>{derived.code}</Badge>
            <Badge bg={priorityStyle.bg} color={priorityStyle.text} dot={priorityStyle.dot}>{PRIORITY_LABELS[priority]}</Badge>
            {model.status !== 'COMPLETED' && model.status !== 'CANCELLED' && (
              <Badge bg={T.color.successSoft} color={T.color.success}>Active</Badge>
            )}
          </div>
        </div>

        {/* Responsive header row - Align items center ve Gap kontrolü eklendi */}
        <div className="mdp-header-row transition-all duration-300 ease-in-out" style={{ alignItems: 'center', gap: isHeaderCollapsed ? 0 : undefined }}>
          <div className="min-w-0 transition-all duration-300" style={{ flex: 1, marginBottom: isHeaderCollapsed ? 0 : undefined }}>
            <h1 className="font-manrope font-bold"
              style={{ fontSize: 'clamp(18px, 3vw, 24px)', color: T.color.text,
                letterSpacing: '-0.02em', lineHeight: 1.1, wordBreak: 'break-word' }}>
              {model.modelName}
            </h1>
            <p style={{ fontSize: T.font.xs, color: T.color.textMuted, marginTop: 4 }}>
              Currently <span style={{ color: T.color.text, fontWeight: 600 }}>{STATUS_LABELS[model.status]}</span> on stage
            </p>
          </div>

          {/* Header actions */}
          <div
            className="transition-all duration-300 ease-in-out overflow-hidden flex items-center"
            style={{
              maxHeight: isHeaderCollapsed ? 0 : 300,
              opacity: isHeaderCollapsed ? 0 : 1,
              transform: isHeaderCollapsed ? 'translateY(-10px)' : 'translateY(0)'
            }}
          >
            <div className="mdp-header-actions" style={{ gap: T.space.md }}>
              <div className="mdp-header-meta" style={{ display: 'flex', alignItems: 'center', gap: T.space.md, flexWrap: 'wrap' }}>
                <div>
                  <p style={{ fontSize: 9, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 2 }}>PROGRESS</p>
                  <div className="font-manrope font-bold" style={{ fontSize: T.font.lg, color: T.color.text, letterSpacing: '-0.02em' }}>{derived.progress}%</div>
                </div>
                {model.deadline && (
                  <div style={{ borderLeft: `1px solid ${T.color.border}`, paddingLeft: T.space.md }}>
                    <p style={{ fontSize: 9, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 2 }}>DEADLINE</p>
                    <div className="font-manrope font-bold" style={{ fontSize: T.font.lg, color: T.color.text, letterSpacing: '-0.02em' }}>
                      {new Date(model.deadline).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                    </div>
                  </div>
                )}
              </div>
              
              <div className="flex items-center" style={{ gap: T.space.sm, borderLeft: `1px solid ${T.color.border}`, paddingLeft: T.space.md }}>
                <button type="button" onClick={generatePDF} disabled={pdfGenerating}
                  className="flex items-center font-semibold transition-colors disabled:opacity-60"
                  style={{ gap: 4, padding: '6px 12px', borderRadius: T.radius.md, fontSize: T.font.sm,
                    color: '#fff', background: '#0f172a', border: 'none', cursor: 'pointer',
                    whiteSpace: 'nowrap' }}>
                  {pdfGenerating
                    ? <span className="icon animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                    : <span className="icon" style={{ fontSize: 16 }}>download</span>}
                  Download Pdf
                </button>
                <button type="button" onClick={openEdit} className="flex items-center font-semibold transition-colors"
                  style={{ gap: 4, padding: '6px 12px', borderRadius: T.radius.md, fontSize: T.font.sm,
                    color: T.color.text, background: T.color.surface, border: `1px solid ${T.color.border}`, cursor: 'pointer',
                    whiteSpace: 'nowrap' }}>
                  <span className="icon" style={{ fontSize: 16 }}>edit</span>
                  Edit
                </button>
                <button type="button" onClick={() => setShowDelete(true)} aria-label="Delete"
                  style={{ padding: '6px', borderRadius: T.radius.md, color: T.color.textMuted,
                    border: `1px solid ${T.color.border}`, background: 'transparent', cursor: 'pointer' }}>
                  <span className="icon" style={{ fontSize: 18 }}>delete_outline</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar inceltildi */}
        <div role="progressbar" aria-valuenow={derived.progress} aria-valuemin={0} aria-valuemax={100}
          className="transition-all duration-300 ease-in-out"
          style={{ width: '100%', height: 3, borderRadius: T.radius.full, background: T.color.borderSoft,
            overflow: 'hidden', marginTop: isHeaderCollapsed ? 0 : T.space.sm }}>
          <div style={{ height: '100%', width: `${derived.progress}%`, background: T.color.accent, transition: 'width .3s' }} />
        </div>
      </header>

      {/* ══ CONTENT ══ (onScroll dinleyicisi eklendi) */}
      <main className="flex-1 overflow-y-auto" onScroll={handleMainScroll}>
        <div className="mx-auto"
          style={{ display: 'flex', flexDirection: 'column', gap: T.space.xl,
            padding: `${T.space['2xl']}px clamp(12px, 3vw, 32px)`, maxWidth: 1400 }}>

          {/* Top Row: responsive — side-by-side on desktop, stacked on mobile/tablet */}
          <div className="mdp-layout">

            {/* Image column */}
            <section className="mdp-image-col">
              <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                borderRadius: T.radius.lg, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {/* Hero image */}
                <div className="relative" style={{ aspectRatio: '4 / 5', background: T.color.surfaceAlt,
                  borderBottom: `1px solid ${T.color.borderSoft}` }}>
                  {images.length > 0 ? (() => {
                    const heroImg = images.find(i => i.isPrimary) ?? images[0];
                    const isBroken = brokenImageIds.has(heroImg.id);
                    return (
                      <>
                        {isBroken ? (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2"
                            style={{ color: T.color.textSubtle }}>
                            <span className="icon" style={{ fontSize: 40 }}>broken_image</span>
                            <span style={{ fontSize: T.font.sm, fontWeight: 500 }}>Image could not be loaded</span>
                            <button
                              onClick={handleRefreshImages}
                              disabled={refreshingImages}
                              style={{ marginTop: 4, padding: '6px 14px', borderRadius: T.radius.md,
                                border: `1px solid ${T.color.border}`, background: T.color.surface,
                                color: T.color.accent, fontSize: T.font.sm, fontWeight: 600, cursor: 'pointer' }}>
                              {refreshingImages ? 'Refreshing..' : '↻ Refresh'}
                            </button>
                          </div>
                        ) : (
                          <img
                            src={heroImg.imageUrl}
                            alt={heroImg.originalName || model.modelName}
                            loading="lazy"
                            onError={() => handleImageError(heroImg.id)}
                            onClick={() => setLightboxIdx(images.indexOf(heroImg))}
                            className="w-full h-full object-cover cursor-zoom-in" />
                        )}
                        <div className="absolute flex items-center"
                          style={{ top: T.space.md, right: T.space.md, gap: T.space.xs,
                            padding: '6px 10px', borderRadius: T.radius.full,
                            background: 'rgba(15,23,42,0.75)', color: '#fff',
                            fontSize: T.font.xs, fontWeight: 600, backdropFilter: 'blur(6px)' }}>
                          <span className="icon" style={{ fontSize: 14 }}>photo_library</span>
                          {images.length}
                        </div>
                      </>
                    );
                  })() : (
                    <label className="absolute inset-0 flex flex-col items-center justify-center cursor-pointer"
                      style={{ gap: T.space.sm, color: T.color.textSubtle }}>
                      <span className="icon" style={{ fontSize: 48 }}>add_photo_alternate</span>
                      <span style={{ fontSize: T.font.sm, fontWeight: 600 }}>Upload main image</span>
                      <input type="file" accept="image/*,.heic,.heif" className="hidden" disabled={uploading} onChange={handleImageUpload} />
                    </label>
                  )}
                </div>

                {/* Thumbnail strip */}
                {images.length > 0 && (
                  <div style={{ padding: T.space.md, display: 'flex', gap: T.space.sm, overflowX: 'auto' }}>
                    {images.map(img => (
                      <button key={img.id} type="button" onClick={() => setLightboxIdx(images.indexOf(img))}
                        className="relative flex-shrink-0 overflow-hidden cursor-pointer"
                        style={{ width: 64, height: 64, borderRadius: T.radius.md,
                          background: T.color.surfaceAlt, border: `1px solid ${T.color.borderSoft}` }}>
                        {brokenImageIds.has(img.id) ? (
                          <div className="w-full h-full flex items-center justify-center"
                            style={{ color: T.color.textSubtle }}>
                            <span className="icon" style={{ fontSize: 20 }}>broken_image</span>
                          </div>
                        ) : (
                          <img src={img.imageUrl} alt={img.originalName} loading="lazy"
                            onError={() => handleImageError(img.id)}
                            className="w-full h-full object-cover" />
                        )}
                        {img.isPrimary && (
                          <span className="absolute flex items-center justify-center"
                            style={{ top: 3, left: 3, width: 14, height: 14, borderRadius: T.radius.full,
                              background: 'rgba(15,23,42,0.85)', color: '#fff' }}>
                            <span className="icon" style={{ fontSize: 9, fontVariationSettings: "'FILL' 1" }}>star</span>
                          </span>
                        )}
                      </button>
                    ))}
                    <label className="flex-shrink-0 flex flex-col items-center justify-center cursor-pointer"
                      style={{ width: 64, height: 64, gap: 2, borderRadius: T.radius.md,
                        border: `1px dashed ${T.color.border}`, color: T.color.textSubtle, background: T.color.surfaceAlt }}>
                      {uploading
                        ? <span className="icon animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                        : <span className="icon" style={{ fontSize: 18 }}>add</span>}
                      <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: '0.1em' }}>Upload</span>
                      <input type="file" accept="image/*,.heic,.heif" className="hidden" disabled={uploading} onChange={handleImageUpload} />
                    </label>
                  </div>
                )}
                {uploadError && (
                  <div role="alert" className="flex items-center"
                    style={{ gap: T.space.sm, margin: `0 ${T.space.md}px ${T.space.md}px`,
                      padding: `${T.space.sm}px ${T.space.md}px`, borderRadius: T.radius.md,
                      fontSize: T.font.xs, fontWeight: 500,
                      background: T.color.dangerSoft, color: T.color.danger }}>
                    <span className="icon" style={{ fontSize: 14 }}>error_outline</span>
                    {uploadError}
                  </div>
                )}
              </div>
            </section>

            {/* Stages column */}
            <section className="mdp-stages-col">
              <div className="flex items-center justify-between" style={{ marginBottom: T.space.xs }}>
                <div>
                  <h2 className="font-manrope font-bold" style={{ fontSize: T.font.md, color: T.color.text, letterSpacing: '-0.01em' }}>
                    Stages
                  </h2>
                  <p style={{ fontSize: T.font.xs, color: T.color.textMuted, marginTop: 2 }}>
                    {derived.currentIdx + 1} / {DISPLAY_STAGES.length} Stage · {derived.completedCount} Completed
                  </p>
                </div>
              </div>
              {DISPLAY_STAGES.map((stage, displayIdx) => {
                const stageObj = stages.find(s => s.name === stage);
                const history = stageObj ? histories.find(h => h.stageId === stageObj.id) : undefined;
                const stageIdx = STATUS_ORDER.indexOf(stage);
                const isDone = stageIdx < derived.currentIdx;
                const isCurrent = stage === model.status;

                const prevDisplayStage = displayIdx > 0 ? DISPLAY_STAGES[displayIdx - 1] : null;
                const prevStageObj = prevDisplayStage ? stages.find(s => s.name === prevDisplayStage) : null;
                const prevHistory = prevStageObj ? histories.find(h => h.stageId === prevStageObj.id) : null;
                const prevNote = prevHistory?.notes || null;
                const prevStageLabel = prevStageObj?.displayName || (prevDisplayStage ? STATUS_LABELS[prevDisplayStage] : null);

                if (isDone)    return <DoneCard    key={stage} stage={stage} history={history} stageObj={stageObj} users={users} />;
                if (isCurrent) return <ActiveCard  key={stage} stage={stage} history={history} stageObj={stageObj} model={model} users={users} deadlineDiff={derived.deadlineDiff} noteValue={activeNote} onNoteChange={setActiveNote} onSaveNote={handleSaveNote} savingNote={savingNote} noteSaved={noteSaved} noteSaveError={noteSaveError} prevNote={prevNote} prevStageLabel={prevStageLabel} />;
                return             <PendingCard key={stage} stage={stage} stageObj={stageObj} />;
              })}
            </section>
          </div>

          {/* Bottom row — INFO CARDS */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: T.space.md }}>
            <h2 className="font-manrope font-bold" style={{ fontSize: T.font.md, color: T.color.text, letterSpacing: '-0.01em' }}>
              Model Bilgileri
            </h2>
            <div className="mdp-info-grid">
              <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                borderRadius: T.radius.md, padding: T.space.lg }}>
                <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6 }}>Brand</p>
                <p className="font-manrope font-bold truncate" style={{ fontSize: T.font.md, color: T.color.text, letterSpacing: '-0.01em' }}>
                  {model.brand || '—'}
                </p>
                <p style={{ fontSize: T.font.xs, color: T.color.textMuted, marginTop: 4 }}>{model.season || '—'}</p>
              </div>

              <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                borderRadius: T.radius.md, padding: T.space.lg }}>
                <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6 }}>CATEGORY</p>
                <p className="font-manrope font-bold truncate" style={{ fontSize: T.font.md, color: T.color.text, letterSpacing: '-0.01em' }}>
                  {model.category || '—'}
                </p>
                <p style={{ fontSize: T.font.xs, color: T.color.textMuted, marginTop: 4 }}>Size: {model.sizeRange || '—'}</p>
              </div>

              <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                borderRadius: T.radius.md, padding: T.space.lg }}>
                <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6 }}>DEADLINE</p>
                <p className="font-manrope font-bold" style={{ fontSize: T.font.md, color: T.color.text, letterSpacing: '-0.01em' }}>
                  {fmtDate(model.deadline)}
                </p>
                {derived.deadlineDiff !== null && (
                  <p style={{ fontSize: T.font.xs, marginTop: 4, fontWeight: 600,
                    color: derived.deadlineDiff < 0 ? T.color.danger
                         : derived.deadlineDiff <= 7 ? '#c2410c' : T.color.textMuted }}>
                    {derived.deadlineDiff < 0 ? `${Math.abs(derived.deadlineDiff)} days overdue` : `${derived.deadlineDiff} days remaining`}
                  </p>
                )}
              </div>

              <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                borderRadius: T.radius.md, padding: T.space.lg }}>
                <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6 }}>ASSIGNED TO</p>
                {model.assignedToFullName ? (
                  <div className="flex items-center" style={{ gap: T.space.sm }}>
                    <div className="flex items-center justify-center text-white font-bold flex-shrink-0"
                      style={{ width: 28, height: 28, borderRadius: T.radius.full, background: T.color.accent, fontSize: 11 }}>
                      {initials(model.assignedToFullName)}
                    </div>
                    <span className="font-manrope font-semibold truncate" style={{ fontSize: T.font.sm, color: T.color.text }}>
                      {model.assignedToFullName}
                    </span>
                  </div>
                ) : (
                  <p style={{ fontSize: T.font.sm, color: T.color.textMuted, fontWeight: 500 }}>Unassigned</p>
                )}
              </div>

              <div style={{ background: T.color.text, color: '#fff',
                borderRadius: T.radius.md, padding: T.space.lg }}>
                <p style={{ fontSize: T.font.xs, fontWeight: 600, letterSpacing: '0.05em', opacity: 0.6, marginBottom: 6 }}>PROGRESS</p>
                <div className="flex items-baseline" style={{ gap: 4 }}>
                  <span className="font-manrope font-bold" style={{ fontSize: T.font.xl, letterSpacing: '-0.02em' }}>{derived.progress}</span>
                  <span style={{ fontSize: T.font.sm, fontWeight: 600, opacity: 0.6 }}>%</span>
                </div>
                <div style={{ width: '100%', height: 3, borderRadius: T.radius.full, overflow: 'hidden',
                  background: 'rgba(255,255,255,0.15)', marginTop: 8 }}>
                  <div role="progressbar" aria-valuenow={derived.progress} aria-valuemin={0} aria-valuemax={100}
                    style={{ height: '100%', width: `${derived.progress}%`, background: '#fff', transition: 'width .3s' }} />
                </div>
              </div>
            </div>

            {(model.description || model.notes) && (
              <div className="mdp-notes-grid" style={{ marginTop: T.space.xs }}>
                {model.description && (
                  <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                    borderRadius: T.radius.md, padding: T.space.lg }}>
                    <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6 }}>DESCRIPTION</p>
                    <p style={{ fontSize: T.font.sm, color: T.color.text, lineHeight: 1.6 }}>{model.description}</p>
                  </div>
                )}
                {model.notes && (
                  <div style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                    borderRadius: T.radius.md, padding: T.space.lg }}>
                    <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, fontWeight: 600, letterSpacing: '0.05em', marginBottom: 6 }}>NOTES</p>
                    <p style={{ fontSize: T.font.sm, color: T.color.text, lineHeight: 1.6 }}>{model.notes}</p>
                  </div>
                )}
              </div>
            )}
          {/* ══ ÖLÇÜ TABLOLARI ══ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: T.space.md }}>
            {/* Üst başlık + Yeni Tablo Ekle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: T.space.sm }}>
                <span className="icon" style={{ fontSize: 18, color: T.color.accent }}>straighten</span>
                <span style={{ fontSize: T.font.sm, fontWeight: 700, color: T.color.text }}>Measurement Tables</span>
                {tables.length > 0 && (
                  <span style={{ fontSize: T.font.xs, color: T.color.textSubtle, background: T.color.surfaceAlt,
                    border: `1px solid ${T.color.borderSoft}`, borderRadius: T.radius.full,
                    padding: '1px 8px', fontWeight: 600 }}>
                    {tables.length}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: T.space.sm }}>
                <button
                  type="button"
                  onClick={() => loadMeasurements(true)}
                  disabled={measRefreshing}
                  title="Refresh the tables"
                  style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px',
                    borderRadius: T.radius.md, fontSize: T.font.xs, fontWeight: 600,
                    color: T.color.textMuted, background: 'transparent',
                    border: `1px solid ${T.color.borderSoft}`, cursor: 'pointer',
                    opacity: measRefreshing ? 0.5 : 1 }}
                >
                  <span className={`icon${measRefreshing ? ' animate-spin' : ''}`} style={{ fontSize: 15 }}>
                    refresh
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleAddTable}
                  style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px',
                    borderRadius: T.radius.md, fontSize: T.font.xs, fontWeight: 600,
                    color: T.color.accent, background: T.color.accentSoft,
                    border: `1px solid ${T.color.accent}`, cursor: 'pointer' }}
                >
                  <span className="icon" style={{ fontSize: 15 }}>add</span>
                  Create new table
                </button>
              </div>
            </div>

            {/* Boş durum */}
            {tables.length === 0 && (
              <div style={{ background: T.color.surface, border: `1px dashed ${T.color.border}`,
                borderRadius: T.radius.lg, padding: `${T.space['2xl']}px ${T.space.lg}px`,
                textAlign: 'center' }}>
                <span className="icon" style={{ fontSize: 32, color: T.color.textSubtle, display: 'block', marginBottom: T.space.sm }}>table_chart</span>
                <p style={{ fontSize: T.font.sm, color: T.color.textMuted, fontWeight: 500 }}>Measurement table hasnt created yet.</p>
                <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, marginTop: 4 }}>Use "create new table" as it shown above.</p>
              </div>
            )}

            {/* Her tablo */}
            {tables.map(table => (
              <div key={table.id} style={{ background: T.color.surface, border: `1px solid ${T.color.borderSoft}`,
                borderRadius: T.radius.lg, overflow: 'hidden' }}>

                {/* Tablo başlık satırı */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: `${T.space.md}px ${T.space.lg}px`,
                  borderBottom: `1px solid ${T.color.borderSoft}`, background: T.color.surfaceAlt }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: T.space.sm }}>
                    <span className="icon" style={{ fontSize: 16, color: T.color.accent }}>table_rows</span>
                    <span style={{ fontSize: T.font.sm, fontWeight: 700, color: T.color.text }}>{table.title}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: T.space.sm }}>
                    <button
                      type="button"
                      onClick={() => handleDeleteTable(table.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px',
                        borderRadius: T.radius.md, fontSize: T.font.xs, fontWeight: 600,
                        color: T.color.danger, background: 'transparent',
                        border: `1px solid ${T.color.danger}`, cursor: 'pointer', opacity: 0.8 }}
                      title="Delete table"
                    >
                      <span className="icon" style={{ fontSize: 14 }}>delete</span>
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveTable(table)}
                      disabled={savingTableId === table.id}
                      style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 12px',
                        borderRadius: T.radius.md, fontSize: T.font.xs, fontWeight: 600,
                        color: '#fff', background: T.color.accent,
                        border: 'none', cursor: 'pointer',
                        opacity: savingTableId === table.id ? 0.6 : 1 }}
                    >
                      {savingTableId === table.id
                        ? <span className="icon animate-spin" style={{ fontSize: 14 }}>progress_activity</span>
                        : <span className="icon" style={{ fontSize: 14 }}>save</span>}
                      Save
                    </button>
                  </div>
                </div>

                {/* Tablo içeriği */}
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 320 }}>
                    <thead>
                      <tr style={{ background: T.color.surfaceAlt }}>
                        <th style={{ padding: `${T.space.sm}px ${T.space.md}px`, fontSize: T.font.xs,
                          fontWeight: 700, color: T.color.textSubtle, textAlign: 'left',
                          borderBottom: `1px solid ${T.color.border}`, whiteSpace: 'nowrap', minWidth: 140 }}>
                          MEASUREMENT / SIZE
                        </th>
                        {table.cols.map(col => (
                          <th key={col} style={{ padding: `${T.space.sm}px ${T.space.md}px`, fontSize: T.font.xs,
                            fontWeight: 700, color: T.color.textMuted, textAlign: 'center',
                            borderBottom: `1px solid ${T.color.border}`,
                            borderLeft: `1px solid ${T.color.borderSoft}`, minWidth: 72 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                              {col}
                              <button
                                type="button"
                                title="Delete column"
                                onClick={() => setTables(prev => prev.map(t => {
                                  if (t.id !== table.id) return t;
                                  const cells = { ...t.cells };
                                  t.rows.forEach(row => delete cells[`${row}__${col}`]);
                                  return { ...t, cols: t.cols.filter(c => c !== col), cells };
                                }))}
                                style={{ display: 'flex', alignItems: 'center', background: 'none',
                                  border: 'none', cursor: 'pointer', color: T.color.textSubtle, padding: 0, lineHeight: 1 }}
                              >
                                <span className="icon" style={{ fontSize: 11 }}>close</span>
                              </button>
                            </div>
                          </th>
                        ))}
                        <th style={{ padding: `${T.space.sm}px ${T.space.md}px`,
                          borderBottom: `1px solid ${T.color.border}`,
                          borderLeft: `1px solid ${T.color.borderSoft}` }}>
                          <button
                            type="button"
                            onClick={() => {
                              const val = window.prompt('New column name:');
                              if (!val?.trim() || table.cols.includes(val.trim())) return;
                              setTables(prev => prev.map(t =>
                                t.id === table.id ? { ...t, cols: [...t.cols, val.trim()] } : t
                              ));
                            }}
                            style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '2px 6px',
                              borderRadius: T.radius.sm, fontSize: T.font.xs, fontWeight: 600,
                              color: T.color.accent, background: T.color.accentSoft,
                              border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            <span className="icon" style={{ fontSize: 14 }}>add</span>
                            Column
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, rowIdx) => (
                        <tr key={row} style={{ background: rowIdx % 2 === 0 ? T.color.surface : T.color.surfaceAlt }}>
                          <td style={{ padding: `${T.space.sm}px ${T.space.md}px`, fontSize: T.font.xs,
                            fontWeight: 600, color: T.color.textMuted,
                            borderBottom: `1px solid ${T.color.borderSoft}`, whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: T.space.sm }}>
                              <button
                                type="button"
                                title="Delete row"
                                onClick={() => setTables(prev => prev.map(t => {
                                  if (t.id !== table.id) return t;
                                  const cells = { ...t.cells };
                                  t.cols.forEach(col => delete cells[`${row}__${col}`]);
                                  return { ...t, rows: t.rows.filter(r => r !== row), cells };
                                }))}
                                style={{ display: 'flex', alignItems: 'center', background: 'none',
                                  border: 'none', cursor: 'pointer', color: T.color.textSubtle,
                                  padding: 0, lineHeight: 1, flexShrink: 0 }}
                              >
                                <span className="icon" style={{ fontSize: 14 }}>close</span>
                              </button>
                              {row}
                            </div>
                          </td>
                          {table.cols.map(col => {
                            const key = `${row}__${col}`;
                            return (
                              <td key={col} style={{ borderBottom: `1px solid ${T.color.borderSoft}`,
                                borderLeft: `1px solid ${T.color.borderSoft}`, padding: 4 }}>
                                <input
                                  type="text"
                                  value={table.cells[key] ?? ''}
                                  onChange={e => {
                                    const val = e.target.value;
                                    setTables(prev => prev.map(t =>
                                      t.id === table.id
                                        ? { ...t, cells: { ...t.cells, [key]: val } }
                                        : t
                                    ));
                                  }}
                                  style={{ width: '100%', padding: '4px 6px', textAlign: 'center',
                                    fontSize: T.font.xs, color: T.color.text, background: 'transparent',
                                    border: `1px solid transparent`, borderRadius: T.radius.sm,
                                    outline: 'none', boxSizing: 'border-box' }}
                                  onFocus={e => (e.currentTarget.style.borderColor = T.color.accent)}
                                  onBlur={e => (e.currentTarget.style.borderColor = 'transparent')}
                                />
                              </td>
                            );
                          })}
                          <td style={{ borderBottom: `1px solid ${T.color.borderSoft}`,
                            borderLeft: `1px solid ${T.color.borderSoft}` }} />
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={table.cols.length + 2}
                          style={{ padding: `${T.space.sm}px ${T.space.md}px`,
                            borderTop: `1px solid ${T.color.border}` }}>
                          <button
                            type="button"
                            onClick={() => {
                              const val = window.prompt('Row name:');
                              if (!val?.trim() || table.rows.includes(val.trim())) return;
                              setTables(prev => prev.map(t =>
                                t.id === table.id ? { ...t, rows: [...t.rows, val.trim()] } : t
                              ));
                            }}
                            style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px',
                              borderRadius: T.radius.sm, fontSize: T.font.xs, fontWeight: 600,
                              color: T.color.textMuted, background: T.color.surfaceAlt,
                              border: `1px dashed ${T.color.border}`, cursor: 'pointer' }}
                          >
                            <span className="icon" style={{ fontSize: 14 }}>add</span>
                            Add Row
                          </button>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ))}
          </div>
          </section>
        </div>
      </main>

      {/* ══ FOOTER ══ */}
      <footer className="flex-shrink-0"
        style={{ padding: `${T.space.lg}px ${T.space['2xl']}px`,
          background: T.color.surface, borderTop: `1px solid ${T.color.borderSoft}` }}>
        <div className="mdp-footer-inner flex items-center justify-between flex-wrap"
          style={{ gap: T.space.lg }}>
          <div className="flex items-center" style={{ gap: T.space.sm }}>
            <div style={{ width: 6, height: 6, borderRadius: T.radius.full, background: T.color.success }} />
            <span style={{ fontSize: T.font.xs, fontWeight: 500, color: T.color.textMuted }}>
              Last updated:{' '}
              <span style={{ color: T.color.text }}>
                {model.updatedAt ? new Date(model.updatedAt).toLocaleString('en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
              </span>
            </span>
          </div>
          <div className="flex items-center flex-wrap" style={{ gap: T.space.sm }}>
            <button type="button" className="flex items-center font-semibold transition-colors"
              style={{ gap: 6, padding: '8px 14px', borderRadius: T.radius.md, fontSize: T.font.xs,
                color: T.color.textMuted, border: `1px solid ${T.color.border}`, background: 'transparent', cursor: 'pointer',
                whiteSpace: 'nowrap' }}>
              <span className="icon" style={{ fontSize: 16 }}>add_comment</span>
              Add Comment
            </button>
            {derived.nextStatus && model.status !== 'COMPLETED' && model.status !== 'CANCELLED' && (
              <button type="button" onClick={handleAdvance} disabled={advancing}
                className="flex items-center font-semibold disabled:opacity-60"
                style={{ gap: 6, padding: '8px 14px', borderRadius: T.radius.md, fontSize: T.font.xs,
                  color: '#fff', background: T.color.accent, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                {advancing
                  ? <span className="icon animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                  : <><span>Advance to Next Stage</span><span className="icon" style={{ fontSize: 16 }}>arrow_forward</span></>}
              </button>
            )}
            {model.status === 'COMPLETED' && (
              <span className="flex items-center font-semibold"
                style={{ gap: 6, padding: '8px 14px', borderRadius: T.radius.md, fontSize: T.font.xs,
                  background: T.color.successSoft, color: T.color.success }}>
                <span className="icon" style={{ fontSize: 14, fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                Completed
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* ══ LIGHTBOX ══ */}
      {lightboxIdx !== null && images.length > 0 && (() => {
        const idx = lightboxIdx;
        const img = images[idx];
        const hasPrev = idx > 0;
        const hasNext = idx < images.length - 1;
        const btnStyle: React.CSSProperties = {
          position: 'absolute', top: '50%', transform: 'translateY(-50%)',
          width: 44, height: 44, borderRadius: T.radius.full, border: 'none',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(255,255,255,0.15)', color: '#fff', backdropFilter: 'blur(8px)',
          transition: 'background 0.15s',
        };
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true"
            style={{ background: 'rgba(15,23,42,0.92)', backdropFilter: 'blur(10px)' }}
            onClick={() => setLightboxIdx(null)}
            onKeyDown={e => {
              if (e.key === 'ArrowLeft' && hasPrev) setLightboxIdx(idx - 1);
              if (e.key === 'ArrowRight' && hasNext) setLightboxIdx(idx + 1);
              if (e.key === 'Escape') setLightboxIdx(null);
            }}
            tabIndex={-1}>
            <img
              src={img.imageUrl}
              alt={img.originalName || `Image ${idx + 1}`}
              onClick={e => e.stopPropagation()}
              style={{ maxWidth: 'calc(100vw - 120px)', maxHeight: 'calc(100vh - 80px)',
                objectFit: 'contain', borderRadius: T.radius.lg, userSelect: 'none' }}
            />
            <div className="absolute flex items-center"
              style={{ bottom: 24, left: '50%', transform: 'translateX(-50%)',
                gap: T.space.sm, padding: '6px 14px', borderRadius: T.radius.full,
                background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)' }}>
              {images.map((_, i) => (
                <button key={i} type="button"
                  onClick={e => { e.stopPropagation(); setLightboxIdx(i); }}
                  style={{ width: i === idx ? 20 : 6, height: 6, padding: 0, border: 'none', cursor: 'pointer',
                    borderRadius: T.radius.full, transition: 'all 0.2s',
                    background: i === idx ? '#fff' : 'rgba(255,255,255,0.35)' }} />
              ))}
            </div>
            {hasPrev && (
              <button type="button" aria-label="Previous" onClick={e => { e.stopPropagation(); setLightboxIdx(idx - 1); }}
                style={{ ...btnStyle, left: 20 }}>
                <span className="icon" style={{ fontSize: 22 }}>chevron_left</span>
              </button>
            )}
            {hasNext && (
              <button type="button" aria-label="Next" onClick={e => { e.stopPropagation(); setLightboxIdx(idx + 1); }}
                style={{ ...btnStyle, right: 20 }}>
                <span className="icon" style={{ fontSize: 22 }}>chevron_right</span>
              </button>
            )}
            <button type="button"
              onClick={e => { e.stopPropagation(); handleImageDelete(img.id); }}
              aria-label="Delete"
              className="absolute flex items-center justify-center transition-transform hover:scale-105"
              style={{ top: T.space.lg, right: `calc(${T.space.lg}px + 52px)`, width: 40, height: 40,
                borderRadius: T.radius.full, border: 'none', cursor: 'pointer',
                background: 'rgba(225, 29, 72, 0.85)', color: '#fff', backdropFilter: 'blur(8px)' }}>
              {deletingImgId === img.id ? (
                <span className="icon animate-spin" style={{ fontSize: 20 }}>progress_activity</span>
              ) : (
                <span className="icon" style={{ fontSize: 20 }}>delete_outline</span>
              )}
            </button>
            <button type="button" onClick={e => { e.stopPropagation(); setLightboxIdx(null); }} aria-label="Close"
              className="absolute flex items-center justify-center transition-transform hover:scale-105"
              style={{ top: T.space.lg, right: T.space.lg, width: 40, height: 40,
                borderRadius: T.radius.full, border: 'none', cursor: 'pointer',
                background: 'rgba(255,255,255,0.1)', color: '#fff', backdropFilter: 'blur(8px)' }}>
              <span className="icon" style={{ fontSize: 20 }}>close</span>
            </button>
          </div>
        );
      })()}

      {/* ══ EDIT MODAL ══ */}
      {showEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true"
          style={{ padding: T.space.lg, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)' }}
          onClick={e => { if (e.target === e.currentTarget) setShowEdit(false); }}>
          <div className="w-full overflow-y-auto"
            style={{ maxWidth: 640, maxHeight: '90vh', borderRadius: T.radius.lg, background: T.color.surface, boxShadow: T.shadow.lg }}>
            <div className="flex items-center justify-between sticky top-0 z-10"
              style={{ padding: `${T.space.lg}px ${T.space.xl}px`,
                background: T.color.surface, borderBottom: `1px solid ${T.color.borderSoft}` }}>
              <div>
                <h2 className="font-manrope font-bold" style={{ fontSize: T.font.lg, color: T.color.text, letterSpacing: '-0.01em' }}>Edit Model</h2>
                <p style={{ fontSize: T.font.xs, color: T.color.textMuted, marginTop: 2 }}>Update model information</p>
              </div>
              <button type="button" onClick={() => setShowEdit(false)} aria-label="Close"
                style={{ padding: T.space.sm, borderRadius: T.radius.md, color: T.color.textMuted,
                  background: 'transparent', border: 'none', cursor: 'pointer' }}>
                <span className="icon" style={{ fontSize: 20 }}>close</span>
              </button>
            </div>
            <div style={{ padding: `${T.space.lg}px ${T.space.xl}px`, display: 'flex', flexDirection: 'column', gap: T.space.lg }}>
              {([
                [['Model Name *','modelName','text',undefined],['Brand','brand','text',undefined]],
                [['Season','season','text',undefined],['Category','category','text',undefined]],
                [['Size range','sizeRange','text','e.g., XS-XL'],['Due Date','deadline','datetime-local',undefined]],
              ] as [string, keyof ModelRequestDTO, string, string | undefined][][]).map((row, ri) => (
                <div key={ri} className="mdp-edit-row"
                  style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: T.space.md }}>
                  {row.map(([label, key, type, placeholder]) => {
                    const v = editForm[key];
                    const val = typeof v === 'string' ? v : '';
                    return (
                      <div key={key}>
                        <label className="block font-semibold" style={{ fontSize: T.font.xs, color: T.color.textMuted, marginBottom: 6 }}>{label}</label>
                        <input type={type} placeholder={placeholder} value={val}
                          onChange={e => setEditForm(f => ({ ...f, [key]: e.target.value }))}
                          className="w-full"
                          style={{ fontSize: T.font.sm, padding: '8px 12px', borderRadius: T.radius.md,
                            background: T.color.surface, border: `1px solid ${T.color.border}`,
                            color: T.color.text, outline: 'none', width: '100%', boxSizing: 'border-box' }}
                          onFocus={e => (e.currentTarget.style.borderColor = T.color.accent)}
                          onBlur={e => (e.currentTarget.style.borderColor = T.color.border)} />
                      </div>
                    );
                  })}
                </div>
              ))}
              <div className="mdp-edit-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: T.space.md }}>
                <div>
                  <label className="block font-semibold" style={{ fontSize: T.font.xs, color: T.color.textMuted, marginBottom: 6 }}>Priority</label>
                  <select value={(editForm.priority as PriorityKey | undefined) ?? 'NORMAL'}
                    onChange={e => setEditForm(f => ({ ...f, priority: e.target.value as PriorityKey }))}
                    className="w-full"
                    style={{ fontSize: T.font.sm, padding: '8px 12px', borderRadius: T.radius.md,
                      background: T.color.surface, border: `1px solid ${T.color.border}`, color: T.color.text, outline: 'none', width: '100%' }}>
                    {(Object.entries(PRIORITY_LABELS) as [PriorityKey, string][]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold" style={{ fontSize: T.font.xs, color: T.color.textMuted, marginBottom: 6 }}>Status</label>
                  <select value={(editForm.status as ModelStatus | undefined) ?? model.status}
                    onChange={e => setEditForm(f => ({ ...f, status: e.target.value as ModelStatus }))}
                    className="w-full"
                    style={{ fontSize: T.font.sm, padding: '8px 12px', borderRadius: T.radius.md,
                      background: T.color.surface, border: `1px solid ${T.color.border}`, color: T.color.text, outline: 'none', width: '100%' }}>
                    {[...STATUS_ORDER, 'CANCELLED' as ModelStatus].map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold" style={{ fontSize: T.font.xs, color: T.color.textMuted, marginBottom: 6 }}>Assigned Person</label>
                <select
                  value={editForm.assignedToUserId ?? ''}
                  onChange={e => setEditForm(f => ({ ...f, assignedToUserId: e.target.value ? Number(e.target.value) : null }))}
                  className="w-full"
                  style={{ fontSize: T.font.sm, padding: '8px 12px', borderRadius: T.radius.md,
                    background: T.color.surface, border: `1px solid ${T.color.border}`, color: T.color.text, outline: 'none', width: '100%' }}>
                  <option value="">— Unassigned —</option>
                  {users.filter(u => u.active).map(u => (
                    <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                  ))}
                </select>
              </div>
              {(['description', 'notes'] as const).map(key => {
                const v = editForm[key];
                const val = typeof v === 'string' ? v : '';
                return (
                  <div key={key}>
                    <label className="block font-semibold" style={{ fontSize: T.font.xs, color: T.color.textMuted, marginBottom: 6 }}>
                      {key === 'description' ? 'Description' : 'Notes'}
                    </label>
                    <textarea rows={3} value={val}
                      onChange={e => setEditForm(f => ({ ...f, [key]: e.target.value }))}
                      className="w-full resize-none"
                      style={{ fontSize: T.font.sm, padding: '8px 12px', borderRadius: T.radius.md,
                        background: T.color.surface, border: `1px solid ${T.color.border}`, color: T.color.text,
                        outline: 'none', width: '100%', boxSizing: 'border-box' }} />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-end sticky bottom-0"
              style={{ gap: T.space.sm, padding: `${T.space.lg}px ${T.space.xl}px`,
                background: T.color.surface, borderTop: `1px solid ${T.color.borderSoft}` }}>
              <button type="button" onClick={() => setShowEdit(false)} className="font-semibold"
                style={{ padding: '8px 16px', borderRadius: T.radius.md, fontSize: T.font.sm,
                  border: `1px solid ${T.color.border}`, color: T.color.text,
                  background: 'transparent', cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="button" onClick={handleSave} disabled={saving}
                className="flex items-center font-semibold disabled:opacity-60"
                style={{ gap: 6, padding: '8px 16px', borderRadius: T.radius.md, fontSize: T.font.sm,
                  color: '#fff', background: T.color.accent, border: 'none', cursor: 'pointer' }}>
                {saving
                  ? <span className="icon animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                  : <><span className="icon" style={{ fontSize: 16 }}>save</span>Save</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ ADVANCE NOTE MODAL ══ */}
      {showAdvanceNote && model && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true"
          style={{ padding: T.space.lg, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)' }}
          onClick={e => { if (e.target === e.currentTarget) setShowAdvanceNote(false); }}>
          <div className="w-full" style={{ maxWidth: 480, borderRadius: T.radius.lg, background: T.color.surface, boxShadow: T.shadow.lg, overflow: 'hidden' }}>
            <div className="flex items-center justify-between"
              style={{ padding: `${T.space.lg}px ${T.space.xl}px`, borderBottom: `1px solid ${T.color.borderSoft}` }}>
              <div>
                <h2 className="font-manrope font-bold" style={{ fontSize: T.font.lg, color: T.color.text, letterSpacing: '-0.01em' }}>
                  Stage Note
                </h2>
                <p style={{ fontSize: T.font.xs, color: T.color.textMuted, marginTop: 2 }}>
                  <strong style={{ color: T.color.text }}>{STATUS_LABELS[model.status]}</strong>
                  {' → '}
                  <strong style={{ color: T.color.text }}>{STATUS_LABELS[NEXT_STATUS[model.status]!]}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setShowAdvanceNote(false)} aria-label="Close"
                style={{ padding: T.space.sm, borderRadius: T.radius.md, color: T.color.textMuted, background: 'transparent', border: 'none', cursor: 'pointer' }}>
                <span className="icon" style={{ fontSize: 20 }}>close</span>
              </button>
            </div>
            <div style={{ padding: T.space.xl }}>
              <label className="block font-semibold" style={{ fontSize: T.font.xs, color: T.color.textMuted, marginBottom: 8 }}>
                NOTE <span style={{ fontWeight: 400, color: T.color.textSubtle }}>(optional)</span>
              </label>
              <textarea
                rows={4}
                placeholder="Create new note for the next stage"
                value={advanceNote}
                onChange={e => setAdvanceNote(e.target.value)}
                maxLength={1000}
                className="w-full resize-none"
                style={{ fontSize: T.font.sm, padding: '10px 12px', borderRadius: T.radius.md,
                  background: T.color.surfaceAlt, border: `1px solid ${T.color.border}`,
                  color: T.color.text, outline: 'none', lineHeight: 1.6, width: '100%', boxSizing: 'border-box' }}
                onFocus={e => (e.currentTarget.style.borderColor = T.color.accent)}
                onBlur={e => (e.currentTarget.style.borderColor = T.color.border)}
              />
              <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, marginTop: 4, textAlign: 'right' }}>
                {advanceNote.length} / 1000
              </p>
            </div>
            <div className="flex items-center justify-end"
              style={{ gap: T.space.sm, padding: `${T.space.lg}px ${T.space.xl}px`, borderTop: `1px solid ${T.color.borderSoft}` }}>
              <button type="button" onClick={() => setShowAdvanceNote(false)} className="font-semibold"
                style={{ padding: '8px 16px', borderRadius: T.radius.md, fontSize: T.font.sm,
                  border: `1px solid ${T.color.border}`, color: T.color.text, background: 'transparent', cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="button" onClick={handleConfirmAdvance} disabled={advancing}
                className="flex items-center font-semibold disabled:opacity-60"
                style={{ gap: 6, padding: '8px 16px', borderRadius: T.radius.md, fontSize: T.font.sm,
                  color: '#fff', background: T.color.accent, border: 'none', cursor: 'pointer' }}>
                {advancing
                  ? <span className="icon animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                  : <><span className="icon" style={{ fontSize: 16 }}>arrow_forward</span>Advance</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ DELETE MODAL ══ */}
      {showDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="alertdialog" aria-modal="true"
          style={{ padding: T.space.lg, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(4px)' }}
          onClick={e => { if (e.target === e.currentTarget) setShowDelete(false); }}>
          <div className="w-full"
            style={{ maxWidth: 420, padding: T.space.xl, borderRadius: T.radius.lg,
              background: T.color.surface, boxShadow: T.shadow.lg }}>
            <div className="flex items-center justify-center"
              style={{ width: 48, height: 48, borderRadius: T.radius.lg,
                background: T.color.dangerSoft, marginBottom: T.space.lg }}>
              <span className="icon" style={{ fontSize: 24, color: T.color.danger }}>delete_outline</span>
            </div>
            <h2 className="font-manrope font-bold" style={{ fontSize: T.font.lg, color: T.color.text, letterSpacing: '-0.01em', marginBottom: 4 }}>
              Delete Model
            </h2>
            <p style={{ fontSize: T.font.sm, color: T.color.textMuted, marginBottom: 4 }}>
              <strong style={{ color: T.color.text, fontWeight: 600 }}>{model.modelName}</strong> Are you sure you want to delete this model?
            </p>
            <p style={{ fontSize: T.font.xs, color: T.color.textSubtle, marginBottom: T.space.xl }}>This action cannot be undone.</p>
            <div className="flex" style={{ gap: T.space.sm }}>
              <button type="button" onClick={() => setShowDelete(false)} className="flex-1 font-semibold"
                style={{ padding: '10px 0', borderRadius: T.radius.md, fontSize: T.font.sm,
                  border: `1px solid ${T.color.border}`, color: T.color.text,
                  background: 'transparent', cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="button" onClick={handleDelete} disabled={deleting}
                className="flex-1 flex items-center justify-center font-semibold disabled:opacity-60"
                style={{ gap: 6, padding: '10px 0', borderRadius: T.radius.md, fontSize: T.font.sm,
                  background: T.color.danger, color: '#fff', border: 'none', cursor: 'pointer' }}>
                {deleting
                  ? <span className="icon animate-spin" style={{ fontSize: 16 }}>progress_activity</span>
                  : <><span className="icon" style={{ fontSize: 16 }}>delete</span>Yes, Delete</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ GİZLİ FÖY İÇERİĞİ — html2pdf tarafından okunur ══ */}


        {/* ══ GİZLİ FÖY İÇERİĞİ — html2pdf tarafından okunur ══ */}
      {(() => {
        const getStageUser = (stageName: ModelStatus) => {
          const stage = stages.find(s => s.name === stageName);
          const history = stage ? histories.find(h => h.stageId === stage.id) : null;
          return (history?.assignedUserId ? users.find(u => u.id === history.assignedUserId)?.fullName : null) ?? '—';
        };

        const metaItemStyle = {
          display: 'flex',
          flexDirection: 'column' as const,
          padding: '12px 16px',
          background: '#f8fafc',
          borderRadius: '8px',
          border: '1px solid #e2e8f0'
        };

        const metaLabelStyle = {
          fontSize: 9,
          fontWeight: 700,
          color: '#64748b',
          letterSpacing: '0.05em',
          marginBottom: 4,
          textTransform: 'uppercase' as const
        };

        const metaValueStyle = {
          fontSize: 13,
          fontWeight: 700,
          color: '#0f172a'
        };


        return (
          <div
            id="foy-content"
            style={{
              position: 'fixed', left: '-9999px', top: 0,
              width: '794px', /* A4 Genişliği */
              minHeight: '1123px', /* A4 Yüksekliği */
              background: '#ffffff',
              fontFamily: "'Manrope', 'Helvetica Neue', Helvetica, Arial, sans-serif",
              padding: '40px',
              boxSizing: 'border-box',
              pointerEvents: 'none', zIndex: -1,
            }}
          >
            {/* Sayfa Ana Çerçevesi */}
            <div style={{ minHeight: '1043px', display: 'flex', flexDirection: 'column' }}>

              {/* HEADER */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', borderBottom: '2px solid #0f172a', paddingBottom: 20, marginBottom: 24 }}>
                <div>
                  <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a', lineHeight: 1 }}>MANUSA FABRIC</div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', letterSpacing: '0.15em', marginTop: 6, textTransform: 'uppercase' }}>
                    Textile Management System
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.01em' }}>FASHION MODEL FOY</div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', marginTop: 8, background: '#0f172a', color: '#ffffff', padding: '6px 14px', borderRadius: '6px', fontSize: 14, fontWeight: 700, letterSpacing: '0.05em' }}>
                    {model.modelName}
                  </div>
                </div>
              </div>

              {/* İÇERİK: Görsel ve Detaylar */}
              <div style={{ display: 'flex', gap: 24, marginBottom: 24 }}>

                {/* Sol Sütun: Görsel */}
                <div style={{ width: 320, flexShrink: 0 }}>
                  <div style={{
                    width: '100%', height: 460,
                    borderRadius: 12, border: '1px solid #e2e8f0', background: '#f8fafc',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                    padding: 8, boxSizing: 'border-box'
                  }}>
                    {(() => {
                      const heroImg = images.find(i => i.isPrimary) ?? images[0];
                      return heroImg ? (
                        <img
  id="foy-hero-image"
  src={heroImg.imageUrl}
  crossOrigin="anonymous"
  alt={model.modelName}
  style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 4 }}
/>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: '#94a3b8' }}>
                          <span className="icon" style={{ fontSize: 32 }}>image_not_supported</span>
                          <span style={{ fontSize: 11, fontWeight: 600 }}>NO IMAGE</span>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Sağ Sütun: Kartlı Bilgiler */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>

                  {/* Genel Bilgiler */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div style={metaItemStyle}>
                      <span style={metaLabelStyle}>Brand / Season</span>
                      <span style={metaValueStyle}>{model.brand || '—'} {model.season ? `/ ${model.season}` : ''}</span>
                    </div>
                    <div style={metaItemStyle}>
                      <span style={metaLabelStyle}>Category / Size</span>
                      <span style={metaValueStyle}>{model.category || '—'} {model.sizeRange ? `(Size: ${model.sizeRange})` : ''}</span>
                    </div>
                    <div style={metaItemStyle}>
                      <span style={metaLabelStyle}>Delivery Date</span>
                      <span style={{ ...metaValueStyle, color: '#b91c1c' }}>
                        {model.deadline ? new Date(model.deadline).toLocaleDateString('en-US') : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Ekip Bilgileri */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                    <div style={{ ...metaItemStyle, padding: '10px 12px' }}>
                      <span style={metaLabelStyle}>Stylist</span>
                      <span style={{ ...metaValueStyle, fontSize: 11 }}>{getStageUser('IN_DESIGN')}</span>
                    </div>
                    <div style={{ ...metaItemStyle, padding: '10px 12px' }}>
                      <span style={metaLabelStyle}>Modelist</span>
                      <span style={{ ...metaValueStyle, fontSize: 11 }}>{getStageUser('TECHNICAL_DESIGN')}</span>
                    </div>
                    <div style={{ ...metaItemStyle, padding: '10px 12px' }}>
                      <span style={metaLabelStyle}>Operator</span>
                      <span style={{ ...metaValueStyle, fontSize: 11 }}>{getStageUser('IN_PRODUCTION')}</span>
                    </div>
                  </div>

                  {/* Açıklama ve Notlar */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {model.description && (
                      <div style={{ padding: '14px 16px', background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', letterSpacing: '0.1em', marginBottom: 6 }}>DESCRIPTION</div>
                        <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.6 }}>{model.description}</div>
                      </div>
                    )}
                    {model.notes && (
                      <div style={{ padding: '14px 16px', background: '#fef9c3', borderRadius: 8, border: '1px solid #fde047' }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: '#a16207', letterSpacing: '0.1em', marginBottom: 6 }}>NOTES</div>
                        <div style={{ fontSize: 12, color: '#854d0e', lineHeight: 1.6 }}>{model.notes}</div>
                      </div>
                    )}
                  </div>

                </div>
              </div>

              {/* ÖLÇÜ TABLOLARI */}
              {tables.filter(t => t.rows.length > 0 && t.cols.length > 0).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 16, alignItems: 'flex-start' }}>
                  {tables.filter(t => t.rows.length > 0 && t.cols.length > 0).map(table => (
                    <div key={table.id} style={{ width: 'fit-content' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#0f172a', marginBottom: 6, letterSpacing: '0.03em' }}>
                        {table.title.toUpperCase()}
                      </div>
                      <table style={{ borderCollapse: 'collapse', fontSize: 11 }}>
                        <thead>
                          <tr>
                            <th style={{ background: '#c0392b', color: '#fff', padding: '4px 8px', border: '1px solid #999', textAlign: 'left', whiteSpace: 'nowrap' }}>MEASUREMENT / SIZE</th>
                            {table.cols.map(col => (
                              <th key={col} style={{ background: '#c0392b', color: '#fff', padding: '4px 8px', border: '1px solid #999', textAlign: 'center', whiteSpace: 'nowrap' }}>{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row, rowIdx) => (
                            <tr key={row} style={{ background: rowIdx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                              <td style={{ fontWeight: 700, padding: '4px 8px', border: '1px solid #ccc', background: '#f0f0f0', whiteSpace: 'nowrap' }}>{row}</td>
                              {table.cols.map(col => (
                                <td key={col} style={{ padding: '4px 8px', border: '1px solid #ccc', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                  {table.cells[`${row}__${col}`] || '—'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {/* ATÖLYE UYARISI (Sayfanın altına itilir) */}
              <div style={{ marginTop: 'auto', padding: '16px 20px', background: '#fff1f2', borderRadius: '0 8px 8px 0', borderLeft: '6px solid #e11d48' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span className="icon" style={{ fontSize: 18, color: '#e11d48' }}>warning</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#be123c', letterSpacing: '0.05em' }}>ATELIER ATTENTION</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: 24, fontSize: 12, color: '#9f1239', lineHeight: 1.6, fontWeight: 600 }}>
                  <li>Manufacturing penalties and cost chargebacks apply directly if stitching or structural quality fails inspection metrics.</li>
                  <li>Do not execute mass production cycles prior to receiving signed design sample approvals.</li>
                  <li>Full financial liability resides with the workshop if execution shifts out of bounds from these listed spec sheet values.</li>
                </ul>
              </div>

              {/* FOOTER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, paddingTop: 16, borderTop: '2px solid #e2e8f0', fontSize: 10, color: '#94a3b8', fontWeight: 600 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ color: '#0f172a', fontWeight: 800 }}>MANUSA</span>
                  <span>© {new Date().getFullYear()} All rights reserved.</span>
                </div>
                <span>Report Date: {new Date().toLocaleString('en-US', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              </div>

            </div>
          </div>
        );
      })()}



      
    </div>
  );
}