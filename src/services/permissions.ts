import type { Data, PermissionSection, Role } from '../types';

export const permissionSections: { id: PermissionSection; label: string }[] = [
  { id: 'dashboard', label: 'Painel geral' },
  { id: 'vehicles', label: 'Veículos e frota' },
  { id: 'drivers', label: 'Motoristas' },
  { id: 'trips', label: 'Viagens' },
  { id: 'finance', label: 'Financeiro e despesas' },
  { id: 'maintenance', label: 'Manutenção' },
  { id: 'alerts', label: 'Alertas e ocorrências' },
  { id: 'territory', label: 'Visão territorial' },
  { id: 'esg', label: 'ESG e Sustentabilidade' },
];

const defaults: Record<Role, Partial<Record<PermissionSection, { view: boolean; write: boolean }>>> = {
  Administrador: Object.fromEntries(permissionSections.map(({ id }) => [id, { view: true, write: true }])),
  'Operação': {
    dashboard: { view: true, write: false }, vehicles: { view: true, write: true },
    drivers: { view: true, write: true }, trips: { view: true, write: true },
    alerts: { view: true, write: true }, territory: { view: true, write: false },
  },
  'Manutenção': {
    dashboard: { view: true, write: false }, vehicles: { view: true, write: true },
    maintenance: { view: true, write: true }, alerts: { view: true, write: true },
  },
  Financeiro: {
    dashboard: { view: true, write: false }, vehicles: { view: true, write: false },
    trips: { view: true, write: false }, finance: { view: true, write: true },
    maintenance: { view: true, write: false }, alerts: { view: true, write: true },
  },
  Diretoria: { dashboard: { view: true, write: false } },
};

export function permission(data: Data, role: Role, section: PermissionSection) {
  if (section === 'esg') return data.settings.permissions?.[role]?.esg ?? { view: !role.startsWith('Manuten'), write: role === 'Administrador' };
  return data.settings.permissions?.[role]?.[section] ?? defaults[role][section] ?? { view: false, write: false };
}

export function defaultPermissions(role: Role) {
  return Object.fromEntries(permissionSections.map(({ id }) => [id, id === 'esg' ? { view: !role.startsWith('Manuten'), write: role === 'Administrador' } : defaults[role][id] ?? { view: false, write: false }])) as Record<PermissionSection, { view: boolean; write: boolean }>;
}
