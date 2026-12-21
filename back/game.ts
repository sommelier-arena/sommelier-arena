import { Server, routePartykitRequest } from 'partyserver';
import type { Connection, WSMessage } from 'partyserver';
import type { SessionPhase, Wine, Participant, SessionListEntry, SavedState } from './types';
export type { SessionPhase, Wine, Participant, SessionListEntry, SavedState };
export type { QuestionCategory, AnswerOption, Question, ParticipantAnswer } from './types';
import { TimerManager } from './timer';
import type { GameContext } from './game-context';

import {
  handleCreateSession,
  handleUpdateSession,
  handleRejoinHost,
  handleJoinSession,
  handleRejoinSession,
} from './handlers/session';
import {
  handleHostStart,
  handleHostPause,
  handleHostResume,
  handleHostReveal,
  handleHostNext,
  handleHostEnd,
  handleSubmitAnswer,
} from './handlers/game-flow';
import { startTimer, handleTimerExpiry } from './handlers/timer';
import { saveState, upsertKvSession, endGame } from './persistence';
import { buildQuestionPayload, broadcastQuestion, getLobbyParticipants, broadcastEvent } from './question';

/** Worker bindings (see wrangler.jsonc). HOSTS_KV is optional and unbound by default. */
export interface Env {
  Main: DurableObjectNamespace<GameSession>;
  HOSTS_KV?: KVNamespace;
}

// ─── GameSession Durable Object ───────────────────────────────────────────────
// Bound as `Main` → served at /parties/main/:room (one room per session code).

export class GameSession extends Server<Env> implements GameContext {
  // ── In-memory state (restored from disk in onStart) ──────────────────────
  wines: Wine[] = [];
  phase: SessionPhase = 'waiting';
  timerSeconds = 60;
  currentRound = 0;
  currentQuestion = 0;
  hostId: string | null = null;
  sessionTitle = '';
  createdAt = '';
  hostConnectionId: string | null = null;
  hostDisconnectedAt: number | null = null;
  readonly timer = new TimerManager();

  // Keyed by pseudonym (unique per session)
  participants = new Map<string, Participant>();
  // Keyed by `${participantId}:${questionId}`
  inFlightAnswers = new Map<string, string>();

  get storage(): DurableObjectStorage {
    return this.ctx.storage;
  }

  get hostsKv(): KVNamespace | undefined {
    return this.env.HOSTS_KV;
  }

  // ── Restore persisted state when DO wakes ────────────────────────────────

  async onStart() {
    const state = await this.storage.get<SavedState>('state');
    if (state) {
      this.wines = state.wines;
      this.phase = state.phase;
      this.timerSeconds = state.timerSeconds;
      this.currentRound = state.currentRound;
      this.currentQuestion = state.currentQuestion;
      this.hostId = state.hostId;
      this.sessionTitle = state.sessionTitle;
      this.createdAt = state.createdAt;
      this.hostDisconnectedAt = state.hostDisconnectedAt ?? null;
    }

    // Restore participants from disk
    const allKeys = await this.storage.list<Participant>({ prefix: 'participant:' });
    for (const [key, value] of allKeys) {
      const pseudonym = key.slice('participant:'.length);
      this.participants.set(pseudonym, {
        ...value,
        socketId: '',
        connected: false,
        answeredQuestions: new Set(Array.isArray((value as any).answeredQuestions)
          ? (value as any).answeredQuestions
          : []),
      });
    }
  }

  // ── New connection ────────────────────────────────────────────────────────

  onConnect(conn: Connection) {
    conn.send(JSON.stringify({
      type: 'server:state_snapshot',
      phase: this.phase,
      code: this.name,
    }));
  }

  // ── Message dispatcher ────────────────────────────────────────────────────

  async onMessage(sender: Connection, message: WSMessage) {
    if (typeof message !== 'string') return;
    let event: { type: string; [key: string]: unknown };
    try {
      event = JSON.parse(message);
    } catch {
      return;
    }

    switch (event.type) {
      case 'create_session':
        await handleCreateSession(this, event, sender);
        break;
      case 'update_session':
        await handleUpdateSession(this, event, sender);
        break;
      case 'rejoin_host':
        await handleRejoinHost(this, event, sender);
        break;
      case 'join_session':
        await handleJoinSession(this, event, sender);
        break;
      case 'rejoin_session':
        await handleRejoinSession(this, event, sender);
        break;
      case 'host:start':
        await handleHostStart(this, sender);
        break;
      case 'host:pause':
        handleHostPause(this, sender);
        break;
      case 'host:resume':
        await handleHostResume(this, sender);
        break;
      case 'host:reveal':
        await handleHostReveal(this, sender);
        break;
      case 'host:next':
        await handleHostNext(this, sender);
        break;
      case 'host:end':
        await handleHostEnd(this, sender);
        break;
      case 'submit_answer':
        handleSubmitAnswer(this, event, sender);
        break;
    }
  }

  // ── Connection closed ─────────────────────────────────────────────────────

  onClose(conn: Connection) {
    if (conn.id === this.hostConnectionId) {
      this.hostConnectionId = null;
      if (this.phase !== 'waiting' && this.phase !== 'ended') {
        // Grace period: don't end the game immediately.
        // Set a 1-hour alarm — if the host doesn't reconnect, the alarm ends it.
        this.timer.clear();
        this.hostDisconnectedAt = Date.now();
        void this.storage.setAlarm(Date.now() + 3_600_000);
        void this.saveState();
      }
      return;
    }

    for (const [, participant] of this.participants) {
      if (participant.socketId === conn.id) {
        participant.connected = false;
        if (this.phase === 'waiting') {
          this.broadcastEvent('lobby:updated', {
            participants: this.getLobbyParticipants(),
            count: this.participants.size,
          });
        }
        break;
      }
    }
  }

  // ── Alarm: authoritative timer expiry or host disconnect grace period ────

  async onAlarm() {
    if (this.hostDisconnectedAt && !this.hostConnectionId) {
      // Host grace period expired — end the game
      this.hostDisconnectedAt = null;
      await endGame(this);
    } else {
      // Normal question timer expiry
      await handleTimerExpiry(this);
    }
  }

  // ── GameContext interface implementation (delegates to extracted modules) ──

  async saveState(): Promise<void> { return saveState(this); }
  async upsertKvSession(update: Parameters<typeof upsertKvSession>[1]): Promise<void> {
    return upsertKvSession(this, update);
  }
  async endGame(): Promise<void> { return endGame(this); }
  async startTimer(): Promise<void> { return startTimer(this); }
  async broadcastQuestion(): Promise<void> { return broadcastQuestion(this); }
  buildQuestionPayload(): object { return buildQuestionPayload(this); }
  getLobbyParticipants(): string[] { return getLobbyParticipants(this); }
  broadcastEvent(type: string, data: object, exclude?: string[]): void {
    return broadcastEvent(this, type, data, exclude);
  }
}

// ─── Worker entry point ───────────────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return (
      (await routePartykitRequest(request, env)) ||
      new Response('Not Found', { status: 404 })
    );
  },
} satisfies ExportedHandler<Env>;
