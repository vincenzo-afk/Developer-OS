import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Vercel runs these files as native ES modules without bundling. An alias or a
// missing ".js" compiles and passes locally, then crashes every API request.
describe("serverless import chain", () => {
  it("uses only package names and relative .js specifiers", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const files = [
      "{api,server,shared,drizzle}/**/*.ts",
      "client/src/data/*.ts",
    ]
      .flatMap(pattern => globSync(pattern, { cwd: root }))
      .filter(file => !file.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(10);

    const broken = files.flatMap(file => {
      const source = readFileSync(path.join(root, file), "utf8");
      return [
        ...source.matchAll(
          /^(?:import|export)\s(?!type)[^;]*?from\s+["']([^"']+)["']/gm
        ),
      ]
        .map(match => match[1])
        .filter(
          name =>
            /^@(\/|shared)/.test(name) ||
            (name.startsWith(".") && !name.endsWith(".js"))
        )
        .map(name => `${file}: ${name}`);
    });
    expect(broken).toEqual([]);
  });
});
