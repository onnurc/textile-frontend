import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllModels, advanceModelStatus, updateModel } from '../api/models';
import { getActiveStages } from '../api/stages';
import { createStageHistory } from '../api/stageHistories';
import { getUsersForStage } from '../api/users';
import type { ModelResponseDTO, ModelStatus, StageResponseDTO, UserResponseDTO } from '../types';
import { useAuth } from '../context/AuthContext';

/* ─── column definitions ─── */
const COLUMNS: { status: ModelStatus; label: string; color: string; light: string; icon: string }[] = [
  { status: 'IN_DESIGN', label: 'Design', color: '#6366f1', light: '#eef2ff', icon: 'design_services' },
  { status: 'TECHNICAL_DESIGN', label: 'Technical Design', color: '#8b5cf6', light: '#f5f3ff', icon: 'straighten' },
  { status: 'IN_PRODUCTION', label: 'Operator', color: '#2563eb', light: '#eff6ff', icon: 'precision_manufacturing' },
  { status: 'IN_CUTTING', label: 'Cutting', color: '#d97706', light: '#fffbeb', icon: 'content_cut' },
  { status: 'MATERIAL_PREPARATION', label: 'Material Prep', color: '#0891b2', light: '#ecfeff', icon: 'inventory_2' },
  { status: 'SERIAL_PRODUCTION', label: 'Serial Production', color: '#059669', light: '#ecfdf5', icon: 'factory' },
  { status: 'IN_WAREHOUSE', label: 'Warehouse', color: '#475569', light: '#f8fafc', icon: 'warehouse' },
  { status: 'COMPLETED', label: 'Completed', color: '#16a34a', light: '#f0fdf4', icon: 'local_shipping' },
];

const PRIORITY_STYLE: Record<string, { bg: string; text: string }> = {
  LOW: { bg: '#f1f5f9', text: '#64748b' },
  NORMAL: { bg: '#dbeafe', text: '#1d4ed8' },
  HIGH: { bg: '#ffedd5', text: '#c2410c' },
  URGENT: { bg: '#fee2e2', text: '#b91c1c' },
  CRITICAL: { bg: '#fce7f3', text: '#9d174d' },
};

const PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Low', NORMAL: 'Normal', HIGH: 'High', URGENT: 'Urgent', CRITICAL: 'Critical',
};

type FilterType = 'ALL' | 'CRITICAL' | 'HIGH' | 'DELAYED' | 'MINE';

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'CRITICAL', label: '🔴 Critical' },
  { key: 'HIGH', label: '🟠 High' },
  { key: 'DELAYED', label: '⏰ Delayed' },
  { key: 'MINE', label: '👤 Mine' },
];

/* ─── Simple hook to detect mobile breakpoint ─── */
function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < breakpoint);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, [breakpoint]);
  return isMobile;
}

/* ─── KanbanCard ─── */
interface CardProps {
  model: ModelResponseDTO;
  col: typeof COLUMNS[0];
  draggingId: number | null;
  onDragStart: (id: number) => void;
  onDragEnd: () => void;
  onNavigate: (id: number) => void;
  deadlineDiff: (deadline: string | null) => number | null;
}

function KanbanCard({ model, col, draggingId, onDragStart, onDragEnd, onNavigate, deadlineDiff }: CardProps) {
  const diff = deadlineDiff(model.deadline);
  const isDelayed = diff !== null && diff < 0;
  const isUrgent = diff !== null && diff >= 0 && diff <= 3;
  const pStyle = PRIORITY_STYLE[model.priority] ?? PRIORITY_STYLE.NORMAL;
  const isDragging = draggingId === model.id;

  return (
    <div
      draggable
      onDragStart={e => { e.stopPropagation(); onDragStart(model.id); }}
      onDragEnd={onDragEnd}
      onClick={() => onNavigate(model.id)}
      style={{
        background: '#ffffff',
        borderRadius: 10,
        border: `1px solid ${isDragging ? col.color : '#e5e7eb'}`,
        padding: '11px 13px',
        cursor: 'grab',
        opacity: isDragging ? 0.35 : 1,
        transform: isDragging ? 'rotate(2deg) scale(1.04)' : 'none',
        boxShadow: isDragging
          ? `0 8px 24px -4px ${col.color}60`
          : '0 1px 4px rgba(0,0,0,0.06)',
        transition: 'opacity 0.12s, transform 0.12s, box-shadow 0.12s',
        userSelect: 'none',
      }}
      onMouseEnter={e => { if (!isDragging) (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 14px rgba(0,0,0,0.10)'; }}
      onMouseLeave={e => { if (!isDragging) (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 4px rgba(0,0,0,0.06)'; }}
    >
      {/* ID + Priority */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
        <span style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.06em' }}>
          #{model.id}
        </span>
        {model.priority !== 'NORMAL' && (
          <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase',
            padding: '2px 7px', borderRadius: 99, background: pStyle.bg, color: pStyle.text }}>
            {PRIORITY_LABELS[model.priority]}
          </span>
        )}
      </div>

      {/* Model name */}
      <p style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', lineHeight: 1.3,
        marginBottom: 5, fontFamily: 'Manrope, sans-serif' }}>
        {model.modelName}
      </p>

      {/* Brand · Season */}
      {(model.brand || model.season) && (
        <p style={{ fontSize: 11, color: '#94a3b8', marginBottom: 9 }}>
          {[model.brand, model.season].filter(Boolean).join(' · ')}
        </p>
      )}

      {/* Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 24, height: 24, borderRadius: 99, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: 9, fontWeight: 800, color: '#fff',
            background: col.color, flexShrink: 0 }}>
            {model.assignedToFullName?.charAt(0)?.toUpperCase() || '?'}
          </div>
          <span style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>
            {model.assignedToFullName?.split(' ')[0] || 'Unassigned'}
          </span>
        </div>
        {diff !== null && (
          <span style={{ fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3,
            color: isDelayed ? '#dc2626' : isUrgent ? '#d97706' : '#94a3b8' }}>
            <span className="icon" style={{ fontSize: 12 }}>{isDelayed ? 'history' : 'schedule'}</span>
            {isDelayed ? `${Math.abs(diff)}d late` : `${diff}d`}
          </span>
        )}
      </div>
    </div>
  );
}

/* ─── KanbanPage ─── */
export default function KanbanPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isMobile = useIsMobile();

  const [models, setModels] = useState<ModelResponseDTO[]>([]);
  const [stageUsers, setStageUsers] = useState<UserResponseDTO[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [search, setSearch] = useState('');
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<ModelStatus | null>(null);
  const [toast, setToast] = useState<{ text: string; prevStatus: ModelStatus; modelId: number } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mobile: track which columns are expanded
  const [expandedColumns, setExpandedColumns] = useState<Set<ModelStatus>>(new Set());

  const draggingIdRef = useRef<number | null>(null);
  const stagesRef = useRef<StageResponseDTO[]>([]);

  const [assignModal, setAssignModal] = useState<{
    visible: boolean;
    modelId: number | null;
    targetStatus: ModelStatus | null;
    prevStatus: ModelStatus | null;
    isSubmitting: boolean;
  }>({ visible: false, modelId: null, targetStatus: null, prevStatus: null, isSubmitting: false });
  const [selectedUserId, setSelectedUserId] = useState<number | ''>('');

  useEffect(() => {
    getAllModels()
      .then(m => setModels(Array.isArray(m) ? m : []))
      .catch(() => setModels([]))
      .finally(() => setLoading(false));

    getActiveStages()
      .then(s => { stagesRef.current = Array.isArray(s) ? s : []; })
      .catch(() => {});

  }, []);

  const now = new Date();

  const deadlineDiff = useCallback((deadline: string | null) => {
    if (!deadline) return null;
    return Math.ceil((new Date(deadline).getTime() - now.getTime()) / 86400000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredModels = useMemo(() => models.filter(m => {
    if (m.status === 'CANCELLED') return false;
    const q = search.toLowerCase();
    if (q && !m.modelName?.toLowerCase().includes(q) && !m.brand?.toLowerCase().includes(q)) return false;
    if (filter === 'CRITICAL') return m.priority === 'CRITICAL';
    if (filter === 'HIGH') return m.priority === 'URGENT' || m.priority === 'HIGH';
    if (filter === 'DELAYED') return !!m.deadline && new Date(m.deadline) < now;
    if (filter === 'MINE') return !!m.assignedToFullName && !!user?.email &&
      m.assignedToFullName.toLowerCase().includes(user.email.split('@')[0].toLowerCase());
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [models, filter, search, user]);

  const modelsByStatus = useMemo(() => {
    const map: Record<string, ModelResponseDTO[]> = {};
    COLUMNS.forEach(col => { map[col.status] = []; });
    filteredModels.forEach(m => { if (map[m.status]) map[m.status].push(m); });
    return map;
  }, [filteredModels]);

  const totalActive = models.filter(m => m.status !== 'COMPLETED' && m.status !== 'CANCELLED').length;
  const totalDelayed = models.filter(m =>
    m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && !!m.deadline && new Date(m.deadline) < now
  ).length;

  const showToast = useCallback((text: string, modelId: number, prevStatus: ModelStatus) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ text, prevStatus, modelId });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const handleDragStart = useCallback((id: number) => {
    draggingIdRef.current = id;
    setDraggingId(id);
  }, []);

  const handleDragEnd = useCallback(() => {
    draggingIdRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
  }, []);

  const handleNavigate = useCallback((id: number) => {
    navigate(`/models/${id}`);
  }, [navigate]);

  const handleDrop = useCallback(async (targetStatus: ModelStatus) => {
    const id = draggingIdRef.current;
    if (id === null) return;

    let prevStatus: ModelStatus | null = null;

    setModels(prev => {
      const model = prev.find(m => m.id === id);
      if (!model || model.status === targetStatus) return prev;
      prevStatus = model.status;
      return prev.map(m => m.id === id ? { ...m, status: targetStatus } : m);
    });

    draggingIdRef.current = null;
    setDraggingId(null);
    setDropTarget(null);

    if (prevStatus) {
      setAssignModal({
        visible: true,
        modelId: id,
        targetStatus,
        prevStatus,
        isSubmitting: false
      });
    }
  }, []);

  useEffect(() => {
    if (!assignModal.visible || !assignModal.targetStatus) return;
    setStageUsers([]);
    setSelectedUserId('');
    setLoadingUsers(true);
    getUsersForStage(assignModal.targetStatus)
      .then(list => setStageUsers(list.filter(u => u.active)))
      .catch(() => setStageUsers([]))
      .finally(() => setLoadingUsers(false));
  }, [assignModal.visible, assignModal.targetStatus]);

  const handleCancelMove = () => {
    if (assignModal.modelId && assignModal.prevStatus) {
      setModels(prev => prev.map(m => m.id === assignModal.modelId ? { ...m, status: assignModal.prevStatus! } : m));
    }
    setAssignModal({ visible: false, modelId: null, targetStatus: null, prevStatus: null, isSubmitting: false });
    setSelectedUserId('');
  };

  const handleConfirmMove = async () => {
    if (!assignModal.modelId || !assignModal.targetStatus || !assignModal.prevStatus || selectedUserId === '') return;

    const { modelId, targetStatus, prevStatus } = assignModal;
    const uId = Number(selectedUserId);

    setAssignModal(p => ({ ...p, isSubmitting: true }));

    try {
      const currentModel = models.find(m => m.id === modelId);
      if (currentModel) {
        await updateModel(modelId, {
          ...currentModel,
          assignedToUserId: uId,
          status: prevStatus
        });

        const updated = await advanceModelStatus(modelId, targetStatus);
        const selectedUser = stageUsers.find(u => u.id === uId);

        setModels(p => p.map(m => m.id === updated.id ? {
          ...updated,
          assignedToFullName: selectedUser?.fullName || updated.assignedToFullName
        } : m));

        showToast(
          `${updated.modelName} → ${COLUMNS.find(c => c.status === targetStatus)?.label}`,
          updated.id,
          prevStatus
        );

        const matchedStage = stagesRef.current.find(s => s.name === targetStatus);
        if (matchedStage) {
          createStageHistory({
            modelId: updated.id,
            stageId: matchedStage.id,
            assignedUserId: uId,
            status: 'IN_PROGRESS',
            notes: null,
          }).catch(() => {});
        }
      }
    } catch (err) {
      console.error(err);
      setModels(prev => prev.map(m => m.id === assignModal.modelId ? { ...m, status: assignModal.prevStatus! } : m));
    } finally {
      setAssignModal({ visible: false, modelId: null, targetStatus: null, prevStatus: null, isSubmitting: false });
      setSelectedUserId('');
    }
  };

  const handleUndo = useCallback(async () => {
    if (!toast) return;
    const { modelId, prevStatus } = toast;
    setToast(null);
    setModels(prev => prev.map(m => m.id === modelId ? { ...m, status: prevStatus } : m));
    try {
      const updated = await advanceModelStatus(modelId, prevStatus);
      setModels(prev => prev.map(m => m.id === updated.id ? updated : m));
    } catch { /* silent */ }
  }, [toast]);

  const toggleColumn = useCallback((status: ModelStatus) => {
    setExpandedColumns(prev => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }, []);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: 256, gap: 12, color: '#64748b' }}>
      <span className="icon animate-spin" style={{ fontSize: 28, color: '#6366f1' }}>progress_activity</span>
      <span style={{ fontWeight: 500, fontSize: 14 }}>Loading...</span>
    </div>
  );

  return (
    <div
      className="flex flex-col -mt-6 -mx-6 -mb-6 lg:-mt-8 lg:-mx-8 lg:-mb-8"
      style={{ height: isMobile ? 'auto' : 'calc(100vh - 64px)', minHeight: isMobile ? '100vh' : undefined, background: '#f1f5f9' }}
    >

      {/* ── Top bar ── */}
      <div style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: isMobile ? '12px 16px' : '14px 28px', flexShrink: 0 }}>

        {/* Row 1: Title + New Model button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: isMobile ? 10 : 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 20, flexWrap: 'wrap' }}>
            <div>
              <h1 style={{ fontSize: isMobile ? 17 : 20, fontWeight: 800, color: '#0f172a',
                letterSpacing: '-0.02em', fontFamily: 'Manrope, sans-serif', margin: 0 }}>
                Kanban Board
              </h1>
              {!isMobile && (
                <p style={{ fontSize: 12, color: '#94a3b8', margin: 0, marginTop: 1 }}>
                  Drag and drop cards to change stage
                </p>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700,
                color: '#475569', background: '#f1f5f9', padding: '4px 10px', borderRadius: 99 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: '#6366f1', display: 'inline-block' }} />
                {totalActive} active
              </span>
              {totalDelayed > 0 && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700,
                  color: '#dc2626', background: '#fef2f2', padding: '4px 10px', borderRadius: 99 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 99, background: '#dc2626', display: 'inline-block' }} />
                  {totalDelayed} delayed
                </span>
              )}
            </div>
          </div>

          <button
            onClick={() => navigate('/models/new')}
            style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 0 : 6,
              padding: isMobile ? '7px 10px' : '7px 16px',
              borderRadius: 9, fontSize: 13, fontWeight: 700, color: '#fff',
              background: '#6366f1', border: 'none', cursor: 'pointer', flexShrink: 0,
              boxShadow: '0 4px 12px -2px rgba(99,102,241,0.4)' }}
          >
            <span className="icon" style={{ fontSize: 18 }}>add</span>
            {!isMobile && 'New Model'}
          </button>
        </div>

        {/* Row 2: Filters + Search (stacks on mobile) */}
        <div style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'stretch' : 'center',
          gap: 8,
          marginTop: isMobile ? 0 : 12,
        }}>
          {/* Filter pills — scrollable on mobile */}
          <div style={{
            display: 'flex', gap: 4,
            overflowX: 'auto', paddingBottom: isMobile ? 2 : 0,
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
          }}>
            {FILTERS.map(f => (
              <button key={f.key} onClick={() => setFilter(f.key)}
                style={{ padding: '5px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700,
                  border: 'none', cursor: 'pointer', transition: 'all 0.12s', flexShrink: 0,
                  background: filter === f.key ? '#6366f1' : '#f1f5f9',
                  color: filter === f.key ? '#fff' : '#475569' }}>
                {f.label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div style={{ position: 'relative', flexShrink: 0, width: isMobile ? '100%' : 180 }}>
            <span className="icon" style={{ position: 'absolute', left: 10, top: '50%',
              transform: 'translateY(-50%)', fontSize: 15, color: '#94a3b8' }}>search</span>
            <input
              type="text"
              placeholder="Search model..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 32, paddingRight: 12, paddingTop: 7, paddingBottom: 7,
                border: '1px solid #e2e8f0', borderRadius: 9, fontSize: 13,
                color: '#0f172a', background: '#f8fafc', outline: 'none',
                width: '100%', boxSizing: 'border-box' }}
            />
          </div>
        </div>
      </div>

      {/* ── Board ── */}
      {isMobile ? (
        /* ── MOBILE: vertical accordion-style columns ── */
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 12px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {COLUMNS.map(col => {
            const colModels = modelsByStatus[col.status] || [];
            const isExpanded = expandedColumns.has(col.status);

            return (
              <div
                key={col.status}
                style={{ borderRadius: 14, overflow: 'hidden', boxShadow: '0 2px 8px -2px rgba(0,0,0,0.08)' }}
              >
                {/* Colored header — tap to expand/collapse */}
                <div
                  onClick={() => toggleColumn(col.status)}
                  style={{ background: col.color, padding: '12px 14px', cursor: 'pointer', userSelect: 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="icon" style={{ fontSize: 18, color: 'rgba(255,255,255,0.9)' }}>{col.icon}</span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#fff',
                        fontFamily: 'Manrope, sans-serif', letterSpacing: '-0.01em' }}>
                        {col.label}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ minWidth: 22, height: 22, borderRadius: 99, display: 'flex',
                        alignItems: 'center', justifyContent: 'center', padding: '0 6px',
                        background: 'rgba(255,255,255,0.25)', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                        {colModels.length}
                      </span>
                      <span className="icon" style={{ fontSize: 18, color: 'rgba(255,255,255,0.8)',
                        transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                        expand_more
                      </span>
                    </div>
                  </div>
                </div>

                {/* Cards area — only shown when expanded */}
                {isExpanded && (
                  <div style={{
                    background: col.light,
                    padding: '10px',
                    display: 'flex', flexDirection: 'column', gap: 8,
                  }}>
                    {colModels.length === 0 ? (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: '20px 0', border: `1.5px dashed ${col.color}30`, borderRadius: 10 }}>
                        <span style={{ fontSize: 11, color: `${col.color}60`, fontWeight: 600 }}>Empty</span>
                      </div>
                    ) : colModels.map(m => (
                      <KanbanCard
                        key={m.id}
                        model={m}
                        col={col}
                        draggingId={draggingId}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onNavigate={handleNavigate}
                        deadlineDiff={deadlineDiff}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* ── DESKTOP: horizontal scrollable board ── */
        <div style={{ flex: 1, overflowX: 'auto', overflowY: 'hidden',
          padding: '16px 20px 20px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          {COLUMNS.map(col => {
            const colModels = modelsByStatus[col.status] || [];
            const isDrop = dropTarget === col.status && draggingId !== null;

            return (
              <div
                key={col.status}
                onDragOver={e => { e.preventDefault(); setDropTarget(col.status); }}
                onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropTarget(null); }}
                onDrop={e => { e.preventDefault(); handleDrop(col.status); }}
                style={{
                  width: 230, flexShrink: 0, display: 'flex', flexDirection: 'column',
                  borderRadius: 14, overflow: 'hidden', maxHeight: 'calc(100vh - 160px)',
                  boxShadow: isDrop
                    ? `0 0 0 3px ${col.color}, 0 8px 24px -4px rgba(0,0,0,0.12)`
                    : '0 2px 8px -2px rgba(0,0,0,0.08)',
                  transition: 'box-shadow 0.15s',
                }}
              >
                {/* Colored header */}
                <div style={{ background: col.color, padding: '12px 14px', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="icon" style={{ fontSize: 18, color: 'rgba(255,255,255,0.9)' }}>{col.icon}</span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#fff',
                        fontFamily: 'Manrope, sans-serif', letterSpacing: '-0.01em' }}>
                        {col.label}
                      </span>
                    </div>
                    <span style={{ minWidth: 22, height: 22, borderRadius: 99, display: 'flex',
                      alignItems: 'center', justifyContent: 'center', padding: '0 6px',
                      background: 'rgba(255,255,255,0.25)', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                      {colModels.length}
                    </span>
                  </div>
                </div>

                {/* Cards area */}
                <div style={{
                  background: isDrop ? `${col.color}12` : col.light,
                  flex: 1, overflowY: 'auto',
                  padding: '10px',
                  display: 'flex', flexDirection: 'column', gap: 8,
                  minHeight: 120,
                  transition: 'background 0.15s',
                  outline: isDrop ? `2.5px dashed ${col.color}70` : 'none',
                  outlineOffset: -5,
                }}>
                  {isDrop && (
                    <div style={{ borderRadius: 10, border: `2px dashed ${col.color}90`,
                      background: `${col.color}15`, padding: '14px 0', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: col.color, letterSpacing: '0.07em' }}>
                        DROP HERE
                      </span>
                    </div>
                  )}
                  {colModels.length === 0 && !isDrop && (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      minHeight: 80, border: `1.5px dashed ${col.color}30`, borderRadius: 10 }}>
                      <span style={{ fontSize: 11, color: `${col.color}60`, fontWeight: 600 }}>Empty</span>
                    </div>
                  )}
                  {colModels.map(m => (
                    <KanbanCard
                      key={m.id}
                      model={m}
                      col={col}
                      draggingId={draggingId}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onNavigate={handleNavigate}
                      deadlineDiff={deadlineDiff}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Assign Modal ── */}
      {assignModal.visible && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100, display: 'flex',
          alignItems: isMobile ? 'flex-end' : 'center',
          justifyContent: 'center',
          background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            background: '#fff',
            borderRadius: isMobile ? '16px 16px 0 0' : 16,
            width: isMobile ? '100%' : 400,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
          }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Assign Staff</h3>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                Model is being moved to the <b>{COLUMNS.find(c => c.status === assignModal.targetStatus)?.label}</b> stage. Please select the staff member responsible for this task.
              </p>
            </div>

            <div style={{ padding: 24 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#475569', marginBottom: 8 }}>
                Responsible Staff
              </label>
              <select
                value={selectedUserId}
                onChange={e => setSelectedUserId(e.target.value === '' ? '' : Number(e.target.value))}
                style={{
                  width: '100%', height: 42, borderRadius: 8, border: '1px solid #cbd5e1',
                  padding: '0 12px', fontSize: 14, outline: 'none', background: '#f8fafc'
                }}
              >
                <option value="">
                  {loadingUsers ? 'Loading...' : '-- Select Staff --'}
                </option>
                {stageUsers.map(u => (
                  <option key={u.id} value={u.id}>{u.fullName}</option>
                ))}
              </select>
            </div>

            <div style={{
              padding: '16px 24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0',
              display: 'flex', justifyContent: 'flex-end', gap: 10,
              paddingBottom: isMobile ? 'max(16px, env(safe-area-inset-bottom))' : 16,
            }}>
              <button
                onClick={handleCancelMove}
                disabled={assignModal.isSubmitting}
                style={{
                  padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 700,
                  color: '#475569', background: 'transparent', border: '1px solid #cbd5e1', cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmMove}
                disabled={assignModal.isSubmitting || !selectedUserId}
                style={{
                  padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 700,
                  color: '#fff', background: '#6366f1', border: 'none',
                  cursor: (!selectedUserId || assignModal.isSubmitting) ? 'not-allowed' : 'pointer',
                  opacity: (!selectedUserId || assignModal.isSubmitting) ? 0.6 : 1,
                  flex: isMobile ? 1 : 'unset',
                }}
              >
                {assignModal.isSubmitting ? 'Saving...' : 'Save & Move'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Toast ── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: isMobile ? 16 : 24,
          left: isMobile ? 12 : '50%',
          right: isMobile ? 12 : 'auto',
          transform: isMobile ? 'none' : 'translateX(-50%)',
          zIndex: 50,
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '10px 20px', borderRadius: 99,
          background: 'rgba(15,23,42,0.92)', color: '#e2e8f0',
          backdropFilter: 'blur(12px)',
          fontSize: 13, fontWeight: 600,
          boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
          border: '1px solid rgba(255,255,255,0.08)',
          whiteSpace: isMobile ? 'normal' : 'nowrap',
        }}>
          <span className="icon" style={{ fontSize: 18, color: '#4ade80', flexShrink: 0 }}>check_circle</span>
          <span style={{ flex: 1 }}>{toast.text}</span>
          <button onClick={handleUndo} style={{ fontSize: 11, fontWeight: 800, color: '#818cf8',
            background: 'none', border: 'none', cursor: 'pointer', letterSpacing: '0.06em',
            marginLeft: 4, flexShrink: 0 }}>
            UNDO
          </button>
        </div>
      )}
    </div>
  );
}