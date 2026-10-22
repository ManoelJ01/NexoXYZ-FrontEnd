import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, X, Send, MessageSquare, Sparkles } from 'lucide-react';
import { api } from '../services/api';
interface Message {
  who: 'assistant' | 'user';
  text: string;
}
export function Chat() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      who: 'assistant',
      text: 'Olá! Sou o Assistente NEXO. Consulto os dados desta demonstração para ajudar a entender a operação. O que você gostaria de saber?',
    },
  ]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [messages, typing, open]);
  async function send(value: string) {
    const question = value.trim();
    if (!question || typing) return;
    setMessages((m) => [...m, { who: 'user', text: question }]);
    setText('');
    setTyping(true);
    try {
      const result = await api<{ answer: string }>('/assistant/ask', { method: 'POST', body: JSON.stringify({ question }) });
      setMessages((m) => [...m, { who: 'assistant', text: result.answer }]);
    } catch (e) {
      setMessages((m) => [...m, { who: 'assistant', text: `Não foi possível consultar a IA: ${(e as Error).message}` }]);
    } finally { setTyping(false); }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    send(text);
  }
  return (
    <>
      <button
        className={`chat-toggle ${open ? 'is-open' : ''}`}
        aria-label={open ? 'Minimizar assistente' : 'Abrir Assistente NEXO'}
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <X size={22} />
        ) : (
          <>
            <MessageSquare size={22} />
            <span>Assistente NEXO</span>
            <Sparkles size={15} />
          </>
        )}
      </button>
      {open && (
        <section className="chat-window" aria-label="Assistente NEXO">
          <header>
            <span className="bot-avatar">
              <Bot size={22} />
            </span>
            <div>
              <strong>Assistente NEXO</strong>
              <small>Consulta os dados da operação</small>
            </div>
            <button
              className="icon-button"
              onClick={() => setOpen(false)}
              aria-label="Minimizar"
            >
              <X size={19} />
            </button>
          </header>
          <div className="chat-messages" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`chat-message ${m.who}`}>
                {m.text}
              </div>
            ))}
            {typing && (
              <div className="chat-message assistant typing">
                NEXO está consultando os dados<span>•••</span>
              </div>
            )}
            <div ref={end} />
          </div>
          <div className="suggestions">
            {[
              'Como está a operação?',
              'O que devo priorizar?',
              'Quais viagens estão atrasadas?',
            ].map((q) => (
              <button key={q} disabled={typing} onClick={() => send(q)}>
                {q}
              </button>
            ))}
          </div>
          <form className="chat-input" onSubmit={submit}>
            <input
              aria-label="Pergunta ao assistente"
              placeholder="Pergunte sobre sua operação…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              className="primary"
              disabled={typing || !text.trim()}
              aria-label="Enviar pergunta"
            >
              <Send size={18} />
            </button>
          </form>
          <p className="chat-note">
            Dados cadastradosícios · Consulta todo o histórico
          </p>
        </section>
      )}
    </>
  );
}
