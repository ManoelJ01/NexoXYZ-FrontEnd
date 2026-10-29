type State = 'connecting' | 'connected' | 'disconnected';
type FrameHandler = (body: string) => void;

function encodeHeader(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/:/g, '\\c');
}

function decodeHeader(value: string) {
  return value.replace(/\\c/g, ':').replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\\\/g, '\\');
}

/** Small STOMP 1.2 WebSocket transport for the NEXO broker destinations. */
export class StompClient {
  private socket: WebSocket | null = null;
  private active = false;
  private reconnect: ReturnType<typeof setTimeout> | null = null;
  private buffer = '';
  private connectedValue = false;
  private subscriptionId = 0;
  private subscriptions = new Map<string, { destination: string; callback: FrameHandler }>();

  constructor(
    private readonly url: string,
    private readonly authorization: string,
    private readonly onState: (state: State) => void,
    private readonly onError: (message: string) => void,
    private readonly onConnected: () => void,
  ) {}

  get connected() { return this.connectedValue && this.socket?.readyState === WebSocket.OPEN; }

  activate() {
    this.active = true;
    this.open();
  }

  deactivate() {
    this.active = false;
    if (this.reconnect) clearTimeout(this.reconnect);
    this.reconnect = null;
    this.subscriptions.clear();
    this.socket?.close(1000, 'client shutdown');
    this.socket = null;
  }

  subscribe(destination: string, callback: FrameHandler) {
    if (!this.connected) throw new Error('STOMP ainda não está conectado.');
    const id = `nexo-${++this.subscriptionId}`;
    this.subscriptions.set(id, { destination, callback });
    this.frame('SUBSCRIBE', { id, destination, ack: 'auto' });
    return () => {
      if (!this.subscriptions.has(id)) return;
      this.subscriptions.delete(id);
      if (this.connected) this.frame('UNSUBSCRIBE', { id });
    };
  }

  publish(destination: string, body: string) {
    if (!this.connected) throw new Error('STOMP desconectado.');
    this.frame('SEND', { destination, 'content-type': 'application/json' }, body);
  }

  private open() {
    if (!this.active) return;
    this.onState('connecting');
    try {
      const socket = new WebSocket(this.url, ['v12.stomp', 'v11.stomp', 'v10.stomp']);
      this.socket = socket;
      socket.onopen = () => {
        this.buffer = '';
        this.frame('CONNECT', {
          'accept-version': '1.2,1.1',
          host: 'nexo',
          'heart-beat': '0,0',
          Authorization: this.authorization,
        });
      };
      socket.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        this.buffer += event.data;
        this.readFrames();
      };
      socket.onerror = () => this.onState('disconnected');
      socket.onclose = () => {
        this.connectedValue = false;
        this.onState('disconnected');
        this.scheduleReconnect();
      };
    } catch {
      this.onState('disconnected');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (!this.active || this.reconnect) return;
    this.reconnect = setTimeout(() => {
      this.reconnect = null;
      this.open();
    }, 2500);
  }

  private frame(command: string, headers: Record<string, string>, body = '') {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const lines = Object.entries(headers).map(([key, value]) => `${key}:${encodeHeader(value)}`);
    this.socket.send(`${command}\n${lines.join('\n')}\n\n${body}\0`);
  }

  private readFrames() {
    let boundary = this.buffer.indexOf('\0');
    while (boundary >= 0) {
      const raw = this.buffer.slice(0, boundary).replace(/^\n+/, '');
      this.buffer = this.buffer.slice(boundary + 1);
      if (raw) this.handleFrame(raw);
      boundary = this.buffer.indexOf('\0');
    }
  }

  private handleFrame(raw: string) {
    const split = raw.indexOf('\n\n');
    if (split < 0) return;
    const lines = raw.slice(0, split).split('\n').map((line) => line.replace(/\r$/, ''));
    const command = lines.shift()?.trim();
    const headers = new Map<string, string>();
    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon > 0) headers.set(decodeHeader(line.slice(0, colon)), decodeHeader(line.slice(colon + 1)));
    }
    const body = raw.slice(split + 2);
    if (command === 'CONNECTED') {
      this.connectedValue = true;
      this.onState('connected');
      for (const [id, subscription] of this.subscriptions)
        this.frame('SUBSCRIBE', { id, destination: subscription.destination, ack: 'auto' });
      this.onConnected();
      return;
    }
    if (command === 'MESSAGE') {
      const id = headers.get('subscription');
      if (id) this.subscriptions.get(id)?.callback(body);
      return;
    }
    if (command === 'ERROR') {
      this.connectedValue = false;
      this.onState('disconnected');
      this.onError(body || headers.get('message') || 'Erro na conexão STOMP.');
      this.socket?.close();
    }
  }
}
