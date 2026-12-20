import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseRichBlocks, parseRichInlines } from "./rich-text-parser";

describe("rich text parser", () => {
  it("parses fenced code blocks and display math blocks safely", () => {
    const source = "先看代码：\n```ts\nconst x = 1;\n```\n再看公式：\n$$O(n \\log n)$$\n结束。";
    const blocks = parseRichBlocks(source);
    assert.equal(blocks.length, 5);
    assert.deepEqual(blocks[1], { kind: "code", lang: "ts", content: "const x = 1;" });
    assert.deepEqual(blocks[3], { kind: "math_block", expr: "O(n \\log n)" });
  });

  it("parses inline math, inline code and bold text", () => {
    const tokens = parseRichInlines("时间复杂度为 $O(n)$，调用 `push()` 实现**入栈**。");
    assert.equal(tokens.some((t) => t.kind === "math_inline" && t.expr === "O(n)"), true);
    assert.equal(tokens.some((t) => t.kind === "code_inline" && t.content === "push()"), true);
    assert.equal(tokens.some((t) => t.kind === "bold" && t.content === "入栈"), true);
  });
});
