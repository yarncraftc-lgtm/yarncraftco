import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { isEmailTransportConfigured, sendRetargetingEmailsBatch } from "@/lib/email";
import { getCustomerDirectory } from "@/app/api/admin/customers/route";
import { getAppBaseUrl } from "@/lib/env";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const retargetSchema = z.object({
  segment: z.enum(["all", "paid", "pending", "selected"]),
  emails: z.array(z.string().email()).optional(),
  subject: z.string().trim().min(3).max(160),
  discountLabel: z.string().trim().max(120).optional(),
  message: z.string().trim().min(10).max(2000),
});

export async function POST(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => undefined);
  const parsed = retargetSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid campaign payload" },
      { status: 400 },
    );
  }

  const directory = await getCustomerDirectory();
  let targets = directory;

  if (parsed.data.segment === "paid") {
    targets = directory.filter((c) => c.paidOrders > 0);
  } else if (parsed.data.segment === "pending") {
    targets = directory.filter((c) => c.paidOrders === 0 && c.pendingOrders > 0);
  } else if (parsed.data.segment === "selected") {
    const selectedSet = new Set((parsed.data.emails ?? []).map((e) => e.toLowerCase()));
    targets = directory.filter((c) => selectedSet.has(c.email));
  }

  if (targets.length === 0) {
    return NextResponse.json({ error: "No matching recipients found" }, { status: 400 });
  }

  const settings = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const storeName = settings?.storeName ?? "YarnCraftCo";
  const fromEmail = settings?.contactEmail ?? null;
  const storeUrl = getAppBaseUrl();
  const transportConfigured = isEmailTransportConfigured();

  const { sent: sentCount, failed: failedCount } = await sendRetargetingEmailsBatch(
    targets.map((c) => ({ email: c.email, name: c.name })),
    {
      storeName,
      fromEmail,
      subject: parsed.data.subject,
      message: parsed.data.message,
      discountLabel: parsed.data.discountLabel,
      storeUrl,
    },
  );

  await recordAdminAudit({
    userId: session.user?.id,
    action: "SEND_RETARGETING_EMAIL",
    targetType: "CustomerCampaign",
    details: {
      segment: parsed.data.segment,
      recipientCount: targets.length,
      sentCount,
      failedCount,
      transportConfigured,
    },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({
    sentCount,
    failedCount,
    transportConfigured,
  });
}
