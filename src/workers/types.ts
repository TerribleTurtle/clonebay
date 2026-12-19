export type { CharacterAuthToken } from '../schemas/auth';

export interface WorkerContext {
  postMessage: (msg: unknown) => void;
  setTimeout: (cb: TimerHandler, ms: number) => number;
  clearTimeout: (id: number) => void;
}
