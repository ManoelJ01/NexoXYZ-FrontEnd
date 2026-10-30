const apiHost = import.meta.env.VITE_API_URL || '';
const base = `${apiHost}/api`;
export interface Session { token: string; role: string; email: string }
export function session(): Session | null {
  try { return JSON.parse(sessionStorage.getItem('nexo-session') || 'null'); }
  catch { return null; }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = session()?.token;
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      sessionStorage.removeItem('nexo-session');
      window.dispatchEvent(new Event('nexo:unauthorized'));
    }
    let detail = '';
    try { detail = (await response.json()).detail || ''; } catch {}
    throw Error(detail || `Erro HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}
