import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await getServerAuthSession();
  if (session?.user) {
    redirect(session.user.role === "ADMIN" || session.user.role === "STAFF" ? "/admin" : "/account");
  }

  const params = await searchParams;
  const target = params.callbackUrl
    ? `/?auth=signin&callbackUrl=${encodeURIComponent(params.callbackUrl)}`
    : "/?auth=signin";
  redirect(target);
}
