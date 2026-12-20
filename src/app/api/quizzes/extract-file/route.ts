import { NextResponse } from "next/server";
import { getCurrentTeacher } from "@/lib/auth";
import { extractLectureFile } from "@/lib/file-extractor";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return NextResponse.json({ message: "请先登录教师账号" }, { status: 401 });

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ message: "请选择要上传的课件文件" }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extractLectureFile(file.name, bytes);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "课件解析失败，请检查文件格式" },
      { status: 422 },
    );
  }
}
