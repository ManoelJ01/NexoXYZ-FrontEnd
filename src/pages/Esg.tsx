import { useEffect, useMemo, useState } from 'react';
import { Fuel, Gauge, Leaf } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { useStore } from '../services/store';
import { PageTitle, Panel, Stat } from '../components/UI';

type Factor = { fuelType:string; kgCo2PerLiter:number; referenceYear:number };
type TripPoint = { tripId:string; date:string; plate:string; fuel:string; liters:number; emissionsKg:number|null; savingsLiters:number|null };
type Calculation = { tripId:string; vehicleId:string; plate:string; date:string; fuel:string; liters:number; factor:Factor; emissionsKg:number };
type AvoidedCalculation = { tripId:string; vehicleId:string; plate:string; date:string; fuel:string; referenceTrips:{tripId:string;date:string;plate:string}[]; referenceSource:string; referenceTripCount:number; referenceEfficiencyKmL:number; distanceKm:number; expectedLiters:number; actualLiters:number; fuelDifferenceLiters:number; factor:Factor|null; avoidedCo2Kg:number|null; additionalCo2Kg:number|null };
type Dashboard = { emissionsKg:number; consumedLiters:number; distanceKm:number; efficiencyKmL:number; calculatedTrips:number; tripsWithoutFactor:number; avoidedCo2Kg:number; additionalCo2Kg:number; co2ComparedTrips:number; tripsWithoutReference:number; tripsWithoutAvoidedFactor:number; comparisonMethods:Record<string,number>; tripSeries:TripPoint[]; calculations:Calculation[]; avoidedCalculations:AvoidedCalculation[] };
type ChartMode = 'emissions'|'consumption'|'savings';
function chartValue(value:number,mode:ChartMode,unit:string){const shown=mode==='emissions'&&unit==='t CO₂'?value/1000:value;return `${fmt(shown,2)} ${unit}`;}
const today = new Date();
function tripDateLabel(value:string){return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR');}
const iso = (d:Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fmt = (n:number, digits=1) => new Intl.NumberFormat('pt-BR',{maximumFractionDigits:digits}).format(n);
const emission = (n:number) => n >= 1000 ? `${fmt(n/1000,2)} t CO₂` : `${fmt(n,1)} kg CO₂`;
const referenceLabel:Record<string,string>={HISTORICO_VEICULO:'Histórico do veículo',MEDIA_FROTA:'Média da categoria da frota',EFICIENCIA_CADASTRADA:'Eficiência cadastrada'};

export function Esg() {
  const { data } = useStore();
  const [period,setPeriod]=useState('12months');
  const [from,setFrom]=useState(iso(new Date(today.getFullYear()-1,today.getMonth(),today.getDate())));
  const [to,setTo]=useState(iso(today));
  const [vehicleId,setVehicleId]=useState('');
  const [tripId,setTripId]=useState('');
  const [fuelType,setFuelType]=useState('');
  const [windowTrips,setWindowTrips]=useState<6|12>(12);
  const [chartMode,setChartMode]=useState<ChartMode>('emissions');
  const [report,setReport]=useState<Dashboard|null>(null);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');

  const trips=useMemo(()=>data.trips.filter(t=>t.status==='Concluída'),[data.trips]);
  const fuelTypes=useMemo(()=>Array.from(new Set([...data.vehicles.map(v=>v.fuel),...data.fuels.map(f=>f.fuel)].filter(Boolean))),[data.vehicles,data.fuels]);

  useEffect(()=>{let active=true;setBusy(true);setError('');setReport(null);const q=new URLSearchParams({from,to});if(vehicleId)q.set('vehicleId',vehicleId);if(tripId)q.set('tripId',tripId);if(fuelType)q.set('fuelType',fuelType);
    api<Dashboard>(`/esg/dashboard?${q}`).then(result=>{if(active)setReport(result)}).catch(reason=>{if(active)setError(reason.message||'Não foi possível carregar os indicadores ESG.')}).finally(()=>{if(active)setBusy(false)});
    return()=>{active=false};
  },[from,to,vehicleId,tripId,fuelType]);

  const chartData=useMemo(()=>report?.tripSeries.slice(-windowTrips)??[],[report?.tripSeries,windowTrips]);
  const chartLabel=chartMode==='emissions'?'Emissões de CO₂':chartMode==='consumption'?'Consumo de combustível':'Economia de combustível';
  const maxEmissions=Math.max(0,...chartData.map(point=>point.emissionsKg??0));
  const chartUnit=chartMode==='emissions'?(maxEmissions>=1000?'t CO₂':'kg CO₂'):'L';
  const hasSavings=chartData.some(point=>typeof point.savingsLiters==='number'&&Number.isFinite(point.savingsLiters));
  const hasChartData=chartMode==='emissions'?chartData.some(point=>point.emissionsKg!==null):chartMode==='consumption'?chartData.length>0:hasSavings;
  const chartDescription=chartMode==='emissions'?'Cada ponto corresponde a uma viagem; o tooltip informa combustível.':chartMode==='consumption'?'Consumo registrado em cada viagem':'Economia estimada nas viagens com referência comparável';
  const avoidedDetail=report?.co2ComparedTrips
    ? `Estimativa · ${fmt(report.co2ComparedTrips,0)} viagens com fator · ${fmt(report.comparisonMethods.HISTORICO_VEICULO??0,0)} veículo · ${fmt(report.comparisonMethods.MEDIA_FROTA??0,0)} categoria · ${fmt(report.comparisonMethods.EFICIENCIA_CADASTRADA??0,0)} cadastrada${report.tripsWithoutReference?` · ${fmt(report.tripsWithoutReference,0)} sem referência`:''}${report.tripsWithoutAvoidedFactor?` · ${fmt(report.tripsWithoutAvoidedFactor,0)} sem fator`:''}${report.additionalCo2Kg>0?` · ${emission(report.additionalCo2Kg)} adicionais`:''}`
    : report?.tripsWithoutReference
      ? `Sem referência válida em ${fmt(report.tripsWithoutReference,0)} viagem(ns)${report.tripsWithoutAvoidedFactor?` e sem fator ativo em ${fmt(report.tripsWithoutAvoidedFactor,0)}`:''}. Necessário histórico comparável ou eficiência cadastrada válida.`
      : report?.tripsWithoutAvoidedFactor
        ? `Fator de emissão ativo ausente em ${fmt(report.tripsWithoutAvoidedFactor,0)} comparação(ões).`
        : 'Sem viagens concluídas com quilometragem e consumo válidos no período.';
  function setQuickPeriod(value:string){
    const end=new Date();const start=new Date(end);
    if(value==='day')start.setHours(0,0,0,0);
    else if(value==='week')start.setDate(end.getDate()-6);
    else if(value==='month')start.setDate(1);
    else start.setFullYear(end.getFullYear()-1);
    setPeriod(value);setFrom(iso(start));setTo(iso(end));
  }

  return <div className="esg-page esg-executive">
    <PageTitle eyebrow="EFICIÊNCIA AMBIENTAL" title="ESG e Sustentabilidade" description="Consumo e emissões estimadas a partir das viagens concluídas da frota." />

    <section className="esg-filterbar" aria-label="Filtros do dashboard ESG">
      <label className="esg-filter period-filter">Período
        <select value={period} onChange={event=>setQuickPeriod(event.target.value)}>
          <option value="day">Hoje</option><option value="week">7 dias</option><option value="month">Mês atual</option><option value="12months">12 meses</option><option value="custom">Personalizado</option>
        </select>
      </label>
      <label className="esg-filter">De<input type="date" value={from} onChange={event=>{setPeriod('custom');setFrom(event.target.value)}} /></label>
      <label className="esg-filter">Até<input type="date" value={to} onChange={event=>{setPeriod('custom');setTo(event.target.value)}} /></label>
      <label className="esg-filter">Veículo<select value={vehicleId} onChange={event=>setVehicleId(event.target.value)}><option value="">Todos</option>{data.vehicles.map(v=><option key={v.id} value={v.id}>{v.plate} · {v.model}</option>)}</select></label>
      <label className="esg-filter">Viagem<select value={tripId} onChange={event=>setTripId(event.target.value)}><option value="">Todas</option>{trips.map(t=><option key={t.id} value={t.id}>{t.id} · {t.origin} → {t.destination}</option>)}</select></label>
      <label className="esg-filter">Combustível<select value={fuelType} onChange={event=>setFuelType(event.target.value)}><option value="">Todos</option>{fuelTypes.map(f=><option key={f} value={f}>{f}</option>)}</select></label>
    </section>

    {error&&<div className="esg-error" role="alert">{error}</div>}
    <section className="esg-kpis" aria-label="Indicadores ambientais principais">
      <Stat label="Emissões estimadas de CO₂" value={!report&&(busy||error)?'—':report?.tripsWithoutFactor&&!report.calculations.length?'Indisponível':emission(report?.emissionsKg??0)} detail={report?.tripsWithoutFactor&&!report.calculations.length?'Sem fator aplicável':report?.calculatedTrips?`${fmt(report.calculatedTrips,0)} viagens calculadas`:'Viagens concluídas no período'} icon={<Leaf size={18}/>} />
      <Stat label="Combustível consumido" value={!report&&(busy||error)?'—':`${fmt(report?.consumedLiters??0)} L`} detail="Consumo registrado nas viagens" icon={<Fuel size={18}/>} />
      <Stat label="CO₂ evitado" value={!report&&(busy||error)?'—':report?.co2ComparedTrips?emission(report.avoidedCo2Kg):'Indisponível'} detail={!report&&(busy||error)?(error?'Falha ao carregar cálculo':'Calculando referência'):avoidedDetail} icon={<Leaf size={18}/>} />
    </section>
    <details className="esg-details esg-avoided-details">
      <summary>Memória de cálculo do CO₂ evitado <span>{report?.avoidedCalculations.length??0} cálculos detalhados</span></summary>
      <p className="esg-detail-intro">Consumo esperado = distância ÷ eficiência de referência. Diferença positiva representa economia; negativa é exibida como consumo e emissões adicionais. Histórico: mínimo 2 viagens anteriores do veículo; média da categoria: mínimo 3 viagens de pelo menos 2 veículos. Somente viagens concluídas, mesmo combustível e rota equivalente.</p>
      {report?.avoidedCalculations.length?<div className="table-wrap"><table><thead><tr><th>Viagem · veículo</th><th>Combustível</th><th>Referência</th><th>Viagens base</th><th>Eficiência</th><th>Distância</th><th>Esperado / real</th><th>Diferença</th><th>Fator aplicado</th><th>CO₂ evitado / adicional</th></tr></thead><tbody>{report.avoidedCalculations.map(item=><tr key={item.tripId}><td>{item.tripId} · {item.plate} · {new Date(`${item.date}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{item.fuel}</td><td>{referenceLabel[item.referenceSource]??item.referenceSource}</td><td>{item.referenceTrips.length?`${item.referenceTripCount} amostras: ${item.referenceTrips.map(sample=>`${sample.tripId} (${sample.plate}) · ${new Date(`${sample.date}T12:00:00`).toLocaleDateString('pt-BR')}`).join(', ')}`:'Eficiência cadastrada'}</td><td>{fmt(item.referenceEfficiencyKmL,2)} km/L</td><td>{fmt(item.distanceKm)} km</td><td>{fmt(item.expectedLiters)} / {fmt(item.actualLiters)} L</td><td>{item.fuelDifferenceLiters>0?'+':''}{fmt(item.fuelDifferenceLiters)} L</td><td>{item.factor?`${fmt(item.factor.kgCo2PerLiter,3)} kg/L · referência ${item.factor.referenceYear}`:'Sem fator ativo'}</td><td>{item.avoidedCo2Kg===null?'Não calculado':`${emission(item.avoidedCo2Kg)} evitados`}{item.additionalCo2Kg!==null&&item.additionalCo2Kg>0?` · ${emission(item.additionalCo2Kg)} adicionais`:''}</td></tr>)}</tbody></table></div>:<p className="esg-detail-empty">{avoidedDetail}</p>}
    </details>
    <div className="esg-secondary-metric"><Gauge size={15}/><span>Eficiência média</span><strong>{!report&&(busy||error)?'—':`${fmt(report?.efficiencyKmL??0,2)} km/L`}</strong><small>{fmt(report?.distanceKm??0,0)} km com consumo registrado</small></div>
    {!!report?.tripsWithoutFactor&&<div className="esg-note">{report.tripsWithoutFactor} viagem(ns) sem fator de emissão correspondente. Essas emissões não entram no total calculado.</div>}

    <Panel title="Desempenho ambiental" description="Cada ponto ou barra corresponde a uma viagem concluída no período selecionado.">
      <div className="esg-chart-toolbar">
        <div className="esg-chart-switch" role="group" aria-label="Indicador do gráfico">
          <button className={chartMode==='emissions'?'active':''} aria-pressed={chartMode==='emissions'} onClick={()=>setChartMode('emissions')}>Emissões CO₂</button>
          <button className={chartMode==='consumption'?'active':''} aria-pressed={chartMode==='consumption'} onClick={()=>setChartMode('consumption')}>Consumo</button>
          <button className={chartMode==='savings'?'active':''} aria-pressed={chartMode==='savings'} onClick={()=>setChartMode('savings')}>Economia</button>
        </div>
        <div className="esg-window-switch" role="group" aria-label="Quantidade de viagens no gráfico">
          <button className={windowTrips===6?'active':''} aria-pressed={windowTrips===6} onClick={()=>setWindowTrips(6)}>6 viagens</button>
          <button className={windowTrips===12?'active':''} aria-pressed={windowTrips===12} onClick={()=>setWindowTrips(12)}>12 viagens</button>
        </div>
      </div>
      <div className="esg-chart-heading"><span>{chartMode==='emissions'?'Emissões estimadas por viagem':chartMode==='consumption'?'Consumo por viagem':'Economia de combustível por viagem'}</span><small>{chartDescription}</small></div>
      {busy?<div className="esg-chart-state" role="status"><span className="esg-loader"/>Atualizando série ambiental…</div>:error&&!report?<div className="esg-chart-state esg-chart-empty"><strong>Não foi possível carregar a série</strong><p>Verifique a conexão e tente novamente ao alterar os filtros.</p></div>:!hasChartData?
        <div className="esg-chart-state esg-chart-empty"><span className="esg-empty-icon"><Leaf size={22}/></span><strong>{chartMode==='savings'?'Economia sem referência disponível':'Nenhuma viagem para este período'}</strong><p>{chartMode==='savings'?'Não há viagens com referência comparável válida nos filtros selecionados.':'Não há viagens concluídas com dados válidos nos filtros selecionados.'}</p></div>:
        <div className="esg-chart-main"><ResponsiveContainer width="100%" height="100%">
          {chartMode==='emissions'?<AreaChart data={chartData.filter(point=>point.emissionsKg!==null)} margin={{top:14,right:18,left:4,bottom:6}}>
            <defs><linearGradient id="esg-emission-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#087e6d" stopOpacity={0.3}/><stop offset="100%" stopColor="#087e6d" stopOpacity={0.035}/></linearGradient></defs>
            <CartesianGrid stroke="#edf1f4" vertical={false}/><XAxis dataKey="tripId" tickFormatter={value=>{const id=String(value);return id.length>11?`${id.slice(0,10)}…`:id}} tick={{fontSize:10,fill:'#8290a0'}} axisLine={false} tickLine={false} minTickGap={18}/>
            <YAxis width={62} tick={{fontSize:11,fill:'#8290a0'}} axisLine={false} tickLine={false} tickFormatter={value=>fmt(chartUnit==='t CO₂'?Number(value)/1000:Number(value),0)}/>
            <Tooltip labelFormatter={value=>{const trip=chartData.find(point=>point.tripId===String(value));return trip?`${trip.tripId} · ${tripDateLabel(trip.date)} · ${trip.plate} · ${trip.fuel}`:String(value)}} formatter={value=>[chartValue(Number(value),'emissions',chartUnit),'CO₂ estimado']} contentStyle={{border:'1px solid #e3eaf0',borderRadius:9,boxShadow:'0 8px 24px #18304712'}} labelStyle={{color:'#283d57',fontWeight:700}} />
            <Area type="monotone" dataKey="emissionsKg" name="CO₂ estimado" stroke="#087e6d" strokeWidth={2.6} fill="url(#esg-emission-area)" dot={{r:3,fill:'#fff',strokeWidth:1.5}} activeDot={{r:5,strokeWidth:0}} isAnimationActive animationDuration={650} animationEasing="ease-out" />
          </AreaChart>:chartMode==='consumption'?<BarChart data={chartData} margin={{top:14,right:18,left:4,bottom:6}}>
            <defs><linearGradient id="esg-fuel-bars" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#168c77" stopOpacity={0.95}/><stop offset="100%" stopColor="#61b49a" stopOpacity={0.72}/></linearGradient></defs>
            <CartesianGrid stroke="#edf1f4" vertical={false}/><XAxis dataKey="tripId" tickFormatter={value=>{const id=String(value);return id.length>11?`${id.slice(0,10)}…`:id}} tick={{fontSize:10,fill:'#8290a0'}} axisLine={false} tickLine={false} minTickGap={18}/>
            <YAxis width={62} tick={{fontSize:11,fill:'#8290a0'}} axisLine={false} tickLine={false} tickFormatter={value=>fmt(Number(value),0)}/>
            <Tooltip labelFormatter={value=>{const trip=chartData.find(point=>point.tripId===String(value));return trip?`${trip.tripId} · ${tripDateLabel(trip.date)} · ${trip.plate} · ${trip.fuel}`:String(value)}} formatter={value=>[`${fmt(Number(value),2)} L`,'Consumo registrado']} cursor={{fill:'#eff7f4'}} contentStyle={{border:'1px solid #e3eaf0',borderRadius:9,boxShadow:'0 8px 24px #18304712'}} labelStyle={{color:'#283d57',fontWeight:700}} />
            <Bar dataKey="liters" name="Consumo por viagem" fill="url(#esg-fuel-bars)" radius={[6,6,2,2]} maxBarSize={44} isAnimationActive animationDuration={600} animationEasing="ease-out" />
          </BarChart>:<AreaChart data={chartData.filter(point=>point.savingsLiters!==null)} margin={{top:14,right:18,left:4,bottom:6}}>
            <defs><linearGradient id="esg-savings-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4b8d74" stopOpacity={0.25}/><stop offset="100%" stopColor="#4b8d74" stopOpacity={0.025}/></linearGradient></defs>
            <CartesianGrid stroke="#edf1f4" vertical={false}/><XAxis dataKey="tripId" tickFormatter={value=>{const id=String(value);return id.length>11?`${id.slice(0,10)}…`:id}} tick={{fontSize:10,fill:'#8290a0'}} axisLine={false} tickLine={false} minTickGap={18}/>
            <YAxis width={62} tick={{fontSize:11,fill:'#8290a0'}} axisLine={false} tickLine={false} tickFormatter={value=>fmt(Number(value),0)}/>
            <Tooltip labelFormatter={value=>{const trip=chartData.find(point=>point.tripId===String(value));return trip?`${trip.tripId} · ${tripDateLabel(trip.date)} · ${trip.plate}`:String(value)}} formatter={value=>[`${fmt(Number(value),2)} L`,'Combustível economizado']} contentStyle={{border:'1px solid #e3eaf0',borderRadius:9,boxShadow:'0 8px 24px #18304712'}} labelStyle={{color:'#283d57',fontWeight:700}} />
            <Area type="monotone" dataKey="savingsLiters" name="Economia por viagem" stroke="#4b8d74" strokeWidth={2.8} fill="url(#esg-savings-fill)" dot={{r:3,fill:'#fff',strokeWidth:2}} activeDot={{r:5,strokeWidth:0}} connectNulls={false} isAnimationActive animationDuration={650} animationEasing="ease-out" />
          </AreaChart>}
        </ResponsiveContainer></div>}
      <div className="esg-chart-footer">
        <div className="esg-chart-legend">
          <span><i className={`esg-legend-dot ${chartMode==='emissions'?'emissions':''}`}/>{chartMode==='emissions'?'CO₂ estimado':chartLabel}</span>
        </div>
        <span>Unidade: {chartUnit}</span>
      </div>
    </Panel>

    <details className="esg-details">
      <summary>Memória de cálculo <span>{report?.calculations.length??0} registros</span></summary>
      <p className="esg-detail-intro">Emissões calculadas como litros registrados na viagem multiplicados pelo fator ativo em kg CO₂/L.</p>
      {report?.calculations.length?<div className="table-wrap"><table><thead><tr><th>Viagem · data</th><th>Veículo</th><th>Combustível</th><th>Litros</th><th>Fator aplicado</th><th>CO₂ estimado</th></tr></thead><tbody>{report.calculations.map(c=><tr key={c.tripId}><td>{c.tripId} · {new Date(`${c.date}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{c.plate}</td><td>{c.fuel}</td><td>{fmt(c.liters)} L</td><td>{fmt(c.factor.kgCo2PerLiter,3)} kg/L · {c.factor.referenceYear}</td><td>{emission(c.emissionsKg)}</td></tr>)}</tbody></table></div>:<p className="esg-detail-empty">Não há emissões calculáveis com os fatores disponíveis para estes filtros.</p>}
    </details>


  </div>;
}
