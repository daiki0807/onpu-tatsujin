// A finger or key that was already resting on the pad cannot sustain a new hold.
// Only overlapping contacts starting within one short input burst count as one hit.
type Contact = string | number;
const TOGETHER_MS = 16;

export class PadContacts {
  private active = new Map<Contact, number>();
  private owner?: Contact;

  down(id: Contact, ms: number, press: (ms: number) => boolean | void): void {
    if (this.active.has(id)) return;
    for (const start of this.active.values()) {
      if (ms >= start && ms - start <= TOGETHER_MS) return;
    }
    this.active.set(id, ms);
    if (press(ms)) this.owner = id;
  }

  up(id: Contact, ms: number, release: (ms: number) => void): void {
    if (!this.active.delete(id)) return;
    if (this.owner !== undefined ? this.owner !== id : this.active.size > 0) return;
    this.owner = undefined;
    release(ms);
  }

  clear(): void {
    this.active.clear();
    this.owner = undefined;
  }
}
