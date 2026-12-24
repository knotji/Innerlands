/** Remembers the `cap` values used last, and forgets the one left alone the longest. */
export class Recent<Value> {
  private kept = new Map<string, Value>();
  constructor(private cap: number) {}

  get size() {
    return this.kept.size;
  }

  get(key: string) {
    const value = this.kept.get(key);
    if (value !== undefined) this.set(key, value);
    return value;
  }

  set(key: string, value: Value) {
    this.kept.delete(key);
    this.kept.set(key, value);
    if (this.kept.size > this.cap) this.kept.delete(this.kept.keys().next().value!);
  }
}

/** Lets each address do something `most` times in every `span` milliseconds. */
export class Limiter {
  // Windows all last the same time, so the map stays in the order they end.
  private seen = new Map<string, { count: number; until: number }>();
  constructor(
    private most: number,
    private span: number,
    private cap = 5000
  ) {}

  get size() {
    return this.seen.size;
  }

  /** Counts one more for the address. Returns 0 when it may go ahead, or the seconds it has to wait. */
  wait(address: string, now = Date.now()): number {
    let entry = this.seen.get(address);
    if (!entry || entry.until <= now) {
      this.seen.delete(address);
      entry = { count: 0, until: now + this.span };
      this.seen.set(address, entry);
      this.tidy(now);
    }
    if (entry.count >= this.most) return Math.ceil((entry.until - now) / 1000);
    entry.count++;
    return 0;
  }

  private tidy(now: number) {
    for (const [address, entry] of this.seen) {
      if (entry.until > now && this.seen.size <= this.cap) break;
      this.seen.delete(address);
    }
  }
}
