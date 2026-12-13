export class PrefetchScheduler {
  private readonly waiting = new Map<
    string,
    { priority: number; run: () => Promise<unknown>; signal?: AbortSignal }
  >();
  private readonly active = new Set<string>();

  constructor(private readonly limit = 2) {}

  enqueue(
    key: string,
    priority: number,
    run: () => Promise<unknown>,
    signal?: AbortSignal,
  ) {
    if (this.active.has(key)) return;
    const queued = this.waiting.get(key);
    if (!queued || queued.signal?.aborted || priority < queued.priority)
      this.waiting.set(key, { priority, run, signal });
    if (this.waiting.size > 12) {
      const last = [...this.waiting].reduce((lowest, entry) =>
        entry[1].priority >= lowest[1].priority ? entry : lowest,
      );
      this.waiting.delete(last[0]);
    }
    this.drain();
  }

  private drain() {
    while (this.active.size < this.limit && this.waiting.size) {
      const [key, job] = [...this.waiting].reduce((first, entry) =>
        entry[1].priority < first[1].priority ? entry : first,
      );
      this.waiting.delete(key);
      if (job.signal?.aborted) continue;
      this.active.add(key);
      void Promise.resolve()
        .then(job.run)
        .catch(() => {
          // Navigation can retry speculative failures through its normal query.
        })
        .finally(() => {
          this.active.delete(key);
          this.drain();
        });
    }
  }
}
