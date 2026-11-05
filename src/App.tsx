import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Truck,
  Users,
  Route as RouteIcon,
  Wallet,
  Wrench,
  TriangleAlert,
  Map,
  Settings,
  Network,
  LogOut,
  Menu,
  Bell,
  Leaf,
} from 'lucide-react';
import { useStore } from './services/store';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { alerts } from './algorithms/operations';
import { Fleet } from './pages/Fleet';
import { Trips } from './pages/Trips';
import { Finance } from './pages/Finance';
import { Maintenance } from './pages/Maintenance';
import { Alerts } from './pages/Alerts';
import { Territory } from './pages/Territory';
import { Settings as SettingsPage } from './pages/Settings';
import { MessagingWidget } from './components/MessagingWidget';
import { WebTools } from './services/webmcp';
import { Esg } from './pages/Esg';
const nav = [
  ['/', 'Visão geral', LayoutDashboard],
  ['/frota', 'Veículos', Truck],
  ['/motoristas', 'Motoristas', Users],
  ['/viagens', 'Viagens', RouteIcon],
  ['/financeiro', 'Financeiro', Wallet],
  ['/manutencao', 'Manutenção', Wrench],
  ['/alertas', 'Alertas e diagnósticos', TriangleAlert],
  ['/territorio', 'Visão territorial', Map],
  ['/esg', 'ESG e Sustentabilidade', Leaf],
] as const;
export default function App() {
  const { role, ready, logout, notice, data, canView } = useStore();
  const [menu, setMenu] = useState(() => {
    try {
      return window.localStorage.getItem('nexo-sidebar-expanded') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('nexo-sidebar-expanded', String(menu));
    } catch {
      // Keep the sidebar usable when storage is unavailable.
    }
  }, [menu]);
  if (!role) return <Login />;
  if (!ready) return <div className="app-loading">Carregando dados da operação…</div>;
  return (
    <div className="app">
      <aside id="main-navigation" className={`sidebar ${menu ? 'expanded' : 'collapsed'}`} aria-label="Navegação principal">
        <NavLink to="/" className="brand">
          <Network />
          <span>
            NEXO<small>XYZ LOGICFLOW</small>
          </span>
        </NavLink>
        <div className="workspace-label">CENTRAL DE GESTÃO</div>
        <nav>
          {nav.filter(([to]) => to === '/' ? canView('dashboard') : to === '/frota' ? canView('vehicles') : to === '/motoristas' ? canView('drivers') : to === '/viagens' ? canView('trips') : to === '/financeiro' ? canView('finance') : to === '/manutencao' ? canView('maintenance') : to === '/alertas' ? canView('alerts') : to === '/esg' ? canView('esg') : canView('territory')).map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={!menu ? label : undefined}
            >
              <Icon size={20} />
              <span>{label}</span>
              {to === '/alertas' && (
                <small className="nav-count">
                  {alerts(data).filter((a) => !a.resolvedAt).length}
                </small>
              )}
            </NavLink>
          ))}
          {role === 'Administrador' && (
            <NavLink to="/configuracoes" title={!menu ? 'Configurações' : undefined}>
              <Settings size={20} />
              <span>Configurações</span>
            </NavLink>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-box">
            <span className="demo-dot" />
            <strong>Ambiente operacional</strong>
            <p>Dados da sua operação.</p>
          </div>
          <button className="logout" onClick={logout}>
            <LogOut size={18} />
            <span>Sair</span>
          </button>
        </div>
      </aside>
      <div className="app-body">
        <header className="topbar">
          <div>
            <button
              className="icon-button mobile-menu"
              aria-label={menu ? 'Recolher menu lateral' : 'Expandir menu lateral'}
              aria-expanded={menu}
              aria-controls="main-navigation"
              onClick={() => setMenu(!menu)}
            >
              <Menu />
            </button>
            <span className="topbar-title">
              Workspace <span>/</span> XYZ LogicFlow
            </span>
          </div>
          <div className="topbar-right">
            {canView('alerts') && <NavLink to="/alertas" className="icon-button" aria-label="Abrir alertas"><Bell size={20} /></NavLink>}
            <span className="avatar">{role.slice(0, 2).toUpperCase()}</span>
            <div className="user">
              <strong>{role}</strong>
              <small>Conta de acesso</small>
            </div>
          </div>
        </header>
        <main>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/frota" element={canView('vehicles') ? <Fleet /> : <Navigate to="/" replace />} />
            <Route
              path="/motoristas"
              element={canView('drivers') ? <Fleet key="drivers" drivers /> : <Navigate to="/" replace />}
            />
            <Route path="/viagens" element={canView('trips') ? <Trips /> : <Navigate to="/" replace />} />
            <Route path="/financeiro" element={canView('finance') ? <Finance /> : <Navigate to="/" replace />} />
            <Route path="/manutencao" element={canView('maintenance') ? <Maintenance /> : <Navigate to="/" replace />} />
            <Route path="/alertas" element={canView('alerts') ? <Alerts /> : <Navigate to="/" replace />} />
            <Route path="/territorio" element={canView('territory') ? <Territory /> : <Navigate to="/" replace />} />
            <Route path="/esg" element={canView('esg') ? <Esg /> : <Navigate to="/" replace />} />
            <Route path="/configuracoes" element={<SettingsPage />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </main>
      </div>
      <MessagingWidget />
      <WebTools />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
