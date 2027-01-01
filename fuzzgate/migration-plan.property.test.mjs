import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { isMigrationFile, migrationName, pendingMigrations } from "../scripts/migration-plan.mjs";
import { checkProperty } from "./check-property.mjs";

const sqlName = fc.stringMatching(/^[0-9]{4}_[a-z][a-z0-9_]{0,20}\.sql$/);
const dir = fc.constantFrom("migrations", "migrations/auth", "other", "");
const pathArb = fc.oneof(
  fc.tuple(dir, sqlName).map(([folder, name]) => (folder ? `${folder}/${name}` : name)),
  fc.constantFrom("auth", "README.md", "migrations/auth", "notes.txt"),
);

describe("fuzzgate migration-plan", () => {
  it("pendingMigrations is sorted and empty after apply", async () => {
    await checkProperty(
      "pendingMigrations.apply-idempotent",
      fc.property(
        fc.array(pathArb, { maxLength: 24 }),
        fc.array(sqlName, { maxLength: 12 }),
        (paths, applied) => {
          const pending = pendingMigrations(paths, applied);
          const names = pending.map((row) => row.name);
          assert.deepEqual(
            names,
            [...names].sort((a, b) => a.localeCompare(b)),
          );
          for (const row of pending) {
            assert.equal(isMigrationFile(row.path), true);
            assert.equal(row.name, migrationName(row.path));
            assert.equal(applied.includes(row.name), false);
          }
          const afterApply = pendingMigrations(paths, [...applied, ...names]);
          assert.deepEqual(afterApply, []);
        },
      ),
    );
  });
});
