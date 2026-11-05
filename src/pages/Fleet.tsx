import { useState } from 'react';
import { Plus, Trash2, Truck, Users } from 'lucide-react';
import { useStore, uid, removeDriver, removeVehicle } from '../services/store';
import { api } from '../services/api';
import {
  PageTitle,
  Panel,
  Badge,
  Empty,
  Modal,
  SearchBar,
} from '../components/UI';
import { RecordForm, options, type Field } from '../components/RecordForm';
import { alerts, date, number, money } from '../algorithms/operations';
import type { RoutePlan, Vehicle, Driver } from '../types';
const statuses = [
  'Disponível',
  'Em viagem',
  'Parado',
  'Em manutenção',
  'Inativo',
];
export function Fleet({ drivers = false }: { drivers?: boolean }) {
  const { data, update, notify, canWrite } = useStore();
  const writable = canWrite(drivers ? 'drivers' : 'vehicles');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Todos');
  const [edit, setEdit] = useState<Vehicle | Driver | 'new' | null>(null);
  const [detail, setDetail] = useState<Vehicle | Driver | null>(null);
  const [error, setError] = useState('');
  function canDeleteDriver(driver: Driver) {
    const tripIds = new Set(data.trips.filter((trip) => trip.driverId === driver.id).map((trip) => trip.id));
    return writable && (!tripIds.size || canWrite('trips')) &&
      (!data.history.some((alert) => !!alert.tripId && tripIds.has(alert.tripId)) || canWrite('alerts'));
  }
  function canDeleteVehicle(vehicle: Vehicle) {
    const trips = data.trips.filter((trip) => trip.vehicleId === vehicle.id);
    const tripIds = new Set(trips.map((trip) => trip.id));
    return writable && (!trips.length || canWrite('trips')) &&
      (!data.fuels.some((fuel) => fuel.vehicleId === vehicle.id) || canWrite('fuels')) &&
      (!data.maintenances.some((order) => order.vehicleId === vehicle.id) || canWrite('maintenances')) &&
      (!data.drivers.some((driver) => driver.vehicleId === vehicle.id) || canWrite('drivers')) &&
      (!data.history.some((alert) => alert.vehicleId === vehicle.id || (!!alert.tripId && tripIds.has(alert.tripId))) || canWrite('alerts'));
  }
  async function deleteDriver(driver: Driver) {
    const trips = data.trips.filter((trip) => trip.driverId === driver.id).length;
    if (!window.confirm(`Excluir o motorista ${driver.name}? Os registros das ${trips} viagem(ns) associadas também serão removidos dos indicadores.`)) return;
    try {
      if (await update((state) => removeDriver(state, driver.id))) notify('Motorista e registros de viagens associados excluídos. Indicadores atualizados.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível excluir o motorista.'); }
  }
  async function deleteVehicle(vehicle: Vehicle) {
    if (!window.confirm(`Excluir o veículo ${vehicle.plate}? Viagens, abastecimentos, manutenções e alertas associados serão removidos dos indicadores. Motoristas serão mantidos sem vínculo.`)) return;
    try {
      if (await update((state) => removeVehicle(state, vehicle.id))) notify('Veículo e registros associados excluídos. Indicadores atualizados.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível excluir o veículo.'); }
  }
  const vehicleFields: Field[] = [
    { key: 'plate', label: 'Placa' },
    { key: 'model', label: 'Modelo' },
    {
      key: 'year',
      label: 'Ano',
      type: 'number',
      min: 1980,
      max: new Date().getFullYear() + 1,
    },
    { key: 'km', label: 'Quilometragem atual', type: 'number', min: 0 },
    {
      key: 'fuel',
      label: 'Combustível',
      options: options(['Diesel S10', 'Diesel S500', 'Gasolina', 'Etanol']),
    },
    {
      key: 'reference',
      label: 'Consumo de referência (km/L)',
      type: 'number',
      min: 0.1,
    },
    {
      key: 'status',
      label: 'Status operacional',
      options: options(edit === 'new' ? ['Disponível', 'Inativo'] : statuses),
    },
    {
      key: 'lastServiceKm',
      label: 'Km da última revisão',
      type: 'number',
      min: 0,
    },
    {
      key: 'interval',
      label: 'Intervalo de revisão (km)',
      type: 'number',
      min: 1,
    },
    { key: 'city', label: 'Cidade base (opcional)', required: false },
    {
      key: 'axleCount', label: 'Quantidade de eixos para estimativa de pedágio', required: false,
      options: [{ value: '', label: 'Não informado' }, ...Array.from({ length: 9 }, (_, i) => ({ value: String(i + 2), label: `${i + 2} eixos` }))],
    },
  ];
  const driverFields: Field[] = [
    { key: 'name', label: 'Nome' },
    { key: 'document', label: 'Documento' },
    { key: 'contact', label: 'Contato' },
    {
      key: 'active',
      label: 'Situação',
      options: [
        { value: 'true', label: 'Ativo' },
        { value: 'false', label: 'Inativo' },
      ],
    },
    {
      key: 'vehicleId',
      label: 'Veículo associado',
      required: false,
      options: [
        { value: '', label: 'Sem veículo' },
        ...data.vehicles.map((v) => ({ value: v.id, label: v.plate })),
      ],
    },
  ];
  const initial: Record<string, string | number> =
    edit && edit !== 'new'
      ? Object.fromEntries(
          Object.entries(edit).map(([k, v]) => [
            k,
            typeof v === 'boolean' ? String(v) : v,
          ]),
        )
      : drivers
        ? { active: 'true', vehicleId: '' }
        : {
            year: 2024,
            km: 0,
            fuel: 'Diesel S10',
            reference: 3.5,
            status: 'Disponível',
            lastServiceKm: 0,
            interval: 20000,
            city: '',
            lat: null,
            lng: null,
            axleCount: '',
          };
  async function save(values: Record<string, string>) {
    if (drivers) {
      if (
        data.drivers.some(
          (d) =>
            d.document === values.document &&
            d.id !== (edit !== 'new' && edit ? edit.id : ''),
        )
      )
        throw Error('Documento ja cadastrado.');
      const current = edit && edit !== 'new' ? edit.id : uid('M');
      if (
        values.active === 'false' &&
        data.trips.some(
          (t) =>
            t.driverId === current &&
            ['Em andamento', 'Parada'].includes(t.status),
        )
      )
        throw Error('Encerre a viagem ativa antes de inativar o motorista.');
      const item: Driver = {
        id: current,
        name: values.name.trim(),
        document: values.document.trim(),
        contact: values.contact.trim(),
        active: values.active === 'true',
        vehicleId: values.vehicleId,
      };
      const persisted = await update((d) => ({
        ...d,
        drivers:
          edit === 'new'
            ? [...d.drivers, item]
            : d.drivers.map((v) => (v.id === item.id ? item : v)),
      }));
      if (!persisted) throw Error('O cadastro do motorista não foi salvo.');
    } else {
      const current = edit && edit !== 'new' ? edit.id : uid('V');
      const plate = values.plate.trim().toUpperCase();
      if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate.replace('-', '')))
        throw Error('Use uma placa no formato ABC1D23 ou ABC-1234.');
      if (
        data.vehicles.some(
          (v) =>
            v.plate.replace('-', '') === plate.replace('-', '') &&
            v.id !== current,
        )
      )
        throw Error('Placa já cadastrada.');
      if (Number(values.lastServiceKm) > Number(values.km))
        throw Error(
          'Km da última revisão deve ser menor ou igual ao km atual.',
        );
      const previous = data.vehicles.find((v) => v.id === current);
      if (previous && Number(values.km) < previous.km)
        throw Error('A quilometragem atual não pode retroceder.');
      const trip = data.trips.find(
        (t) =>
          t.vehicleId === current &&
          ['Em andamento', 'Parada'].includes(t.status),
      );
      if (
        trip &&
        values.status !== (trip.status === 'Parada' ? 'Parado' : 'Em viagem')
      )
        throw Error(
          'Atualize o status pela viagem ativa para preservar a consistência.',
        );
      if (!trip && ['Em viagem', 'Parado'].includes(values.status))
        throw Error('Inicie ou pare uma viagem para usar esse status.');
      if (
        data.maintenances.some(
          (o) => o.vehicleId === current && o.status !== 'Concluída',
        ) &&
        values.status !== 'Em manutenção'
      )
        throw Error(
          'Finalize as ordens de serviço antes de liberar o veículo.',
        );
      if (
        values.status === 'Em manutenção' &&
        !data.maintenances.some(
          (o) => o.vehicleId === current && o.status !== 'Concluída',
        )
      )
        throw Error(
          'Abra uma ordem no módulo de manutenção para usar esse status.',
        );
      const item: Vehicle = {
        id: current,
        plate,
        model: values.model.trim(),
        year: +values.year,
        km: +values.km,
        fuel: values.fuel,
        reference: +values.reference,
        status: values.status as Vehicle['status'],
        lastServiceKm: +values.lastServiceKm,
        interval: +values.interval,
        city: (values.city ?? '').trim(),
        lat: previous?.lat ?? null,
        lng: previous?.lng ?? null,
        axleCount: values.axleCount ? +values.axleCount : null,
      };
      const persisted = await update((d) => ({
        ...d,
        vehicles:
          edit === 'new'
            ? [...d.vehicles, item]
            : d.vehicles.map((v) => (v.id === item.id ? item : v)),
      }));
      if (!persisted) throw Error('O cadastro do caminhão não foi salvo.');
      if (previous && previous.axleCount !== item.axleCount) {
        const affectedTrips = data.trips.filter((trip) => trip.vehicleId === current && ['Planejada', 'Em andamento', 'Parada'].includes(trip.status));
        for (const trip of affectedTrips) {
          try {
            const route = await api<RoutePlan>(`/routes/trips/${encodeURIComponent(trip.id)}/estimate`, { method: 'POST' });
            await update((d) => ({ ...d, trips: d.trips.map((entry) => entry.id === trip.id ? { ...entry, tolls: route.tollTotal ?? 0 } : entry) }));
          } catch { notify(`Caminhão salvo. A estimativa de pedágio da viagem ${trip.id} permanece pendente.`); }
        }
      }
    }
    setEdit(null);
    notify(
      drivers ? 'Motorista salvo.' : 'Veículo salvo. Indicadores atualizados.',
    );
  }
  const rows = drivers
    ? data.drivers.filter(
        (d) =>
          `${d.name} ${d.document} ${d.contact}`
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (status === 'Todos' || (d.active ? 'Ativo' : 'Inativo') === status),
      )
    : data.vehicles.filter(
        (v) =>
          `${v.plate} ${v.model} ${v.city}`
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (status === 'Todos' || v.status === status),
      );
  return (
    <>
      <PageTitle
        eyebrow="RECURSOS DA OPERAÇÃO"
        title={drivers ? 'Motoristas' : 'Gestão de frota'}
        description={
          drivers
            ? 'Organize os profissionais e consulte suas viagens atribuídas.'
            : 'Controle disponibilidade, histórico e condição técnica dos veículos.'
        }
        action={
          <button className="primary" disabled={!writable} onClick={() => setEdit('new')}>
            <Plus size={18} />
            {drivers ? 'Cadastrar motorista' : 'Cadastrar veículo'}
          </button>
        }
      />
      <div className="module-summary">
        <span>
          {drivers ? <Users size={20} /> : <Truck size={20} />}
          <strong>{rows.length}</strong> {drivers ? 'motoristas' : 'veículos'}{' '}
          encontrados
        </span>
        <span className="muted small">
          Dados cadastradosícios · Alterações salvas no servidor
        </span>
      </div>
      <Panel title={drivers ? 'Equipe de motoristas' : 'Veículos da frota'}>
        <SearchBar search={search} setSearch={setSearch}>
          <select
            aria-label="Filtrar por status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {['Todos', ...(drivers ? ['Ativo', 'Inativo'] : statuses)].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </SearchBar>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {(drivers
                  ? [
                      'Motorista / documento',
                      'Contato',
                      'Veículo',
                      'Viagem ativa',
                      'Situação',
                      'Ações',
                    ]
                  : [
                      'Veículo / modelo',
                      'Cidade base',
                      'Quilometragem',
                      'Próxima revisão',
                      'Status',
                      'Ações',
                    ]
                ).map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                if (drivers) {
                  const d = row as Driver;
                  const trip = data.trips.find(
                    (t) =>
                      t.driverId === d.id &&
                      ['Em andamento', 'Parada'].includes(t.status),
                  );
                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.name}</strong>
                        <small>{d.document}</small>
                      </td>
                      <td>{d.contact}</td>
                      <td>
                        {data.vehicles.find((v) => v.id === d.vehicleId)
                          ?.plate || '—'}
                      </td>
                      <td>{trip?.id || 'Sem viagem ativa'}</td>
                      <td>
                        <Badge>{d.active ? 'Ativo' : 'Inativo'}</Badge>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="secondary"
                            onClick={() => setDetail(d)}
                          >
                            Histórico
                          </button>
                          <button
                            className="secondary"
                            disabled={!writable}
                            onClick={() => setEdit(d)}
                          >
                            Editar
                          </button>
                          {writable && <button type="button" className="danger-button" title="Excluir motorista e viagens associadas" aria-label={`Excluir motorista ${d.name}`} disabled={!canDeleteDriver(d)} onClick={() => void deleteDriver(d)}><Trash2 size={15}/></button>}
                        </div>
                      </td>
                    </tr>
                  );
                }
                const v = row as Vehicle;
                const remaining = v.lastServiceKm + v.interval - v.km;
                return (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.plate}</strong>
                      <small>
                        {v.model} · {v.year}
                      </small>
                    </td>
                    <td>{v.city}</td>
                    <td>{number(v.km)} km</td>
                    <td>
                      <strong>{number(v.lastServiceKm + v.interval)} km</strong>
                      <small className={remaining <= 0 ? 'red-text' : ''}>
                        {remaining <= 0
                          ? 'Vencida'
                          : `Em ${number(remaining)} km`}
                      </small>
                    </td>
                    <td>
                      <Badge>{v.status}</Badge>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          className="secondary"
                          onClick={() => setDetail(v)}
                        >
                          Detalhes
                        </button>
                        <button
                          className="secondary"
                          disabled={!writable}
                          onClick={() => setEdit(v)}
                        >
                          Editar
                        </button>
                        {writable && <button type="button" className="danger-button" title="Excluir veículo e registros associados" aria-label={`Excluir veículo ${v.plate}`} disabled={!canDeleteVehicle(v)} onClick={() => void deleteVehicle(v)}><Trash2 size={15}/></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty />}
      </Panel>
      {edit && (
        <Modal
          title={`${edit === 'new' ? 'Cadastrar' : 'Editar'} ${drivers ? 'motorista' : 'veículo'}`}
          onClose={() => setEdit(null)}
        >
          <RecordForm
            fields={drivers ? driverFields : vehicleFields}
            initial={initial}
            onSave={save}
            onCancel={() => setEdit(null)}
          />
        </Modal>
      )}
      {detail && (
        <Modal
          title={drivers ? (detail as Driver).name : (detail as Vehicle).plate}
          onClose={() => setDetail(null)}
        >
          {!drivers && (
            <div className="details-grid">
              {[
                ['Modelo', (detail as Vehicle).model],
                ['Combustível', (detail as Vehicle).fuel],
                [
                  'Consumo de referência',
                  `${(detail as Vehicle).reference} km/L`,
                ],
                ['Cidade base', (detail as Vehicle).city || 'Não informada'],
                ['Rastreamento GPS', 'Sem dados de rastreamento'],
              ].map(([label, value]) => (
                <div className="detail-item" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          )}
          <h3 className="section-heading">Histórico de viagens</h3>
          {data.trips
            .filter((t) =>
              drivers ? t.driverId === detail.id : t.vehicleId === detail.id,
            )
            .map((t) => (
              <div className="history-item" key={t.id}>
                <strong>
                  {t.id} · {t.origin} → {t.destination}
                </strong>
                <br />
                <span>{date(t.departure)} · </span>
                <Badge>{t.status}</Badge>
              </div>
            ))}
          {!data.trips.some((t) =>
            drivers ? t.driverId === detail.id : t.vehicleId === detail.id,
          ) && <Empty text="Sem viagens atribuídas." />}
          {!drivers && (
            <>
              <h3 className="section-heading">Manutenções e abastecimentos</h3>
              {data.maintenances
                .filter((o) => o.vehicleId === detail.id)
                .map((o) => (
                  <div key={o.id} className="history-item">
                    {o.id} · {o.description} · {money(o.cost)}{' '}
                    <Badge>{o.status}</Badge>
                  </div>
                ))}
              {data.fuels
                .filter((f) => f.vehicleId === detail.id)
                .map((f) => (
                  <div className="history-item" key={f.id}>
                    {date(f.date)} · {f.liters} L · {money(f.cost)}
                  </div>
                ))}
              <h3 className="section-heading">Diagnósticos</h3>
              {alerts(data)
                .filter((a) => a.vehicleId === detail.id && !a.resolvedAt)
                .map((a) => (
                  <div className="history-item" key={a.id}>
                    <Badge>{a.severity}</Badge> {a.problem}
                  </div>
                ))}
            </>
          )}
        </Modal>
      )}
      {error && (
        <div>
          {error}
          <button onClick={() => setError('')}>Fechar</button>
        </div>
      )}
    </>
  );
}
