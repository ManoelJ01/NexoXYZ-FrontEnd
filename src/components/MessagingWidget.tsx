import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, X, Users, UserRound, Plus, Wifi, WifiOff } from 'lucide-react';
import { api, session } from '../services/api';
import { StompClient } from '../services/stompClient';

type Conversation = {
  id: number;
  type: 'CHANNEL' | 'DIRECT';
  channelKey: string | null;
  title: string;
  subtitle: string;
  lastMessage: string;
  lastMessageAt: string | null;
  unreadCount: number;
  otherUserId: number | null;
  otherEmail: string | null;
  otherRole: string | null;
};
type ChatUser = { id: number; email: string; role: string };
type ChatMessage = {
  id: number;
  conversationId: number;
  senderId: number | null;
  senderEmail: string;
  senderRole: string;
  content: string;
  sentAt: string;
  mine: boolean;
};
type MessagePage = { messages: ChatMessage[]; hasMore: boolean; beforeId: number | null };
type ChatEvent = {
  type: 'MESSAGE' | 'ERROR';
  conversationId: number;
  message: ChatMessage | null;
  unreadCount: number;
  error: string | null;
};

const shortTime = (value: string | null) => value
  ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  : '';

export function MessagingWidget() {
  const activeSession = session();
  const token = activeSession?.token ?? '';
  const email = activeSession?.email ?? '';
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [beforeId, setBeforeId] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const [connection, setConnection] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [error, setError] = useState('');
  const [newUserId, setNewUserId] = useState('');
  const clientRef = useRef<StompClient | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<number | null>(null);
  const openRef = useRef(false);
  const historyRequestRef = useRef(0);
  const selected = useMemo(() => conversations.find((item) => item.id === selectedId) ?? null, [conversations, selectedId]);

  const refreshIndex = useCallback(async () => {
    setLoading(true);
    try {
      const [nextConversations, nextUsers, count] = await Promise.all([
        api<Conversation[]>('/chat/conversations'),
        api<ChatUser[]>('/chat/users'),
        api<{ unreadCount: number }>('/chat/unread'),
      ]);
      setConversations(nextConversations);
      setUsers(nextUsers);
      setUnread(count.unreadCount);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o chat.');
    } finally {
      setLoading(false);
    }
  }, []);

  const markRead = useCallback(async (conversationId: number) => {
    try {
      const result = await api<{ unreadCount: number }>(`/chat/conversations/${conversationId}/read`, { method: 'POST' });
      setUnread(result.unreadCount);
      setConversations((items) => items.map((item) => item.id === conversationId ? { ...item, unreadCount: 0 } : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar a leitura.');
    }
  }, []);

  const openConversation = useCallback(async (conversationId: number) => {
    selectedRef.current = conversationId;
    setSelectedId(conversationId);
    setMessages([]);
    setHasMore(false);
    setBeforeId(null);
    setError('');
    const requestId = ++historyRequestRef.current;
    setHistoryLoading(true);
    try {
      const page = await api<MessagePage>(`/chat/conversations/${conversationId}/messages?limit=50`);
      if (historyRequestRef.current !== requestId) return;
      setMessages(page.messages);
      setHasMore(page.hasMore);
      setBeforeId(page.beforeId);
      if (openRef.current) await markRead(conversationId);
    } catch (reason) {
      if (historyRequestRef.current === requestId)
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar o histórico.');
    } finally {
      if (historyRequestRef.current === requestId) setHistoryLoading(false);
    }
  }, [markRead]);

  useEffect(() => {
    if (!token) return;
    void refreshIndex();
    const socketUrl = new URL('/ws', window.location.href);
    socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    let subscriptionCreated = false;
    let client!: StompClient;
    client = new StompClient(socketUrl.toString(), `Bearer ${token}`, setConnection,
      (message) => { if (message) setError(message); }, () => {
      setConnection('connected');
      void refreshIndex();
      if (subscriptionCreated) return;
      subscriptionCreated = true;
      client.subscribe('/user/queue/chat', (body) => {
        try {
          const event = JSON.parse(body) as ChatEvent;
          if (event.type === 'ERROR') {
            setError(event.error || 'Não foi possível enviar a mensagem.');
            return;
          }
          if (!event.message) return;
          void api<{ unreadCount: number }>('/chat/unread').then((count) => setUnread(count.unreadCount)).catch(() => {});
          setConversations((items) => {
            const exists = items.some((item) => item.id === event.conversationId);
            if (!exists) void refreshIndex();
            return items.map((item) => item.id === event.conversationId
              ? { ...item, lastMessage: event.message!.content, lastMessageAt: event.message!.sentAt, unreadCount: event.unreadCount }
              : item);
          });
          if (selectedRef.current === event.conversationId) {
            setMessages((items) => items.some((item) => item.id === event.message!.id)
              ? items : [...items, event.message!].sort((a, b) => a.id - b.id));
            if (openRef.current && event.message.senderEmail !== email) void markRead(event.conversationId);
          }
        } catch {
          setError('Recebemos uma atualização em formato inválido.');
        }
      });
    });
    clientRef.current = client;
    client.activate();
    return () => {
      clientRef.current = null;
      void client.deactivate();
    };
  }, [email, markRead, refreshIndex, token]);

  useEffect(() => {
    openRef.current = open;
    if (open && selectedRef.current != null) void markRead(selectedRef.current);
  }, [open, markRead]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [messages, open]);

  async function loadOlder() {
    if (!selectedId || !beforeId || historyLoading) return;
    setHistoryLoading(true);
    try {
      const page = await api<MessagePage>(`/chat/conversations/${selectedId}/messages?beforeId=${beforeId}&limit=50`);
      if (selectedRef.current !== selectedId) return;
      setMessages((items) => [...page.messages, ...items]);
      setHasMore(page.hasMore);
      setBeforeId(page.beforeId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível consultar mensagens anteriores.');
    } finally {
      setHistoryLoading(false);
    }
  }

  async function startDirect() {
    if (!newUserId) return;
    try {
      const conversation = await api<Conversation>('/chat/direct', {
        method: 'POST', body: JSON.stringify({ userId: Number(newUserId) }),
      });
      setConversations((items) => items.some((item) => item.id === conversation.id)
        ? items : [conversation, ...items]);
      setNewUserId('');
      await openConversation(conversation.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível iniciar a conversa.');
    }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    const content = text.trim();
    const client = clientRef.current;
    if (!content || !selectedId || !client?.connected) return;
    try {
      client.publish('/app/chat/send', JSON.stringify({ conversationId: selectedId, content, clientMessageId: crypto.randomUUID() }));
      setText('');
      setError('');
    } catch {
      setError('Não foi possível enviar. Confira a conexão e tente novamente.');
    }
  }

  if (!token) return null;

  return <>
    <button className={`messaging-toggle ${open ? 'is-open' : ''}`} aria-label={open ? 'Fechar comunicações' : 'Abrir comunicações'} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      {open ? <X size={21} /> : <><MessageCircle size={21} /><span>Comunicações</span>{unread > 0 && <b className="messaging-badge">{unread > 99 ? '99+' : unread}</b>}</>}
    </button>
    {open && <section className="messaging-window" aria-label="Comunicações NEXO">
      <header className="messaging-header">
        <span className="messaging-header-icon"><Users size={20} /></span>
        <div><strong>NEXO Comunicações</strong><small><i className={`connection-dot ${connection}`} />{connection === 'connected' ? 'Conectado' : connection === 'connecting' ? 'Conectando…' : 'Desconectado'}</small></div>
        <button className="icon-button" aria-label="Fechar comunicações" onClick={() => setOpen(false)}><X size={19} /></button>
      </header>
      <div className="messaging-body">
        <aside className="conversation-sidebar" aria-label="Canais e conversas">
          <div className="conversation-list-title">Conversas <button aria-label="Atualizar conversas" onClick={() => void refreshIndex()}><Wifi size={14} /></button></div>
          <div className="conversation-list">
            {conversations.map((item) => <button key={item.id} className={`conversation-item ${item.id === selectedId ? 'selected' : ''}`} onClick={() => void openConversation(item.id)}>
              <span className="conversation-icon">{item.type === 'CHANNEL' ? <Users size={16} /> : <UserRound size={16} />}</span>
              <span className="conversation-copy"><strong>{item.title}</strong><small>{item.type === 'DIRECT' ? item.otherRole || 'Usuário' : item.subtitle}</small><span>{item.lastMessage || 'Sem mensagens ainda'}</span></span>
              <span className="conversation-meta">{item.lastMessageAt && <small>{shortTime(item.lastMessageAt)}</small>}{item.unreadCount > 0 && <b>{item.unreadCount > 99 ? '99+' : item.unreadCount}</b>}</span>
            </button>)}
            {!loading && conversations.length === 0 && <p className="conversation-empty">Nenhum canal disponível para seu perfil.</p>}
          </div>
          <form className="direct-form" onSubmit={(event) => { event.preventDefault(); void startDirect(); }}>
            <label htmlFor="chat-new-user">Nova conversa</label>
            <div><select id="chat-new-user" value={newUserId} onChange={(event) => setNewUserId(event.target.value)}><option value="">Selecionar usuário</option>{users.map((user) => <option key={user.id} value={user.id}>{user.email} · {user.role}</option>)}</select><button type="submit" aria-label="Iniciar conversa" disabled={!newUserId}><Plus size={17} /></button></div>
          </form>
        </aside>
        <div className="messaging-conversation">
          {selected ? <>
            <div className="active-conversation-head"><div><strong>{selected.title}</strong><small>{selected.type === 'DIRECT' ? selected.otherRole : selected.subtitle}</small></div><span className="active-unread">{selected.unreadCount > 0 ? `${selected.unreadCount} não lida${selected.unreadCount === 1 ? '' : 's'}` : ''}</span></div>
            <div className="message-history" aria-live="polite">
              {hasMore && <button className="load-older" disabled={historyLoading} onClick={() => void loadOlder()}>{historyLoading ? 'Carregando…' : 'Carregar mensagens anteriores'}</button>}
              {historyLoading && messages.length === 0 && <p className="messaging-state">Carregando histórico…</p>}
              {!historyLoading && messages.length === 0 && <p className="messaging-state">Ainda não há mensagens nesta conversa. Envie a primeira.</p>}
              {messages.map((message) => <article key={message.id} className={`message-bubble ${message.mine ? 'mine' : ''}`}>
                <div><strong>{message.mine ? 'Você' : message.senderEmail}</strong><small>{message.senderRole} · {shortTime(message.sentAt)}</small></div><p>{message.content}</p>
              </article>)}
              <div ref={endRef} />
            </div>
            <form className="messaging-input" onSubmit={send}>
              <input aria-label="Mensagem" maxLength={4000} placeholder={connection === 'connected' ? 'Escreva uma mensagem…' : 'Aguardando conexão…'} value={text} onChange={(event) => setText(event.target.value)} disabled={connection !== 'connected'} />
              <button className="primary" aria-label="Enviar mensagem" type="submit" disabled={!text.trim() || connection !== 'connected'}><Send size={17} /></button>
            </form>
          </> : <div className="messaging-state messaging-welcome"><Users size={27} /><strong>Converse com sua equipe</strong><span>Selecione um canal ou inicie uma conversa direta.</span></div>}
          {error && <p className="messaging-error" role="alert">{error}</p>}
          {connection === 'disconnected' && <p className="messaging-disconnected"><WifiOff size={14} /> Reconectando automaticamente…</p>}
        </div>
      </div>
    </section>}
  </>;
}
