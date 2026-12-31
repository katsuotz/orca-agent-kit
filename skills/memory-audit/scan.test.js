import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { groupSimilar, loadLessons } from "./scan.js";

test("groups similar active lessons of one folder and leaves out the rest", () => {
	const banks = mkdtempSync(join(tmpdir(), "memory-audit-"));
	mkdirSync(join(banks, "bank"));
	const db = new Database(join(banks, "bank", "mnemopi.db"));
	db.run(
		"CREATE TABLE working_memory (id, source, content, created_at INTEGER PRIMARY KEY, metadata_json, superseded_by, valid_until)",
	);
	db.run("CREATE TABLE memory_embeddings (memory_id, embedding_json)");
	const add = (id, vector, { source = "coding-agent-learn", cwd = "C:\\app", supersededBy = null, validUntil = null } = {}) => {
		db.run(
			"INSERT INTO working_memory (id, source, content, metadata_json, superseded_by, valid_until) VALUES (?, ?, ?, ?, ?, ?)",
			[id, source, id, JSON.stringify({ cwd }), supersededBy, validUntil],
		);
		if (vector) db.run("INSERT INTO memory_embeddings VALUES (?, ?)", [id, JSON.stringify(vector)]);
	};
	add("first", [1, 0]);
	add("other topic", [0, 1]);
	add("rewrite", [0.95, 0.2]);
	add("no embedding", null);
	add("explicit retain", [0.9, 0.3], { source: "coding-agent-retain" });
	add("retired", [1, 0], { validUntil: "2020-01-01T00:00:00.000Z" });
	add("replaced", [1, 0], { supersededBy: "first" });
	add("chat transcript", [1, 0], { source: "coding-agent-transcript" });
	add("other folder", [1, 0], { cwd: "C:\\elsewhere" });
	db.close();

	const groups = groupSimilar(loadLessons("c:\\app", banks)).map(group => group.map(lesson => lesson.id));
	rmSync(banks, { recursive: true });
	expect(groups).toHaveLength(3);
	expect(groups).toContainEqual(["first", "rewrite", "explicit retain"]);
	expect(groups).toContainEqual(["other topic"]);
	expect(groups).toContainEqual(["no embedding"]);
});
