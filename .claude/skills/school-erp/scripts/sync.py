#!/usr/bin/env python3
"""Keep the School ERP skill in step with the project.

  python3 .claude/skills/school-erp/scripts/sync.py --check
  python3 .claude/skills/school-erp/scripts/sync.py --log "What was done" \
      [--pending "What is left"] [--tests "What was run and the result"]

--log refreshes the code snapshots, the module registry reference and the auto facts,
and adds an entry to references/progress-log.md. Standard library only; Bun is used
for the module registry when available.
"""
import argparse, datetime, hashlib, json, pathlib, re, shutil, subprocess, sys, tempfile

sys.dont_write_bytecode = True
SKILL = pathlib.Path(__file__).resolve().parents[1]
ROOT = SKILL.parents[2]
FACTS = SKILL / "references" / "auto-facts.md"
LOG = SKILL / "references" / "progress-log.md"
MODULES = SKILL / "references" / "modules-and-pages.md"
WATCH = ("src", "drizzle", "scripts", "public")

COMPONENTS = ("AppShell ui Brand TaskNavigator PageTools DateField PrintLetterhead ModulePage "
              "RequirePerm forms portal-ui settings-ui IdCard StudentId AdminDashboard").split()
UI = "button input textarea label sheet dialog tabs popover calendar dropdown-menu sonner switch".split()
SNAPSHOTS = {
    "styles.css": "src/styles.css",
    "components.json.txt": "components.json",
    "package.json.txt": "package.json",
    "root-route.tsx.txt": "src/routes/__root.tsx",
    "portal-layout.tsx.txt": "src/routes/portal.tsx",
    "staff-layout.tsx.txt": "src/routes/staff.tsx",
    "portal-home.tsx.txt": "src/routes/portal.index.tsx",
    "login-route.tsx.txt": "src/routes/index.tsx",
    "components/context.ts.txt": "src/components/app/context.ts",
    **{f"components/{n}.tsx.txt": f"src/components/app/{n}.tsx" for n in COMPONENTS},
    **{f"ui/{n}.tsx.txt": f"src/components/ui/{n}.tsx" for n in UI},
    **{f"lib/{n}.ts.txt": f"src/lib/{n}.ts" for n in ("print-pad", "modules", "utils")},
}


def watched():
    for top in WATCH:
        for f in sorted((ROOT / top).rglob("*")):
            if f.is_file() and f.name not in (".DS_Store", "routeTree.gen.ts") and "__pycache__" not in f.parts:
                yield f


def fingerprint():
    h = hashlib.sha256()
    for f in sorted(watched(), key=lambda p: p.relative_to(ROOT).as_posix()):
        h.update(f.relative_to(ROOT).as_posix().encode() + b"\0")
        h.update(f.read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return h.hexdigest()[:16]


def recorded():
    if not FACTS.exists():
        return None
    m = re.search(r"Fingerprint: `([0-9a-f]+)`", FACTS.read_text(encoding="utf-8"))
    return m.group(1) if m else None


def redact(text):
    """Demo passwords never go into the skill."""
    found = re.findall(r'setPw\("([^"]+)"\)', text)
    text = re.sub(r'setPw\("[^"]+"\)', 'setPw("<demo-password>")', text)
    text = re.sub(r"(Demo accounts · password )[^<\n]+", r"\1<demo-password>", text)
    for secret in found:
        if f'"{secret}"' in text:
            sys.exit("Redaction failed: a demo password is still in a snapshot. Nothing more was written.")
    return text


def snapshots():
    missing = []
    for dest, src in SNAPSHOTS.items():
        source = ROOT / src
        if not source.exists():
            missing.append(src)
            continue
        text = source.read_text(encoding="utf-8")
        if dest.startswith("login-route"):
            text = redact(text)
        out = SKILL / "assets" / "source" / dest
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
    return missing


GEN = """import { SECTIONS, pageCount } from __SRC__;
let out = "# Modules and page registry\\n\\nGenerated from `src/lib/modules.ts` by `scripts/sync.py`. Do not edit by hand.\\n\\n| id | Label | Permission | Entries | Summary |\\n|---|---|---|---|---|\\n";
for (const s of SECTIONS) out += `| ${s.id} | ${s.label} | module.${s.id} | ${pageCount(s)} | ${s.summary} |\\n`;
out += `\\nTotal entries: ${SECTIONS.reduce((a, s) => a + pageCount(s), 0)} in ${SECTIONS.length} sections. Section landing route: /staff/m/<id>.\\n`;
for (const s of SECTIONS) { out += `\\n## ${s.label}\\n\\n`; for (const m of s.menus) out += `**${m.name}**: ` + m.pages.map((p: any) => `${p.name} \\`${p.built ?? "(not built)"}\\``).join(" · ") + "\\n\\n"; }
out += "## Outside the sections\\n\\nStaff navigation is in `src/routes/staff.tsx`, guardian navigation in `src/routes/portal.tsx`. See `roles-ids-and-views.md`.\\n";
await Bun.write(__OUT__, out);
"""


def stub_icons(match):
    names = [n.strip() for n in match.group(1).split(",") if n.strip() and not n.strip().startswith("type ")]
    return "".join(f"const {n.split(' as ')[-1]}: any = null;\n" for n in names)


def modules():
    bun = shutil.which("bun")
    if not bun:
        return "Bun not found: modules-and-pages.md was not regenerated."
    with tempfile.TemporaryDirectory() as tmp:
        script = pathlib.Path(tmp) / "gen.ts"
        # Icons are replaced by stubs so this works without node_modules.
        source = (ROOT / "src/lib/modules.ts").read_text(encoding="utf-8")
        source = re.sub(r'import\s*\{([^}]*)\}\s*from\s*"lucide-react";', stub_icons, source)
        copy = pathlib.Path(tmp) / "modules.ts"
        copy.write_text(source, encoding="utf-8")
        script.write_text(GEN.replace("__SRC__", json.dumps(str(copy)))
                          .replace("__OUT__", json.dumps(str(MODULES))), encoding="utf-8")
        run = subprocess.run([bun, str(script)], cwd=ROOT, capture_output=True, text=True)
    return None if run.returncode == 0 else "modules-and-pages.md not regenerated: " + run.stderr.strip()[:300]


def facts(today):
    routes = [p for p in (ROOT / "src/routes").rglob("*.ts*")]
    stores = sorted(p.stem for p in (ROOT / "src/lib").glob("*-store.ts"))
    tests = list((ROOT / "src").rglob("*.test.ts"))
    schema = ROOT / "src/lib/db/schema.ts"
    tables = len(re.findall(r"pgTable\(", schema.read_text(encoding="utf-8"))) if schema.exists() else 0
    migrations = sorted(p.name for p in (ROOT / "drizzle").glob("*.sql"))
    FACTS.write_text(
        f"# Auto facts\n\nWritten by `scripts/sync.py` on {today}. Do not edit by hand.\n\n"
        f"- Route files: {len(routes)}\n- Stores ({len(stores)}): {', '.join(stores)}\n"
        f"- Test files: {len(tests)}\n- Database tables: {tables}\n- Migrations: {', '.join(migrations) or 'none'}\n"
        f"- Fingerprint: `{fingerprint()}`\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--log")
    ap.add_argument("--pending")
    ap.add_argument("--tests")
    a = ap.parse_args()
    if not (ROOT / "src/styles.css").exists():
        sys.exit("This skill is not inside the School ERP repository; nothing to sync.")
    if a.check or not a.log:
        same = recorded() == fingerprint()
        print("Skill is up to date." if same else
              'Project code changed since the skill was last updated. Update the references, then run sync.py --log "...".')
        sys.exit(0 if same else 1)
    today = datetime.date.today().isoformat()
    missing = snapshots()
    warn = modules()
    entry = f"## {today} — {a.log.strip()}\n"
    entry += f"- Pending: {a.pending.strip()}\n" if a.pending else ""
    entry += f"- Checks: {a.tests.strip()}\n" if a.tests else "- Checks: none reported\n"
    old = LOG.read_text(encoding="utf-8") if LOG.exists() else "# Progress log\n\nNewest first.\n\n<!-- entries -->\n"
    LOG.write_text(old.replace("<!-- entries -->\n", f"<!-- entries -->\n\n{entry}", 1), encoding="utf-8")
    facts(today)
    for m in missing:
        print("Missing source, snapshot kept as before:", m)
    if warn:
        print(warn)
    print("Skill updated.")


if __name__ == "__main__":
    main()
