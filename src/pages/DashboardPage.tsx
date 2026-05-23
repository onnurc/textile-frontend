import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  TrendingUp,
  Package,
  Clock,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { getAllModels } from '../api/models';
import type { ModelResponseDTO, ModelStatus } from '../types';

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

export default function DashboardPage() {
  const [models, setModels] = useState<ModelResponseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getAllModels()
      .then((data) => setModels(Array.isArray(data) ? data : []))
      .catch(() => setError('An error occurred while loading data.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-6">
        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
        <p className="text-red-700">{error}</p>
      </div>
    );
  }

  const safeModels = models ?? [];
  const activeModels = safeModels.filter((m) => m.status !== 'COMPLETED' && m.status !== 'CANCELLED');
  const completedModels = safeModels.filter((m) => m.status === 'COMPLETED');
  const now = new Date();

  const delayedModels = activeModels.filter((m) => {
    if (!m.deadline) return false;
    return new Date(m.deadline) < now;
  });

  const urgentModels = activeModels.filter(
    (m) => m.priority === 'URGENT' || m.priority === 'CRITICAL'
  );

  const upcomingDeadlines = [...activeModels]
    .filter((m) => m.deadline)
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 5);

  // Stage distribution chart data
  const statusCounts = activeModels.reduce<Record<string, number>>((acc, m) => {
    const label = STATUS_LABELS[m.status] || m.status;
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});
  const stageChartData = Object.entries(statusCounts).map(([stage, count]) => ({ stage, count }));

  // Priority distribution
  const priorityCounts = safeModels.reduce<Record<string, number>>((acc, m) => {
    acc[m.priority] = (acc[m.priority] || 0) + 1;
    return acc;
  }, {});
  const priorityChartData = Object.entries(priorityCounts).map(([priority, count]) => ({
    priority,
    count,
  }));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">Workshop general status overview</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Total Models</CardTitle>
            <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center">
              <Package className="w-5 h-5 text-blue-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-gray-900">{safeModels.length}</div>
            <p className="text-xs text-gray-400 mt-1">All time</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Active Models</CardTitle>
            <div className="w-9 h-9 bg-emerald-50 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-gray-900">{activeModels.length}</div>
            <p className="text-xs text-gray-400 mt-1">In progress</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Completed</CardTitle>
            <div className="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-gray-900">{completedModels.length}</div>
            <p className="text-xs text-gray-400 mt-1">Total completed</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-gray-500">Delayed Models</CardTitle>
            <div className="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">{delayedModels.length}</div>
            <p className="text-xs text-gray-400 mt-1">Immediate action required</p>
          </CardContent>
        </Card>
      </div>

      {/* Alerts and Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Critical Alerts */}
        <Card className="border-red-200">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600" />
              <CardTitle className="text-red-900">Critical Alerts</CardTitle>
            </div>
            <CardDescription>Situations requiring urgent attention</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {delayedModels.length === 0 && urgentModels.length === 0 ? (
              <div className="p-6 rounded-lg bg-green-50 border border-green-100 text-center">
                <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No critical alerts</p>
              </div>
            ) : (
              <>
                {delayedModels.map((model) => (
                  <Link key={model.id} to={`/models/${model.id}`}>
                    <div className="bg-red-50 p-4 rounded-lg border border-red-200 hover:bg-red-100 transition-colors">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900">{model.modelName}</p>
                          <p className="text-sm text-gray-500">{model.brand} — {model.season}</p>
                          <p className="text-xs text-red-600 mt-1">
                            Deadline: {new Date(model.deadline).toLocaleDateString('en-US')}
                          </p>
                        </div>
                        <Badge variant="destructive">Delayed</Badge>
                      </div>
                    </div>
                  </Link>
                ))}
                {urgentModels.length > 0 && (
                  <div className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                    <div className="flex items-center gap-2 mb-1">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <p className="font-medium text-gray-900">High Priority</p>
                    </div>
                    <p className="text-sm text-gray-500">
                      {urgentModels.length} urgent/critical priority model(s) active
                    </p>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Deadlines */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600" />
              <CardTitle>Upcoming Deadlines</CardTitle>
            </div>
            <CardDescription>Upcoming deliveries</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingDeadlines.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm text-gray-400">No models with a deadline found</p>
              </div>
            ) : (
              upcomingDeadlines.map((model) => {
                const daysLeft = Math.ceil(
                  (new Date(model.deadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
                );
                const isUrgent = daysLeft <= 7;
                const progress = Math.max(0, Math.min(100, ((30 - daysLeft) / 30) * 100));

                return (
                  <Link key={model.id} to={`/models/${model.id}`}>
                    <div className="p-3 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50/50 transition-colors">
                      <div className="flex items-center justify-between mb-2">
                        <p className="font-medium text-gray-900 text-sm">{model.modelName}</p>
                        <Badge variant={isUrgent ? 'destructive' : 'secondary'}>
                          {daysLeft < 0 ? `${Math.abs(daysLeft)} days overdue` : `${daysLeft} days`}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 mb-2">{model.brand} — {STATUS_LABELS[model.status]}</p>
                      <Progress value={progress} className={isUrgent ? '[&>div]:bg-red-500' : ''} />
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stage Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Stage Distribution</CardTitle>
            <CardDescription>Number of active models per stage</CardDescription>
          </CardHeader>
          <CardContent>
            {stageChartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
                No data found
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={stageChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="stage"
                    angle={-40}
                    textAnchor="end"
                    height={90}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3B82F6" radius={[6, 6, 0, 0]} name="Model Count" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Priority Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Priority Distribution</CardTitle>
            <CardDescription>Priority levels of models</CardDescription>
          </CardHeader>
          <CardContent>
            {priorityChartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
                No data found
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={priorityChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} name="Model Count" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Status Overview */}
      <Card>
        <CardHeader>
          <CardTitle>Status Overview</CardTitle>
          <CardDescription>Stage distribution of all models</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {stageChartData.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">No active models found</p>
            ) : (
              stageChartData.map((item) => {
                const pct = activeModels.length > 0 ? (item.count / activeModels.length) * 100 : 0;
                return (
                  <div key={item.stage}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-gray-700">{item.stage}</span>
                      <span className="text-sm text-gray-500 font-semibold">{item.count} models</span>
                    </div>
                    <Progress value={pct} />
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Frequently used actions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Link to="/models">
              <Button className="w-full" size="lg">
                <Package className="w-5 h-5" />
                View All Models
                <ArrowRight className="w-4 h-4 ml-auto" />
              </Button>
            </Link>
            <Link to="/my-tasks">
              <Button variant="outline" className="w-full" size="lg">
                <Clock className="w-5 h-5" />
                My Tasks
                <ArrowRight className="w-4 h-4 ml-auto" />
              </Button>
            </Link>
            <Link to="/reports">
              <Button variant="outline" className="w-full" size="lg">
                <TrendingUp className="w-5 h-5" />
                View Reports
                <ArrowRight className="w-4 h-4 ml-auto" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
