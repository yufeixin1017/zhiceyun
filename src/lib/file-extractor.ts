import JSZip from "jszip";

export type ExtractedFileResult = {
  fileName: string;
  fileType: "pdf" | "pptx" | "docx" | "md" | "txt";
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
    throw new Error("仅支持上传 PDF、PPTX、DOCX、Markdown 或 TXT 文件");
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
