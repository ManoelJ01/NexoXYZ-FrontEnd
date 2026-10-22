import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from './store';
import { alerts, metrics } from '../algorithms/operations';
interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
  execute: (input: unknown) => unknown;
}
type ModelContext = {
  registerTool: (t: Tool, o: { signal: AbortSignal }) => void | Promise<void>;
};
export function WebTools() {
  const store = useStore();
  const state = useRef(store);
  state.current = store;
  const navigate = useNavigate();
  const navRef = useRef(navigate);
  navRef.current = navigate;
  useEffect(() => {
    const context = (document as Document & { modelContext?: ModelContext })
      .modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    const tools: Tool[] = [
      {
        name: 'read_nexo_operational_summary',
        title: 'Consultar resumo NEXO',
        description:
          'Consulta os registros atuais de frota, viagens, custos e alertas abertos, em todo o histórico.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: (input) => {
          if (!input || typeof input !== 'object' || Object.keys(input).length)
            throw Error('Informe um objeto vazio.');
          const d = state.current.data;
          const m = metrics(d);
          return {
            vehicles: d.vehicles.length,
            available: d.vehicles.filter((v) => v.status === 'Disponível')
              .length,
            ongoing: d.trips.filter((t) => t.status === 'Em andamento').length,
            late: m.late.length,
            cost: m.cost,
            costPerKm: m.costKm,
            alerts: alerts(d)
              .filter((a) => !a.resolvedAt)
              .map((a) => ({
                kind: a.kind,
                severity: a.severity,
                problem: a.problem,
                owner: a.owner,
                action: a.action,
              })),
          };
        },
      },
      {
        name: 'navigate_nexo_module',
        title: 'Abrir módulo NEXO',
        description:
          'Navega para um módulo da plataforma sem modificar os registros.',
        inputSchema: {
          type: 'object',
          properties: {
            module: {
              type: 'string',
              enum: [
                'dashboard',
                'frota',
                'motoristas',
                'viagens',
                'financeiro',
                'manutencao',
                'alertas',
                'territorio',
              ],
            },
          },
          required: ['module'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute: (input) => {
          if (
            !input ||
            typeof input !== 'object' ||
            Object.keys(input).some((k) => k !== 'module')
          )
            throw Error('Módulo inválido.');
          const module = (input as { module: string }).module;
          if (
            ![
              'dashboard',
              'frota',
              'motoristas',
              'viagens',
              'financeiro',
              'manutencao',
              'alertas',
              'territorio',
            ].includes(module)
          )
            throw Error('Módulo inválido.');
          navRef.current(module === 'dashboard' ? '/' : '/' + module);
          return { module, opened: true };
        },
      },
    ];
    for (const tool of tools) {
      try {
        Promise.resolve(
          context.registerTool(tool, { signal: controller.signal }),
        ).catch(() => {});
      } catch {}
    }
    return () => controller.abort();
  }, []);
  return null;
}
