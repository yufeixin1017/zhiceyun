import CFB from "cfb";
import JSZip from "jszip";

export type ExtractedFileResult = {
  fileName: string;
  fileType: "pdf" | "ppt" | "pptx" | "docx" | "md" | "txt";
  charCount: number;
  truncated: boolean;
  sectionCount: number;
  text: string;
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_EXTRACTED_CHARS = 12000;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, "&");
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectSupportedFileType(fileName: string): ExtractedFileResult["fileType"] | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".pptx")) return "pptx";
  if (lower.endsWith(".ppt")) return "ppt";
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "md";
  if (lower.endsWith(".txt")) return "txt";
  return null;
}

function extractXmlTextByTag(xml: string, tagName: string): string {
  const pattern = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "g");
  const pieces: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    const value = decodeXmlEntities(match[1]).trim();
    if (value) pieces.push(value);
  }
  return pieces.join("");
}

export async function extractDocxText(buffer: Uint8Array): Promise<{ text: string; sectionCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const docEntry = zip.file("word/document.xml");
  if (!docEntry) {
    throw new Error("DOCX 文件结构不完整：未找到 word/document.xml");
  }
  const xml = await docEntry.async("string");
  const paragraphPattern = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  const paragraphs: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = paragraphPattern.exec(xml)) !== null) {
    const line = extractXmlTextByTag(match[1], "w:t").trim();
    if (line) paragraphs.push(line);
  }
  const text = cleanExtractedText(paragraphs.join("\n"));
  return { text, sectionCount: Math.max(1, paragraphs.length > 0 ? Math.ceil(paragraphs.length / 8) : 1) };
}

export async function extractPptxText(buffer: Uint8Array): Promise<{ text: string; sectionCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return numA - numB;
    });

  if (slideEntries.length === 0) {
    throw new Error("PPTX 文件中未找到幻灯片内容");
  }

  const sections: string[] = [];
  for (const slidePath of slideEntries) {
    const slideNum = Number(slidePath.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
    const xml = await zip.file(slidePath)!.async("string");
    const paragraphPattern = /<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g;
    const lines: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = paragraphPattern.exec(xml)) !== null) {
      const line = extractXmlTextByTag(match[1], "a:t").trim();
      if (line) lines.push(line);
    }
    if (lines.length > 0) {
      sections.push(`[第 ${slideNum} 页]\n${lines.join("\n")}`);
    }
  }

  return { text: cleanExtractedText(sections.join("\n\n")), sectionCount: slideEntries.length };
}

function isZipMagic(buffer: Uint8Array): boolean {
  return buffer.byteLength >= 4
    && buffer[0] === 0x50
    && buffer[1] === 0x4b
    && buffer[2] === 0x03
    && buffer[3] === 0x04;
}

function normalizePptAtomText(raw: string): string {
  const normalized = raw
    .replace(/[\r\x0b]/g, "\n")
    .replace(/\u0000/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== "‹#›" && line !== "*" && line !== "•")
    .join("\n");
  return normalized;
}

/**
 * 解析旧版二进制 PowerPoint (.ppt / OLE2) 中的 PowerPoint Document 流，
 * 提取 TextCharsAtom (0x0FA0, UTF-16LE) 与 TextBytesAtom (0x0FA8, Latin-1) 文本。
 */
export async function extractPptText(buffer: Uint8Array): Promise<{ text: string; sectionCount: number }> {
  // 若用户误将 .pptx 改名为 .ppt，按 ZIP 魔数自动复用 PPTX 解析器。
  if (isZipMagic(buffer)) {
    return extractPptxText(buffer);
  }

  let container: CFB.CFB$Container;
  try {
    container = CFB.read(buffer, { type: "array" });
  } catch {
    throw new Error("未能读取该 .ppt 文件结构（可能已加密或文件损坏），建议另存为 .pptx 或 .pdf 后重试");
  }

  const entry = container.FileIndex.find((item) => {
    const name = (item.name || "").trim().toLowerCase();
    return name === "powerpoint document";
  });
  if (!entry || !entry.content || entry.content.length === 0) {
    throw new Error("未能从该 .ppt 文件中提取到文字（可能已加密或为纯图片），建议用 PowerPoint/WPS 另存为 .pptx 或 .pdf 后重试");
  }

  const stream = entry.content instanceof Uint8Array
    ? entry.content
    : Uint8Array.from(entry.content as ArrayLike<number>);
  const view = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const utf16Decoder = new TextDecoder("utf-16le", { fatal: false });
  const latin1Decoder = new TextDecoder("latin1", { fatal: false });

  const chunks: string[] = [];
  let slideCount = 0;

  const walk = (start: number, end: number, depth: number) => {
    if (depth > 16) return;
    let pos = start;
    while (pos + 8 <= end) {
      const verInstance = view.getUint16(pos, true);
      const recType = view.getUint16(pos + 2, true);
      const recLen = view.getUint32(pos + 4, true);
      const bodyStart = pos + 8;
      const bodyEnd = bodyStart + recLen;
      if (bodyEnd > end) break;

      const isContainer = (verInstance & 0x0f) === 0x0f;
      if (recType === 0x03ee) {
        slideCount += 1;
      }

      if (isContainer) {
        walk(bodyStart, bodyEnd, depth + 1);
      } else if (recType === 0x0fa0 && recLen > 0) {
        const text = normalizePptAtomText(utf16Decoder.decode(stream.subarray(bodyStart, bodyEnd)));
        if (text) chunks.push(text);
      } else if (recType === 0x0fa8 && recLen > 0) {
        const text = normalizePptAtomText(latin1Decoder.decode(stream.subarray(bodyStart, bodyEnd)));
        if (text) chunks.push(text);
      }

      pos = bodyEnd;
    }
  };

  walk(0, stream.byteLength, 0);

  // 去重相邻完全相同的模板占位文本
  const deduped: string[] = [];
  for (const chunk of chunks) {
    if (deduped[deduped.length - 1] !== chunk) {
      deduped.push(chunk);
    }
  }

  const text = cleanExtractedText(deduped.join("\n\n"));
  if (text.length < 10) {
    throw new Error("未能从该 .ppt 文件中提取到文字（可能已加密或为纯图片），建议用 PowerPoint/WPS 另存为 .pptx 或 .pdf 后重试");
  }
  return { text, sectionCount: Math.max(1, slideCount) };
}

export async function extractPdfText(buffer: Uint8Array): Promise<{ text: string; sectionCount: number }> {
  // 动态导入以兼容 CJS 测试环境与 Next.js serverExternalPackages
  const unpdf = await import("unpdf");
  const { text, totalPages } = await unpdf.extractText(new Uint8Array(buffer), { mergePages: false });
  const pages = Array.isArray(text) ? text : [String(text ?? "")];
  const combined = pages
    .map((page, index) => {
      const cleaned = cleanExtractedText(page);
      return cleaned ? `[第 ${index + 1} 页]\n${cleaned}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
  return {
    text: cleanExtractedText(combined),
    sectionCount: totalPages || pages.length || 1,
  };
}

export async function extractLectureFile(
  fileName: string,
  buffer: Uint8Array,
): Promise<ExtractedFileResult> {
  if (buffer.byteLength === 0) {
    throw new Error("文件内容为空，请重新选择课件");
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("文件大小超过 10MB 限制，请拆分或压缩后重试");
  }
  const fileType = detectSupportedFileType(fileName);
  if (!fileType) {
    throw new Error("仅支持上传 PDF、PPT、PPTX、DOCX、Markdown 或 TXT 文件");
  }

  let rawText = "";
  let sectionCount = 1;

  if (fileType === "md" || fileType === "txt") {
    rawText = cleanExtractedText(new TextDecoder("utf-8", { fatal: false }).decode(buffer));
    sectionCount = Math.max(1, rawText.split(/\n#{1,3}\s+/).length);
  } else if (fileType === "docx") {
    const res = await extractDocxText(buffer);
    rawText = res.text;
    sectionCount = res.sectionCount;
  } else if (fileType === "ppt") {
    const res = await extractPptText(buffer);
    rawText = res.text;
    sectionCount = res.sectionCount;
  } else if (fileType === "pptx") {
    const res = await extractPptxText(buffer);
    rawText = res.text;
    sectionCount = res.sectionCount;
  } else if (fileType === "pdf") {
    const res = await extractPdfText(buffer);
    rawText = res.text;
    sectionCount = res.sectionCount;
  }

  if (rawText.length < 10) {
    throw new Error("未能从文件中提取到有效文字内容（如为扫描版 PDF，请先 OCR 或直接粘贴文本）");
  }

  const truncated = rawText.length > MAX_EXTRACTED_CHARS;
  const text = truncated ? rawText.slice(0, MAX_EXTRACTED_CHARS) : rawText;

  return {
    fileName,
    fileType,
    charCount: text.length,
    truncated,
    sectionCount,
    text,
  };
}
