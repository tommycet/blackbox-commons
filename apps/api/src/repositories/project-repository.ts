import { execFileSync } from "node:child_process";
import type { CandidateTransition, ProtocolCapsule, TraceEvent } from "@blackbox/protocol-core";
import type { ReviewHistory } from "@blackbox/protocol-core";

export interface ProjectRecord {
  id: string;
  controllerFamily: "Candlepin-2008";
  traces: TraceEvent[];
  labels: Array<{ eventId: string; observation: TraceEvent["observation"] }>;
  transitions: CandidateTransition[];
  reviewHistory: ReviewHistory;
  capsule?: ProtocolCapsule;
  metrics?: { heldOutAccuracy: number; unsafeCommandRate: number; coverage?: number };
  publication?: { storageRoot: string; digest: string; version: number; txHash?: string };
}

export class ProjectRepository {
  private readonly projects = new Map<string, ProjectRecord>();
  private readonly databasePath: string;

  constructor(databasePath = ":memory:") {
    this.databasePath = databasePath;
    this.sql("CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
  }

  create(controllerFamily: "Candlepin-2008" = "Candlepin-2008"): ProjectRecord {
    const id = `project_${Date.now().toString(36)}_${this.projects.size + 1}`;
    const project: ProjectRecord = { id, controllerFamily, traces: [], labels: [], transitions: [], reviewHistory: { actions: [] } };
    this.projects.set(id, project);
    this.persist(project);
    return project;
  }

  get(id: string): ProjectRecord | undefined { return this.projects.get(id); }

  ensure(id: string): ProjectRecord {
    return this.projects.get(id) ?? (() => {
      const project: ProjectRecord = { id, controllerFamily: "Candlepin-2008", traces: [], labels: [], transitions: [], reviewHistory: { actions: [] } };
      this.projects.set(id, project);
      this.persist(project);
      return project;
    })();
  }

  persist(project: ProjectRecord): void {
    const payload = JSON.stringify(project).replaceAll("'", "''");
    this.sql(`INSERT OR REPLACE INTO projects (id, payload) VALUES ('${project.id.replaceAll("'", "''")}', '${payload}')`);
  }

  private sql(statement: string): void {
    if (this.databasePath === ":memory:") return;
    execFileSync("sqlite3", [this.databasePath], { input: statement, stdio: ["pipe", "ignore", "ignore"] });
  }
}
