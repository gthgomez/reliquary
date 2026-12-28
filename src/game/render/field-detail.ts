// Purely decorative simulation. Quest state, occupancy, the player's gait,
// gestures and dialogue all stay on the original clocks.
export class FieldDetail {
  private elapsed = 0;
  private samples = 0;
  private healthyWindows = 0;
  private simplified = false;
  private stamp = 0;
  private idle = new Map<object, { at: number; seen: number; value: unknown }>();

  get ambient() { return !this.simplified; }

  reset() {
    this.elapsed = this.samples = this.healthyWindows = 0;
    this.simplified = false;
    this.idle.clear();
  }

  beginFrame(intervalMs: number) {
    // Release detached pose canvases when residents leave the viewport.
    for (const [actor, entry] of this.idle) {
      if (entry.seen !== this.stamp) this.idle.delete(actor);
    }
    this.stamp++;
    if (!Number.isFinite(intervalMs) || intervalMs <= 0 || intervalMs > 250) {
      this.elapsed = this.samples = this.healthyWindows = 0;
      this.idle.clear();
      return;
    }
    this.elapsed += intervalMs;
    this.samples++;
    if (this.elapsed < 1000) return;

    // A sustained <40 fps cuts optional effects. Demand three windows
    // above 50 fps before restoring them to avoid threshold flicker.
    const mean = this.elapsed / this.samples;
    this.healthyWindows = mean < 20 ? this.healthyWindows + 1 : 0;
    if (mean > 25) this.simplified = true;
    else if (this.healthyWindows >= 3) this.simplified = false;
    this.elapsed = this.samples = 0;
  }

  /** One immutable map resident has one kind of idle sample for its lifetime.
   * Always re-evaluate with absolute time on promotion or return to view. */
  sample<T>(actor: object, now: number, distance: number, urgent: boolean, resolve: () => T): T {
    if (urgent || distance <= 3) {
      this.idle.delete(actor);
      return resolve();
    }
    const period = (distance <= 6 ? 50 : 100) * (this.simplified ? 2 : 1);
    const last = this.idle.get(actor);
    if (last && now >= last.at && now - last.at < period) {
      last.seen = this.stamp;
      return last.value as T;
    }
    const value = resolve();
    if (value != null) this.idle.set(actor, { at: now, seen: this.stamp, value });
    else this.idle.delete(actor);
    return value;
  }
}
