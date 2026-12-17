import { getDashboardMetrics } from "@/lib/metrics";
import { RealtimeDashboard } from "@/components/admin/realtime-dashboard";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const metrics = await getDashboardMetrics();
  return <RealtimeDashboard initialMetrics={metrics} />;
}
