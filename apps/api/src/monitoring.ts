export interface AuditRecord { at: string; kind: string; detail: Record<string, unknown>; }
export class AuditLog {
  records: AuditRecord[] = [];
  record(kind: string, detail: Record<string, unknown> = {}): AuditRecord {
    const r = { at: new Date().toISOString(), kind, detail };
    this.records.push(r); return r;
  }
}
export class EmergencyShutdown {
  private stopped = false; reason = "";
  constructor(private audit = new AuditLog()) {}
  stop(reason: string): void { this.stopped = true; this.reason = reason; this.audit.record("emergency_shutdown", { reason }); }
  resume(): void { this.stopped = false; this.reason = ""; this.audit.record("emergency_resume", {}); }
  get isStopped(): boolean { return this.stopped; }
  assertRunning(): void { if (this.stopped) throw new Error(`Emergency shutdown active: ${this.reason}`); }
}
export function health(startedAt = Date.now()): { ok: true; uptimeMs: number; at: string } {
  return { ok: true, uptimeMs: Date.now() - startedAt, at: new Date().toISOString() };
}
