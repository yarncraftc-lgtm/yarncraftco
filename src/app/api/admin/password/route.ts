import { NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireStaffSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10, "Password baru minimal 10 karakter"),
});

export async function PUT(request: Request) {
  let session;
  try {
    session = await requireStaffSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => undefined);
  const parsed = passwordSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Payload tidak valid" },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({ where: { id: session.user!.id } });
  if (!user || !user.hashedPassword) {
    return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
  }

  const valid = await compare(parsed.data.currentPassword, user.hashedPassword);
  if (!valid) {
    return NextResponse.json({ error: "Password saat ini salah" }, { status: 400 });
  }

  const newHashed = await hash(parsed.data.newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { hashedPassword: newHashed },
  });

  await recordAdminAudit({
    userId: user.id,
    action: "CHANGE_PASSWORD",
    targetType: "User",
    targetId: user.id,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ success: true });
}
