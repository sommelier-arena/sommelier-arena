import { SELF, env, runDurableObjectAlarm } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import { connect, newRoom, ONE_WINE } from './helpers';

describe('Worker routing', () => {
  it('returns 404 outside /parties/main/:room', async () => {
    const res = await SELF.fetch('https://example.com/nope');
    expect(res.status).toBe(404);
  });
});

describe('GameSession Durable Object', () => {
  it('sends a state snapshot with the room code on connect', async () => {
    const room = newRoom();
    const host = await connect(room);
    const snapshot = await host.next('server:state_snapshot');
    expect(snapshot).toMatchObject({ phase: 'waiting', code: room });
    host.close();
  });

  it('creates a session and lets a participant join the lobby', async () => {
    const room = newRoom();
    const host = await connect(room);
    host.send({ type: 'create_session', hostId: 'HOST-1', wines: ONE_WINE, timerSeconds: 30 });
    expect(await host.next('session:created')).toMatchObject({ code: room, hostId: 'HOST-1' });

    const player = await connect(room);
    player.send({ type: 'join_session' });
    const joined = await player.next('participant:joined');
    expect(typeof joined.pseudonym).toBe('string');

    const lobby = await host.next('lobby:updated');
    expect(lobby).toMatchObject({ count: 1, participants: [joined.pseudonym] });

    host.close();
    player.close();
  });

  it('restores the session from storage when the host reconnects', async () => {
    const room = newRoom();
    const host = await connect(room);
    host.send({ type: 'create_session', hostId: 'HOST-2', wines: ONE_WINE });
    await host.next('session:created');
    host.close();

    const again = await connect(room);
    again.send({ type: 'rejoin_host', hostId: 'HOST-2' });
    const snapshot = await again.next('host:state_snapshot');
    expect(snapshot).toMatchObject({ code: room, hostId: 'HOST-2', phase: 'waiting' });
    expect((snapshot.wines as unknown[]).length).toBe(1);
    again.close();
  });

  it('runs a question and reveals answers when the alarm fires', async () => {
    const room = newRoom();
    const host = await connect(room);
    host.send({ type: 'create_session', hostId: 'HOST-3', wines: ONE_WINE });
    await host.next('session:created');

    const player = await connect(room);
    player.send({ type: 'join_session' });
    await player.next('participant:joined');

    host.send({ type: 'host:start' });
    await host.next('game:started');
    const question = await player.next('game:question');
    const options = question.options as { id: string; text: string }[];
    const red = options.find((o) => o.text === 'Red')!;
    player.send({ type: 'submit_answer', questionId: question.questionId, optionId: red.id });
    expect(await host.next('game:participant_answered')).toMatchObject({ answeredCount: 1 });

    // Authoritative timer = Durable Object alarm
    const stub = env.Main.get(env.Main.idFromName(room));
    expect(await runDurableObjectAlarm(stub)).toBe(true);

    const revealed = await player.next('game:answer_revealed');
    expect(revealed).toMatchObject({ correctOptionId: red.id });
    expect(revealed.myPoints as number).toBeGreaterThan(0);

    host.close();
    player.close();
  });
});
