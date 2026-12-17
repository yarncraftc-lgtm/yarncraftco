import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { getCustomerDirectory } from "@/app/api/admin/customers/route";
import { isEmailTransportConfigured } from "@/lib/email";
import { CustomersRetargeting } from "@/components/admin/customers-retargeting";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const session = await getServerAuthSession();
  if (session?.user?.role !== "ADMIN") {
    redirect("/admin");
  }

  const customers = await getCustomerDirectory();
  return (
    <CustomersRetargeting
      customers={customers}
      emailConfigured={isEmailTransportConfigured()}
    />
  );
}
