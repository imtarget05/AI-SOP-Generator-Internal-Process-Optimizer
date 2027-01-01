import { NextResponse } from "next/server";
import { saveSOP } from "@/lib/notion";
import { logToSheets } from "@/lib/sheets";
import { isEditableSOP } from "@/lib/validation";
import type { SaveResponse } from "@/types/sop";

export async function POST(request: Request) {
  const sop: unknown = await request.json().catch(() => null);
  if (!isEditableSOP(sop)) {
    return NextResponse.json<SaveResponse>({ success: false, error: "Dữ liệu SOP không hợp lệ" }, { status: 400 });
  }
  const hasNotion = !!process.env.NOTION_API_KEY && !!process.env.NOTION_DATABASE_ID;
  const hasSheets = !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON && !!process.env.GOOGLE_SHEET_ID;
  if (!hasNotion) {
    if (process.env.NOTION_API_KEY || process.env.NOTION_DATABASE_ID || hasSheets) {
      return NextResponse.json<SaveResponse>({ success: false, error: "Cấu hình Notion chưa đầy đủ" }, { status: 503 });
    }
    // Offline demo must never pretend to persist data or log it externally.
    return NextResponse.json<SaveResponse>({ success: true, mode: "demo", sheetsStatus: "skipped" });
  }
  let notionUrl: string;
  try {
    notionUrl = await saveSOP(sop);
  } catch {
    return NextResponse.json<SaveResponse>({ success: false, error: "Không xác nhận được việc lưu Notion; kiểm tra trước khi thử lại" }, { status: 502 });
  }
  // Notion is the primary write. A Sheets failure is not permission to repeat it.
  if (!hasSheets) return NextResponse.json<SaveResponse>({ success: true, mode: "saved", notionUrl, sheetsStatus: "skipped" });
  try {
    const sheetsRow = await logToSheets(sop, notionUrl);
    return NextResponse.json<SaveResponse>({ success: true, mode: "saved", notionUrl, sheetsRow, sheetsStatus: sheetsRow > 0 ? "logged" : "failed" });
  } catch {
    return NextResponse.json<SaveResponse>({ success: true, mode: "saved", notionUrl, sheetsStatus: "failed" });
  }
}
