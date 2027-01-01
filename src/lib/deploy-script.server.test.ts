// Runs the real deploy.sh in a temporary folder with stand-in commands, so nothing is fetched,
// built or restarted. It checks that a failed migration stops the deploy.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function deploy(migrateExit: number) {
  const dir = mkdtempSync(join(tmpdir(), "rooh-deploy-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  copyFileSync(join(process.cwd(), "deploy.sh"), join(dir, "deploy.sh"));
  writeFileSync(join(dir, ".env"), "DATABASE_URL=postgres://stand-in\n");
  const stub = (name: string, body: string) => {
    writeFileSync(
      join(bin, name),
      `#!/usr/bin/env bash\necho "${name} $*" >> "${dir}/calls"\n${body}\n`,
    );
    chmodSync(join(bin, name), 0o755);
  };
  stub("git", "exit 0");
  stub("bun", `[ "$1 $2" = "run db:migrate" ] && exit ${migrateExit}; exit 0`);
  // The build stand-in fails, which ends the script right after the step under test.
  stub("bunx", "exit 7");
  stub("systemctl", "exit 0");
  const run = spawnSync("bash", [join(dir, "deploy.sh")], {
    env: { HOME: dir, PATH: `${bin}:/usr/bin:/bin` },
    encoding: "utf8",
  });
  return { status: run.status, out: run.stdout, calls: readFileSync(join(dir, "calls"), "utf8") };
}

describe.skipIf(process.platform === "win32")("deploy.sh and database migrations", () => {
  it("stops with an error, before building or restarting, when the migration fails", () => {
    const r = deploy(1);
    expect(r.status).toBe(1);
    expect(r.out).toContain("Database migration failed");
    expect(r.calls).toContain("bun run db:migrate");
    expect(r.calls).not.toContain("bunx");
    expect(r.calls).not.toContain("systemctl");
  });

  it("goes on to the build when the migration succeeds", () => {
    const r = deploy(0);
    expect(r.calls).toContain("bunx vite build");
    expect(r.out).not.toContain("Database migration failed");
  });
});
