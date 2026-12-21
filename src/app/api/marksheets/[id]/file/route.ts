import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { students, universityMarksheets } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { hasPermission } from "@/lib/rbac";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [ms] = await db
    .select()
    .from(universityMarksheets)
    .where(
      and(
        eq(universityMarksheets.id, params.id),
        eq(universityMarksheets.tenantId, ctx.tenantId),
        isNull(universityMarksheets.deletedAt)
      )
    )
    .limit(1);

  if (!ms || !ms.fileDataUrl) {
    return NextResponse.json({ error: "Marksheet file not found" }, { status: 404 });
  }

  const isStudentOrGuardian =
    ctx.accountType === "STUDENT" || ctx.accountType === "GUARDIAN";
  if (isStudentOrGuardian) {
    const [st] = await db
      .select({ userId: students.userId })
      .from(students)
      .where(eq(students.id, ms.studentId))
      .limit(1);
    if (!st || st.userId !== ctx.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (
    !hasPermission(ctx.accountType, ctx.permissions, "results", "view") &&
    !hasPermission(ctx.accountType, ctx.permissions, "students", "view")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const match = /^data:([^;]+);base64,(.+)$/.exec(ms.fileDataUrl);
  if (!match) {
    return NextResponse.json({ error: "Invalid file encoding" }, { status: 500 });
  }

  const mime = ms.fileMimeType || match[1];
  const buffer = Buffer.from(match[2], "base64");
  const download = req.nextUrl.searchParams.get("download") === "1";
  const safeName = (ms.fileName || `marksheet-${ms.enrollmentNumber}`).replace(/[^a-zA-Z0-9._-]/g, "_");

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
    },
  });
}
