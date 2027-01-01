import { NextResponse } from "next/server";
import { saveSOP } from "@/lib/notion";
import { logToSheets } from "@/lib/sheets";
import { isEditableSOP } from "@/lib/validation";
import {
  abandonSOPIdempotency,
  claimSOPIdempotency,
  completeSOPIdempotency,
  createSOPRevisionHash,
  SOPIdempotencyConflictError,
  SOPIdempotencyInFlightError,
  verifySOPActorToken,
  verifySOPApproval,
} from "@/lib/sop-integrity.mjs";
import type { SaveResponse } from "@/types/sop";

export async function POST(request: Request) {
  const authSecret = process.env.SOP_AUTH_SECRET;
  if (!authSecret || Buffer.byteLength(authSecret, "utf8") < 32) {
    return NextResponse.json<SaveResponse>({ success: false, error: "SOP authentication chưa được cấu hình" }, { status: 503 });
  }
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  const actor = match ? verifySOPActorToken(match[1], authSecret) : null;
  if (!actor) {
    return NextResponse.json<SaveResponse>({ success: false, error: "Phiên đăng nhập hoặc tổ chức không hợp lệ" }, { status: 401 });
  }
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
  if (!verifySOPApproval(body.sop, body.approvalToken, secret, Date.now(), actor)) {
    return NextResponse.json<SaveResponse>({ success: false, error: "Bản SOP đã thay đổi hoặc token phê duyệt không hợp lệ/hết hạn" }, { status: 409 });
  }
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim();
  if (!idempotencyKey) {
    return NextResponse.json<SaveResponse>({ success: false, error: "Idempotency-Key là bắt buộc" }, { status: 400 });
  }
  const storePath = process.env.SOP_IDEMPOTENCY_STORE || ".data/sop-idempotency.json";
  const fingerprint = [
    actor.subject,
    actor.organizationId,
    createSOPRevisionHash(body.sop),
    String(body.approvalToken),
  ].join(":");
  let claim;
  try {
    claim = claimSOPIdempotency(idempotencyKey, fingerprint, storePath);
  } catch (error) {
    if (error instanceof SOPIdempotencyConflictError) {
      return NextResponse.json<SaveResponse>({ success: false, error: "Idempotency-Key đã được dùng cho nội dung khác" }, { status: 409 });
    }
    if (error instanceof SOPIdempotencyInFlightError) {
      return NextResponse.json<SaveResponse>({ success: false, error: "SOP save đang được xử lý" }, { status: 409 });
    }
    throw error;
  }
  if (claim.replay) return NextResponse.json<SaveResponse>(claim.response as SaveResponse);
  const sop = body.sop;
  const hasNotion = !!process.env.NOTION_API_KEY && !!process.env.NOTION_DATABASE_ID;
  const hasSheets = !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON && !!process.env.GOOGLE_SHEET_ID;
  if (!hasNotion) {
    if (process.env.NOTION_API_KEY || process.env.NOTION_DATABASE_ID || hasSheets) {
      abandonSOPIdempotency(idempotencyKey, storePath);
      return NextResponse.json<SaveResponse>({ success: false, error: "Cấu hình Notion chưa đầy đủ" }, { status: 503 });
    }
    // Offline demo must never pretend to persist data or log it externally.
    const response = { success: true, mode: "demo", sheetsStatus: "skipped" } as const;
    completeSOPIdempotency(idempotencyKey, response, storePath);
    return NextResponse.json<SaveResponse>(response);
  }
  let notionUrl: string;
  try {
    notionUrl = await saveSOP(sop);
  } catch (error) {
    console.error("SOP Notion save failed", error instanceof Error ? error.name : "unknown error");
    abandonSOPIdempotency(idempotencyKey, storePath);
    return NextResponse.json<SaveResponse>({ success: false, error: "Không xác nhận được việc lưu Notion; kiểm tra trước khi thử lại" }, { status: 502 });
  }
  // Notion is the primary write. A Sheets failure is not permission to repeat it.
  if (!hasSheets) {
    const response = { success: true, mode: "saved", notionUrl, sheetsStatus: "skipped" } as const;
    completeSOPIdempotency(idempotencyKey, response, storePath);
    return NextResponse.json<SaveResponse>(response);
  }
  try {
    const sheetsRow = await logToSheets(sop, notionUrl);
    const response = { success: true, mode: "saved", notionUrl, sheetsRow, sheetsStatus: sheetsRow > 0 ? "logged" : "failed" } as const;
    completeSOPIdempotency(idempotencyKey, response, storePath);
    return NextResponse.json<SaveResponse>(response);
  } catch (error) {
    console.error("SOP Sheets logging failed after Notion save", error instanceof Error ? error.name : "unknown error");
    const response = { success: true, mode: "saved", notionUrl, sheetsStatus: "failed" } as const;
    completeSOPIdempotency(idempotencyKey, response, storePath);
    return NextResponse.json<SaveResponse>(response);
  }
}
