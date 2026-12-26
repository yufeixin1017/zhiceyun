import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "提交材料");
const IMAGES = path.join(OUT, "images");

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function rPr({ size = 21, bold = false, color = "1F2937", font = "PingFang SC" } = {}) {
  const b = bold ? "<w:b/>" : "";
  return `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}"/><w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${b}</w:rPr>`;
}

function runXml(text, opts) {
  return `<w:r>${rPr(opts)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function inlineRuns(text, baseOpts = {}) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((p) => {
    if (p.startsWith("**") && p.endsWith("**")) {
      return runXml(p.slice(2, -2), { ...baseOpts, bold: true });
    }
    if (p.startsWith("`") && p.endsWith("`")) {
      return runXml(p.slice(1, -1), { ...baseOpts, font: "Menlo", color: "005BB5", size: Math.max(16, (baseOpts.size || 20) - 2) });
    }
    return runXml(p, baseOpts);
  }).join("");
}

function para(text, { spaceAfter = 100, spaceBefore = 0, align = "left", line = 300, bold = false, color = "1F2937", size = 20, shading = null, leftIndent = 0, borderLeft = null } = {}) {
  const shd = shading ? `<w:shd w:val="clear" w:color="auto" w:fill="${shading}"/>` : "";
  const ind = leftIndent ? `<w:ind w:left="${leftIndent}"/>` : "";
  const pbdr = borderLeft ? `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${borderLeft}"/></w:pBdr>` : "";
  const jc = align !== "left" ? `<w:jc w:val="${align}"/>` : "";
  return `<w:p><w:pPr>${jc}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="${line}" w:lineRule="auto"/>${shd}${ind}${pbdr}</w:pPr>${inlineRuns(text, { bold, color, size })}</w:p>`;
}

function h1(text) {
  return `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:spacing w:before="220" w:after="110"/><w:pBdr><w:left w:val="single" w:sz="20" w:space="8" w:color="0071E3"/><w:bottom w:val="single" w:sz="4" w:space="4" w:color="E5E9F6"/></w:pBdr><w:keepNext/></w:pPr>${runXml(text, { size: 30, bold: true, color: "1D1D1F" })}</w:p>`;
}

function h2(text) {
  return `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:spacing w:before="160" w:after="70"/><w:keepNext/></w:pPr>${runXml(text, { size: 24, bold: true, color: "2A3561" })}</w:p>`;
}

function h3(text, color = "0071E3") {
  return `<w:p><w:pPr><w:pStyle w:val="Heading3"/><w:spacing w:before="120" w:after="50"/><w:keepNext/></w:pPr>${runXml(text, { size: 21, bold: true, color })}</w:p>`;
}

function bullet(text) {
  return `<w:p><w:pPr><w:spacing w:before="20" w:after="50" w:line="285" w:lineRule="auto"/><w:ind w:left="320" w:hanging="160"/></w:pPr>${runXml("• ", { bold: true, color: "0071E3", size: 20 })}${inlineRuns(text, { size: 19, color: "1F2937" })}</w:p>`;
}

function codeBlock(code) {
  const lines = String(code).split(/\r?\n/);
  return lines.map((l, idx) =>
    `<w:p><w:pPr><w:spacing w:before="${idx === 0 ? 70 : 0}" w:after="${idx === lines.length - 1 ? 100 : 0}" w:line="240" w:lineRule="auto"/><w:shd w:val="clear" w:color="auto" w:fill="1C1C1E"/><w:ind w:left="140" w:right="100"/><w:pBdr><w:left w:val="single" w:sz="16" w:space="6" w:color="0071E3"/></w:pBdr></w:pPr>${runXml(l || " ", { font: "Menlo", color: "E2E8F0", size: 16 })}</w:p>`
  ).join("");
}

function tableXml(headers, rows, widthsPct = null) {
  const totalW = 9800; // twips (~17.3cm content width)
  const cols = headers.length;
  const colW = widthsPct
    ? widthsPct.map((p) => Math.round((totalW * p) / 100))
    : Array(cols).fill(Math.round(totalW / cols));

  const grid = colW.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const cell = (txt, w, { header = false, alt = false } = {}) => {
    const fill = header ? "0071E3" : alt ? "F8FAFC" : "FFFFFF";
    const color = header ? "FFFFFF" : "1F2937";
    return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="260" w:lineRule="auto"/></w:pPr>${inlineRuns(txt, { size: 17, bold: header, color })}</w:p></w:tc>`;
  };
  const hRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headers.map((h, i) => cell(h, colW[i], { header: true })).join("")}</w:tr>`;
  const bRows = rows.map((r, ri) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, ci) => cell(c, colW[ci], { alt: ri % 2 === 1 })).join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="DCE2F2"/><w:left w:val="single" w:sz="4" w:color="DCE2F2"/><w:bottom w:val="single" w:sz="4" w:color="DCE2F2"/><w:right w:val="single" w:sz="4" w:color="DCE2F2"/><w:insideH w:val="single" w:sz="4" w:color="DCE2F2"/><w:insideV w:val="single" w:sz="4" w:color="DCE2F2"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${hRow}${bRows}</w:tbl><w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>`;
}

function pageBreak() {
  return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
}

function readPngDimensions(buf) {
  // PNG IHDR width/height at offsets 16..24 (big endian)
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function buildDocx({ title, subject, bodyBuilder, outPath }) {
  const zip = new JSZip();
  const images = [];

  const imageBlock = (fileName, caption, maxWidthCm = 15.6, maxHeightCm = 11.5) => {
    const full = path.join(IMAGES, fileName);
    const buf = fs.readFileSync(full);
    const { w, h } = readPngDimensions(buf);
    const idx = images.length + 1;
    const rId = `rIdImg${idx}`;
    const targetName = `media/image${idx}.png`;
    images.push({ rId, targetName, buf });

    const emuPerCm = 360000;
    let cx = maxWidthCm * emuPerCm;
    let cy = Math.round((cx * h) / w);
    const maxCy = maxHeightCm * emuPerCm;
    if (cy > maxCy) {
      cy = maxCy;
      cx = Math.round((cy * w) / h);
    }
    const imgXml = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="40"/><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${idx}" name="${esc(fileName)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${idx}" name="${esc(fileName)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    const capXml = caption ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="110"/></w:pPr>${runXml(caption, { size: 16, color: "64748B" })}</w:p>` : "";
    return imgXml + capXml;
  };

  const bodyXml = bodyBuilder({ imageBlock });

  for (const img of images) {
    zip.file(`word/${img.targetName}`, img.buf);
  }

  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`);

  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`);

  const imgRels = images.map((img) =>
    `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${img.targetName}"/>`
  ).join("\n  ");

  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${imgRels}
</Relationships>`);

  zip.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="PingFang SC" w:hAnsi="PingFang SC" w:eastAsia="PingFang SC"/><w:sz w:val="20"/><w:color w:val="1F2937"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr></w:style>
</w:styles>`);

  zip.file("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${esc(title)}</dc:title>
  <dc:subject>${esc(subject)}</dc:subject>
  <dc:creator>智测云项目组</dc:creator>
</cp:coreProperties>`);

  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="500" w:footer="500"/>
    </w:sectPr>
  </w:body>
</w:document>`);

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  fs.writeFileSync(outPath, buffer);
  console.log(`DOCX generated: ${path.basename(outPath)} (${Math.round(buffer.length / 1024)} KB)`);
}

function coverBlock(docType, subtitle, desc) {
  return [
    para("2026 第九届传智杯 · 全国总决赛（AI 创新应用挑战赛）", { align: "center", spaceBefore: 1600, spaceAfter: 240, color: "0071E3", bold: true, size: 22 }),
    para("智测云 V2", { align: "center", spaceAfter: 180, color: "005BB5", bold: true, size: 64 }),
    para(subtitle, { align: "center", spaceAfter: 240, color: "1D1D1F", bold: true, size: 30 }),
    para(docType, { align: "center", spaceAfter: 600, color: "0071E3", bold: true, size: 28 }),
    para(desc, { align: "center", spaceAfter: 800, color: "4B5568", size: 21, line: 340 }),
    tableXml(["项目", "内容"], [
      ["作品名称", "智测云 V2 —— 面向高校课堂的 AI 随堂测验生成、智能评阅与学情诊断平台"],
      ["代码仓库", "https://github.com/yufeixin1017/zhiceyun（52 次细粒度语义化提交）"],
      ["公网演示", "https://luis-gratuit-validation-iii.trycloudflare.com"],
      ["评审账号", "手机号 16666666666  ｜  密码 qwer@1234"],
      ["验证基线", "57/57 单元测试 · 19/19 离线评测 · 001–006 幂等迁移 · Docker 1 分钟复现"],
      ["文档日期", "2026 年 12 月（截止：2026 年 12 月 27 日 15:00）"],
    ], [22, 78]),
    pageBreak(),
  ].join("");
}

function mdToDocxXml(md) {
  const lines = md.split(/\r?\n/);
  const parts = [];
  let inCode = false, codeBuf = [];
  let inQuote = false, quoteBuf = [];
  let inTable = false, tableBuf = [];

  const flushQ = () => {
    if (!inQuote) return;
    const text = quoteBuf.join("\n");
    parts.push(para(text, { shading: "EAF3FD", borderLeft: "0071E3", leftIndent: 160, size: 18, spaceAfter: 90, spaceBefore: 50 }));
    inQuote = false; quoteBuf = [];
  };
  const flushT = () => {
    if (!inTable) return;
    const rows = tableBuf.filter((l) => !/^\|[\s:|-]+\|/.test(l.trim())).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    if (rows.length) {
      parts.push(tableXml(rows[0], rows.slice(1)));
    }
    inTable = false; tableBuf = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      flushQ(); flushT();
      if (inCode) {
        parts.push(codeBlock(codeBuf.join("\n")));
        codeBuf = []; inCode = false;
      } else inCode = true;
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    if (!line.trim() || line.trim() === "---") { flushQ(); flushT(); continue; }
    if (line.trim().startsWith(">")) { flushT(); inQuote = true; quoteBuf.push(line.replace(/^\s*>\s?/, "")); continue; }
    flushQ();
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) { inTable = true; tableBuf.push(line); continue; }
    flushT();
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      if (h[1].length === 1) continue;
      if (h[1].length === 2) {
        if (h[2].trim().startsWith("迭代")) parts.push(pageBreak());
        parts.push(h1(h[2].trim()));
      } else parts.push(h3(h[2].trim()));
      continue;
    }
    if (/^([-*]|\d+\.)\s+/.test(line.trim())) {
      parts.push(bullet(line.trim().replace(/^([-*]|\d+\.)\s+/, "")));
      continue;
    }
    parts.push(para(line.trim()));
  }
  flushQ(); flushT();
  return parts.join("");
}

// 1. Prompt Evolution DOCX
await buildDocx({
  title: "智测云 V2 AI 协同 Prompt 演进记录",
  subject: "五次核心迭代与意图控制证据",
  outPath: path.join(OUT, "智测云-AI协同Prompt演进记录.docx"),
  bodyBuilder: () => coverBlock(
    "AI 协 同 Prompt 演 进 记 录",
    "意图控制与工程化 Vibe Coding 实践记录",
    "完整呈现 AGENTS.md 工程红线、4 阶段 Agent 与独立验算防幻觉、简答题 Rubric 防注入钳位、真实课堂排障与 Docker 一键复现五大核心迭代。",
  ) + mdToDocxXml(fs.readFileSync(path.join(OUT, "智测云-AI协同Prompt演进记录.md"), "utf8")),
});

// 2. Intro DOCX (with embedded V2 screenshots!)
await buildDocx({
  title: "智测云 V2 作品介绍文档",
  subject: "项目详情、亮点、AI 落地、关键技术与界面实景",
  outPath: path.join(OUT, "智测云-作品介绍文档.docx"),
  bodyBuilder: ({ imageBlock }) => [
    coverBlock(
      "作 品 介 绍 文 档",
      "面向高校课堂的 AI 随堂测验生成、智能评阅与学情诊断闭环平台",
      "教 → 测 → 评 → 诊 → 补完整教学闭环 · 50MB 多格式课件直传（含旧版 .ppt）· 4 步可视化出题与独立验算质检 · 简答题评阅与教师复核 · 实时课堂投屏与雷达诊断。",
    ),
    h1("1. 项目详情及使用方式"),
    para("智测云 V2 面向高校课堂随堂知识检测与形成性评价，构建「教（课件直传）→ 测（扫码作答）→ 评（客观计分 + 简答要点评阅 + 人工复核）→ 诊（雷达诊断 + 3 分钟讲评提纲）→ 补（一键生成薄弱点巩固测验）」完整教学闭环。"),
    tableXml(["环节", "教师操作", "学生操作"], [
      ["1. 备课导入", "上传 50MB 内 PDF/PPT/PPTX/DOCX/MD/TXT 课件，自动提取讲义（≤30,000 字）", "无需操作"],
      ["2. 协同出题", "独立 4 步进度页实时观看知识规划、流式题目卡片、独立质检与总分 100 配平", "无需操作"],
      ["3. 审校发布", "预览公式/代码，单题换一题/调难度/润色，编辑评分要点", "无需操作"],
      ["4. 投屏施测", "开启深色高对比课堂投屏大屏，2 秒公网实时同步，支持实名/匿名切换", "手机免登录扫码作答，提交前隔离答案"],
      ["5. 评阅复核", "简答题逐点语义评阅 + 置信度提示，人工改分事务重算总分", "查看完整选项、红绿标识、逐点得分及 AI 错题辅导"],
      ["6. 诊断巩固", "查看分数分布柱状图、60% 警戒雷达图、AI 3 分钟讲评提纲与一键巩固", "参与薄弱点巩固测验"],
    ], [16, 48, 36]),
    h2("预置四门旗舰演示课程（测试账号 16666666666 / qwer@1234）"),
    tableXml(["课程", "测验标题", "规模", "看点"], [
      ["操作系统", "进程调度、死锁条件与页面置换随堂测验", "6 题 · 6 人", "2 道公式题、质检修正 3 处、王芳复核 12/16、完整诊断"],
      ["计算机网络", "UDP 首部、TCP 三次握手与拥塞控制随堂测验", "6 题 · 6 人", "协议计算防幻觉、完整选项对比、已生成诊断"],
      ["数据结构", "栈、队列与二叉树复杂度分析随堂测验", "6 题 · 6 人", "2 道公式题、质检修正 1 处、超时状态样例"],
      ["机器学习导论", "过拟合、正则化与梯度下降随堂测验", "6 题 · 6 人", "2 道公式题、质检修正 1 处、超时状态样例"],
    ], [16, 38, 16, 30]),
    h1("2. 核心亮点与 AI 技术落地"),
    bullet("**多格式课件直传（兼容旧版 .ppt）**：纯 JS 组合 unpdf / jszip / cfb，支持 50MB 与 30,000 字长讲义。"),
    bullet("**4 步可视化出题与独立验算质检**：Stage 3 强制“先不看草稿独立验算再比对”，有效拦截数值计算与协议首部幻觉。"),
    bullet("**简答题评分要点评阅与教师复核**：防提示词注入、clampRubricDetails() 硬钳位、低置信度转人工与事务重算总分。"),
    bullet("**深色课堂投屏 + 雷达诊断一键巩固**：2 秒 no-store 轮询穿透 Cloudflare Tunnel；60% 警戒雷达图与 AI 3 分钟讲评提纲。"),
    bullet("**1 分钟 Docker 一键复现**：自动迁移 001–006 与演示数据，57/57 单测与 19/19 离线评测全绿。"),
    h1("3. 关键技术栈"),
    tableXml(["技术维度", "V2 实现"], [
      ["全栈框架", "Next.js 16 App Router（standalone）· React · TypeScript · Zod"],
      ["AI 编排与安全", "SSE 4 阶段 Agent · 低温 0.1 独立质检 · Rubric Clamp · KaTeX trust:false"],
      ["课件解析", "unpdf（PDF）· jszip（PPTX/DOCX）· cfb（OLE2 二进制 .ppt）"],
      ["持久化与权限", "MySQL 8 · Drizzle ORM · 001–006 幂等迁移 · scrypt + SHA-256 · toPublicQuiz 隔离"],
      ["部署与评测", "Docker Compose · Cloudflare Tunnel · 57 单测 · 19/19 离线评测"],
    ], [24, 76]),
    pageBreak(),
    h1("4. 系统总体架构与闭环图"),
    imageBlock("architecture.png", "图 1：智测云 V2 系统总体架构与「教 · 测 · 评 · 诊 · 补」完整闭环", 16.5, 10.5),
    h1("5. 产品实景截图"),
    imageBlock("home.png", "图 2：产品首页——从讲义到反馈，一节课看见掌握", 15.2, 9.6),
    imageBlock("dashboard.png", "图 3：Apple SwiftUI 风格教师工作台——毛玻璃导航与胶囊按钮", 15.2, 9.6),
    pageBreak(),
    imageBlock("create-quiz.png", "图 4：创建随堂测验——50MB 多格式课件上传与 5 大题型", 15.2, 10.2),
    imageBlock("live-screen.png", "图 5：深色高对比实时课堂投屏大屏——2 秒实时同步与匿名切换", 15.2, 9.6),
    pageBreak(),
    imageBlock("teacher-stats-view.png", "图 6：AI 班级学情诊断、3 分钟讲评提纲、分数分布与 60% 警戒雷达图", 14.5, 20.5),
    pageBreak(),
    imageBlock("student-quiz.png", "图 7：学生免登录作答页（零答案泄露）", 15.0, 9.8),
    imageBlock("submission-review.png", "图 8：教师查看学生逐题作答——完整选项与 KaTeX 数学公式", 15.0, 10.0),
    pageBreak(),
    imageBlock("submission-short-answer.png", "图 9：简答题 AI 逐点评分与教师人工复核（18/25 分）", 15.0, 9.6),
    imageBlock("login.png", "图 10：教师手机号登录入口", 14.0, 8.2),
    h1("6. 获奖、原创与访问说明"),
    para("本项目省赛版曾获 2026 第九届传智杯 AI 创新应用挑战赛省赛三等奖并晋级国赛，在原基础上完成 V2 全面升级；项目自空工作区原创独立开发，仓库保留 52 次细粒度语义化提交，未公开发表论文。"),
    bullet("GitHub 仓库：https://github.com/yufeixin1017/zhiceyun"),
    bullet("公网演示：https://luis-gratuit-validation-iii.trycloudflare.com（评审账号 16666666666 / qwer@1234）"),
  ].join(""),
});

// 3. Technical DOCX (aligned with 5 rubric dimensions + architecture diagram!)
await buildDocx({
  title: "智测云 V2 技术文档",
  subject: "意图控制策略、架构设计与可复现性论证",
  outPath: path.join(OUT, "智测云-技术文档.docx"),
  bodyBuilder: ({ imageBlock }) => [
    coverBlock(
      "技 术 文 档",
      "面向高校课堂的多阶段 Agent 随堂测评、语义评阅与学情诊断系统架构白皮书",
      "聚焦官方五大评分维度：意图控制策略（AGENTS.md + 4 阶段 Agent + 独立验算）、系统架构与安全工程（Schema 单一真相源 + 硬钳位 + 三层鉴权）、可复现性与量化评测（Docker 1 分钟启动 + 57 单测 + 19 评测）。",
    ),
    h1("目录与官方评分维度映射"),
    tableXml(["官方评分维度（权重）", "核心考察要点", "对应章节"], [
      ["过程可复现性与演进链路（25%）", "过程透明、Prompt 完整、一键复现、细粒度提交", "第 1、7、8 章"],
      ["解题有效性与实用价值（25%）", "痛点清晰、真实高校场景、完整产品闭环", "第 1、2、5 章"],
      ["方法创新性与意图控制（20%）", "方法创新、Prompt 工程精巧、主动驾驭 AI", "第 3、4、5 章"],
      ["工程质量与架构设计（15%）", "模块解耦、无严重安全漏洞、易维护", "第 2、3、6 章"],
      ["用户体验与产品精细度（15%）", "界面优雅、交互流畅、流式状态可视化", "第 4、5 章"],
    ], [30, 46, 24]),
    h1("1. 项目概览、V1→V2 跃迁与实测基线"),
    tableXml(["维度", "省赛 V1", "国赛 V2"], [
      ["课件输入", "纯文本粘贴", "50MB PDF/PPT/PPTX/DOCX/MD/TXT，MEDIUMTEXT ≤30,000 字"],
      ["出题引擎", "单轮黑盒 API", "4 阶段 SSE 可观测 Agent + 实时可读预览 + 独立验算 Critic"],
      ["题型与评阅", "4 类客观题", "5 类题型（含简答题 Rubric + Bloom），防注入钳位 + 复核事务"],
      ["课堂与诊断", "静态二维码与表格", "深色 2s 轮询大屏 + 雷达图 + 3 分钟讲评提纲 + 一键巩固"],
      ["测试与复现", "35 单测 / 手动建表", "57 单测 + 19/19 离线评测 + Docker Compose 1 分钟一键启动"],
    ], [20, 26, 54]),
    para("当前 HEAD `1882551` 实测基线：57/57 单元测试通过（140ms）、19/19 离线评测 100%、TypeScript 0 错误、公网 `/api/health` 正常。在线《操作系统》测验（deepseek-v4.1-flash-1017，94.59s）中，Stage 3 质检主动修正 3 处问题（填空题等价表述、简答题“实现可行性”要点细化与知识点标签错配）。"),
    h1("2. 系统总体架构与 32 路由分层"),
    imageBlock("architecture.png", "图 1：智测云 V2 系统总体架构与五道安全护栏", 16.5, 10.2),
    tableXml(["路由分组", "代表路径", "鉴权策略"], [
      ["认证与健康", "/api/auth/{login,logout,register,session,setup}、/api/health", "公开或 Cookie"],
      ["出题与解析", "/api/quizzes/extract-file、generate-stream、generate", "必须登录（401）"],
      ["管理与诊断", "/api/quizzes/[id]、publish、ai-assist、diagnose、export、live", "登录 + teacherId 归属"],
      ["人工复核", "PATCH /api/quizzes/[id]/submissions/[submissionId]/review", "登录 + 归属 + 事务"],
      ["学生公开端", "/quiz/[id]、result/[submissionId]、submissions、tutor", "免登录 · 严格剥离答案"],
    ], [22, 54, 24]),
    h1("3. Assessment Schema 单一真相源与安全渲染"),
    para("严禁让大模型直接生成 HTML/JSX。所有 5 类题型必须通过 `src/lib/domain.ts` 中的 Zod `questionSchema.superRefine()` 强校验：选择题答案必命中已有选项、单选 1 解、多选 ≥2 解、判断仅限 true/false、总分严格 100、Rubric 各采分点之和严格等于本题 score。"),
    para("`src/lib/ai-generator.ts` 实现四道防线：JSON 提取 → 字段别名归一化（兼容 question/title/choices/correctAnswer 等）→ Zod 强校验 → 确定性聚类排序与最大余数法配分。富文本通过自建 AST 分词器配合 KaTeX `renderToString(..., { trust: false })` 渲染，零原始 HTML 注入风险。"),
    h1("4. 意图控制策略与 4 阶段可观测 AI Agent"),
    para("仓库根目录 `AGENTS.md` 固化了五条工程红线（Schema 单一真相源、答案隔离、禁止假 AI 降级、多教师鉴权与原子化验证纪律）。`src/lib/ai-agent.ts` 将出题拆解为四个可观测阶段："),
    bullet("**Stage 1 outline**：提炼 2–5 个统一命名知识点与布鲁姆认知层级。"),
    bullet("**Stage 2 generate**：SSE 流式命题，配合 `extractCompletedDraftQuestions()` 增量提取已完成题目预览卡片。"),
    bullet("**Stage 3 critic（温度 0.1）**：独立验算防幻觉（最高优先级），非法修订自动回退保留原题。"),
    bullet("**Stage 4 validate**：纯函数排序、配平 100 分并持久化 `GenerationTrace`。"),
    codeBlock("2. 独立解题验算（最高优先级）：对涉及数值计算、进制转换、协议首部长度、\n   时间/空间复杂度、代码执行结果或逻辑推导的题目，必须先不依赖草稿 answer\n   与 explanation，自行从头独立推演并算出结果，再与草稿答案逐项比对。"),
    h1("5. 简答题 Rubric 评阅、课件解析与实时诊断"),
    para("简答题评阅采用三重防线：三引号隔离与防 Prompt 注入指令、服务端 `clampRubricDetails()` 硬钳位至 `[0, maxScore]`、空答/缺密钥/异常时 `buildLowConfidenceFallback()` 标记 `confidence: \"low\"` 引导人工复核。教师改分在 Drizzle 事务内更新明细并重算总分。"),
    codeBlock("const earned = Number.isFinite(parsedScore)\n  ? Math.max(0, Math.min(item.score, Math.round(parsedScore)))\n  : (raw.met === true ? item.score : 0);"),
    para("课件解析引擎 `src/lib/file-extractor.ts` 全纯 JS 实现（unpdf + jszip + cfb），支持 50MB 内 PDF/PPT/PPTX/DOCX/MD/TXT 与旧版 OLE2 `.ppt` 文本提取（上限 30,000 字）。投屏大屏采用 `?mode=json`（no-store）2 秒轮询穿透 Cloudflare Tunnel 缓冲。学情诊断通过归一化去重聚合绘制 5 档柱状图与 60% 警戒线雷达图，支持一键带薄弱点生成巩固测验。"),
    imageBlock("live-screen.png", "图 2：实时课堂投屏大屏（Apple Dark Vibrancy 风格，2 秒实时同步）", 15.4, 9.5),
    imageBlock("teacher-stats-view.png", "图 3：SwiftUI 风格班级学情诊断、分数柱状图与 60% 警戒线雷达图", 14.5, 19.5),
    h1("6. MySQL 持久化、幂等迁移与安全隔离"),
    tableXml(["迁移脚本", "核心变更"], [
      ["001–004", "核心六表、联合唯一索引、手机号登录、移除冗余字段、超时 is_late"],
      ["005_national_upgrades.sql", "INFORMATION_SCHEMA 幂等增加 Rubric、Bloom、审校、诊断、trace、复核标记"],
      ["006_expand_source_content.sql", "source_content 扩容至 MEDIUMTEXT（支持 30,000 字长讲义）"],
    ], [32, 68]),
    para("安全防线：建卷/交卷/复核改分全部包裹在 Drizzle 事务内；`toPublicQuiz()` 剥离答案与评分要点；密码采用 `scrypt`、会话令牌存 SHA-256 哈希、Cookie 设 HttpOnly/SameSite=Lax；跨教师访问统一返回 404/401；CSV 对 `=+-@` 转义防公式注入；UTC 存储、北京时间展示。"),
    h1("7. Vibe Coding 演进与 Git 提交证据"),
    tableXml(["提交 SHA", "里程碑", "核心内容"], [
      ["07abc2d / 05724ce", "约束与模型升级", "AGENTS.md、迁移 005、Rubric Schema 与 KaTeX 安全渲染"],
      ["2e9a760 / 4aef55b", "Agent 与语义评阅", "课件导入、4 阶段流式出题、Rubric 评阅、复核事务与错题辅导"],
      ["94e963a / d891fea", "闭环与一键复现", "深色大屏、雷达图与诊断闭环、Docker 自动迁移与评测脚本"],
      ["cadb547 / 872c254", "排障与体验升级", "旧版 .ppt 解析、2s 轮询同步、独立进度页与全站去术语化"],
      ["dc64c74 / 1882551", "防幻觉与终版打磨", "独立验算质检、红绿标识、雷达图宽画布与反引号清理"],
    ], [22, 24, 54]),
    h1("8. 量化评测与 1 分钟极速复现论证"),
    codeBlock("git clone https://github.com/yufeixin1017/zhiceyun.git && cd zhiceyun\ncp .env.docker.example .env\ndocker compose up -d --build"),
    para("`scripts/bootstrap-db.mjs` 自动幂等执行 `001–006` 迁移与演示数据初始化；`next.config.ts` 声明 `serverExternalPackages: [\"unpdf\", \"mysql2\"]` 确保 standalone 容器产物完整。"),
    tableXml(["离线评测维度（pnpm test:eval）", "通过 / 总数", "耗时"], [
      ["畸形 JSON 归一化鲁棒性", "6 / 6（100%）", "2 ms"],
      ["Rubric 守恒与防越界 Clamp", "5 / 5（100%）", "0 ms"],
      ["Critic 审校合并容错", "2 / 2（100%）", "0 ms"],
      ["学情聚合准确性", "2 / 2（100%）", "1 ms"],
      ["课件提取（MD/DOCX/PPTX）", "3 / 3（100%）", "4 ms"],
      ["答案与 Rubric 隔离红线", "1 / 1（100%）", "0 ms"],
      ["总计", "19 / 19（100%）", "7 ms"],
    ], [50, 28, 22]),
    para("在线真实模型基准（`node scripts/eval-ai.mjs --live`）：耗时 68.71s，完成 `outline → generate → critic → validate` 全部 4 阶段，生成 4 题总分严格 100 分，Critic 主动修订 1 处；简答题试评（仅喂入泛泛定义未涵盖要点）得分 0/25（置信度 high），未乱给同情分。"),
  ].join(""),
});
