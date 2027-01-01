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

  it("migrationName keys on basename and is idempotent", async () => {
    await checkProperty(
      "migrationName.basename-idempotent",
      fc.property(pathArb, (path) => {
        const name = migrationName(path);
        assert.equal(name.includes("/"), false);
        assert.equal(migrationName(name), name);
        assert.equal(path.endsWith(name), true);
      }),
    );
  });

  it("isMigrationFile is true exactly when the path ends with .sql", async () => {
    await checkProperty(
      "isMigrationFile.sql-suffix",
      fc.property(fc.string(), (path) => {
        assert.equal(isMigrationFile(path), path.endsWith(".sql"));
      }),
    );
  });

  it("pendingMigrations drops non-sql paths and already-applied names", async () => {
    await checkProperty(
      "pendingMigrations.excludes-applied-and-nonsql",
      fc.property(
        fc.array(pathArb, { maxLength: 24 }),
        fc.array(sqlName, { maxLength: 12 }),
        (paths, applied) => {
          const pending = pendingMigrations(paths, applied);
          const appliedSet = new Set(applied);
          for (const row of pending) {
            assert.equal(row.path.endsWith(".sql"), true);
            assert.equal(appliedSet.has(row.name), false);
          }
          for (const path of paths) {
            if (!path.endsWith(".sql")) {
              assert.equal(
                pending.some((row) => row.path === path),
                false,
              );
            }
          }
        },
      ),
    );
  });

  it("pendingMigrations output names are a subset of sql basenames from the input", async () => {
    await checkProperty(
      "pendingMigrations.names-from-input-sql",
      fc.property(fc.array(pathArb, { maxLength: 24 }), (paths) => {
        const sqlNames = new Set(paths.filter((path) => path.endsWith(".sql")).map(migrationName));
        const pending = pendingMigrations(paths, []);
        assert.ok(pending.length <= paths.filter((path) => path.endsWith(".sql")).length);
        for (const row of pending) {
          assert.equal(sqlNames.has(row.name), true);
          assert.equal(paths.includes(row.path), true);
        }
      }),
    );
  });
});
