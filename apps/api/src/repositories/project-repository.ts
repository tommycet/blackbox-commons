import type { CandidateTransition, ControllerFamily, ProtocolCapsule, TraceEvent } from "@blackbox/protocol-core";
import type { ReviewHistory } from "@blackbox/protocol-core";

interface SQLiteStatement {
  get(...parameters: string[]): unknown;
  run(...parameters: string[]): unknown;
}

interface SQLiteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SQLiteStatement;
  close(): void;
}

interface SQLiteModule {
  DatabaseSync: new (path: string) => SQLiteDatabase;
}

export interface ProjectRecord {
  id: string;
  controllerFamily: ControllerFamily;
  traces: TraceEvent[];
  labels: Array<{ eventId: string; observation: TraceEvent["observation"] }>;
  transitions: CandidateTransition[];
  reviewHistory: ReviewHistory;
  capsule?: ProtocolCapsule;
  metrics?: { heldOutAccuracy: number; unsafeCommandRate: number; coverage?: number };
  publication?: { storageRoot: string; digest: string; version: number; txHash?: string };
  agent?: { sealedKeyBlob: string; mintTxHash?: string; tokenId?: number };
}

export class ProjectRepository {
  private readonly projects = new Map<string, ProjectRecord>();
  private readonly database?: SQLiteDatabase;

  constructor(databasePath = ":memory:") {
    if (databasePath !== ":memory:") {
      const sqlite = process.getBuiltinModule("node:sqlite") as SQLiteModule | undefined;
      if (!sqlite) throw new Error("This Node runtime does not provide node:sqlite; use Node.js 22 or newer");
      this.database = new sqlite.DatabaseSync(databasePath);
      this.database.exec("CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
    }
  }

  create(controllerFamily: ControllerFamily = "Candlepin-2008"): ProjectRecord {
    const id = `project_${Date.now().toString(36)}_${this.projects.size + 1}`;
    const project: ProjectRecord = { id, controllerFamily, traces: [], labels: [], transitions: [], reviewHistory: { actions: [] } };
    this.projects.set(id, project);
    this.persist(project);
    return project;
  }

  get(id: string): ProjectRecord | undefined {
    const cached = this.projects.get(id);
    if (cached || !this.database) return cached;
    const row = this.database.prepare("SELECT payload FROM projects WHERE id = ?").get(id) as { payload: string } | undefined;
    if (!row) return undefined;
    const project = JSON.parse(row.payload) as ProjectRecord;
    this.projects.set(id, project);
    return project;
  }

  ensure(id: string): ProjectRecord {
    return this.get(id) ?? (() => {
      const project: ProjectRecord = { id, controllerFamily: "Candlepin-2008" as ControllerFamily, traces: [], labels: [], transitions: [], reviewHistory: { actions: [] } };
      this.projects.set(id, project);
      this.persist(project);
      return project;
    })();
  }

  persist(project: ProjectRecord): void {
    this.database?.prepare("INSERT INTO projects (id, payload) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload").run(project.id, JSON.stringify(project));
  }

  close(): void {
    this.database?.close();
  }
}
