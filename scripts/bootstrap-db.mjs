import { randomBytes, randomUUID, scrypt } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 }, (err, key) => {
      if (err) reject(err);
      else resolve(["scrypt", SCRYPT_N, SCRYPT_R, SCRYPT_P, salt.toString("base64"), key.toString("base64")].join("$"));
    });
  });
}

async function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const file of [".env.local", ".env"]) {
    try {
      const content = await readFile(path.resolve(file), "utf8");
      const line = content.split(/\r?\n/).find((item) => item.trim().startsWith("DATABASE_URL="));
      if (line) return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
    } catch {
      // continue
    }
  }
  return "mysql://root@127.0.0.1:3306/zhiceyun";
}

function parseConnectionConfig(urlString) {
  const url = new URL(urlString);
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    charset: "utf8mb4",
    timezone: "Z",
    multipleStatements: true,
  };
}

async function connectWithRetry(config, maxAttempts = 20) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const conn = await mysql.createConnection(config);
      await conn.query("SELECT 1");
      return conn;
    } catch (error) {
      lastError = error;
      console.log(`[bootstrap] 等待 MySQL 就绪 (${attempt}/${maxAttempts})…`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw lastError;
}

async function runMigrations(conn, databaseName) {
  const migrationDir = path.resolve("database/migrations");
  const files = (await readdir(migrationDir))
    .filter((name) => /^00\d+.*\.sql$/i.test(name))
    .sort();

  const applied = new Set();
  try {
    const [rows] = await conn.query("SELECT version FROM schema_migrations");
    for (const row of rows) applied.add(row.version);
  } catch {
    // 首次初始化时 schema_migrations 表尚不存在
  }

  for (const file of files) {
    const version = file.replace(/\.sql$/i, "");
    if (applied.has(version)) {
      console.log(`[bootstrap] 跳过已执行迁移: ${version}`);
      continue;
    }
    const rawSql = await readFile(path.join(migrationDir, file), "utf8");
    // 适配非 zhiceyun 数据库名的自定义连接串
    const sql = rawSql.replace(/USE\s+zhiceyun\s*;/gi, `USE \`${databaseName}\`;`);
    console.log(`[bootstrap] 执行迁移: ${file}`);
    await conn.query(sql);
  }
}

async function seedDemoData(conn) {
  const demoPhone = process.env.DEMO_TEACHER_PHONE || "16666666666";
  const demoPassword = process.env.DEMO_TEACHER_PASSWORD || "qwer@1234";

  const [existingTeachers] = await conn.query("SELECT id FROM teachers WHERE phone = ? LIMIT 1", [demoPhone]);
  let teacherId;
  if (existingTeachers.length > 0) {
    teacherId = existingTeachers[0].id;
  } else {
    teacherId = randomUUID();
    const passwordHash = await hashPassword(demoPassword);
    await conn.query(
      "INSERT INTO teachers (id, name, phone, email, password_hash) VALUES (?, ?, ?, ?, ?)",
      [teacherId, "王志川（演示账号）", demoPhone, null, passwordHash],
    );
    console.log(`[bootstrap] 已创建评审演示教师账号: ${demoPhone}`);
  }

  const [quizCountRows] = await conn.query("SELECT COUNT(*) AS cnt FROM quizzes WHERE teacher_id = ?", [teacherId]);
  if (Number(quizCountRows[0].cnt) > 0) {
    console.log("[bootstrap] 演示账号已有测验数据，跳过自动 Seed（不覆盖已有数据）。");
    return;
  }

  const now = new Date();
  const publishedAt = new Date(now.getTime() - 2 * 60 * 1000);
  const demoQuizzes = [
    {
      title: "栈、队列与时间复杂度随堂测验",
      courseName: "数据结构",
      topic: "栈与队列的基本操作及复杂度",
      sourceContent: "栈遵循后进先出（LIFO）原则，push/pop 时间复杂度为 O(1)。队列遵循先进先出（FIFO）原则。循环队列常用牺牲一个存储单元法区分队空与队满：队空 front == rear，队满 (rear + 1) % maxSize == front。BFS 使用队列，DFS 常借助栈或递归实现。",
      questions: [
        {
          type: "single_choice",
          stem: "循环队列使用数组实现并牺牲一个存储单元区分队空与队满时，容量为 `M` 的队满条件为？",
          options: [
            { id: "A", text: "$rear == front$" },
            { id: "B", text: "$(rear + 1) \\bmod M == front$" },
            { id: "C", text: "$(front + 1) \\bmod M == rear$" },
            { id: "D", text: "$rear == M - 1$" },
          ],
          answer: ["B"],
          explanation: "队头指针与队尾指针之间保留一个空单元，因此 `(rear + 1) % M == front` 表示队满。",
          knowledgePoint: "循环队列判满",
          bloomLevel: "apply",
          criticNote: "补充 LaTeX 模运算符号并明确变量 M 含义 → 消除二义性",
          score: 20,
        },
        {
          type: "multiple_choice",
          stem: "以下关于栈与队列的操作和典型应用说法正确的有？",
          options: [
            { id: "A", text: "链栈与顺序栈的 `push` / `pop` 均摊时间复杂度为 $O(1)$" },
            { id: "B", text: "广度优先搜索（BFS）通常借助队列维护待访问节点" },
            { id: "C", text: "函数调用栈遵循先进先出原则" },
            { id: "D", text: "括号匹配问题适合使用栈解决" },
          ],
          answer: ["A", "B", "D"],
          explanation: "函数调用栈遵循后进先出（LIFO）原则，C 选项描述错误。",
          knowledgePoint: "栈与队列应用",
          bloomLevel: "understand",
          score: 20,
        },
        {
          type: "true_false",
          stem: "阅读下面伪代码，该函数利用栈实现字符串反转，时间复杂度为 $O(n)$：\n```python\ndef reverse_str(s):\n    st = list(s)\n    return ''.join(st.pop() for _ in range(len(st)))\n```",
          options: [],
          answer: ["true"],
          explanation: "每个字符各入栈和出栈一次，总体时间复杂度为 $O(n)$。",
          knowledgePoint: "栈与队列应用",
          bloomLevel: "analyze",
          score: 20,
        },
        {
          type: "fill_blank",
          stem: "栈的核心访问原则是____（填中文四字或英文缩写）。",
          options: [],
          answer: ["后进先出", "LIFO"],
          explanation: "栈仅允许在栈顶进行插入和删除，即 Last In First Out。",
          knowledgePoint: "栈的基本特性",
          bloomLevel: "remember",
          score: 15,
        },
        {
          type: "short_answer",
          stem: "请简述循环队列中如果不牺牲存储单元，还有哪两种常见方法可以区分队空与队满？",
          options: [],
          answer: ["可引入计数器 size 记录当前元素个数（size==0 为空，size==M 为满），或增加布尔标志位 tag 记录最近一次操作是入队还是出队。"],
          rubric: [
            { point: "提出维护元素计数器 size/length 方案", score: 13 },
            { point: "提出增加最近操作标志位 tag 方案", score: 12 },
          ],
          explanation: "通过额外状态变量打破 front==rear 时的语义歧义。",
          knowledgePoint: "循环队列判满",
          bloomLevel: "apply",
          score: 25,
        },
      ],
      diagnosis: {
        summary: "班级整体平均分 75.8 分，栈与队列的基本概念掌握较好，但「循环队列判满」的边界条件与无牺牲单元替代方案失分集中。",
        weakKnowledgePoints: [
          { knowledgePoint: "循环队列判满", masteryRate: 50, reason: "部分学生混淆队空与队满公式，或在简答题中遗漏 tag 标志位思路。" },
        ],
        misconceptions: [
          { topic: "循环队列取模边界", detail: "容易忽略环形数组回绕，误选 rear == M - 1。", affectedHint: "第 1 题约 33% 同学错选" },
          { topic: "简答题缺少第二种方案", detail: "多数同学只答出 size 计数器，未补充操作标志位 tag。", affectedHint: "第 5 题均分 16.3 / 25" },
        ],
        teachingPlan: [
          { minute: "第 1 分钟", action: "用环形钟表类比演示 rear 回绕到索引 0 的过程，板书对比队空与队满公式。" },
          { minute: "第 2 分钟", action: "展示第 5 题优秀与缺项回答，拆解 size 与 tag 两种消除歧义的设计思路。" },
          { minute: "第 3 分钟", action: "发起 1 轮薄弱点巩固小测，重点复核循环队列判满与时间复杂度。" },
        ],
        generatedAt: now.toISOString(),
        submissionCount: 6,
      },
    },
    {
      title: "进程与线程调度核心机制随堂测验",
      courseName: "操作系统",
      topic: "进程与线程的区别及状态转换",
      sourceContent: "进程是操作系统资源分配的基本单位，拥有独立虚拟地址空间；线程是 CPU 调度的基本单位，共享所属进程的内存与打开文件。进程状态包括就绪、运行、阻塞。上下文切换时线程切换开销通常显著小于进程。",
      questions: [
        { type: "single_choice", stem: "操作系统中，CPU 调度的基本单位是？", options: [{ id: "A", text: "程序" }, { id: "B", text: "进程" }, { id: "C", text: "线程" }, { id: "D", text: "作业" }], answer: ["C"], explanation: "现代操作系统以线程作为调度基本单位，进程作为资源分配基本单位。", knowledgePoint: "进程与线程", bloomLevel: "remember", score: 25 },
        { type: "true_false", stem: "处于阻塞态的进程在等待的 I/O 事件完成后会直接进入运行态。", options: [], answer: ["false"], explanation: "阻塞态唤醒后先进入就绪态，等待调度器分派 CPU。", knowledgePoint: "进程状态转换", bloomLevel: "understand", score: 25 },
        { type: "multiple_choice", stem: "同一进程内的多个线程通常共享哪些资源？", options: [{ id: "A", text: "代码段与全局变量" }, { id: "B", text: "堆空间" }, { id: "C", text: "独立的线程栈与寄存器现场" }, { id: "D", text: "打开的文件描述符表" }], answer: ["A", "B", "D"], explanation: "每个线程拥有独立的栈与寄存器上下文。", knowledgePoint: "进程与线程", bloomLevel: "understand", score: 25 },
        { type: "short_answer", stem: "为什么同进程内线程切换开销一般小于进程切换？请分点说明。", options: [], answer: ["线程共享页表与地址空间，无需切换 CR3 与刷新 TLB 快表，仅需保存/恢复少量寄存器和栈指针。"], rubric: [{ point: "指出线程共享地址空间/页表，无需切换地址映射", score: 13 }, { point: "指出避免了 TLB 刷新或减少 Cache 失效开销", score: 12 }], explanation: "核心差异在于虚拟地址空间是否发生变更。", knowledgePoint: "上下文切换开销", bloomLevel: "analyze", score: 25 },
      ],
    },
    {
      title: "TCP 可靠传输与 HTTP 协议随堂测验",
      courseName: "计算机网络",
      topic: "TCP 三次握手与拥塞控制",
      sourceContent: "TCP 通过三次握手建立全双工可靠连接，防止已失效的历史连接请求误建连接。流量控制使用滑动窗口机制，拥塞控制包含慢启动、拥塞避免、快重传与快恢复四个阶段。HTTP/1.1 默认长连接 Keep-Alive。",
      questions: [
        { type: "single_choice", stem: "TCP 拥塞控制中，拥塞窗口 `cwnd` 从 1 按指数翻倍增长的阶段是？", options: [{ id: "A", text: "慢启动" }, { id: "B", text: "拥塞避免" }, { id: "C", text: "快重传" }, { id: "D", text: "超时重传" }], answer: ["A"], explanation: "慢启动阶段每经过一个 RTT，`cwnd` 指数翻倍直至达到 `ssthresh`。", knowledgePoint: "TCP 拥塞控制", bloomLevel: "remember", score: 25 },
        { type: "multiple_choice", stem: "以下哪些机制共同保证了 TCP 的可靠传输？", options: [{ id: "A", text: "确认应答 ACK 与序列号" }, { id: "B", text: "校验和" }, { id: "C", text: "超时重传" }, { id: "D", text: "无连接尽力交付" }], answer: ["A", "B", "C"], explanation: "无连接尽力交付属于 UDP / IP 的特点。", knowledgePoint: "TCP 可靠传输", bloomLevel: "understand", score: 25 },
        { type: "fill_blank", stem: "TCP 用于向对端通告当前可接收缓冲区大小的机制称为____窗口。", options: [], answer: ["滑动", "接收", "滑动窗口", "接收窗口"], explanation: "滑动窗口（rwnd）实现端到端流量控制。", knowledgePoint: "TCP 流量控制", bloomLevel: "remember", score: 25 },
        { type: "short_answer", stem: "请简述 TCP 为什么需要三次握手而不是两次握手。", options: [], answer: ["三次握手能确认双方发送和接收能力均正常，并防止网络中滞留的旧 SYN 报文导致服务端误建立并浪费连接资源。"], rubric: [{ point: "确认双工通信中双方收发能力均正常", score: 12 }, { point: "防止历史失效 SYN 造成服务端资源浪费", score: 13 }], explanation: "若仅两次握手，服务端无法确认客户端是否收到自己的 SYN+ACK。", knowledgePoint: "TCP 三次握手", bloomLevel: "apply", score: 25 },
      ],
    },
  ];

  const students = [
    { name: "陈明", no: "20260001", profile: "high" },
    { name: "李华", no: "20260002", profile: "good" },
    { name: "王芳", no: "20260003", profile: "mid" },
    { name: "赵磊", no: "20260004", profile: "low" },
    { name: "刘洋", no: "20260005", profile: "good" },
    { name: "周宁", no: "20260006", profile: "mid_review" },
  ];

  await conn.beginTransaction();
  try {
    for (const qz of demoQuizzes) {
      const quizId = randomUUID();
      const trace = {
        model: "deepseek-chat",
        durationMs: 9420,
        outlinePoints: [...new Set(qz.questions.map((q) => q.knowledgePoint))],
        bloomDistribution: qz.questions.reduce((acc, q) => {
          acc[q.bloomLevel || "understand"] = (acc[q.bloomLevel || "understand"] || 0) + 1;
          return acc;
        }, {}),
        criticPassed: true,
        criticSummary: "独立 Critic Agent 已核验全部题干事实一致性、唯一解与简答题 Rubric 可判分性。",
        criticRevisions: qz.questions.some((q) => q.criticNote)
          ? [{ questionIndex: 0, issue: "表达式符号不够规范", fixSummary: "补充 LaTeX 模运算与变量定义" }]
          : [],
        createdAt: now.toISOString(),
      };

      await conn.query(
        `INSERT INTO quizzes
          (id, teacher_id, title, course_name, topic, source_content, difficulty, duration_minutes, status, created_at, updated_at, published_at, ai_diagnosis, generation_trace)
         VALUES (?, ?, ?, ?, ?, ?, 'medium', 15, 'published', ?, ?, ?, CAST(? AS JSON), CAST(? AS JSON))`,
        [
          quizId,
          teacherId,
          qz.title,
          qz.courseName,
          qz.topic,
          qz.sourceContent,
          now,
          now,
          publishedAt,
          qz.diagnosis ? JSON.stringify(qz.diagnosis) : null,
          JSON.stringify(trace),
        ],
      );

      const qIds = [];
      for (let i = 0; i < qz.questions.length; i += 1) {
        const q = qz.questions[i];
        const qId = randomUUID();
        qIds.push({ id: qId, ...q });
        await conn.query(
          `INSERT INTO questions
            (id, quiz_id, sort_order, type, stem, options, answer, explanation, knowledge_point, rubric, bloom_level, critic_note, score)
           VALUES (?, ?, ?, ?, ?, CAST(? AS JSON), CAST(? AS JSON), ?, ?, CAST(? AS JSON), ?, ?, ?)`,
          [
            qId,
            quizId,
            i,
            q.type,
            q.stem,
            JSON.stringify(q.options),
            JSON.stringify(q.answer),
            q.explanation,
            q.knowledgePoint,
            q.rubric ? JSON.stringify(q.rubric) : null,
            q.bloomLevel ?? null,
            q.criticNote ?? null,
            q.score,
          ],
        );
      }

      for (let sIdx = 0; sIdx < students.length; sIdx += 1) {
        const st = students[sIdx];
        const subId = randomUUID();
        let totalEarned = 0;
        let correctCnt = 0;
        const answerRows = [];

        for (let qIdx = 0; qIdx < qIds.length; qIdx += 1) {
          const q = qIds[qIdx];
          let studentAns = q.answer;
          let earned = q.score;
          let isCorrect = true;
          let aiFeedback = null;
          let rubricDetails = null;
          let confidence = null;

          if (q.type === "short_answer") {
            const rubric = q.rubric || [{ point: "核心要点准确", score: q.score }];
            if (st.profile === "high") {
              studentAns = [q.answer[0]];
              rubricDetails = rubric.map((r) => ({ point: r.point, maxScore: r.score, earnedScore: r.score, met: true, comment: "表述准确完整" }));
              earned = q.score;
              isCorrect = true;
              confidence = "high";
              aiFeedback = "回答结构清晰，完整覆盖全部采分点。";
            } else if (st.profile === "mid_review") {
              studentAns = ["可以多加一个变量去辅助判断，或者做标记。"];
              const half = Math.floor(rubric[0].score * 0.6);
              rubricDetails = rubric.map((r, ri) => ({
                point: r.point,
                maxScore: r.score,
                earnedScore: ri === 0 ? half : 0,
                met: false,
                comment: ri === 0 ? "表述较口语化，建议人工确认得分" : "未明确展开说明第二种机制",
              }));
              earned = half;
              isCorrect = false;
              confidence = "low";
              aiFeedback = "学生表述口语化但隐含部分思路，已标记为「待复核」，请教师核定最终得分。";
            } else if (st.profile === "low") {
              studentAns = ["不太记得具体方法，只知道要避免覆盖。"];
              rubricDetails = rubric.map((r) => ({ point: r.point, maxScore: r.score, earnedScore: 0, met: false, comment: "未给出具体方案" }));
              earned = 0;
              isCorrect = false;
              confidence = "high";
              aiFeedback = "理解了防止覆盖的目标，但尚未给出具体数据结构实现方法。";
            } else {
              studentAns = [`主要可以通过${rubric[0].point.slice(0, 12)}的方式来解决。`];
              earned = rubric[0].score;
              rubricDetails = rubric.map((r, ri) => ({
                point: r.point,
                maxScore: r.score,
                earnedScore: ri === 0 ? r.score : Math.round(r.score * 0.4),
                met: ri === 0,
                comment: ri === 0 ? "核心要点准确" : "提及不够充分",
              }));
              earned = rubricDetails.reduce((s, d) => s + d.earnedScore, 0);
              isCorrect = earned >= Math.ceil(q.score * 0.6);
              confidence = "medium";
              aiFeedback = "第一要点清晰，建议进一步补齐第二采分点的具体机制。";
            }
          } else {
            const shouldMiss = (st.profile === "low" && qIdx % 2 === 0)
              || (st.profile === "mid" && qIdx === 0)
              || (st.profile === "good" && qIdx === 0 && sIdx === 4);
            if (shouldMiss) {
              studentAns = q.type === "true_false" ? ["false"] : q.type === "fill_blank" ? ["错误概念"] : ["D"];
              earned = 0;
              isCorrect = false;
            }
          }
          totalEarned += earned;
          if (isCorrect) correctCnt += 1;
          answerRows.push({ qId: q.id, studentAns, earned, isCorrect, aiFeedback, rubricDetails, confidence });
        }

        const submittedAt = new Date(now.getTime() - (students.length - sIdx) * 30 * 1000);
        await conn.query(
          `INSERT INTO submissions
            (id, quiz_id, student_name, student_no, score, correct_count, total_score, submitted_at, is_late)
           VALUES (?, ?, ?, ?, ?, ?, 100, ?, 0)`,
          [subId, quizId, st.name, st.no, totalEarned, correctCnt, submittedAt],
        );
        for (const a of answerRows) {
          await conn.query(
            `INSERT INTO answers
              (submission_id, question_id, answer, earned_score, is_correct, ai_feedback, rubric_details, confidence, teacher_reviewed, teacher_comment)
             VALUES (?, ?, CAST(? AS JSON), ?, ?, ?, CAST(? AS JSON), ?, 0, NULL)`,
            [
              subId,
              a.qId,
              JSON.stringify(a.studentAns),
              a.earned,
              a.isCorrect ? 1 : 0,
              a.aiFeedback,
              a.rubricDetails ? JSON.stringify(a.rubricDetails) : null,
              a.confidence,
            ],
          );
        }
      }
    }
    await conn.commit();
    console.log(`[bootstrap] 已写入 ${demoQuizzes.length} 门 V2 演示课程测验与 ${demoQuizzes.length * students.length} 份学生提交记录。`);
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}

async function main() {
  const databaseUrl = await resolveDatabaseUrl();
  const config = parseConnectionConfig(databaseUrl);
  const conn = await connectWithRetry(config);
  try {
    await runMigrations(conn, config.database || "zhiceyun");
    if (String(process.env.AUTO_SEED_DEMO || "").toLowerCase() === "true") {
      await seedDemoData(conn);
    }
    console.log("[bootstrap] 数据库初始化与迁移校验完成。");
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error("[bootstrap] 初始化失败:", error);
  process.exit(1);
});
