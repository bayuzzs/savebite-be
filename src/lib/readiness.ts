export class Readiness {
  private stopping = false;
  private inFlight: Promise<boolean> | undefined;
  private startedAt = 0;
  private cached = { ready: false, until: 0 };
  constructor(private readonly probe: () => Promise<unknown>, private readonly timeoutMs = 2000) {}

  stop() { this.stopping = true; this.cached = { ready: false, until: 0 }; }
  async check(): Promise<boolean> {
    if (this.stopping) return false;
    const now = Date.now();
    if (this.cached.until > now) return this.cached.ready;
    if (!this.inFlight) {
      this.startedAt = now;
      this.inFlight = Promise.resolve().then(this.probe).then(() => true, () => false).then((ready) => {
        this.cached = { ready, until: Date.now() + 1000 };
        this.inFlight = undefined;
        return ready;
      });
    }
    const remaining = this.timeoutMs - (now - this.startedAt);
    if (remaining <= 0) return false;
    let timer: NodeJS.Timeout | undefined;
    try {
      const ready = await Promise.race([this.inFlight, new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), remaining);
        timer.unref();
      })]);
      // A timed-out DB query stays in-flight until it settles; new checks cannot pile up queries.
      return ready && !this.stopping;
    } finally { if (timer) clearTimeout(timer); }
  }
}
