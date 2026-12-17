import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SignupPage({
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
    ? `/?auth=signup&callbackUrl=${encodeURIComponent(params.callbackUrl)}`
    : "/?auth=signup";
  redirect(target);
}
