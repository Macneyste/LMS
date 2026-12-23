import { Redirect } from "expo-router";
import { useAuth } from "@/lib/auth";
import { homeFor } from "@/lib/session";

export default function Index() {
  const user = useAuth((s) => s.user);
  return <Redirect href={user ? homeFor(user.role) : "/login"} />;
}
