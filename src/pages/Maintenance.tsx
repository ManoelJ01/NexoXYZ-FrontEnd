import { useState } from 'react';
import { Plus, Trash2, Wrench } from 'lucide-react';
import { useStore, uid, removeMaintenance } from '../services/store';
import {
  PageTitle,
  Panel,
  Badge,
  Empty,
  Modal,
  SearchBar,
} from '../components/UI';
import {
  RecordForm,
  options,
  localInput,
  type Field,
} from '../components/RecordForm';
import { date, money, number } from '../algorithms/operations';
import type { Maintenance as Order } from '../types';
export function Maintenance() {
  const { data, update, notify, canWrite } = useStore();
  const writable = canWrite('maintenances');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Todos');
  const [create, setCreate] = useState(false);
  const [finish, setFinish] = useState<Order | null>(null);
  const [detail, setDetail] = useState<Order | null>(null);
  async function deleteOrder(order: Order) {
    if (!window.confirm(`Excluir a ordem ${order.id}? ${order.status === 'Concluída' ? 'O custo realizado será removido dos indicadores.' : 'A ordem pendente será removida e os indicadores atualizados.'}`)) return;
    try {
      if (await update((state) => removeMaintenance(state, order.id))) notify('Ordem excluída. Indicadores atualizados.');
    } catch (reason) { notify(reason instanceof Error ? reason.message : 'Não foi possível excluir a ordem.'); }
  }
  const fields: Field[] = [
    {
      key: 'vehicleId',
      label: 'Veículo fora de viagem',
      options: data.vehicles
        .filter(
          (v) =>
            !data.trips.some(
              (t) =>
                t.vehicleId === v.id &&
                ['Em andamento', 'Parada'].includes(t.status),
            ) && v.status !== 'Inativo',
        )
        .map((v) => ({ value: v.id, label: v.plate })),
    },
    {
      key: 'type',
      label: 'Tipo de manutenção',
      options: options(['Preventiva', 'Corretiva']),
    },
    { key: 'description', label: 'Descrição', type: 'textarea', wide: true },
    { key: 'date', label: 'Data prevista', type: 'datetime-local' },
    { key: 'cost', label: 'Custo previsto (R$)', type: 'number', min: 0 },
    {
      key: 'interval',
      label: 'Intervalo após revisão (km)',
      type: 'number',
      min: 1,
    },
  ];
  function save(v: Record<string, string>) {
    const vehicle = data.vehicles.find((x) => x.id === v.vehicleId);
    if (!vehicle)
      throw Error(
        'Não há veículo elegível. Encerre a viagem antes de abrir a manutenção.',
      );
    const item: Order = {
      id: uid('OS'),
      vehicleId: vehicle.id,
      type: v.type as Order['type'],
      description: v.description.trim(),
      date: new Date(v.date).toISOString(),
      km: vehicle.km,
      cost: +v.cost,
      status: 'Aberta',
      interval: +v.interval,
    };
    update((d) => ({
      ...d,
      maintenances: [item, ...d.maintenances],
      vehicles: d.vehicles.map((x) =>
        x.id === vehicle.id ? { ...x, status: 'Em manutenção' } : x,
      ),
    }));
    setCreate(false);
    notify('Ordem aberta. Veículo reservado para manutenção.');
  }
  const rows = data.maintenances
    .filter(
      (o) =>
        `${o.id} ${o.description} ${data.vehicles.find((v) => v.id === o.vehicleId)?.plate}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (status === 'Todos' || o.status === status),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageTitle
        eyebrow="SAÚDE DA FROTA"
        title="Gestão de manutenção"
        description="Antecipe revisões e acompanhe ordens de serviço preventivas e corretivas."
        action={
          <button className="primary" disabled={!writable} onClick={() => setCreate(true)}>
            <Plus size={18} />
            Abrir ordem de serviço
          </button>
        }
      />
      <div className="module-summary">
        <span>
          <Wrench size={20} />
          <strong>
            {data.maintenances.filter((o) => o.status !== 'Concluída').length}
          </strong>{' '}
          ordens pendentes
        </span>
        <span className="small muted">
          Próxima revisão = km da última revisão + intervalo
        </span>
      </div>
      <Panel title="Plano de revisão da frota">
        <div className="revision-grid">
          {data.vehicles
            .filter(
              (v) =>
                v.status !== 'Inativo' &&
                v.lastServiceKm + v.interval - v.km <= data.settings.nearKm,
            )
            .map((v) => (
              <div key={v.id} className="revision-card">
                <strong>{v.plate}</strong>
                <Badge>
                  {v.km >= v.lastServiceKm + v.interval
                    ? 'Revisão vencida'
                    : 'Revisão próxima'}
                </Badge>
                <p>
                  {number(v.km)} km atuais · revisão em{' '}
                  {number(v.lastServiceKm + v.interval)} km
                </p>
                <button className="text-button" disabled={!writable} onClick={() => setCreate(true)}>
                  Programar manutenção
                </button>
              </div>
            ))}
        </div>
        {!data.vehicles.some(
          (v) =>
            v.status !== 'Inativo' &&
            v.lastServiceKm + v.interval - v.km <= data.settings.nearKm,
        ) && <Empty text="Nenhuma revisão próxima ou vencida." />}
      </Panel>
      <div className="section-space" />
      <Panel title="Ordens de serviço">
        <SearchBar search={search} setSearch={setSearch}>
          <select
            aria-label="Filtrar manutenção"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {['Todos', 'Aberta', 'Em andamento', 'Concluída'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </SearchBar>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  'Ordem / veículo',
                  'Manutenção',
                  'Data / quilometragem',
                  'Custo',
                  'Status',
                  'Ações',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong>{o.id}</strong>
                    <small>
                      {data.vehicles.find((v) => v.id === o.vehicleId)?.plate}
                    </small>
                  </td>
                  <td>
                    {o.type}
                    <small>{o.description}</small>
                  </td>
                  <td>
                    {date(o.date)}
                    <small>{number(o.km)} km</small>
                  </td>
                  <td>
                    {money(o.cost)}
                    <small>
                      {o.status === 'Concluída' ? 'Realizado' : 'Previsto'}
                    </small>
                  </td>
                  <td>
                    <Badge>{o.status}</Badge>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="secondary"
                        onClick={() => setDetail(o)}
                      >
                        Histórico
                      </button>
                      {writable && o.status === 'Aberta' && (
                        <button
                          className="secondary"
                          onClick={() => {
                            update((d) => ({
                              ...d,
                              maintenances: d.maintenances.map((x) =>
                                x.id === o.id
                                  ? { ...x, status: 'Em andamento' }
                                  : x,
                              ),
                            }));
                            notify('Manutenção iniciada.');
                          }}
                        >
                          Iniciar
                        </button>
                      )}
                      {writable && o.status !== 'Concluída' && (
                        <button
                          className="primary"
                          onClick={() => setFinish(o)}
                        >
                          Finalizar
                        </button>
                      )}
                      {writable && <button type="button" className="danger-button" title="Excluir ordem de manutenção" aria-label={`Excluir ordem ${o.id}`} disabled={o.status !== 'Concluída' && !data.maintenances.some((other) => other.id !== o.id && other.vehicleId === o.vehicleId && other.status !== 'Concluída') && !canWrite('vehicles')} onClick={() => void deleteOrder(o)}><Trash2 size={15}/></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty />}
      </Panel>
      {create && (
        <Modal title="Abrir ordem de serviço" onClose={() => setCreate(false)}>
          <RecordForm
            fields={fields}
            initial={{
              type: 'Preventiva',
              date: localInput(new Date().toISOString()),
              cost: '',
              interval: 20000,
            }}
            onSave={save}
            onCancel={() => setCreate(false)}
          />
        </Modal>
      )}
      {finish && (
        <Modal title={`Finalizar ${finish.id}`} onClose={() => setFinish(null)}>
          <p className="muted small modal-intro">
            Confirme o custo e a quilometragem. Atualize a revisão apenas se o
            serviço incluir a revisão completa.
          </p>
          <RecordForm
            fields={[
              {
                key: 'km',
                label: 'Km do serviço',
                type: 'number',
                min: data.vehicles.find((v) => v.id === finish.vehicleId)!.km,
              },
              {
                key: 'cost',
                label: 'Custo realizado (R$)',
                type: 'number',
                min: 0,
              },
              {
                key: 'interval',
                label: 'Novo intervalo de revisão (km)',
                type: 'number',
                min: 1,
              },
              {
                key: 'review',
                label: 'Atualizar revisão preventiva?',
                options: [
                  { value: 'true', label: 'Sim, revisão completa realizada' },
                  { value: 'false', label: 'Não, apenas reparo pontual' },
                ],
              },
            ]}
            initial={{
              km: data.vehicles.find((v) => v.id === finish.vehicleId)!.km,
              cost: finish.cost,
              interval: finish.interval,
              review: finish.type === 'Preventiva' ? 'true' : 'false',
            }}
            submit="Confirmar conclusão"
            onCancel={() => setFinish(null)}
            onSave={(v) => {
              update((d) => ({
                ...d,
                maintenances: d.maintenances.map((o) =>
                  o.id === finish.id
                    ? {
                        ...o,
                        status: 'Concluída',
                        date: new Date().toISOString(),
                        km: +v.km,
                        cost: +v.cost,
                        interval: +v.interval,
                      }
                    : o,
                ),
                vehicles: d.vehicles.map((vehicle) =>
                  vehicle.id === finish.vehicleId
                    ? {
                        ...vehicle,
                        km: +v.km,
                        status: d.maintenances.some(
                          (o) =>
                            o.vehicleId === vehicle.id &&
                            o.id !== finish.id &&
                            o.status !== 'Concluída',
                        )
                          ? 'Em manutenção'
                          : 'Disponível',
                        lastServiceKm:
                          v.review === 'true' ? +v.km : vehicle.lastServiceKm,
                        interval:
                          v.review === 'true' ? +v.interval : vehicle.interval,
                      }
                    : vehicle,
                ),
              }));
              setFinish(null);
              notify('Manutenção concluída. Frota e alertas atualizados.');
            }}
          />
        </Modal>
      )}
      {detail && (
        <Modal
          title={`Histórico técnico · ${data.vehicles.find((v) => v.id === detail.vehicleId)?.plate}`}
          onClose={() => setDetail(null)}
        >
          {data.maintenances
            .filter((o) => o.vehicleId === detail.vehicleId)
            .map((o) => (
              <div key={o.id} className="history-item">
                <strong>
                  {o.id} · {o.type}
                </strong>{' '}
                <Badge>{o.status}</Badge>
                <br />
                {o.description}
                <br />
                <span>
                  {date(o.date)} · {number(o.km)} km · {money(o.cost)}
                </span>
              </div>
            ))}
          <p className="muted small footnote">
            Falhas recorrentes:{' '}
            {Object.entries(
              data.maintenances
                .filter(
                  (o) =>
                    o.vehicleId === detail.vehicleId && o.type === 'Corretiva',
                )
                .reduce(
                  (acc, o) => ({
                    ...acc,
                    [o.description]: (acc[o.description] || 0) + 1,
                  }),
                  {} as Record<string, number>,
                ),
            )
              .filter(([, n]) => n > 1)
              .map(([s, n]) => `${s} (${n} ocorrências)`)
              .join('; ') || 'Não identificadas nos registros disponíveis.'}
          </p>
        </Modal>
      )}
    </>
  );
}
