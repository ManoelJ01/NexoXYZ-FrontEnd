import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck,
  Network,
} from 'lucide-react';
import { useStore } from '../services/store';
export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login } = useStore();
  const navigate = useNavigate();
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try { await login(email, password); navigate('/'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <div className="login">
      <section className="login-brand">
        <div className="brand">
          <Network />
          <span>
            NEXO<small>XYZ LOGICFLOW</small>
          </span>
        </div>
        <div className="login-story">
          <span className="pill">INTELIGÊNCIA QUE MOVE</span>
          <h1>
            Conecte os dados.
            <br />
            Encontre o próximo passo.
          </h1>
          <p>Uma visão clara da sua operação, da estrada à decisão.</p>
          <div className="logistic-visual">
            <div className="road-line" />
            <Truck size={64} />
            <div>
              <strong>Operação conectada</strong>
              <span>Frota · Viagens · Custos · Diagnósticos</span>
            </div>
          </div>
        </div>
        <p className="login-footer">NEXO | XYZ LogicFlow · Gestão operacional</p>
      </section>
      <section className="login-access">
        <div className="access-inner">
          <span className="eyebrow">BEM-VINDO AO NEXO</span>
          <h2>Sua operação, em perspectiva.</h2>
          <p className="muted">Entre com a conta criada pelo administrador.</p>
          <form onSubmit={submit} className="login-form">
            <label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>Senha<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
          </form>
          <p className="small muted">Os dados da operação são compartilhados pelo servidor.</p>
        </div>
      </section>
    </div>
  );
}
