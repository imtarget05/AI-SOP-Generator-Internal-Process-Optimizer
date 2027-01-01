import { NextResponse } from "next/server";
import { isEditableSOP } from "@/lib/validation";
import { issueSOPApproval } from "@/lib/sop-integrity.mjs";

export async function POST(request: Request) {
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

  const approval = issueSOPApproval(body.sop, secret);
  return NextResponse.json({ success: true, ...approval });
}
