/**
 * Players asking the GM to start an RP scene: joining the queue while no scene is active.
 * No Foundry dependencies. The first look only records who is waiting, so a GM who
 * reloads doesn't get alerted again for requests already made.
 */
export class SceneRequests {
  constructor() { this.waiting = null; }

  /** Ids of players who newly asked for a scene since the last check. */
  check(state) {
    const waiting = state?.active ? [] : [...(state?.participants ?? [])];
    const previous = this.waiting;
    this.waiting = new Set(waiting);
    return previous ? waiting.filter(id => !previous.has(id)) : [];
  }
}
