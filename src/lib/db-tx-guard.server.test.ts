// A query made through the pool while a transaction is open needs a second connection. With enough
// requests at once every connection is held by a waiting transaction and the server stops answering.
// This reads the server sources and fails on any such call inside code that receives a `tx`.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const LIB = join(process.cwd(), "src", "lib");

interface Fn {
  name: string;
  node: ts.FunctionLikeDeclaration;
  /** Position of the optional `conn` parameter, or -1. */
  connAt: number;
}

function parse(file: string, text: string): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
}

function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  node.forEachChild((child) => walk(child, visit));
}

function topLevelFunctions(source: ts.SourceFile): Fn[] {
  const found: Fn[] = [];
  const add = (name: string, node: ts.FunctionLikeDeclaration) => {
    const connAt = node.parameters.findIndex((p) => p.name.getText() === "conn");
    found.push({ name, node, connAt });
  };
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) add(statement.name.text, statement);
    if (ts.isVariableStatement(statement))
      for (const d of statement.declarationList.declarations)
        if (d.initializer && ts.isArrowFunction(d.initializer))
          add(d.name.getText(), d.initializer);
  }
  return found;
}

interface Call {
  name: string;
  args: number;
  /** True when the caller hands its own `conn` on. */
  passesConn: boolean;
  /** True for the right-hand side of `conn ?? …`, which runs only when conn was left out. */
  fallback: boolean;
  line: number;
}

function isConnFallback(node: ts.Node): boolean {
  for (let n = node; n.parent; n = n.parent)
    if (
      ts.isBinaryExpression(n.parent) &&
      n.parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken &&
      n.parent.left.getText() === "conn"
    )
      return true;
  return false;
}

function lineOf(node: ts.Node): number {
  return node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;
}

/** Calls made by name inside `node`. */
function callsIn(node: ts.Node): Call[] {
  const calls: Call[] = [];
  walk(node, (n) => {
    if (!ts.isCallExpression(n) || !ts.isIdentifier(n.expression)) return;
    calls.push({
      name: n.expression.text,
      args: n.arguments.length,
      passesConn: n.arguments.some((a) => a.getText() === "conn"),
      fallback: isConnFallback(n),
      line: lineOf(n),
    });
  });
  return calls;
}

/** Names of functions that query through the pool, and of those that do so when `conn` is omitted. */
function poolReaders(functions: Fn[]) {
  const always = new Set<string>(["getDb"]);
  const withoutConn = new Map<string, number>();
  const usesPool = (call: Call) =>
    always.has(call.name) || call.args <= (withoutConn.get(call.name) ?? -1);

  let grew = true;
  while (grew) {
    grew = false;
    for (const fn of functions) {
      if (always.has(fn.name) || withoutConn.has(fn.name)) continue;
      const calls = fn.node.body ? callsIn(fn.node.body) : [];
      // A pool read that happens even when the caller passes conn makes the function a reader
      // always. `conn ?? getDb().db`, or handing conn on, only reads when conn is left out.
      const ignoresConn = (c: Call) => usesPool(c) && !c.passesConn && !c.fallback;
      if (fn.connAt < 0 ? calls.some(usesPool) : calls.some(ignoresConn)) {
        always.add(fn.name);
        grew = true;
      } else if (calls.some((c) => usesPool(c) || (c.passesConn && withoutConn.has(c.name)))) {
        withoutConn.set(fn.name, fn.connAt);
        grew = true;
      }
    }
  }
  return usesPool;
}

/** Every function whose first parameter is `tx`: transaction callbacks and the helpers they call. */
function transactionBodies(source: ts.SourceFile): ts.FunctionLikeDeclaration[] {
  const bodies: ts.FunctionLikeDeclaration[] = [];
  walk(source, (n) => {
    if (!ts.isFunctionLike(n)) return;
    const fn = n as ts.FunctionLikeDeclaration;
    if (fn.body && fn.parameters[0]?.name.getText() === "tx") bodies.push(fn);
  });
  return bodies;
}

/** Uses of the pool handle itself: `db.select()`, `db.transaction()`, `helper(db)`. */
function poolHandleUses(node: ts.Node): number[] {
  const lines: number[] = [];
  walk(node, (n) => {
    if (!ts.isIdentifier(n) || n.text !== "db") return;
    const p = n.parent;
    if (ts.isPropertyAccessExpression(p) && p.name === n) return;
    lines.push(lineOf(n));
  });
  return lines;
}

function violations(sources: ts.SourceFile[]): string[] {
  const usesPool = poolReaders(sources.flatMap(topLevelFunctions));
  return sources.flatMap((source) =>
    transactionBodies(source).flatMap((fn) => [
      ...callsIn(fn.body!)
        .filter(usesPool)
        .map((c) => `${source.fileName}:${c.line} ${c.name}()`),
      ...poolHandleUses(fn.body!).map((line) => `${source.fileName}:${line} db`),
    ]),
  );
}

describe("no pool query inside a transaction", () => {
  it("catches a helper that falls back to the pool, and accepts the same helper given tx", () => {
    const bad = parse(
      "sample.server.ts",
      `async function latest(conn?: Db) { return (conn ?? getDb().db).select(); }
       async function check(amount: number) { return latest(); }
       async function approve(amount: number, conn?: Db) { return latest(conn); }
       db.transaction(async (tx) => { await latest(); await check(1); await approve(1);
         await latest(tx); await approve(1, tx); });`,
    );
    expect(violations([bad])).toEqual([
      "sample.server.ts:4 latest()",
      "sample.server.ts:4 check()",
      "sample.server.ts:4 approve()",
    ]);
  });

  it("catches the pool handle itself, and a helper that drops the conn it was given", () => {
    const bad = parse(
      "sample.server.ts",
      `async function latest(conn?: Db) { return (conn ?? getDb().db).select(); }
       async function forgets(amount: number, conn?: Db) { return latest(); }
       db.transaction(async (tx) => { await db.select(); await latest(db); await forgets(1, tx); });`,
    );
    expect(violations([bad])).toEqual([
      "sample.server.ts:3 forgets()",
      "sample.server.ts:3 db",
      "sample.server.ts:3 db",
    ]);
  });

  it("finds none in the server modules", () => {
    const sources = readdirSync(LIB, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".functions.ts"))
      .map((f) => parse(f, readFileSync(join(LIB, f), "utf8")));
    expect(sources.length).toBeGreaterThan(100);
    expect(violations(sources)).toEqual([]);
  });
});
