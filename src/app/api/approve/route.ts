import { NextResponse } from "next/server";
import { isEditableSOP } from "@/lib/validation";
import { issueSOPApproval, verifySOPActorToken } from "@/lib/sop-integrity.mjs";

function authenticatedActor(request: Request) {
  const secret = process.env.SOP_AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) return null;
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  return match ? verifySOPActorToken(match[1], secret) : null;
}

export async function POST(request: Request) {
  const actor = authenticatedActor(request);
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Phiên đăng nhập hoặc tổ chức không hợp lệ" },
      { status: 401 },
    );
  }
  const body: unknown = await request.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    !("sop" in body) ||
    !isEditableSOP(body.sop)
  ) {
    return NextResponse.json(
      { success: false, error: "Dữ liệu SOP hoặc dependency graph không hợp lệ" },
      { status: 400 },
    );
  }

  const secret = process.env.SOP_APPROVAL_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    return NextResponse.json(
      { success: false, error: "SOP approval signing secret chưa được cấu hình" },
      { status: 503 },
    );
  }

  const approval = issueSOPApproval(body.sop, secret, Date.now(), actor);
  return NextResponse.json({ success: true, ...approval });
}
