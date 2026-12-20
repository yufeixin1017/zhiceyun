import assert from "node:assert/strict";
import { describe, it } from "node:test";
import CFB from "cfb";
import JSZip from "jszip";
import { detectSupportedFileType, extractLectureFile } from "./file-extractor";

function buildPptRecord(verInstance: number, recType: number, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint16(0, verInstance, true);
  view.setUint16(2, recType, true);
  view.setUint32(4, payload.byteLength, true);
  out.set(payload, 8);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function encodeUtf16Le(text: string): Uint8Array {
  const buf = new Uint8Array(text.length * 2);
  const view = new DataView(buf.buffer);
  for (let i = 0; i < text.length; i += 1) {
    view.setUint16(i * 2, text.charCodeAt(i), true);
  }
  return buf;
}

describe("lecture file extractor", () => {
  it("detects supported extensions case-insensitively", () => {
    assert.equal(detectSupportedFileType("slides.PPTX"), "pptx");
    assert.equal(detectSupportedFileType("Chapter8 Fault Tolerance.ppt"), "ppt");
    assert.equal(detectSupportedFileType("notes.Markdown"), "md");
    assert.equal(detectSupportedFileType("handout.DOCX"), "docx");
    assert.equal(detectSupportedFileType("paper.pdf"), "pdf");
    assert.equal(detectSupportedFileType("malware.exe"), null);
  });

  it("extracts text from markdown and txt buffers", async () => {
    const content = "# 第一章 栈与队列\n\n栈遵循后进先出原则，常用操作包括 push 与 pop。";
    const result = await extractLectureFile("lecture.md", new TextEncoder().encode(content));
    assert.equal(result.fileType, "md");
    assert.equal(result.text.includes("后进先出"), true);
    assert.equal(result.truncated, false);
  });

  it("extracts ordered slide text from a PPTX zip archive", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/slides/slide2.xml",
      `<p:sld><p:cSld><p:spTree><a:p><a:r><a:t>第二页：队列先进先出 FIFO</a:t></a:r></a:p></p:spTree></p:cSld></p:sld>`,
    );
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld><p:cSld><p:spTree><a:p><a:r><a:t>第一页：栈后进先出 &amp; LIFO</a:t></a:r></a:p></p:spTree></p:cSld></p:sld>`,
    );
    const buffer = await zip.generateAsync({ type: "uint8array" });
    const result = await extractLectureFile("ds.pptx", buffer);
    assert.equal(result.fileType, "pptx");
    assert.equal(result.sectionCount, 2);
    assert.equal(result.text.indexOf("第一页") < result.text.indexOf("第二页"), true);
    assert.equal(result.text.includes("& LIFO"), true);
  });

  it("extracts paragraphs from a DOCX zip archive", async () => {
    const zip = new JSZip();
    zip.file(
      "word/document.xml",
      `<w:document><w:body><w:p><w:r><w:t>操作系统中的进程拥有独立地址空间。</w:t></w:r></w:p><w:p><w:r><w:t>线程共享所属进程的内存资源。</w:t></w:r></w:p></w:body></w:document>`,
    );
    const buffer = await zip.generateAsync({ type: "uint8array" });
    const result = await extractLectureFile("os.docx", buffer);
    assert.equal(result.fileType, "docx");
    assert.equal(result.text.includes("独立地址空间"), true);
    assert.equal(result.text.includes("共享所属进程"), true);
  });

  it("extracts Chinese and English text from legacy OLE2 .ppt binary stream", async () => {
    const chineseAtom = buildPptRecord(0x0000, 0x0fa0, encodeUtf16Le("第八章 容错机制\r分布式系统故障恢复"));
    const englishAtom = buildPptRecord(0x0000, 0x0fa8, new TextEncoder().encode("Chapter 8 Fault Tolerance"));
    const placeholderAtom = buildPptRecord(0x0000, 0x0fa0, encodeUtf16Le("‹#›"));
    const slideList = buildPptRecord(0x000f, 0x0ff0, concatBytes([chineseAtom, placeholderAtom, englishAtom]));
    const slideContainer = buildPptRecord(0x000f, 0x03ee, slideList);

    const cfb = CFB.utils.cfb_new();
    CFB.utils.cfb_add(cfb, "PowerPoint Document", Array.from(slideContainer));
    const pptBytes = CFB.write(cfb, { type: "buffer" }) as Uint8Array;

    const result = await extractLectureFile("Chapter8 Fault Tolerance.ppt", new Uint8Array(pptBytes));
    assert.equal(result.fileType, "ppt");
    assert.equal(result.sectionCount, 1);
    assert.equal(result.text.includes("第八章 容错机制"), true);
    assert.equal(result.text.includes("分布式系统故障恢复"), true);
    assert.equal(result.text.includes("Chapter 8 Fault Tolerance"), true);
    assert.equal(result.text.includes("‹#›"), false);
  });

  it("falls back to PPTX parser when a ZIP/PPTX file is renamed to .ppt", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld><p:cSld><p:spTree><a:p><a:r><a:t>误命名为 ppt 的 PPTX 内容验证</a:t></a:r></a:p></p:spTree></p:cSld></p:sld>`,
    );
    const buffer = await zip.generateAsync({ type: "uint8array" });
    const result = await extractLectureFile("renamed.ppt", buffer);
    assert.equal(result.fileType, "ppt");
    assert.equal(result.text.includes("PPTX 内容验证"), true);
  });

  it("rejects unsupported extensions and empty files", async () => {
    await assert.rejects(() => extractLectureFile("a.png", new Uint8Array([1, 2, 3])));
    await assert.rejects(() => extractLectureFile("a.txt", new Uint8Array([])));
  });
});
