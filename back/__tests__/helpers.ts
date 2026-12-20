import { SELF } from 'cloudflare:test';

export type ServerEvent = { type: string; [key: string]: unknown };

export interface TestSocket {
  ws: WebSocket;
  messages: ServerEvent[];
  send(event: object): void;
  next(type: string, timeoutMs?: number): Promise<ServerEvent>;
  close(): void;
}

let roomCounter = 0;

/** Unique room id per test so Durable Object state never leaks between tests. */
export function newRoom(): string {
  roomCounter += 1;
  return `${1000 + roomCounter}`;
}

/** Opens a WebSocket on /parties/main/:room, as partysocket does in the front. */
export async function connect(room: string): Promise<TestSocket> {
  const res = await SELF.fetch(`https://example.com/parties/main/${room}`, {
    headers: { Upgrade: 'websocket' },
  });
  const ws = res.webSocket;
  if (res.status !== 101 || !ws) {
    throw new Error(`WebSocket upgrade failed: ${res.status}`);
  }
  ws.accept();

  const messages: ServerEvent[] = [];
  const waiters: { type: string; resolve: (e: ServerEvent) => void }[] = [];
  let cursor = 0;

  ws.addEventListener('message', (msg) => {
    const event = JSON.parse(msg.data as string) as ServerEvent;
    messages.push(event);
    const i = waiters.findIndex((w) => w.type === event.type);
    if (i >= 0) {
      const [w] = waiters.splice(i, 1);
      cursor = messages.length;
      w.resolve(event);
    }
  });

  return {
    ws,
    messages,
    send: (event) => ws.send(JSON.stringify(event)),
    next(type, timeoutMs = 2000) {
      const seen = messages.slice(cursor).findIndex((m) => m.type === type);
      if (seen >= 0) {
        const event = messages[cursor + seen];
        cursor = cursor + seen + 1;
        return Promise.resolve(event);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Timed out waiting for "${type}"; got: ${messages.map((m) => m.type).join(', ')}`)),
          timeoutMs,
        );
        waiters.push({ type, resolve: (e) => { clearTimeout(timer); resolve(e); } });
      });
    },
    close: () => ws.close(),
  };
}

export const ONE_WINE = [
  {
    name: 'Chateau Test',
    questions: [
      { category: 'color', correctAnswer: 'Red', distractors: ['White', 'Rosé', 'Orange'] },
    ],
  },
];
