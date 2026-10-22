import { useEffect, useState, type FormEvent } from 'react';
import { useStore } from '../services/store';
import { PageTitle, Panel } from '../components/UI';
import { RecordForm } from '../components/RecordForm';
import { api } from '../services/api';
import { roles, type Role } from '../types';
import { defaultPermissions, permission, permissionSections } from '../services/permissions';

type UserAccount = { email: string; role: Role; active: boolean };

export function Settings() {
  const { data, role, update, notify } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('Operação');
  const [accountError, setAccountError] = useState('');
  const [permissionRole, setPermissionRole] = useState<Role>('Operação');
  const [creating, setCreating] = useState(false);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [usersError, setUsersError] = useState('');

  useEffect(() => {
    if (role === 'Administrador') api<UserAccount[]>('/users').then(setUsers).catch((e) => setUsersError(e.message));
  }, [role]);

  async function createAccount(event: FormEvent) {
    event.preventDefault();
    setAccountError('');
    setCreating(true);
    try {
      await api<{ email: string; role: Role }>('/users', {
        method: 'POST', body: JSON.stringify({ email, password, role: newRole }),
      });
      setEmail('');
      setPassword('');
      setUsers(await api<UserAccount[]>('/users'));
      notify('Conta criada. O usuário já pode entrar.');
    } catch (error) {
      setAccountError((error as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(user: UserAccount, changes: Partial<UserAccount>) {
    try {
      const updated = await api<UserAccount>(`/users/${encodeURIComponent(user.email)}`, {
        method: 'PUT', body: JSON.stringify({ role: changes.role ?? user.role, active: changes.active ?? user.active }),
      });
      setUsers((items) => items.map((item) => item.email === user.email ? updated : item));
      notify('Conta atualizada.');
    } catch (error) { setUsersError((error as Error).message); }
  }

  async function deleteUser(user: UserAccount) {
    try {
      await api<void>(`/users/${encodeURIComponent(user.email)}`, { method: 'DELETE' });
      setUsers((items) => items.filter((item) => item.email !== user.email));
      notify('Conta excluída.');
    } catch (error) { setUsersError((error as Error).message); }
  }

  function setPermission(section: typeof permissionSections[number]['id'], key: 'view' | 'write', value: boolean) {
    const current = permission(data, permissionRole, section);
    const next = { ...current, [key]: value };
    if (key === 'write' && value) next.view = true;
    if (key === 'view' && !value) next.write = false;
    const rolePermissions = data.settings.permissions?.[permissionRole] ?? defaultPermissions(permissionRole);
    update((d) => ({ ...d, settings: { ...d.settings, permissions: {
      ...d.settings.permissions, [permissionRole]: { ...rolePermissions, [section]: next },
    } } }));
    notify('Permissões atualizadas.');
  }

  if (role !== 'Administrador')
    return <Panel title="Configurações restritas"><p className="muted">Esta área exige uma conta com perfil Administrador.</p></Panel>;

  return (
    <>
      <PageTitle eyebrow="GESTÃO DA OPERAÇÃO" title="Configurações" description="Ajuste os limites usados nos diagnósticos operacionais." />
      <div className="settings-grid">
        <Panel title="Acessos por perfil" description="Escolha quais áreas cada setor pode consultar e editar.">
          <label>Perfil<select value={permissionRole} onChange={(e) => setPermissionRole(e.target.value as Role)}>{roles.filter((item) => item !== 'Administrador').map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <div className="permission-list">
            {permissionSections.map(({ id, label }) => {
              const access = permission(data, permissionRole, id);
              return <div className="permission-row" key={id}><strong>{label}</strong><label><input type="checkbox" checked={access.view} onChange={(e) => setPermission(id, 'view', e.target.checked)} /> Visualizar</label><label><input type="checkbox" checked={access.write} onChange={(e) => setPermission(id, 'write', e.target.checked)} /> Editar</label></div>;
            })}
          </div>
        </Panel>
        <Panel title="Contas de acesso" description="Crie contas, altere perfis, bloqueie ou remova acessos.">
          <form className="login-form" onSubmit={createAccount}>
            <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>Senha inicial<input type="password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <label>Perfil<select value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>{roles.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            {accountError && <p className="form-error" role="alert">{accountError}</p>}
            <button className="primary" disabled={creating}>{creating ? 'Criando…' : 'Criar conta'}</button>
          </form>
          {usersError && <p className="form-error" role="alert">{usersError}</p>}
          <div className="account-list">
            {users.map((user) => <div className="account-row" key={user.email}>
              <strong>{user.email}</strong>
              <select aria-label={`Perfil de ${user.email}`} value={user.role} onChange={(e) => updateUser(user, { role: e.target.value as Role })}>{roles.map((item) => <option key={item} value={item}>{item}</option>)}</select>
              <label><input type="checkbox" checked={user.active} onChange={(e) => updateUser(user, { active: e.target.checked })} /> Ativa</label>
              <button type="button" className="danger-button" onClick={() => deleteUser(user)}>Excluir</button>
            </div>)}
          </div>
        </Panel>
        <Panel title="Regras de diagnóstico" description="Os alertas são recalculados ao salvar">
          <RecordForm
            fields={[
              { key: 'stopHours', label: 'Parada excessiva a partir de (horas)', type: 'number', min: 0.1, max: 72 },
              { key: 'consumptionTolerance', label: 'Tolerância de consumo abaixo da referência (%)', type: 'number', min: 1, max: 90 },
              { key: 'nearKm', label: 'Revisão próxima em até (km)', type: 'number', min: 1, max: 20000 },
            ]}
            initial={{ stopHours: data.settings.stopHours, consumptionTolerance: data.settings.consumptionTolerance, nearKm: data.settings.nearKm }}
            submit="Salvar regras"
            onCancel={() => notify('Regras atuais mantidas.')}
            onSave={(v) => {
              update((d) => ({ ...d, settings: { ...d.settings, stopHours: +v.stopHours, consumptionTolerance: +v.consumptionTolerance, nearKm: +v.nearKm } }));
              notify('Regras salvas. Diagnósticos recalculados.');
            }}
          />
        </Panel>

      </div>
    </>
  );
}
