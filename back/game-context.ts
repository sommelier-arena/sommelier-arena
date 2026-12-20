/**
 * game-context.ts
 *
 * Minimal interface exposing the GameSession state and helpers that extracted
 * handler modules need. The GameSession class implements this interface and
 * passes `this` when calling handlers.
 */
import type { Connection } from 'partyserver';
import type { SessionPhase, Wine, Participant } from './types';
import type { TimerManager } from './timer';

export interface GameContext {
  // ── Room primitives (provided by partyserver's Server) ─────────────────────
  /** Room id = 4-digit session code. */
  readonly name: string;
  readonly storage: DurableObjectStorage;
  /** Optional KV session index; undefined when HOSTS_KV is not bound. */
  readonly hostsKv: KVNamespace | undefined;
  getConnection(id: string): Connection | undefined;
  /** Raw broadcast of an already-serialized message. */
  broadcast(msg: string, without?: string[]): void;

  // ── Core state ─────────────────────────────────────────────────────────────
  wines: Wine[];
  phase: SessionPhase;
  timerSeconds: number;
  currentRound: number;
  currentQuestion: number;
  hostId: string | null;
  sessionTitle: string;
  createdAt: string;
  hostConnectionId: string | null;
  hostDisconnectedAt: number | null;
  readonly timer: TimerManager;
  participants: Map<string, Participant>;
  inFlightAnswers: Map<string, string>;

  // ── Helpers exposed to handlers ────────────────────────────────────────────
  /** Serializes `{ type, ...data }` and broadcasts it. */
  broadcastEvent(type: string, data: object, exclude?: string[]): void;
  broadcastQuestion(): Promise<void>;
  saveState(): Promise<void>;
  upsertKvSession(update: {
    status?: 'waiting' | 'active' | 'ended';
    finalRankings?: { pseudonym: string; score: number }[];
  }): Promise<void>;
  endGame(): Promise<void>;
  getLobbyParticipants(): string[];
  startTimer(): Promise<void>;
  buildQuestionPayload(): object;
}
