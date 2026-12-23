import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDate, formatDateTime, getBeijingGreeting, toPlainPreview } from "./utils";

describe("date formatting", () => {
  it("displays UTC timestamps in Beijing time regardless of server timezone", () => {
    const formatted = formatDate("2026-11-13T07:56:00.000Z");
    assert.match(formatted, /15:56/);
    assert.doesNotMatch(formatted, /07:56/);
  });

  it("rolls over to the next day correctly in Beijing time", () => {
    const formatted = formatDate("2026-01-01T16:00:00.000Z");
    assert.match(formatted, /01\/02/);
    assert.match(formatted, /00:00/);
  });

  it("formats full timestamps in Beijing time for CSV exports", () => {
    const formatted = formatDateTime("2026-01-01T16:00:00.000Z");
    assert.match(formatted, /2026[/-]01[/-]02/);
    assert.match(formatted, /00:00:00/);
  });

  it("returns Beijing time-aware greetings", () => {
    assert.equal(getBeijingGreeting(new Date("2026-12-20T01:00:00.000Z")), "上午好"); // 09:00 CST
    assert.equal(getBeijingGreeting(new Date("2026-12-20T04:30:00.000Z")), "中午好"); // 12:30 CST
    assert.equal(getBeijingGreeting(new Date("2026-12-20T07:00:00.000Z")), "下午好"); // 15:00 CST
    assert.equal(getBeijingGreeting(new Date("2026-12-20T15:00:00.000Z")), "晚上好"); // 23:00 CST
    assert.equal(getBeijingGreeting(new Date("2026-12-20T18:00:00.000Z")), "晚上好"); // 02:00 CST
  });

  it("strips markdown backticks, latex delimiters and appends ellipsis when truncating", () => {
    const raw = "执行指令 `lw x1, 1000(x2)` 且复杂度为 $O(n)$ 时，最终寄存器值是多少？";
    assert.equal(toPlainPreview(raw, 100), "执行指令 lw x1, 1000(x2) 且复杂度为 O(n) 时，最终寄存器值是多少？");
    const clipped = toPlainPreview(raw, 18);
    assert.equal(clipped.endsWith("…"), true);
    assert.equal(clipped.includes("`"), false);
    assert.equal(clipped.includes("$"), false);
  });
});
