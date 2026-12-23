import { redirect } from "next/navigation";
import { dashboardPath, getSessionUser } from "@/lib/auth";

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.profile.status !== "active") redirect("/auth/signout?reason=inactive");
  redirect(dashboardPath(user.profile.role));
}
