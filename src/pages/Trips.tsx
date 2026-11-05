import { useEffect, useState } from 'react';
import { Plus, Route, Trash2 } from 'lucide-react';
import { useStore, uid, changeTrip, removeTrip } from '../services/store';
import { api } from '../services/api';
import {
  PageTitle,
  Panel,
  Badge,
  Empty,
  Modal,
  SearchBar,
} from '../components/UI';
import { RecordForm, localInput, type Field } from '../components/RecordForm';
import { date, late, money, number, stoppedHours } from '../algorithms/operations';
import type { RoutePlan, Trip, TripStatus } from '../types';
export function Trips() {
  const { data, update, notify, canWrite } = useStore();
  const writable = canWrite('trips');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Todos');
  const [create, setCreate] = useState(false);
  const [detail, setDetail] = useState<Trip | null>(null);
  const [finish, setFinish] = useState<Trip | null>(null);
  const [editTrip, setEditTrip] = useState<Trip | null>(null);
  const [cancel, setCancel] = useState<Trip | null>(null);
  const [actionError, setActionError] = useState('');
  const [routeEstimates, setRouteEstimates] = useState<RoutePlan[]>([]);
  useEffect(() => {
    let active = true;
    api<RoutePlan[]>('/routes').then((routes) => { if (active) setRouteEstimates(routes); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const fields: Field[] = [
    { key: 'origin', label: 'Origem' },
    { key: 'destination', label: 'Destino' },
    {
      key: 'vehicleId',
      label: 'Veículo disponível',
      options: data.vehicles
        .filter((v) => v.status === 'Disponível')
        .map((v) => ({ value: v.id, label: `${v.plate} · ${v.model}` })),
    },
    {
      key: 'driverId',
      label: 'Motorista disponível',
      options: data.drivers
        .filter(
          (d) =>
            d.active &&
            !data.trips.some(
              (t) =>
                t.driverId === d.id &&
                ['Em andamento', 'Parada'].includes(t.status),
            ),
        )
        .map((d) => ({ value: d.id, label: d.name })),
    },
    { key: 'departure', label: 'Saída planejada', type: 'datetime-local' },
    { key: 'expected', label: 'Chegada prevista', type: 'datetime-local' },
  ];
  async function save(v: Record<string, string>) {
    if (!v.vehicleId || !v.driverId)
      throw Error('Cadastre um veículo e motorista disponíveis.');
    if (new Date(v.expected) <= new Date(v.departure))
      throw Error('A previsão de chegada deve ser posterior à saída.');
    const vehicle = data.vehicles.find((x) => x.id === v.vehicleId)!;
    const id = editTrip?.id ?? uid('VG');
    const t: Trip = {
      ...(editTrip ?? {} as Trip),
      id,
      origin: v.origin.trim(),
      destination: v.destination.trim(),
      vehicleId: v.vehicleId,
      fuelType: vehicle.fuel,
      driverId: v.driverId,
      departure: new Date(v.departure).toISOString(),
      expected: new Date(v.expected).toISOString(),
      arrival: '',
      startKm: vehicle.km,
      endKm: 0,
      status: 'Planejada',
      stoppedAt: '',
      stops: [],
      consumedLiters: 0,
      tolls: editTrip?.tolls ?? 0,
    };
    const saved = await update((d) => ({ ...d, trips: editTrip
      ? d.trips.map((existing) => existing.id === id ? t : existing)
      : [t, ...d.trips] }));
    if (!saved) throw Error('A viagem não foi salva no servidor. Tente novamente.');
    setCreate(false);
    setEditTrip(null);
    notify(editTrip ? 'Viagem atualizada. Rota e pedágio serão sincronizados.' : 'Viagem salva. Rota e pedágio serão calculados em segundo plano.');
    void api<RoutePlan>(`/routes/trips/${encodeURIComponent(id)}/estimate`, { method: 'POST' })
      .then(async (route) => {
        setRouteEstimates((previous) => [route, ...previous.filter((item) => item.id !== route.id)]);
        const estimateSaved = await update((d) => ({ ...d, trips: d.trips.map((trip) =>
          trip.id === id ? { ...trip, tolls: route.tollTotal ?? 0 } : trip) }));
        if (!estimateSaved) notify('A rota foi calculada, mas o resumo financeiro não pôde ser sincronizado.');
      })
      .catch((reason) => notify(reason instanceof Error ? `Viagem salva; rota pendente: ${reason.message}` : 'Viagem salva; cálculo da rota pendente.'));
  }
  function change(t: Trip, next: TripStatus) {
    try {
      const result = changeTrip(data, t.id, next);
      update(() => result);
      setActionError('');
      notify(`Viagem ${t.id}: ${next.toLowerCase()}.`);
    } catch (e) {
      setActionError((e as Error).message);
    }
  }
  async function deleteTrip(trip: Trip) {
    const active = ['Em andamento', 'Parada'].includes(trip.status);
    if (active) { setActionError('Encerre ou retome a viagem ativa antes de excluí-la.'); return; }
    if (!window.confirm(`Excluir a viagem ${trip.id}? Ela será removida do histórico e deixará de contar nos indicadores.`)) return;
    try {
      if (await update((state) => removeTrip(state, trip.id))) notify('Viagem excluída. Indicadores atualizados.');
      setActionError('');
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Não foi possível excluir a viagem.'); }
  }
  const rows = data.trips.filter((t) => {
    const vehicle = data.vehicles.find((v) => v.id === t.vehicleId);
    return (
      `${t.id} ${t.origin} ${t.destination} ${vehicle?.plate} ${data.drivers.find((d) => d.id === t.driverId)?.name}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (status === 'Todos' ||
        (status === 'Atrasadas' && late(t)) ||
        t.status === status)
    );
  });
  return (
    <>
      <PageTitle
        eyebrow="CONTROLE DE ENTREGAS"
        title="Gestão de viagens"
        description="Planeje, acompanhe e conclua entregas com prazos e recursos conectados."
        action={
          <button className="primary" disabled={!writable} onClick={() => setCreate(true)}>
            <Plus size={18} />
            Criar viagem
          </button>
        }
      />
      <div className="module-summary">
        <span>
          <Route size={20} />
          <strong>
            {
              data.trips.filter((t) =>
                ['Em andamento', 'Parada'].includes(t.status),
              ).length
            }
          </strong>{' '}
          viagens ativas
        </span>
        <span>
          <Badge>{data.trips.filter((t) => late(t)).length} atrasadas</Badge>
        </span>
      </div>
      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
      <Panel title="Viagens e entregas">
        <SearchBar search={search} setSearch={setSearch}>
          <select
            aria-label="Filtrar viagens"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {[
              'Todos',
              'Planejada',
              'Em andamento',
              'Parada',
              'Concluída',
              'Cancelada',
              'Atrasadas',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </SearchBar>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  'Viagem / trajeto',
                  'Pedágio previsto',
                  'Veículo / motorista',
                  'Previsão de chegada',
                  'Status',
                  'Ações',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.id}</strong>
                    <small>
                      {t.origin} → {t.destination}
                    </small>
                  </td>
                  <td>
                    {(() => {
                      const estimate = routeEstimates.find((item) => item.linkedTripId === t.id);
                      return estimate?.tollStatus === 'ESTIMATED'
                        ? <><strong>{money(estimate.tollTotal ?? 0)}</strong><small>Estimativa interna; tarifa oficial não consultada.</small></>
                        : <small>{estimate?.estimateMessage ?? 'Rota e pedágio pendentes'}</small>;
                    })()}
                  </td>
                  <td>
                    {data.vehicles.find((v) => v.id === t.vehicleId)?.plate}
                    <small>
                      {data.drivers.find((d) => d.id === t.driverId)?.name}
                    </small>
                  </td>
                  <td>
                    {date(t.expected)}
                    <small>Saída: {date(t.departure)}</small>
                  </td>
                  <td>
                    <Badge>{t.status}</Badge>
                    {late(t) && (
                      <div style={{ marginTop: 6 }}>
                        <Badge>Atrasada</Badge>
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="secondary"
                        onClick={() => setDetail(t)}
                      >
                        Detalhes
                      </button>
                      {writable && t.status === 'Planejada' && (
                        <>
                          <button className="secondary" onClick={() => setEditTrip(t)}>Editar</button>
                          <button
                            className="primary"
                            onClick={() => change(t, 'Em andamento')}
                          >
                            Iniciar
                          </button>
                          <button
                            className="secondary"
                            onClick={() => setCancel(t)}
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                      {writable && t.status === 'Em andamento' && (
                        <button
                          className="secondary"
                          onClick={() => change(t, 'Parada')}
                        >
                          Parar
                        </button>
                      )}
                      {writable && t.status === 'Parada' && (
                        <button
                          className="secondary"
                          onClick={() => change(t, 'Em andamento')}
                        >
                          Retomar
                        </button>
                      )}
                      {writable && ['Em andamento', 'Parada'].includes(t.status) && (
                        <button
                          className="primary"
                          onClick={() => setFinish(t)}
                        >
                          Encerrar
                        </button>
                      )}
                      {writable && !['Em andamento', 'Parada'].includes(t.status) && <button type="button" className="danger-button" title="Excluir viagem" aria-label={`Excluir viagem ${t.id}`} disabled={data.history.some((alert) => alert.tripId === t.id) && !canWrite('alerts')} onClick={() => void deleteTrip(t)}><Trash2 size={15}/></button>}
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
        <Modal title="Criar viagem" onClose={() => setCreate(false)}>
          <p className="muted small modal-intro">
            A quilometragem inicial será atualizada ao iniciar a viagem. A
            atribuição é validada novamente no início.
          </p>
          <RecordForm
            fields={fields}
            initial={{
              departure: localInput(new Date().toISOString()),
              expected: localInput(
                new Date(Date.now() + 86400000).toISOString(),
              ),
            }}
            onSave={save}
            onCancel={() => setCreate(false)}
          />
        </Modal>
      )}
      {editTrip && (
        <Modal title={`Editar viagem ${editTrip.id}`} onClose={() => setEditTrip(null)}>
          <p className="muted small modal-intro">A alteração da origem, destino ou caminhão atualiza a rota e a estimativa associadas.</p>
          <RecordForm fields={fields} initial={{ origin: editTrip.origin, destination: editTrip.destination, vehicleId: editTrip.vehicleId, driverId: editTrip.driverId, departure: localInput(editTrip.departure), expected: localInput(editTrip.expected) }} onSave={save} onCancel={() => setEditTrip(null)} submit="Salvar e atualizar rota" />
        </Modal>
      )}
      {finish && (
        <Modal title={`Encerrar ${finish.id}`} onClose={() => setFinish(null)}>
          <p className="muted small modal-intro">
            Km inicial: {number(finish.startKm)}. Informe o consumo efetivo
            registrado, e não apenas o volume de um abastecimento.
          </p>
          <RecordForm
            fields={[
              {
                key: 'endKm',
                label: 'Quilometragem final',
                type: 'number',
                min: finish.startKm + 1,
              },
              {
                key: 'consumed',
                label: 'Litros efetivamente consumidos',
                type: 'number',
                min: 0.01,
              },
            ]}
            initial={{ endKm: '', consumed: '' }}
            onCancel={() => setFinish(null)}
            submit="Confirmar encerramento"
            onSave={(v) => {
              const result = changeTrip(
                data,
                finish.id,
                'Concluída',
                new Date(),
                +v.endKm,
                +v.consumed,
              );
              update(() => result);
              notify(
                'Viagem concluída. Veículo disponível e indicadores atualizados.',
              );
              setFinish(null);
            }}
          />
        </Modal>
      )}
      {cancel && (
        <Modal
          title="Cancelar viagem planejada?"
          onClose={() => setCancel(null)}
        >
          <p className="muted">
            A viagem {cancel.id} ficará no histórico como cancelada.
          </p>
          <div className="form-actions">
            <button className="secondary" onClick={() => setCancel(null)}>
              Voltar
            </button>
            <button
              className="danger"
              onClick={() => {
                change(cancel, 'Cancelada');
                setCancel(null);
              }}
            >
              Confirmar cancelamento
            </button>
          </div>
        </Modal>
      )}
      {detail && (
        <Modal
          title={`${detail.id} · Histórico da viagem`}
          onClose={() => setDetail(null)}
        >
          <div className="details-grid">
            {[
              ['Trajeto', `${detail.origin} → ${detail.destination}`],
              [
                'Motorista',
                data.drivers.find((d) => d.id === detail.driverId)?.name,
              ],
              ['Saída', date(detail.departure)],
              ['Chegada prevista', date(detail.expected)],
              ['Chegada real', date(detail.arrival)],
              [
                'Quilometragem',
                `${number(detail.startKm)} → ${detail.endKm ? number(detail.endKm) : '—'}`,
              ],
              ['Tempo parado', `${number(stoppedHours(detail), 1)} h`],
              ['Consumo efetivo', `${detail.consumedLiters || '—'} L`],
            ].map(([label, value]) => (
              <div className="detail-item" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <h3 className="section-heading">Paradas registradas</h3>
          {detail.stops.map((s, i) => (
            <div className="history-item" key={i}>
              {date(s.start)} → {s.end ? date(s.end) : 'Em parada'}
              <br />
              <span>{s.reason}</span>
            </div>
          ))}
          {!detail.stops.length && <Empty text="Sem paradas registradas." />}
        </Modal>
      )}
    </>
  );
}
