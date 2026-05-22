export type RuntimeEvent =
  | { type: "run.started"; runId: string }
  | { type: "config.loaded"; path: string }
  | { type: "diff.collected"; files: number; bytes: number }
  | { type: "reviewer.started"; reviewerId: string; providerId: string }
  | { type: "reviewer.completed"; reviewerId: string; findings: number }
  | { type: "reviewer.failed"; reviewerId: string; error: string }
  | { type: "consensus.completed"; clusters: number }
  | { type: "report.written"; path: string };

export type EventListener = (event: RuntimeEvent) => void;

export class EventBus {
  private readonly listeners = new Set<EventListener>();

  on(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: RuntimeEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

