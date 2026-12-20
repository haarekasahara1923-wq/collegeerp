import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

export default async function DashboardRedirectPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  switch (session.user.accountType) {
    case "DOOPER_ADMIN":
      redirect(env.DOOPER_ADMIN_PATH);
    case "SUPER_ADMIN":
      redirect("/admin");
    case "STAFF":
      redirect("/staff");
    case "STUDENT":
    case "GUARDIAN":
      redirect("/student");
    case "CONSULTANT":
      redirect("/consultant");
    default:
      redirect("/login");
  }
}
