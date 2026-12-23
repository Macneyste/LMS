import type { Metadata } from "next";
import { MessagesPage } from "@/components/messages/messages-page";

export const metadata: Metadata = { title: "Messages" };

export default async function Page({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <MessagesPage role="student" activeId={userId} />;
}
