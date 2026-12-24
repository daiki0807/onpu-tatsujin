// Start on the first real hit. The meter only controls the spectacle, never
// the rhythm grade, quiz or victory. Even a full meter keeps counting hits.
export const CHARGE_MS = 6000;
export const IMPACT_MS = 480;
export const FIRE_MS = 2600;
export const FULL_HITS = 18;

export class FinisherCharge {
  hits = 0;
  deadline = 0;
  get power() { return Math.min(1, this.hits / FULL_HITS); }

  tap(now: number) {
    if (this.hits && now >= this.deadline) return false;
    if (!this.hits) this.deadline = now + CHARGE_MS;
    ++this.hits;
    return true;
  }
}
