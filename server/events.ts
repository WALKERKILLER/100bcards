import type Database from 'better-sqlite3';

interface EventRow {
  seq: number;
  owner_id: string | null;
  kind: string;
  revision: number;
}
export interface SubscriptionClient {
  owner: string | null;
  queue: EventRow[];
  reset: boolean;
  wake?: () => void;
}

export class EventHub {
  private clients = new Set<SubscriptionClient>();
  private last = 0;

  constructor(private db: Database.Database, private timeline: () => string) {}

  get cursor() {
    return this.last;
  }

  private rows(seq: number) {
    return this.db
      .prepare('SELECT seq,owner_id,kind,revision FROM sync_events WHERE seq>? ORDER BY seq LIMIT 501')
      .all(seq) as EventRow[];
  }

  subscribe(owner: string | null, cursor: string) {
    const split = cursor.lastIndexOf(':');
    const seq = Number(cursor.slice(split + 1));
    const range = this.db.prepare('SELECT min(seq) AS lo,max(seq) AS hi FROM sync_events').get() as any;
    const client: SubscriptionClient = {
      owner,
      queue: [],
      reset:
        cursor.slice(0, split) !== this.timeline() ||
        !Number.isSafeInteger(seq) ||
        seq < 0 ||
        seq > (range.hi ?? 0) ||
        !!(range.lo && seq < range.lo - 1),
    };
    if (!client.reset) {
      const rows = this.rows(seq);
      client.reset = rows.length > 500;
      client.queue = rows.filter((r) => r.owner_id === null || r.owner_id === owner);
    }
    this.last = Math.max(this.last, range.hi ?? 0);
    this.clients.add(client);
    return {
      client,
      close: () => {
        client.wake?.();
        client.wake = undefined;
        this.clients.delete(client);
      },
    };
  }

  /**
   * Event-driven push: called immediately after a sync_events row commits.
   * Zero polling intervals; wakes only matching SSE subscribers.
   */
  notify() {
    if (!this.clients.size) return;
    try {
      const rows = this.rows(this.last);
      if (!rows.length) return;
      const toWake = new Set<SubscriptionClient>();
      for (const r of rows) {
        this.last = r.seq;
        for (const c of this.clients) {
          if (r.owner_id === null || r.owner_id === c.owner) {
            if (c.queue.length >= 100) c.reset = true;
            else c.queue.push(r);
            toWake.add(c);
          }
        }
      }
      if (rows.length > 500) {
        for (const c of this.clients) {
          c.reset = true;
          toWake.add(c);
        }
      }
      for (const c of toWake) {
        const wake = c.wake;
        c.wake = undefined;
        wake?.();
      }
    } catch {
      for (const c of this.clients) {
        c.reset = true;
        const wake = c.wake;
        c.wake = undefined;
        wake?.();
      }
    }
  }

  /**
   * Suspends an SSE stream with zero CPU until either a matching event arrives
   * or the heartbeat deadline elapses.
   */
  wait(client: SubscriptionClient, timeoutMs: number): Promise<void> {
    if (client.queue.length || client.reset) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        if (client.wake === done) client.wake = undefined;
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      timer.unref?.();
      client.wake = done;
    });
  }

  close() {
    for (const c of this.clients) {
      c.reset = true;
      const wake = c.wake;
      c.wake = undefined;
      wake?.();
    }
    this.clients.clear();
  }
}
