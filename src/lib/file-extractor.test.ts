import assert from "node:assert/strict";
import { describe, it } from "node:test";
import JSZip from "jszip";
import { detectSupportedFileType, extractLectureFile } from "./file-extractor";

describe("lecture file extractor", () => {
  it("detects supported extensions case-insensitively", () => {
    assert.equal(detectSupportedFileType("slides.PPTX"), "pptx");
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

  it("rejects unsupported extensions and empty files", async () => {
    await assert.rejects(() => extractLectureFile("a.png", new Uint8Array([1, 2, 3])));
    await assert.rejects(() => extractLectureFile("a.txt", new Uint8Array([])));
  });
});
