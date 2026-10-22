import { useEffect, useMemo, useState } from 'react';
import { Activity, Fuel, Gauge, Route, TriangleAlert, Truck, Wallet, Wrench } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '../services/store';
import type { Alert, Data, Role } from '../types';
import { alerts, chartData, localDate, metrics, money, number } from '../algorithms/operations';
import { api } from '../services/api';
import { Empty, PageTitle, Panel, Stat } from '../components/UI';

type ExecutiveSummary = {
  vehicles: number;
  availableVehicles: number;
  liveTrips: number;
  trips: number;
  lateTrips: number;
  cost: number;
  costKm: number;
};
type CostPeriod = { cost: number };
type Point = { label: string; value: number };
type Metric = { label: string; value: string | number; detail: string; icon: typeof Truck };

const profileCopy: Record<Role, string> = {
  Operação: 'Acompanhe as viagens e resolva ocorrências em aberto.',
  Manutenção: 'Antecipe revisões e reduza o tempo de veículo parado.',
  Financeiro: 'Acompanhe os custos registrados e onde estão concentrados.',
  Diretoria: 'Indicadores consolidados e decisões que exigem atenção.',
  Administrador: 'Resumo da operação e alertas que exigem atenção.',
};

function StateBanner({ alerts: openAlerts, loading, unavailable }: { alerts: Alert[]; loading: boolean; unavailable: boolean }) {
  const critical = openAlerts.some((alert) => alert.severity === 'Crítico');
  const attention = openAlerts.length > 0;
  const tone = loading || unavailable ? 'attention' : critical ? 'critical' : attention ? 'attention' : 'ok';
  const label = unavailable ? 'Estado da operação indisponível' : loading ? 'Atualizando estado da operação' : critical ? 'Atenção imediata necessária' : attention ? 'Operação exige acompanhamento' : 'Operação estável';
  const detail = unavailable ? 'Não foi possível consultar os registros agora.' : loading ? 'Consultando os registros disponíveis.' : critical ? 'Há alertas críticos sem resolução.' : attention ? `${openAlerts.length} prioridade${openAlerts.length === 1 ? '' : 's'} em aberto.` : 'Nenhuma prioridade em aberto nos dados atuais.';
  return <section className={`operation-banner ${tone}`} role="status"><span className="state-dot" /><div><strong>{label}</strong><p>{detail}</p></div></section>;
}

function PriorityList({ items, unavailable }: { items: Alert[]; unavailable: boolean }) {
  return <Panel title="Prioridades de ação" description="Problema, responsável e próximo passo">
    {items.length ? <div className="overview-priorities">{items.slice(0, 3).map((item) => <article className="overview-priority" key={item.id}>
      <div className="priority-heading"><span className={`overview-severity ${item.severity === 'Crítico' ? 'critical' : item.severity === 'Baixo' ? 'ok' : 'attention'}`}>{item.severity}</span><span>{item.owner}</span></div>
      <strong>{item.problem}</strong><p>{item.action}</p>
    </article>)}</div> : <Empty text={unavailable ? 'Não foi possível consultar as prioridades agora.' : 'Nenhuma prioridade de ação em aberto para este perfil.'} />}
  </Panel>;
}

function ProfileChart({ title, points, kind, emptyText }: { title: string; points: Point[]; kind: 'bar' | 'cost'; emptyText: string }) {
  return <Panel title={title}>
    {!points.length ? <Empty text={emptyText} /> : points.length === 1 ? <div className="chart-single"><span>{points[0].label}</span><strong>{kind === 'cost' ? money(points[0].value) : number(points[0].value)}</strong><small>Único registro disponível</small></div> :
      <div className="chart overview-chart"><ResponsiveContainer width="100%" height="100%">
        {kind === 'bar' ? <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip formatter={(value) => number(Number(value))} /><Bar dataKey="value" name={title} fill="#14b8a6" radius={[5, 5, 0, 0]} /></BarChart>
          : <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}><defs><linearGradient id="costFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#14b8a6" stopOpacity={0.24} /><stop offset="100%" stopColor="#14b8a6" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(value) => money(Number(value))} /><Area type="monotone" dataKey="value" name="Custo operacional" stroke="#14b8a6" fill="url(#costFill)" strokeWidth={3} /></AreaChart>}
      </ResponsiveContainer></div>}
  </Panel>;
}

function profileAlerts(role: Role, source: Alert[]): Alert[] {
  const open = source.filter((alert) => !alert.resolvedAt);
  if (role === 'Operação') return open.filter((alert) => alert.owner === 'Operação');
  if (role === 'Manutenção') return open.filter((alert) => alert.owner.includes('Manutenção'));
  if (role === 'Financeiro') return open.filter((alert) => alert.owner.includes('Financeiro'));
  return open.filter((alert) => alert.severity === 'Crítico');
}

function profileMetrics(role: Role, data: Data, visibleAlerts: Alert[], costSummary: ExecutiveSummary | null): Metric[] {
  const open = data.maintenances.filter((item) => item.status !== 'Concluída');
  const current = metrics(data);
  const liveTrips = data.trips.filter((trip) => ['Em andamento', 'Parada'].includes(trip.status)).length;
  const lateTrips = visibleAlerts.filter((alert) => alert.kind === 'Viagem atrasada').length;
  const overdue = visibleAlerts.filter((alert) => alert.kind === 'Manutenção vencida').length;
  const stopped = data.vehicles.filter((vehicle) => vehicle.status === 'Parado').length;
  const diagnostics = visibleAlerts.filter((alert) => alert.owner.includes('Manutenção')).length;
  if (role === 'Operação') return [
    { label: 'Viagens em andamento', value: data.trips.filter((trip) => trip.status === 'Em andamento').length, detail: 'Em deslocamento agora', icon: Route },
    { label: 'Viagens atrasadas', value: lateTrips, detail: 'Prazo excedido e ainda abertas', icon: TriangleAlert },
    { label: 'Ocorrências abertas', value: visibleAlerts.length, detail: 'Atribuídas à Operação', icon: Activity },
    { label: 'Veículos disponíveis', value: data.vehicles.filter((vehicle) => vehicle.status === 'Disponível').length, detail: 'Prontos para alocação', icon: Truck },
  ];
  if (role === 'Manutenção') return [
    { label: 'Revisões vencidas', value: overdue, detail: 'Prioridade técnica', icon: TriangleAlert },
    { label: 'Manutenções pendentes', value: open.length, detail: 'Ordens não concluídas', icon: Wrench },
    { label: 'Veículos parados', value: stopped, detail: 'Indisponíveis para operação', icon: Truck },
    { label: 'Alertas de diagnóstico', value: diagnostics, detail: 'Relacionados à manutenção', icon: Gauge },
  ];
  if (role === 'Financeiro') return [
    { label: 'Custo operacional', value: money(current.cost), detail: 'Combustível, manutenção e pedágios', icon: Wallet },
    { label: 'Custo por km', value: money(current.costKm), detail: `${number(current.km)} km concluídos`, icon: Gauge },
    { label: 'Gasto com abastecimento', value: money(current.fuelCost), detail: 'Abastecimentos registrados', icon: Fuel },
    { label: 'Gasto com manutenção', value: money(current.maintenanceCost), detail: 'Ordens concluídas', icon: Wrench },
  ];
  const vehicles = costSummary?.vehicles ?? data.vehicles.length;
  const available = costSummary?.availableVehicles ?? data.vehicles.filter((vehicle) => vehicle.status === 'Disponível').length;
  return [
    { label: 'Alertas críticos', value: visibleAlerts.length, detail: 'Exigem decisão prioritária', icon: TriangleAlert },
    { label: 'Viagens em andamento', value: costSummary?.liveTrips ?? liveTrips, detail: 'Em deslocamento ou parada', icon: Route },
    { label: 'Disponibilidade da frota', value: vehicles ? `${Math.round(available / vehicles * 100)}%` : '—', detail: `${available} de ${vehicles} veículos disponíveis`, icon: Truck },
    { label: 'Custo operacional', value: money(costSummary?.cost ?? current.cost), detail: 'Histórico registrado', icon: Wallet },
  ];
}

function dayLabel(date: string) { return date.slice(5).split('-').reverse().join('/'); }

export function Dashboard() {
  const { data, role } = useStore();
  const activeRole = role ?? 'Administrador';
  const [executive, setExecutive] = useState<ExecutiveSummary | null>(null);
  const [executiveAlerts, setExecutiveAlerts] = useState<Alert[] | null>(null);
  const [executiveFailed, setExecutiveFailed] = useState(false);
  const [trend, setTrend] = useState<Point[]>([]);
  const [executiveLoading, setExecutiveLoading] = useState(activeRole === 'Diretoria');

  useEffect(() => {
    if (activeRole !== 'Diretoria') return;
    let cancelled = false;
    const end = new Date();
    const periods = Array.from({ length: 6 }, (_, index) => {
      const to = new Date(end);
      to.setDate(end.getDate() - (5 - index) * 7);
      const from = new Date(to);
      from.setDate(to.getDate() - 6);
      return { from: localDate(from), to: localDate(to) };
    });
    Promise.all([
      api<ExecutiveSummary>('/insights/executive'),
      api<Alert[]>('/insights/alerts'),
      Promise.all(periods.map(async (period) => ({ period, result: await api<CostPeriod>(`/insights/metrics?from=${period.from}&to=${period.to}`) }))),
    ]).then(([summary, allAlerts, costs]) => {
      if (cancelled) return;
      setExecutive(summary);
      setExecutiveAlerts(allAlerts);
      const points = costs.map(({ period, result }) => ({ label: `${dayLabel(period.from)}–${dayLabel(period.to)}`, value: result.cost }));
      setTrend(points.some((point) => point.value > 0) ? points : []);
    }).catch(() => {
      if (!cancelled) { setExecutiveAlerts([]); setExecutiveFailed(true); }
    }).finally(() => { if (!cancelled) setExecutiveLoading(false); });
    return () => { cancelled = true; };
  }, [activeRole]);

  const localAlerts = useMemo(() => alerts(data), [data]);
  const alertSource = activeRole === 'Diretoria' && executiveAlerts ? executiveAlerts : localAlerts;
  const openAlerts = alertSource.filter((alert) => !alert.resolvedAt);
  const visibleAlerts = profileAlerts(activeRole, alertSource);
  const bannerAlerts = activeRole === 'Administrador' || activeRole === 'Diretoria' ? openAlerts : visibleAlerts;
  const kpis = profileMetrics(activeRole, data, visibleAlerts, executive);
  const tripsByDay = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const trip of data.trips) {
      if (trip.status === 'Cancelada') continue;
      const day = localDate(new Date(trip.status === 'Concluída' ? trip.arrival : trip.departure));
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }
    return [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ label: dayLabel(date), value }));
  }, [data.trips]);
  const maintenancesByVehicle = useMemo(() => {
    const totals = new Map<string, number>();
    for (const order of data.maintenances) totals.set(order.vehicleId, (totals.get(order.vehicleId) ?? 0) + 1);
    return [...totals].map(([vehicleId, value]) => ({
      label: data.vehicles.find((vehicle) => vehicle.id === vehicleId)?.plate ?? '', value,
    })).filter((point) => point.label).sort((a, b) => b.value - a.value);
  }, [data.maintenances, data.vehicles]);
  const costs = useMemo(() => chartData(data, { from: '', to: '' }).filter((point) => point.total > 0).map((point) => ({ label: dayLabel(point.name), value: point.total })), [data]);
  const costPoints = activeRole === 'Diretoria' ? trend : costs;
  const waitingForExecutive = activeRole === 'Diretoria' && executiveLoading;

  const chart = activeRole === 'Operação'
    ? <ProfileChart title="Viagens por dia" points={tripsByDay} kind="bar" emptyText="Ainda não há viagens registradas." />
    : activeRole === 'Manutenção'
      ? <ProfileChart title="Manutenções por veículo" points={maintenancesByVehicle} kind="bar" emptyText="Ainda não há ordens de manutenção registradas." />
      : <ProfileChart title="Evolução dos custos operacionais" points={costPoints} kind="cost" emptyText={waitingForExecutive ? 'Carregando custos registrados…' : executiveFailed && activeRole === 'Diretoria' ? 'Não foi possível consultar a evolução dos custos.' : 'Ainda não há custos registrados no período.'} />;

  return <>
    <StateBanner alerts={bannerAlerts} loading={waitingForExecutive} unavailable={executiveFailed && activeRole === 'Diretoria'} />
    <PageTitle eyebrow={activeRole.toUpperCase()} title="Visão geral" description={profileCopy[activeRole]} />
    <PriorityList items={visibleAlerts} unavailable={executiveFailed && activeRole === 'Diretoria'} />
    <section className="stats-grid overview-kpis" aria-label="Indicadores do perfil">
      {kpis.slice(0, 4).map((metric) => <Stat key={metric.label} label={metric.label} value={waitingForExecutive ? '…' : executiveFailed && activeRole === 'Diretoria' ? '—' : metric.value} detail={metric.detail} icon={<metric.icon size={20} />} />)}
    </section>
    {chart}
  </>;
}
