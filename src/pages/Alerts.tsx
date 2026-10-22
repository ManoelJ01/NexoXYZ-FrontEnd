import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TriangleAlert, CheckCircle2 } from 'lucide-react';
import { useStore } from '../services/store';
import {
  PageTitle,
  Panel,
  Badge,
  Empty,
  Modal,
  SearchBar,
} from '../components/UI';
import { alerts, date } from '../algorithms/operations';
import type { Alert } from '../types';
export function Alerts() {
  const { data, update, notify, canWrite } = useStore();
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('Todas');
  const [history, setHistory] = useState(false);
  const [detail, setDetail] = useState<Alert | null>(null);
  const current = alerts(data);
  const all = [
    ...current,
    ...data.history.filter((h) => !current.some((a) => a.id === h.id)),
  ];
  const rows = all.filter(
    (a) =>
      !!a.resolvedAt === history &&
      (severity === 'Todas' || a.severity === severity) &&
      `${a.kind} ${a.problem} ${a.owner}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <PageTitle
        eyebrow="DIAGNÓSTICOS PARA DECIDIR"
        title="Alertas e diagnósticos"
        description="Saiba onde está o problema, por que importa, quem deve agir e qual é o próximo passo."
      />
      <div className="module-summary">
        <span>
          <TriangleAlert size={20} />
          <strong>{all.filter((a) => !a.resolvedAt).length}</strong> ocorrências
          abertas
        </span>
        <span className="small muted">
          Regras locais · Atualização automática a partir dos registros
        </span>
      </div>
      <Panel title="Central de ocorrências">
        <div className="view-tabs alert-tabs">
          <button
            className={!history ? 'active' : ''}
            onClick={() => setHistory(false)}
          >
            Abertos
          </button>
          <button
            className={history ? 'active' : ''}
            onClick={() => setHistory(true)}
          >
            Histórico de resolução
          </button>
        </div>
        <SearchBar search={search} setSearch={setSearch}>
          <select
            aria-label="Criticidade"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            {['Todas', 'Crítico', 'Alto', 'Médio', 'Baixo'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </SearchBar>
        <div className="alert-list">
          {rows.map((a) => (
            <article
              key={a.id}
              className={`alert-card ${a.severity === 'Crítico' ? 'critical' : ''}`}
            >
              <div className="alert-symbol">
                {history ? (
                  <CheckCircle2 size={22} />
                ) : (
                  <TriangleAlert size={22} />
                )}
              </div>
              <div className="alert-content">
                <div className="alert-title">
                  <h3>{a.kind}</h3>
                  <Badge>{a.severity}</Badge>
                  {history && <Badge>Resolvido</Badge>}
                </div>
                <p>{a.problem}</p>
                <div className="alert-meta">
                  <span>
                    Responsável: <strong>{a.owner}</strong>
                  </span>
                  <span>
                    {data.vehicles.find((v) => v.id === a.vehicleId)?.city}
                  </span>
                </div>
                {history && (
                  <p className="small muted">
                    Marcado como resolvido em {date(a.resolvedAt!)}
                  </p>
                )}
              </div>
              <button className="secondary" onClick={() => setDetail(a)}>
                Ver diagnóstico
              </button>
            </article>
          ))}
        </div>
        {!rows.length && (
          <Empty
            text={
              history
                ? 'Nenhuma ocorrência resolvida para estes filtros.'
                : 'Nenhuma ocorrência aberta para estes filtros.'
            }
          />
        )}
      </Panel>
      <p className="small muted footnote">
        Marcar como resolvido registra o reconhecimento da ocorrência. A
        condição técnica deve ser corrigida no módulo de origem. Ao mudar o
        prazo, a revisão ou o início de parada, uma nova ocorrência poderá ser
        gerada.
      </p>
      {detail && (
        <Modal title={detail.kind} onClose={() => setDetail(null)}>
          <Badge>{detail.severity}</Badge>
          <div className="diagnostic">
            <div>
              <span>01</span>
              <section>
                <h3>Onde está o problema?</h3>
                <p>{detail.problem}</p>
              </section>
            </div>
            <div>
              <span>02</span>
              <section>
                <h3>Por que importa?</h3>
                <p>{detail.impact}</p>
              </section>
            </div>
            <div>
              <span>03</span>
              <section>
                <h3>Quem deve agir?</h3>
                <p>{detail.owner}</p>
              </section>
            </div>
            <div>
              <span>04</span>
              <section>
                <h3>Qual ação é recomendada?</h3>
                <p>{detail.action}</p>
              </section>
            </div>
          </div>
          <div className="form-actions">
            <Link
              className="secondary"
              to={
                detail.kind.includes('Manuten') ||
                detail.kind.includes('Revisão')
                  ? '/manutencao'
                  : detail.kind.includes('Consumo') ||
                      detail.kind.includes('abastecimento')
                    ? '/financeiro'
                    : '/viagens'
              }
              onClick={() => setDetail(null)}
            >
              Abrir módulo responsável
            </Link>
            <button
              className="primary"
              disabled={!canWrite('alerts')}
              onClick={() => {
                update((d) => {
                  const resolved = { ...d.resolved };
                  if (detail.resolvedAt) delete resolved[detail.id];
                  else resolved[detail.id] = new Date().toISOString();
                  return {
                    ...d,
                    resolved,
                    history: detail.resolvedAt
                      ? d.history.filter((h) => h.id !== detail.id)
                      : [
                          ...d.history.filter((h) => h.id !== detail.id),
                          { ...detail, resolvedAt: resolved[detail.id] },
                        ],
                  };
                });
                notify(
                  detail.resolvedAt
                    ? 'Ocorrência reaberta.'
                    : 'Ocorrência marcada como resolvida.',
                );
                setDetail(null);
              }}
            >
              {detail.resolvedAt
                ? 'Reabrir ocorrência'
                : 'Marcar como resolvido'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
