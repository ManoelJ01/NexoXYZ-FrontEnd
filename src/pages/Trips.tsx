import { useState } from 'react';
import { Plus, Route } from 'lucide-react';
import { useStore, uid, changeTrip } from '../services/store';
import {
  PageTitle,
  Panel,
  Badge,
  Empty,
  Modal,
  SearchBar,
} from '../components/UI';
import { RecordForm, localInput, type Field } from '../components/RecordForm';
import { date, late, number, stoppedHours } from '../algorithms/operations';
import type { Trip, TripStatus } from '../types';
export function Trips() {
  const { data, update, notify, canWrite } = useStore();
  const writable = canWrite('trips');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Todos');
  const [create, setCreate] = useState(false);
  const [detail, setDetail] = useState<Trip | null>(null);
  const [finish, setFinish] = useState<Trip | null>(null);
  const [cancel, setCancel] = useState<Trip | null>(null);
  const [actionError, setActionError] = useState('');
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
    { key: 'tolls', label: 'Pedágio previsto (R$)', type: 'number', min: 0 },
  ];
  function save(v: Record<string, string>) {
    if (!v.vehicleId || !v.driverId)
      throw Error('Cadastre um veículo e motorista disponíveis.');
    if (new Date(v.expected) <= new Date(v.departure))
      throw Error('A previsão de chegada deve ser posterior à saída.');
    const vehicle = data.vehicles.find((x) => x.id === v.vehicleId)!;
    const t: Trip = {
      id: uid('VG'),
      origin: v.origin.trim(),
      destination: v.destination.trim(),
      vehicleId: v.vehicleId,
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
      tolls: +v.tolls,
    };
    update((d) => ({ ...d, trips: [t, ...d.trips] }));
    setCreate(false);
    notify('Viagem planejada. Inicie quando o veículo estiver pronto.');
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
              tolls: 0,
            }}
            onSave={save}
            onCancel={() => setCreate(false)}
          />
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
            initial={{
              endKm:
                Math.max(
                  data.vehicles.find((v) => v.id === finish.vehicleId)!.km,
                  finish.startKm,
                ) + 450,
              consumed: 140,
            }}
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
