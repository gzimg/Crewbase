/**
 * The one place Crewbase works out "minutes in game" for an activity session,
 * so the leaderboard, resets, quotas, profiles and the bot all agree.
 *
 * - Time is from start to end (or to now, for a session still running).
 * - Away (idle) time is stored in minutes and is subtracted when the workspace
 *   counts idle time (Settings > Activity > Idle Time Tracking).
 */
export type SessionLike = {
  startTime: Date;
  endTime: Date | null;
  active?: boolean | null;
  idleTime?: bigint | number | null;
};

export function sessionMinutes(s: SessionLike, opts: { idleEnabled?: boolean; now?: number } = {}): number {
  const now = opts.now ?? Date.now();
  const end = s.endTime ? s.endTime.getTime() : s.active ? now : s.startTime.getTime();
  const length = Math.max(0, (end - s.startTime.getTime()) / 60_000);
  const idle = opts.idleEnabled === false ? 0 : Math.min(length, Number(s.idleTime || 0));
  return Math.max(0, length - idle);
}

export function idleMinutes(s: SessionLike): number {
  return Math.max(0, Number(s.idleTime || 0));
}

/** Totals for a list of sessions. Minutes are rounded once, at the end. */
export function totals(sessions: SessionLike[], opts: { idleEnabled?: boolean; now?: number } = {}) {
  let minutes = 0;
  let idle = 0;
  for (const s of sessions) {
    minutes += sessionMinutes(s, opts);
    idle += idleMinutes(s);
  }
  return { minutes: Math.round(minutes), idle: Math.round(idle) };
}
