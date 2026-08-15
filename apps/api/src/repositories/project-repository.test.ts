import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ProjectRepository } from "./project-repository.js";

it("reloads persisted projects from SQLite", async () => {
  const directory = await mkdtemp(join(tmpdir(), "blackbox-repository-"));
  const database = join(directory, "projects.sqlite");
  try {
    const first = new ProjectRepository(database);
    const project = first.create();
    project.transitions = [{ id: "t1", fromState: "Idle", eventKey: "tx:1", toState: "Ready", evidenceEventIds: ["e1"], confidence: 0.9, status: "proposed" }];
    first.persist(project);
    first.close();
    const second = new ProjectRepository(database);
    expect(second.get(project.id)?.transitions).toHaveLength(1);
    second.close();
  } finally { await rm(directory, { recursive: true, force: true }); }
});
