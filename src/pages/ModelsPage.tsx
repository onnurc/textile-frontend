import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllModels, getModelImages } from '../api/models';
import type { ModelResponseDTO, ModelStatus, Priority } from '../types';
import { useAuth } from '../context/AuthContext';






const STATUS_LABELS: Record<ModelStatus, string> = {
  IN_DESIGN: 'Design',
  TECHNICAL_DESIGN: 'Technical Design',
  IN_PRODUCTION: 'In Production',
  IN_CUTTING: 'In Cutting',
  MATERIAL_PREPARATION: 'Material Preparation',
  SERIAL_PRODUCTION: 'Serial Production',
  IN_WAREHOUSE: 'In Warehouse',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const STATUS_PROGRESS: Record<ModelStatus, number> = {
  IN_DESIGN: 11,
  TECHNICAL_DESIGN: 22,
  IN_PRODUCTION: 33,
  IN_CUTTING: 44,
  MATERIAL_PREPARATION: 55,
  SERIAL_PRODUCTION: 66,
  IN_WAREHOUSE: 77,
  COMPLETED: 100,
  CANCELLED: 0,
};

type BadgeCfg = { bg: string; color: string; barColor: string; pulse?: boolean; icon?: string };

const STATUS_BADGE: Record<ModelStatus, BadgeCfg> = {
  IN_DESIGN: { bg: 'rgba(67,71,84,0.1)', color: '#424754', barColor: '#727785' },
  TECHNICAL_DESIGN: { bg: 'rgba(0,88,190,0.1)', color: '#004395', barColor: '#0058be' },
  MATERIAL_PREPARATION: { bg: 'rgba(194,65,12,0.1)', color: '#c2410c', barColor: '#ea580c' },
  IN_CUTTING: { bg: 'rgba(202,138,4,0.1)', color: '#a16207', barColor: '#ca8a04' },
  IN_PRODUCTION: { bg: 'rgba(0,88,190,0.1)', color: '#0058be', barColor: '#0058be', pulse: true },
  SERIAL_PRODUCTION: { bg: 'rgba(0,88,190,0.1)', color: '#0058be', barColor: '#0058be' },
  IN_WAREHOUSE: { bg: 'rgba(85,95,109,0.1)', color: '#555f6d', barColor: '#555f6d' },
  COMPLETED: { bg: 'rgba(0,105,71,0.1)', color: '#006947', barColor: '#006947', icon: 'check_circle' },
  CANCELLED: { bg: 'rgba(107,114,128,0.1)', color: '#6b7280', barColor: '#6b7280' },
};

const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: 'Low', NORMAL: 'Normal', HIGH: 'High', URGENT: 'Urgent', CRITICAL: 'Critical',
};

const PRIORITY_BADGE: Record<Priority, { bg: string; color: string }> = {
  LOW: { bg: 'rgba(194,198,214,0.4)', color: '#424754' },
  NORMAL: { bg: '#e1e8fd', color: '#424754' },
  HIGH: { bg: '#d6e0f1', color: '#3e4755' },
  URGENT: { bg: '#ffedd5', color: '#c2410c' },
  CRITICAL: { bg: '#ffdad6', color: '#93000a' },
};

const STATUS_GRADIENT: Record<ModelStatus, string> = {
  IN_DESIGN: 'linear-gradient(135deg,#dce2f7 0%,#e9edff 100%)',
  TECHNICAL_DESIGN: 'linear-gradient(135deg,#d8e2ff 0%,#e9edff 100%)',
  MATERIAL_PREPARATION: 'linear-gradient(135deg,#fed7aa 0%,#ffedd5 100%)',
  IN_CUTTING: 'linear-gradient(135deg,#fde68a 0%,#fef9c3 100%)',
  IN_PRODUCTION: 'linear-gradient(135deg,#0058be 0%,#2170e4 100%)',
  SERIAL_PRODUCTION: 'linear-gradient(135deg,#bae6fd 0%,#e0f2fe 100%)',
  IN_WAREHOUSE: 'linear-gradient(135deg,#e2e8f0 0%,#f1f5f9 100%)',
  COMPLETED: 'linear-gradient(135deg,#00855b 0%,#4edea3 100%)',
  CANCELLED: 'linear-gradient(135deg,#e5e7eb 0%,#f3f4f6 100%)',
};

const STATUS_ICON: Record<ModelStatus, string> = {
  IN_DESIGN: 'design_services',
  TECHNICAL_DESIGN: 'straighten',
  MATERIAL_PREPARATION: 'inventory',
  IN_CUTTING: 'cut',
  IN_PRODUCTION: 'precision_manufacturing',
  SERIAL_PRODUCTION: 'checkroom',
  IN_WAREHOUSE: 'warehouse',
  COMPLETED: 'local_shipping',
  CANCELLED: 'cancel',
};



const PAGE_SIZE = 9;

function formatDeadline(deadline: string | null | undefined) {
  if (!deadline) return null;
  const d = new Date(deadline);
  const diff = Math.ceil((d.getTime() - Date.now()) / 86400000);
  const dateStr = d.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
  return { dateStr, diff };
}

function initials(name: string | null | undefined) {
  if (!name) return '?';
  return name.split(' ').map(w => w).join('').slice(0, 2).toUpperCase();
}

function ModelCard({ model, thumbUrl, onClick }: {
  model: ModelResponseDTO;
  thumbUrl: string | null;
  onClick: () => void;
}) {
  const progress = STATUS_PROGRESS[model.status] ?? 0;
  const badge = STATUS_BADGE[model.status] ?? STATUS_BADGE.IN_DESIGN;
  const priBadge = PRIORITY_BADGE[model.priority] ?? PRIORITY_BADGE.NORMAL;
  const dl = formatDeadline(model.deadline);
  const isDelayed = dl && dl.diff < 0;
  const isUrgent = dl && dl.diff >= 0 && dl.diff <= 3;
  const isCompleted = model.status === 'COMPLETED';

  return (
    <div
      onClick={onClick}
      className="group relative cursor-pointer transition-all duration-300 hover:-translate-y-1"
      style={{
        background: '#ffffff',
        borderRadius: 20,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 4px 12px rgba(0,0,0,0.03)',
        border: '1px solid rgba(0,0,0,0.06)',
        overflow: 'hidden',
      }}
    >
      <div
        className="relative overflow-hidden flex items-center justify-center"
        style={{ aspectRatio: '3 / 4', background: thumbUrl ? '#111' : STATUS_GRADIENT[model.status] }}
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={model.modelName}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="icon" style={{
              fontSize: 48,
              color: isCompleted ? 'rgba(255,255,255,0.8)' : 'rgba(0,88,190,0.25)',
            }}>
              {STATUS_ICON[model.status]}
            </span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent pointer-events-none" />

        <div className="absolute top-3 left-3">
          <span
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide"
            style={{ background: 'rgba(255,255,255,0.95)', color: priBadge.color, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}
          >
            {PRIORITY_LABELS[model.priority]}
          </span>
        </div>

        <div className="absolute top-3 right-3" style={{ position: 'absolute', top: 12, right: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: '50%', position: 'relative',
            background: 'rgba(255,255,255,0.95)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="36" height="36" viewBox="0 0 36 36" style={{ transform: 'rotate(-90deg)', position: 'absolute' }}>
              <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="3" />
              <circle
                cx="18" cy="18" r="14" fill="none"
                stroke={badge.barColor} strokeWidth="3"
                strokeDasharray={`${progress * 0.88} 88`}
                strokeLinecap="round"
              />
            </svg>
            <span style={{ fontSize: 10, fontWeight: 700, color: badge.barColor, position: 'relative', zIndex: 1 }}>
              {progress}
            </span>
          </div>
        </div>

        <div className="absolute bottom-3 left-3 right-3">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: 'rgba(255,255,255,0.95)', color: badge.color, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}
          >
            {badge.icon ? (
              <span className="icon" style={{ fontSize: 14 }}>{badge.icon}</span>
            ) : (
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: badge.color, animation: badge.pulse ? 'pulse 2s infinite' : 'none' }}
              />
            )}
            {STATUS_LABELS[model.status]}
          </span>
        </div>
      </div>

      <div style={{ padding: '16px 18px 18px' }}>
        <p className="text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: '#8b95a5' }}>
          {[model.brand, model.season].filter(Boolean).join(' / ') || 'No brand specified'}
        </p>
        <h3 className="font-manrope font-bold text-base leading-tight line-clamp-2 mb-4"
          style={{ color: '#1a1f36', letterSpacing: '-0.02em' }}>
          {model.modelName}
        </h3>

        <div style={{ height: 1, background: 'rgba(0,0,0,0.06)', marginBottom: 14 }} />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0"
              style={{ background: 'linear-gradient(135deg,#0058be 0%,#0078ff 100%)' }}>
              {initials(model.assignedToFullName)}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold truncate" style={{ color: '#1a1f36' }}>
                {model.assignedToFullName || 'Unassigned'}
              </span>
              <span className="text-[10px]" style={{ color: '#8b95a5' }}>
                {model.sizeRange || 'No size'}
              </span>
            </div>
          </div>

          {dl ? (
            <div className="flex flex-col items-end px-2.5 py-1 rounded-lg flex-shrink-0"
              style={{ background: isDelayed ? 'rgba(186,26,26,0.08)' : isUrgent ? 'rgba(194,65,12,0.08)' : 'rgba(0,0,0,0.03)' }}>
              <span className="text-xs font-bold flex items-center gap-1"
                style={{ color: isDelayed ? '#ba1a1a' : isUrgent ? '#c2410c' : '#1a1f36' }}>
                {isDelayed && <span className="icon" style={{ fontSize: 12 }}>warning</span>}
                {dl.dateStr}
              </span>
              <span className="text-[10px]"
                style={{ color: isDelayed ? '#ba1a1a' : isUrgent ? '#c2410c' : '#8b95a5' }}>
                {isCompleted ? 'Completed' : isDelayed ? `${Math.abs(dl.diff)}d overdue` : `${dl.diff}d left`}
              </span>
            </div>
          ) : (
            <span className="text-[10px] flex-shrink-0" style={{ color: '#8b95a5' }}>No date</span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ModelsPage() {

const { user } = useAuth();
console.log('ModelsPage render - user:', user, 'token:', localStorage.getItem('token'));
  const navigate = useNavigate();
  const [models, setModels] = useState<ModelResponseDTO[]>([]);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    getAllModels()
      .then(data => setModels(Array.isArray(data) ? data : []))
      .catch(() => setModels([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => models.filter(m => {
    const q = search.toLowerCase();
    return (
      (!q || m.modelName?.toLowerCase().includes(q) || m.brand?.toLowerCase().includes(q)) &&
      (!filterStatus || m.status === filterStatus) &&
      (!filterPriority || m.priority === filterPriority)
    );
  }), [models, search, filterStatus, filterPriority]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const pageKey = paginated.map(m => m.id).join(',');
  useEffect(() => {
    if (!pageKey) return;
    paginated.forEach(m => {
      if (thumbs[m.id]) return;
      getModelImages(m.id)
        .then(imgs => {
            const primary = imgs.find(i => i.isPrimary) ?? imgs[0];
  if (primary?.imageUrl) setThumbs(prev => ({ ...prev, [m.id]: primary.imageUrl! }));
        })
        .catch(() => {});
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  return (
    <div style={{ background: 'linear-gradient(180deg,#f8fafc 0%,#f1f5f9 100%)', minHeight: '100%', padding: '8px 0 48px' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 16px' }}>
        <div style={{ marginBottom: 28 }}>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, marginBottom: 14, flexWrap: 'wrap' }}>
            <span style={{ color: '#64748b' }}>Dashboard</span>
            <span className="icon" style={{ fontSize: 16, color: '#cbd5e1' }}>chevron_right</span>
            <span style={{ color: '#0058be', fontWeight: 600 }}>Modeller</span>
          </nav>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}>
            <div style={{ minWidth: 0 }}>
              <h1 className="font-manrope font-bold" style={{ fontSize: 32, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
                Modeller
              </h1>
              <p style={{ color: '#64748b', fontSize: 14, marginTop: 4 }}>
                Manage all your production models here
              </p>
            </div>
            <button
              onClick={() => navigate('/models/new')}
              className="flex items-center gap-2 rounded-xl font-semibold text-sm active:scale-[0.98]"
              style={{
                background: 'linear-gradient(135deg,#0058be 0%,#0078ff 100%)',
                color: '#fff',
                padding: '10px 20px',
                boxShadow: '0 4px 14px -3px rgba(0,88,190,0.4)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <span className="icon" style={{ fontSize: 18 }}>add</span>
              Add New Model
            </button>
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4,1fr)',
          gap: 14,
          marginBottom: 24,
        }} className="stats-grid">
          {[
            { icon: 'inventory_2', color: '#0058be', bg: 'rgba(0,88,190,0.1)', label: 'Total Models', value: models.length },
            { icon: 'check_circle', color: '#006947', bg: 'rgba(0,105,71,0.1)', label: 'Completed', value: models.filter(m => m.status === 'COMPLETED').length },
            { icon: 'pending', color: '#ca8a04', bg: 'rgba(202,138,4,0.1)', label: 'In Production', value: models.filter(m => m.status === 'IN_PRODUCTION').length },
            { icon: 'warning', color: '#ba1a1a', bg: 'rgba(186,26,26,0.1)', label: 'Delayed', value: models.filter(m => m.deadline && Math.ceil((new Date(m.deadline).getTime() - Date.now()) / 86400000) < 0 && m.status !== 'COMPLETED').length },
          ].map(s => (
            <div key={s.label} style={{ background: '#fff', border: '1px solid rgba(0,0,0,0.06)', borderRadius: 14, padding: '14px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <span className="icon" style={{ fontSize: 20, color: s.color }}>{s.icon}</span>
                </div>
                <div>
                  <p style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', margin: 0, fontFamily: 'Manrope, sans-serif' }}>{s.value}</p>
                  <p style={{ fontSize: 11, color: '#64748b', margin: 0 }}>{s.label}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{
          background: '#fff',
          border: '1px solid rgba(0,0,0,0.06)',
          borderRadius: 16,
          padding: '14px 18px',
          marginBottom: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }} className="filters-wrap">
          <div style={{ position: 'relative', flex: 1, minWidth: 240 }}>
            <span className="icon" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 18, color: '#94a3b8' }}>search</span>
            <input
              type="text"
              placeholder="Search model name or brand..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              style={{
                width: '100%',
                paddingLeft: 40,
                paddingRight: 14,
                paddingTop: 10,
                paddingBottom: 10,
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                fontSize: 13,
                color: '#0f172a',
                background: '#f8fafc',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <select
            value={filterStatus}
            onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              fontSize: 13,
              color: '#475569',
              background: '#f8fafc',
              padding: '10px 14px',
              outline: 'none',
              cursor: 'pointer',
              minWidth: 160,
            }}
          >
            <option value="">All Stages</option>
            {(Object.entries(STATUS_LABELS) as [ModelStatus, string][]).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>

          <select
            value={filterPriority}
            onChange={e => { setFilterPriority(e.target.value); setPage(1); }}
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              fontSize: 13,
              color: '#475569',
              background: '#f8fafc',
              padding: '10px 14px',
              outline: 'none',
              cursor: 'pointer',
              minWidth: 160,
            }}
          >
            <option value="">All Priorities</option>
            {(Object.entries(PRIORITY_LABELS) as [Priority, string][]).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            background: '#f1f5f9',
            borderRadius: 10,
            flexShrink: 0,
          }}>
            <span className="icon" style={{ fontSize: 15, color: '#64748b' }}>filter_list</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>
              <span style={{ fontWeight: 800, color: '#0f172a' }}>{filtered.length}</span> models
            </span>
          </div>
        </div>

        {loading ? (
          <div style={{ background: '#fff', border: '1px solid rgba(0,0,0,0.06)', borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', gap: 12 }}>
            <span className="icon animate-spin" style={{ fontSize: 36, color: '#0058be' }}>progress_activity</span>
            <p style={{ color: '#64748b', fontWeight: 500, margin: 0 }}>Loading models...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid rgba(0,0,0,0.06)', borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', gap: 14 }}>
            <div style={{ width: 72, height: 72, borderRadius: 99, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="icon" style={{ fontSize: 32, color: '#94a3b8' }}>search_off</span>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p className="font-manrope font-bold" style={{ fontSize: 16, color: '#0f172a', margin: '0 0 6px' }}>No models found</p>
              <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>Try changing the search criteria</p>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 18 }} className="models-grid">
              {paginated.map(model => (
                <ModelCard
                  key={model.id}
                  model={model}
                  thumbUrl={thumbs[model.id] ?? null}
                  onClick={() => navigate(`/models/${model.id}`)}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 36 }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: 8,
                  background: '#fff',
                  border: '1px solid rgba(0,0,0,0.06)',
                  borderRadius: 14,
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                }}>
                  <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1}
                    style={{ width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, border: 'none', background: 'transparent', color: '#475569', cursor: page === 1 ? 'not-allowed' : 'pointer', opacity: page === 1 ? 0.3 : 1 }}>
                    <span className="icon" style={{ fontSize: 20 }}>chevron_left</span>
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pg = i + 1;
                    if (totalPages > 5 && page > 3) pg = page - 2 + i;
                    if (pg > totalPages) return null;
                    return (
                      <button
                        key={pg}
                        onClick={() => setPage(pg)}
                        style={{
                          width: 38,
                          height: 38,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 10,
                          border: 'none',
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                          ...(pg === page
                            ? { background: 'linear-gradient(135deg,#0058be 0%,#0078ff 100%)', color: '#fff', boxShadow: '0 2px 8px rgba(0,88,190,0.3)' }
                            : { background: 'transparent', color: '#475569' }),
                        }}
                      >
                        {pg}
                      </button>
                    );
                  })}
                  {totalPages > 5 && page < totalPages - 2 && (
                    <span style={{ padding: '0 6px', fontSize: 13, color: '#94a3b8' }}>...</span>
                  )}
                  <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages}
                    style={{ width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, border: 'none', background: 'transparent', color: '#475569', cursor: page === totalPages ? 'not-allowed' : 'pointer', opacity: page === totalPages ? 0.3 : 1 }}>
                    <span className="icon" style={{ fontSize: 20 }}>chevron_right</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @media (max-width: 1024px) {
          .stats-grid {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }

        @media (max-width: 768px) {
          .models-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }

          .filters-wrap {
            flex-direction: column !important;
            align-items: stretch !important;
          }

          .filters-wrap > div,
          .filters-wrap > select {
            width: 100% !important;
            min-width: 0 !important;
          }
        }

        @media (max-width: 640px) {
          .stats-grid {
            grid-template-columns: 1fr !important;
          }

          .models-grid {
            grid-template-columns: 1fr !important;
          }

          h1 {
            font-size: 26px !important;
          }

          .filters-wrap {
            padding: 12px !important;
          }
        }
      `}</style>
    </div>
  );
}

<style>{`
  /* ── Base layout ── */
  .page-inner {
    max-width: 1400px;
    margin: 0 auto;
    padding: 0 16px;
  }

  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
  }

  /* ── Stats grid ── */
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    margin-bottom: 24px;
  }

  /* ── Filters bar ── */
  .filters-wrap {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .filters-wrap .search-wrap {
    position: relative;
    flex: 1;
    min-width: 200px;
  }
  .filters-wrap select {
    min-width: 150px;
    flex-shrink: 0;
  }
  .filters-count {
    flex-shrink: 0;
  }

  /* ── Models grid ── */
  .models-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 18px;
  }

  /* ── 1280px — 4-col stats, cards start collapsing ── */
  @media (max-width: 1280px) {
    .stats-grid {
      grid-template-columns: repeat(4, 1fr);
    }
  }

  /* ── 1024px — 2-col stats ── */
  @media (max-width: 1024px) {
    .stats-grid {
      grid-template-columns: repeat(2, 1fr);
    }
    .models-grid {
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    }
  }

  /* ── 768px — stack filters, 2-col cards ── */
  @media (max-width: 768px) {
    .page-inner {
      padding: 0 12px;
    }
    .filters-wrap {
      flex-direction: column;
      align-items: stretch;
    }
    .filters-wrap .search-wrap {
      min-width: 0;
    }
    .filters-wrap select {
      width: 100%;
      min-width: 0;
    }
    .filters-count {
      width: 100%;
    }
    .models-grid {
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
  }

  /* ── 640px — single col everything ── */
  @media (max-width: 640px) {
    .stats-grid {
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .models-grid {
      grid-template-columns: 1fr;
    }
    .page-header h1 {
      font-size: 26px !important;
    }
    .page-header {
      flex-direction: column;
      align-items: flex-start;
    }
    .page-header button {
      width: 100%;
      justify-content: center;
    }
  }

  /* ── 420px — single col stats too ── */
  @media (max-width: 420px) {
    .stats-grid {
      grid-template-columns: 1fr;
    }
    .filters-wrap {
      padding: 12px !important;
    }
  }
`}</style>