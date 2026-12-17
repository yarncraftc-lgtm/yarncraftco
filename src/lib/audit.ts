import { prisma } from "@/lib/prisma";

export async function recordAdminAudit({
  userId,
  action,
  targetType,
  targetId,
  details,
  ipAddress,
}: {
  userId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  try {
    await prisma.adminAuditLog.create({
      data: {
        userId: userId ?? null,
        action,
        targetType,
        targetId: targetId ?? null,
        details: details ? JSON.stringify(details) : null,
        ipAddress: ipAddress ?? null,
      },
    });
  } catch (error) {
    console.error("Failed to record admin audit log", error);
  }
}
