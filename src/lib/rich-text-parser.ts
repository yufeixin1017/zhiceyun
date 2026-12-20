export type RichBlock =
  | { kind: "code"; lang: string; content: string }
  | { kind: "math_block"; expr: string }
  | { kind: "paragraph"; content: string };

export type RichInline =
  | { kind: "text"; content: string }
  | { kind: "math_inline"; expr: string }
  | { kind: "code_inline"; content: string }
  | { kind: "bold"; content: string };

/**
 * 将包含围栏代码块 ```lang...``` 和块级公式 $$...$$ / \[...\] 的文本拆分为安全的 AST 块。
 * 绝不执行 HTML 注入，便于 React 安全渲染及单元测试。
 */
export function parseRichBlocks(source: string): RichBlock[] {
  const text = source.replace(/\r\n/g, "\n");
  const blocks: RichBlock[] = [];
  const pattern = /```([a-zA-Z0-9_+#-]*)\n([\s\S]*?)```|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g;

  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) {
      const before = text.slice(cursor, match.index).trim();
      if (before) blocks.push({ kind: "paragraph", content: before });
    }
    if (match[2] !== undefined) {
      blocks.push({
        kind: "code",
        lang: (match[1] || "text").trim().toLowerCase(),
        content: match[2].replace(/\n$/, ""),
      });
    } else {
      blocks.push({
        kind: "math_block",
        expr: (match[3] ?? match[4] ?? "").trim(),
      });
    }
    cursor = pattern.lastIndex;
  }

  if (cursor < text.length) {
    const rest = text.slice(cursor).trim();
    if (rest) blocks.push({ kind: "paragraph", content: rest });
  }
  return blocks;
}

/**
 * 将段落内文本拆分为行内公式 $...$ / \(...\)、行内代码 `...`、加粗 **...** 与纯文本。
 */
export function parseRichInlines(text: string): RichInline[] {
  const tokens: RichInline[] = [];
  const pattern = /\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$|`([^`\n]+?)`|\*\*([^*]+?)\*\*/g;

  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) {
      tokens.push({ kind: "text", content: text.slice(cursor, match.index) });
    }
    if (match[1] !== undefined || match[2] !== undefined) {
      tokens.push({ kind: "math_inline", expr: (match[1] ?? match[2] ?? "").trim() });
    } else if (match[3] !== undefined) {
      tokens.push({ kind: "code_inline", content: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ kind: "bold", content: match[4] });
    }
    cursor = pattern.lastIndex;
  }

  if (cursor < text.length) {
    tokens.push({ kind: "text", content: text.slice(cursor) });
  }
  return tokens;
}
