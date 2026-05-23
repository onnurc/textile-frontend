import { useEffect, useState, useMemo } from 'react';
import { getAllModels } from '../api/models';
import type { ModelResponseDTO, ModelStatus } from '../types';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, 
} from 'recharts';

const STATUS_LABELS: Record<ModelStatus, string> = {
  IN_DESIGN: 'Design',
  TECHNICAL_DESIGN: 'Modelist',
  MATERIAL_PREPARATION: 'Cutting Prep',
  IN_CUTTING: 'Cutting',
  IN_PRODUCTION: 'Production Sewing',
  SERIAL_PRODUCTION: 'Sample Sewing',
  IN_WAREHOUSE: 'In Warehouse',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const MONTHS_TR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const STAGE_COLORS = [
  '#0058be', '#2170e4', '#4a90e2', '#006947', '#00855b', '#4edea3',
  '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#94a3b8', '#6b7280',
];

export default function ReportsPage() {
  const [models, setModels] = useState<ModelResponseDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAllModels()
      .then(d => setModels(Array.isArray(d) ? d : []))
      .catch(() => setModels([]))
      .finally(() => setLoading(false));
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const active = models.filter(m => m.status !== 'COMPLETED' && m.status !== 'CANCELLED');
    const completed = models.filter(m => m.status === 'COMPLETED');
    const delayed = active.filter(m => m.deadline && new Date(m.deadline) < now);

    // On-time rate: completed models with deadline not exceeded
    const completedWithDeadline = completed.filter(m => m.deadline);
    const onTime = completedWithDeadline.filter(m => {
      // Use updatedAt as proxy for completion date
      return new Date(m.updatedAt) <= new Date(m.deadline);
    });
    const onTimeRate = completedWithDeadline.length > 0
      ? Math.round((onTime.length / completedWithDeadline.length) * 100)
      : 0;

    // Avg completion days (createdAt → updatedAt for completed)
    const durations = completed
      .filter(m => m.createdAt && m.updatedAt)
      .map(m => (new Date(m.updatedAt).getTime() - new Date(m.createdAt).getTime()) / (1000 * 60 * 60 * 24));
    const avgDays = durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0;

    return { total: models.length, active: active.length, completed: completed.length, delayed: delayed.length, onTimeRate, avgDays };
  }, [models]);

  // Monthly chart: group all models by createdAt month (last 8 months)
  const monthlyData = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 8 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 7 + i, 1);
      const month = d.getMonth();
      const year = d.getFullYear();
      const created = models.filter(m => {
        const c = new Date(m.createdAt);
        return c.getMonth() === month && c.getFullYear() === year;
      }).length;
      const done = models.filter(m => {
        if (m.status !== 'COMPLETED') return false;
        const c = new Date(m.updatedAt);
        return c.getMonth() === month && c.getFullYear() === year;
      }).length;
      return { month: MONTHS_TR[month], created, completed: done };
    });
  }, [models]);

  // Stage distribution (active models only)
  const stageData = useMemo(() => {
    const active = models.filter(m => m.status !== 'COMPLETED' && m.status !== 'CANCELLED');
    const counts: Record<string, number> = {};
    active.forEach(m => {
      const label = STATUS_LABELS[m.status] || m.status;
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [models]);

  // Team performance: group by assignedToFullName
  const teamData = useMemo(() => {
    const map: Record<string, { completed: number; active: number }> = {};
    models.forEach(m => {
      const name = m.assignedToFullName || 'Unassigned';
      if (!map[name]) map[name] = { completed: 0, active: 0 };
      if (m.status === 'COMPLETED') map[name].completed++;
      else if (m.status !== 'CANCELLED') map[name].active++;
    });
    return Object.entries(map)
      .map(([name, v]) => ({ name: name.split(' ')[0], completed: v.completed, active: v.active }))
      .sort((a, b) => b.completed - a.completed)
      .slice(0, 8);
  }, [models]);

  // Bottleneck: active models per stage
  const bottleneckData = useMemo(() => {
    const active = models.filter(m => m.status !== 'COMPLETED' && m.status !== 'CANCELLED');
    const counts: Record<string, number> = {};
    active.forEach(m => {
      const label = STATUS_LABELS[m.status] || m.status;
      counts[label] = (counts[label] || 0) + 1;
    });
    const max = Math.max(...Object.values(counts), 1);
    return Object.entries(counts)
      .map(([stage, count]) => ({ stage, count, pct: Math.round((count / max) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [models]);

  // Brand distribution
  const brandData = useMemo(() => {
    const counts: Record<string, { completed: number; active: number; total: number }> = {};
    models.forEach(m => {
      const b = m.brand || 'Other';
      if (!counts[b]) counts[b] = { completed: 0, active: 0, total: 0 };
      counts[b].total++;
      if (m.status === 'COMPLETED') counts[b].completed++;
      else if (m.status !== 'CANCELLED') counts[b].active++;
    });
    return Object.entries(counts)
      .map(([brand, v]) => ({ brand, ...v }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [models]);

  // Season performance
  const seasonData = useMemo(() => {
    const counts: Record<string, number> = {};
    models.forEach(m => {
      const s = m.season || 'Other';
      counts[s] = (counts[s] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([season, count]) => ({ season, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [models]);

  // Delayed models table
  const delayedModels = useMemo(() => {
    const now = new Date();
    return models
      .filter(m => m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && m.deadline && new Date(m.deadline) < now)
      .map(m => ({
        ...m,
        daysLate: Math.ceil((now.getTime() - new Date(m.deadline).getTime()) / (1000 * 60 * 60 * 24)),
      }))
      .sort((a, b) => b.daysLate - a.daysLate)
      .slice(0, 6);
  }, [models]);

  const cardStyle = {
    background: 'var(--c-surface-lowest)',
    borderRadius: 16,
    padding: 24,
    boxShadow: '0 4px 20px -2px rgba(20,27,43,0.04), 0 12px 40px -8px rgba(20,27,43,0.06)',
  };

  const labelStyle = { fontSize: 11, fill: '#424754' };
  const tooltipStyle = { background: '#fff', border: '1px solid #c2c6d6', borderRadius: 8, fontSize: 12 };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 gap-3" style={{ color: 'var(--c-on-surface-var)' }}>
        <span className="icon animate-spin" style={{ fontSize: 28, color: 'var(--c-primary)' }}>progress_activity</span>
        <span className="font-medium">Loading reports...</span>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-manrope font-extrabold text-3xl tracking-tight" style={{ color: 'var(--c-on-bg)' }}>
            Reports & Analytics
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--c-on-surface-var)' }}>Workshop performance and efficiency overview</p>
        </div>
        <div className="flex gap-3">
          <button
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors"
            style={{ borderColor: 'var(--c-outline-var)', color: 'var(--c-on-bg)' }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)'}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <span className="icon" style={{ fontSize: 18 }}>picture_as_pdf</span>
            Download PDF
          </button>
          <button
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors"
            style={{ borderColor: 'var(--c-outline-var)', color: 'var(--c-on-bg)' }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)'}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <span className="icon" style={{ fontSize: 18 }}>table_chart</span>
            Export to Excel
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            icon: 'check_circle', iconColor: 'var(--c-primary)', iconBg: 'rgba(0,88,190,0.08)',
            value: stats.completed, label: 'Completed Models',
            badge: stats.total > 0 ? `${Math.round((stats.completed / stats.total) * 100)}%` : '—',
            badgeUp: true,
          },
          {
            icon: 'schedule', iconColor: '#006947', iconBg: 'rgba(0,105,71,0.08)',
            value: `${stats.onTimeRate}%`, label: 'On-Time Delivery Rate',
            badge: stats.onTimeRate >= 80 ? 'Good' : 'Low',
            badgeUp: stats.onTimeRate >= 80,
          },
          {
            icon: 'warning', iconColor: 'var(--c-error)', iconBg: 'rgba(186,26,26,0.08)',
            value: stats.delayed, label: 'Delayed Models',
            badge: stats.delayed === 0 ? 'Clear' : 'Attention',
            badgeUp: stats.delayed === 0,
          },
          {
            icon: 'timer', iconColor: '#d97706', iconBg: 'rgba(217,119,6,0.08)',
            value: stats.avgDays > 0 ? stats.avgDays : '—', label: 'Avg. Completion (Days)',
            badge: `${stats.active} Active`,
            badgeUp: true,
          },
        ].map(({ icon, iconColor, iconBg, value, label, badge, badgeUp }) => (
          <div key={label} style={cardStyle}>
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: iconBg }}>
                <span className="icon" style={{ fontSize: 22, color: iconColor }}>{icon}</span>
              </div>
              <span
                className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ background: badgeUp ? 'rgba(0,105,71,0.08)' : 'rgba(186,26,26,0.08)', color: badgeUp ? '#006947' : 'var(--c-error)' }}
              >
                <span className="icon" style={{ fontSize: 12 }}>{badgeUp ? 'trending_up' : 'trending_down'}</span>
                {badge}
              </span>
            </div>
            <div className="font-manrope font-extrabold text-4xl mb-1" style={{ color: 'var(--c-on-bg)' }}>{value}</div>
            <div className="text-sm" style={{ color: 'var(--c-on-surface-var)' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Row 1: Monthly + Stage Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-10 gap-6">
        {/* Monthly Chart */}
        <div className="lg:col-span-6" style={cardStyle}>
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-manrope font-bold text-lg" style={{ color: 'var(--c-on-bg)' }}>Monthly Production Trend</h3>
            <div className="flex gap-4">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: 'var(--c-primary)' }} />
                <span className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>New Models</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: '#006947' }} />
                <span className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>Completed</span>
              </div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={monthlyData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e9edff" vertical={false} />
              <XAxis dataKey="month" tick={labelStyle} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={labelStyle} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="created" name="New Models" fill="var(--c-primary)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="completed" name="Completed" fill="#006947" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Stage Donut */}
        <div className="lg:col-span-4" style={cardStyle}>
          <h3 className="font-manrope font-bold text-lg mb-4" style={{ color: 'var(--c-on-bg)' }}>Active Model Stage Distribution</h3>
          {stageData.length === 0 ? (
            <div className="flex items-center justify-center h-48 text-sm" style={{ color: 'var(--c-on-surface-var)' }}>
              No active models found
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center">
                <div className="relative">
                  <PieChart width={180} height={180}>
                    <Pie
                      data={stageData}
                      cx={85}
                      cy={85}
                      innerRadius={52}
                      outerRadius={80}
                      dataKey="value"
                      paddingAngle={2}
                    >
                      {stageData.map((_, i) => (
                        <Cell key={i} fill={STAGE_COLORS[i % STAGE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-manrope font-extrabold text-2xl" style={{ color: 'var(--c-on-bg)' }}>{stats.active}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--c-on-surface-var)' }}>Active</span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1.5 mt-2">
                {stageData.slice(0, 5).map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: STAGE_COLORS[i % STAGE_COLORS.length] }} />
                      <span className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>{item.name}</span>
                    </div>
                    <span className="text-xs font-bold" style={{ color: 'var(--c-on-bg)' }}>
                      {stats.active > 0 ? `${Math.round((item.value / stats.active) * 100)}%` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Row 2: Bottleneck + Team Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bottleneck */}
        <div style={cardStyle}>
          <h3 className="font-manrope font-bold text-lg mb-1" style={{ color: 'var(--c-on-bg)' }}>Bottleneck Analysis</h3>
          <p className="text-xs mb-6" style={{ color: 'var(--c-on-surface-var)' }}>Number of active models per stage</p>
          {bottleneckData.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: 'var(--c-on-surface-var)' }}>No active models</p>
          ) : (
            <div className="space-y-4">
              {bottleneckData.map((item, _) => {
                const color = item.pct >= 80 ? 'var(--c-error)' : item.pct >= 50 ? '#d97706' : 'var(--c-primary)';
                return (
                  <div key={item.stage}>
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-xs font-bold" style={{ color: 'var(--c-on-bg)' }}>{item.stage}</span>
                      <span className="text-xs font-bold" style={{ color }}>{item.count} models</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--c-surface-low)' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${item.pct}%`, background: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Team Performance */}
        <div style={cardStyle}>
          <h3 className="font-manrope font-bold text-lg mb-6" style={{ color: 'var(--c-on-bg)' }}>Team Performance</h3>
          {teamData.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: 'var(--c-on-surface-var)' }}>No data</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={teamData} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9edff" vertical={false} />
                  <XAxis dataKey="name" tick={{ ...labelStyle, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={labelStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="completed" name="Completed" fill="var(--c-primary)" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="active" name="Ongoing" fill="var(--c-surface-high)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex justify-center gap-6 mt-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ background: 'var(--c-primary)' }} />
                  <span className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>Completed</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ background: 'var(--c-surface-high)' }} />
                  <span className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>Ongoing</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Row 3: Delayed Table + Brand Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Delayed Models Table */}
        <div style={cardStyle}>
          <h3 className="font-manrope font-bold text-lg mb-4" style={{ color: 'var(--c-on-bg)' }}>Delay Analysis</h3>
          {delayedModels.length === 0 ? (
            <div className="flex flex-col items-center py-10 gap-2">
              <span className="icon" style={{ fontSize: 40, color: '#006947' }}>check_circle</span>
              <p className="text-sm font-medium" style={{ color: 'var(--c-on-surface-var)' }}>No delayed models</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--c-surface-med)' }}>
                    {['Model Name', 'Brand', 'Delay', 'Stage', 'Assigned'].map(h => (
                      <th key={h} className="pb-3 text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--c-on-surface-var)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {delayedModels.map(m => (
                    <tr
                      key={m.id}
                      className="transition-colors"
                      style={{ borderBottom: '1px solid var(--c-surface-low)' }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                    >
                      <td className="py-3 text-sm font-bold" style={{ color: 'var(--c-on-bg)' }}>{m.modelName}</td>
                      <td className="py-3 text-sm" style={{ color: 'var(--c-on-surface-var)' }}>{m.brand || '—'}</td>
                      <td className="py-3 text-sm font-black" style={{ color: 'var(--c-error)' }}>+{m.daysLate} days</td>
                      <td className="py-3 text-xs">{STATUS_LABELS[m.status]}</td>
                      <td className="py-3 text-xs" style={{ color: 'var(--c-on-surface-var)' }}>{m.assignedToFullName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Brand Distribution */}
        <div style={cardStyle}>
          <h3 className="font-manrope font-bold text-lg mb-6" style={{ color: 'var(--c-on-bg)' }}>Brand-Based Model Distribution</h3>
          {brandData.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: 'var(--c-on-surface-var)' }}>No data</p>
          ) : (
            <div className="space-y-5">
              {brandData.map(({ brand, total, completed, active }) => {
                //const _maxTotal = brandData[0].total;
                const completedPct = total > 0 ? Math.round((completed / total) * 100) : 0;
                const activePct = total > 0 ? Math.round((active / total) * 100) : 0;
                return (
                  <div key={brand} className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold" style={{ color: 'var(--c-on-bg)' }}>{brand}</span>
                      <span className="text-xs" style={{ color: 'var(--c-on-surface-var)' }}>{total} Models</span>
                    </div>
                    <div className="flex h-3 w-full rounded-full overflow-hidden" style={{ background: 'var(--c-surface-low)' }}>
                      <div style={{ width: `${completedPct}%`, background: 'var(--c-primary)' }} />
                      <div style={{ width: `${activePct}%`, background: 'var(--c-primary-container)' }} />
                      <div style={{ width: `${100 - completedPct - activePct}%`, background: 'var(--c-secondary-container)' }} />
                    </div>
                  </div>
                );
              })}
              <div className="flex gap-4 pt-2">
                {[
                  { color: 'var(--c-primary)', label: 'Completed' },
                  { color: 'var(--c-primary-container)', label: 'Active' },
                  { color: 'var(--c-secondary-container)', label: 'Other' },
                ].map(({ color, label }) => (
                  <div key={label} className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full" style={{ background: color }} />
                    <span className="text-[10px]" style={{ color: 'var(--c-on-surface-var)' }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Season Performance */}
      <div style={cardStyle}>
        <h3 className="font-manrope font-bold text-lg mb-6" style={{ color: 'var(--c-on-bg)' }}>Season Performance</h3>
        {seasonData.length === 0 ? (
          <p className="text-sm text-center py-4" style={{ color: 'var(--c-on-surface-var)' }}>No data</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {seasonData.map(({ season, count }, i) => (
              <div key={season} className="p-4 rounded-xl" style={{ background: 'var(--c-surface-low)' }}>
                <div className="text-[10px] font-black uppercase tracking-wide mb-1" style={{ color: 'var(--c-on-surface-var)' }}>{season}</div>
                <div className="font-manrope font-extrabold text-2xl mb-2" style={{ color: 'var(--c-on-bg)' }}>{count}</div>
                <svg width="100%" height="28" preserveAspectRatio="none" viewBox="0 0 100 28">
                  <path
                    d={`M0,${28 - (i % 2 === 0 ? 20 : 14)} L25,${28 - (i % 2 === 0 ? 14 : 20)} L50,${28 - 22} L75,${28 - 18} L100,${28 - 24}`}
                    fill="none"
                    stroke="var(--c-primary)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export Banner */}
      <div
        className="flex flex-col sm:flex-row items-center justify-between gap-6 p-6 rounded-2xl"
        style={{ background: 'var(--c-surface-low)' }}
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: 'rgba(0,88,190,0.1)' }}>
            <span className="icon" style={{ fontSize: 26, color: 'var(--c-primary)' }}>insights</span>
          </div>
          <div>
            <h4 className="font-manrope font-bold" style={{ color: 'var(--c-on-bg)' }}>Would you like a detailed report?</h4>
            <p className="text-sm" style={{ color: 'var(--c-on-surface-var)' }}>You can export all data.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className="silk-gradient text-white px-6 py-2.5 rounded-xl text-sm font-bold"
            style={{ boxShadow: '0 4px 12px -2px rgba(0,88,190,0.3)' }}
          >
            Generate PDF Report
          </button>
          <button
            className="px-6 py-2.5 rounded-xl text-sm font-bold border transition-colors"
            style={{ background: '#fff', borderColor: 'var(--c-outline-var)', color: 'var(--c-on-bg)' }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-low)'}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = '#fff'}
          >
            Export to Excel
          </button>
        </div>
      </div>
    </div>
  );
}
