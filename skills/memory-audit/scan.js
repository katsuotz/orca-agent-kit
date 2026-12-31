// Prints the active lessons OMP saved from one folder, similar ones grouped. Read-only.
// Usage: bun scan.js [folder]
import { Database } from "bun:sqlite";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const BANKS = join(homedir(), ".omp/agent/memories/mnemopi/banks");
const SIMILAR = 0.85; // cosine; 0.80 chained unrelated topics together on real lessons

export function loadLessons(folder, banks = BANKS) {
	return readdirSync(banks).flatMap(bank => {
		const path = join(banks, bank, "mnemopi.db");
		if (!existsSync(path)) return [];
		const db = new Database(path, { readonly: true });
		try {
			return db
				.query(
					`SELECT w.id, w.created_at AS savedAt, w.content, e.embedding_json AS vector
					 FROM working_memory w LEFT JOIN memory_embeddings e ON e.memory_id = w.id
					 WHERE w.source IN ('coding-agent-learn', 'coding-agent-retain')
					   AND json_extract(w.metadata_json, '$.cwd') = ? COLLATE NOCASE
					   AND w.superseded_by IS NULL AND (w.valid_until IS NULL OR w.valid_until > ?)
					 ORDER BY w.created_at`,
				)
				.all(folder, new Date().toISOString())
				.map(row => ({ ...row, vector: row.vector && JSON.parse(row.vector) }));
		} finally {
			db.close();
		}
	});
}

function cosine(a, b) {
	let dot = 0;
	let aa = 0;
	let bb = 0;
	for (let i = 0; i < a.length; i++) {
		dot += a[i] * b[i];
		aa += a[i] * a[i];
		bb += b[i] * b[i];
	}
	return dot / Math.sqrt(aa * bb);
}

export function groupSimilar(lessons) {
	let groups = [];
	for (const lesson of lessons) {
		const near = groups.filter(group =>
			group.some(other => lesson.vector && other.vector && cosine(lesson.vector, other.vector) >= SIMILAR),
		);
		groups = [...groups.filter(group => !near.includes(group)), [...near.flat(), lesson]];
	}
	return groups;
}

if (import.meta.main) {
	const folder = process.argv[2] ?? process.cwd();
	const lessons = loadLessons(folder);
	const groups = groupSimilar(lessons);
	const similar = groups.filter(group => group.length > 1);
	// OMP cuts long output lines, so wrap the text.
	const wrap = text => text.replace(/(.{1,160})(\s|$)/g, "$1\n").trim();

	console.log(`${lessons.length} active lessons from ${folder}, ${similar.length} groups of similar ones`);
	for (const [index, group] of similar.entries()) {
		console.log(`\n## Group ${index + 1}`);
		for (const lesson of group) console.log(`\n[${lesson.id}] ${lesson.savedAt} UTC\n${wrap(lesson.content)}`);
	}
	console.log("\n## No similar lesson\n");
	for (const [lesson] of groups.filter(group => group.length === 1))
		console.log(`[${lesson.id}] ${lesson.savedAt} UTC ${lesson.content.replace(/\s+/g, " ").slice(0, 140)}`);
}
