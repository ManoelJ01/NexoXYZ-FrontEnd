import { useEffect, useState } from 'react';
import { Plus, Fuel, Wallet, Gauge, Trash2 } from 'lucide-react';
import { useStore, uid, removeFuel } from '../services/store';
import { api } from '../services/api';
import type { RoutePlan } from '../types';
import {
  PageTitle,
  Panel,
  Badge,
  Empty,
  Modal,
  SearchBar,
  Stat,
} from '../components/UI';
import {
  RecordForm,
  options,
  localInput,
  type Field,
} from '../components/RecordForm';
import {
  date,
  metrics,
  money,
  number,
  localDate,
  vehicleConsumption,
  inPeriod,
} from '../algorithms/operations';
import type { Fuel as FuelRecord, Period } from '../types';
export function Finance() {
  const { data, update, notify, canWrite } = useStore();
  const writable = canWrite('fuels');
  const [search, setSearch] = useState('');
  const [vehicle, setVehicle] = useState('Todos');
  const [edit, setEdit] = useState<FuelRecord | 'new' | null>(null);
  const [routeEstimates, setRouteEstimates] = useState<RoutePlan[]>([]);
  const [routeLoadFailed, setRouteLoadFailed] = useState(false);
  const [period, setPeriod] = useState<Period>({
    from: localDate(new Date(Date.now() - 30 * 86400000)),
    to: localDate(new Date()),
  });
  useEffect(() => {
    let active = true;
    api<RoutePlan[]>('/routes').then((routes) => { if (active) setRouteEstimates(routes); })
      .catch(() => { if (active) setRouteLoadFailed(true); });
    return () => { active = false; };
  }, []);
  const subset = {
    ...data,
    trips: data.trips.filter(
      (t) => vehicle === 'Todos' || t.vehicleId === vehicle,
    ),
    fuels: data.fuels.filter(
      (f) => vehicle === 'Todos' || f.vehicleId === vehicle,
    ),
    maintenances: data.maintenances.filter(
      (o) => vehicle === 'Todos' || o.vehicleId === vehicle,
    ),
  };
  const m = metrics(subset, period);
  const fields: Field[] = [
    {
      key: 'vehicleId',
      label: 'Veículo',
      options: data.vehicles.map((v) => ({ value: v.id, label: v.plate })),
    },
    { key: 'date', label: 'Data e hora', type: 'datetime-local' },
    { key: 'liters', label: 'Litros abastecidos', type: 'number', min: 0.01 },
    { key: 'cost', label: 'Valor total (R$)', type: 'number', min: 0.01 },
    { key: 'km', label: 'Quilometragem', type: 'number', min: 0 },
    {
      key: 'fuel',
      label: 'Combustível',
      options: options(['Diesel S10', 'Diesel S500', 'Gasolina', 'Etanol']),
    },
    {
      key: 'full',
      label: 'Tanque completo?',
      options: [
        { value: 'true', label: 'Sim' },
        { value: 'false', label: 'Não' },
      ],
    },
  ];
  function save(v: Record<string, string>) {
    if (new Date(v.date) > new Date())
      throw Error('A data do abastecimento não pode estar no futuro.');
    const id = edit && edit !== 'new' ? edit.id : uid('AB');
    const others = data.fuels.filter(
      (f) => f.vehicleId === v.vehicleId && f.id !== id,
    );
    const at = new Date(v.date);
    if (
      others.some(
        (f) =>
          (new Date(f.date) < at && f.km > +v.km) ||
          (new Date(f.date) > at && f.km < +v.km),
      )
    )
      throw Error(
        'Quilometragem incompatível com o histórico de abastecimentos.',
      );
    const item: FuelRecord = {
      id,
      vehicleId: v.vehicleId,
      date: at.toISOString(),
      liters: +v.liters,
      cost: +v.cost,
      km: +v.km,
      fuel: v.fuel,
      full: v.full === 'true',
    };
    update((d) => ({
      ...d,
      fuels:
        edit === 'new'
          ? [item, ...d.fuels]
          : d.fuels.map((f) => (f.id === id ? item : f)),
      vehicles: d.vehicles.map((vehicle) =>
        vehicle.id === item.vehicleId
          ? { ...vehicle, km: Math.max(vehicle.km, item.km) }
          : vehicle,
      ),
    }));
    setEdit(null);
    notify('Abastecimento salvo. Custos e alertas atualizados.');
  }
  async function deleteFuel(record: FuelRecord) {
    if (!window.confirm(`Excluir o abastecimento de ${number(record.liters, 2)} L, registrado em ${date(record.date)}? O custo e os indicadores associados serão recalculados.`)) return;
    try {
      if (await update((state) => removeFuel(state, record.id))) notify('Abastecimento excluído. Custos e indicadores atualizados.');
    } catch (reason) { notify(reason instanceof Error ? reason.message : 'Não foi possível excluir o abastecimento.'); }
  }
  const rows = subset.fuels
    .filter(
      (f) =>
        inPeriod(f.date, period) &&
        `${f.id} ${data.vehicles.find((v) => v.id === f.vehicleId)?.plate} ${f.fuel}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageTitle
        eyebrow="EFICIÊNCIA FINANCEIRA"
        title="Combustível e custos"
        description="Compare despesas e consumo para identificar oportunidades de redução de custos."
        action={
          <button className="primary" disabled={!writable} onClick={() => setEdit('new')}>
            <Plus size={18} />
            Registrar abastecimento
          </button>
        }
      />
      <div className="dashboard-controls">
        <div className="date-filter">
          <label>
            De{' '}
            <input
              type="date"
              aria-label="Data inicial financeira"
              value={period.from}
              max={period.to}
              onChange={(e) => setPeriod({ ...period, from: e.target.value })}
            />
          </label>
          <label>
            Até{' '}
            <input
              type="date"
              aria-label="Data final financeira"
              value={period.to}
              min={period.from}
              onChange={(e) => setPeriod({ ...period, to: e.target.value })}
            />
          </label>
          <button
            className="text-button"
            onClick={() => setPeriod({ from: '', to: '' })}
          >
            Todo o histórico
          </button>
        </div>
        <select
          className="filter-select"
          aria-label="Comparar veículo"
          value={vehicle}
          onChange={(e) => setVehicle(e.target.value)}
        >
          <option value="Todos">Todos os veículos</option>
          {data.vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.plate}
            </option>
          ))}
        </select>
      </div>
      <div className="stats-grid">
        <Stat
          label="Combustível"
          value={money(m.fuelCost)}
          detail="Abastecimentos do período"
          icon={<Fuel size={20} />}
        />
        <Stat
          label="Custo por km"
          value={money(m.costKm)}
          detail={`${number(m.km)} km concluídos no período`}
          icon={<Wallet size={20} />}
        />
        <Stat
          label="Consumo efetivo"
          value={`${number(m.consumption, 2)} km/L`}
          detail="Km / litros consumidos nas viagens"
          icon={<Gauge size={20} />}
        />
        <Stat
          label="Manutenção"
          value={money(m.maintenanceCost)}
          detail="Ordens concluídas no período"
          icon={<Wallet size={20} />}
        />
        <Stat
          label="Pedágios previstos"
          value={m.estimatedTolls > 0 ? money(m.estimatedTolls) : '—'}
          detail="Estimativa interna calculada pelo percurso e pelos eixos"
          icon={<Wallet size={20} />}
        />
        <Stat
          label="Custo por viagem"
          value={money(m.costTrip)}
          detail={`${m.completed.length} viagens concluídas`}
          icon={<Gauge size={20} />}
        />
      </div>
      <Panel title="Pedágios das viagens" description="Estimativa interna conforme distância e eixos; tarifa oficial não consultada.">
        {routeLoadFailed ? <Empty text="Não foi possível carregar as estimativas de pedágio." /> : routeEstimates.length ? <div className="table-wrap">
          <table><thead><tr><th>Viagem</th><th>Veículo</th><th>Trajeto</th><th>Distância</th><th>Valor previsto</th><th>Status</th></tr></thead>
            <tbody>{routeEstimates.map((route) => {
              const trip = data.trips.find((item) => item.id === route.linkedTripId);
              const truck = data.vehicles.find((item) => item.id === trip?.vehicleId);
              return <tr key={route.id}>
                <td><strong>{route.linkedTripId}</strong></td><td>{truck?.plate ?? '—'}</td>
                <td>{route.origin} → {route.destination}</td>
                <td>{(route.distanceMeters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km</td>
                <td>{route.tollTotal == null ? '—' : money(route.tollTotal)}</td>
                <td>{route.tollStatus === 'ESTIMATED' ? 'Estimativa interna' : route.estimateMessage}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <Empty text="As estimativas aparecerão após cadastrar uma viagem e definir os eixos do caminhão." />}
      </Panel>
      <Panel
        title="Comparativo da frota"
        description="Eficiência apurada com litros consumidos, registrados nas viagens concluídas"
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Veículo</th>
                <th>Despesa total</th>
                <th>Km concluídos</th>
                <th>Custo / km</th>
                <th>Consumo / referência</th>
                <th>Diagnóstico</th>
              </tr>
            </thead>
            <tbody>
              {data.vehicles
                .filter((v) => vehicle === 'Todos' || v.id === vehicle)
                .map((v) => {
                  const vm = metrics(
                    {
                      ...data,
                      trips: data.trips.filter((t) => t.vehicleId === v.id),
                      fuels: data.fuels.filter((f) => f.vehicleId === v.id),
                      maintenances: data.maintenances.filter(
                        (o) => o.vehicleId === v.id,
                      ),
                    },
                    period,
                  );
                  const consumption = vehicleConsumption(data, v.id, period);
                  return (
                    <tr key={v.id}>
                      <td>
                        <strong>{v.plate}</strong>
                      </td>
                      <td>{money(vm.cost)}</td>
                      <td>{number(vm.km)}</td>
                      <td>{vm.km ? money(vm.costKm) : 'Sem km no período'}</td>
                      <td>
                        {consumption
                          ? `${number(consumption, 2)} / ${number(v.reference, 2)} km/L`
                          : 'Sem viagem concluída'}
                      </td>
                      <td>
                        <Badge>
                          {consumption > 0 &&
                          consumption <
                            v.reference *
                              (1 - data.settings.consumptionTolerance / 100)
                            ? 'Consumo elevado'
                            : consumption
                              ? 'Dentro da referência'
                              : 'Sem amostra'}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="section-space" />
      <Panel
        title="Histórico de abastecimentos"
        description="Preço por litro = valor total / litros abastecidos"
      >
        <SearchBar search={search} setSearch={setSearch} />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  'Registro / veículo',
                  'Data',
                  'Litros',
                  'Valor / preço por litro',
                  'Quilometragem',
                  'Combustível',
                  'Ações',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.id}>
                  <td>
                    <strong>
                      {data.vehicles.find((v) => v.id === f.vehicleId)?.plate}
                    </strong>
                    <small>{f.id}</small>
                  </td>
                  <td>{date(f.date)}</td>
                  <td>
                    {number(f.liters, 2)} L
                    <small>{f.full ? 'Tanque completo' : 'Parcial'}</small>
                  </td>
                  <td>
                    {money(f.cost)}
                    <small>{money(f.cost / f.liters)}/L</small>
                  </td>
                  <td>{number(f.km)} km</td>
                  <td>{f.fuel}</td>
                  <td>
                    <div className="table-actions">
                      <button className="secondary" disabled={!writable} onClick={() => setEdit(f)}>Editar</button>
                      {writable&&<button type="button" className="danger-button" title="Excluir abastecimento" aria-label={`Excluir abastecimento ${f.id}`} onClick={()=>void deleteFuel(f)}><Trash2 size={15}/></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty />}
      </Panel>
      <p className="small muted footnote">
        Um abastecimento isolado não representa o combustível consumido. O MVP
        usa consumo efetivo registrado nas viagens. Custo operacional soma
        abastecimentos e manutenções concluídas. Estimativas de pedágio são
        exibidas separadamente e não compõem o custo realizado.
      </p>
      {edit && (
        <Modal
          title={`${edit === 'new' ? 'Registrar' : 'Editar'} abastecimento`}
          onClose={() => setEdit(null)}
        >
          <RecordForm
            fields={fields}
            initial={
              edit === 'new'
                ? {
                    vehicleId: data.vehicles[0]?.id || '',
                    date: localInput(new Date().toISOString()),
                    liters: '',
                    cost: '',
                    km: '',
                    fuel: 'Diesel S10',
                    full: 'true',
                  }
                : {
                    ...edit,
                    date: localInput(edit.date),
                    full: String(edit.full),
                  }
            }
            onSave={save}
            onCancel={() => setEdit(null)}
          />
        </Modal>
      )}
    </>
  );
}
