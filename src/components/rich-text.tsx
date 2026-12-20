"use client";

import { Fragment } from "react";
import katex from "katex";
import { parseRichBlocks, parseRichInlines } from "@/lib/rich-text-parser";

function renderKatex(expr: string, displayMode: boolean): string {
  return katex.renderToString(expr, {
    displayMode,
    throwOnError: false,
    trust: false,
    strict: false,
  });
}

export function RichText({ text, className = "", inline = false }: {
  text: string;
  className?: string;
  inline?: boolean;
}) {
  if (!text) return null;

  if (inline) {
    return (
      <span className={`rich-text rich-text-inline ${className}`.trim()}>
        <InlineContent text={text} />
      </span>
    );
  }

  const blocks = parseRichBlocks(text);
  return (
    <div className={`rich-text ${className}`.trim()}>
      {blocks.map((block, index) => {
        if (block.kind === "code") {
          return (
            <div className="code-block" key={index}>
              <div className="code-block-header"><span>{block.lang || "code"}</span></div>
              <pre><code>{block.content}</code></pre>
            </div>
          );
        }
        if (block.kind === "math_block") {
          return (
            <div
              className="katex-block"
              key={index}
              dangerouslySetInnerHTML={{ __html: renderKatex(block.expr, true) }}
            />
          );
        }
        const lines = block.content.split("\n");
        return (
          <p className="rich-paragraph" key={index}>
            {lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                <InlineContent text={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function InlineContent({ text }: { text: string }) {
  const tokens = parseRichInlines(text);
  return (
    <>
      {tokens.map((token, index) => {
        if (token.kind === "math_inline") {
          return (
            <span
              className="katex-inline"
              key={index}
              dangerouslySetInnerHTML={{ __html: renderKatex(token.expr, false) }}
            />
          );
        }
        if (token.kind === "code_inline") {
          return <code className="inline-code" key={index}>{token.content}</code>;
        }
        if (token.kind === "bold") {
          return <strong key={index}>{token.content}</strong>;
        }
        return <Fragment key={index}>{token.content}</Fragment>;
      })}
    </>
  );
}
