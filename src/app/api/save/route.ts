import { NextResponse } from "next/server";
import { saveSOP } from "@/lib/notion";
import { logToSheets } from "@/lib/sheets";
import { isEditableSOP } from "@/lib/validation";
import { verifySOPApproval } from "@/lib/sop-integrity.mjs";
import type { SaveResponse } from "@/types/sop";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    !("sop" in body) ||
    !isEditableSOP(body.sop) ||
    !("approvalToken" in body)
  ) {
    return NextResponse.json<SaveResponse>({ success: false, error: "Dữ liệu SOP hoặc token phê duyệt không hợp lệ" }, { status: 400 });
  }
  const secret = process.env.SOP_APPROVAL_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    return NextResponse.json<SaveResponse>({ success: false, error: "SOP approval signing secret chưa được cấu hình" }, { status: 503 });
  }
  if (!verifySOPApproval(body.sop, body.approvalToken, secret)) {
    return NextResponse.json<SaveResponse>({ success: false, error: "Bản SOP đã thay đổi hoặc token phê duyệt không hợp lệ/hết hạn" }, { status: 409 });
  }
  const sop = body.sop;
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
  } catch (error) {
    console.error("SOP Notion save failed", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json<SaveResponse>({ success: false, error: "Không xác nhận được việc lưu Notion; kiểm tra trước khi thử lại" }, { status: 502 });
  }
  // Notion is the primary write. A Sheets failure is not permission to repeat it.
  if (!hasSheets) return NextResponse.json<SaveResponse>({ success: true, mode: "saved", notionUrl, sheetsStatus: "skipped" });
  try {
    const sheetsRow = await logToSheets(sop, notionUrl);
    return NextResponse.json<SaveResponse>({ success: true, mode: "saved", notionUrl, sheetsRow, sheetsStatus: sheetsRow > 0 ? "logged" : "failed" });
  } catch (error) {
    console.error("SOP Sheets logging failed after Notion save", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json<SaveResponse>({ success: true, mode: "saved", notionUrl, sheetsStatus: "failed" });
  }
}
