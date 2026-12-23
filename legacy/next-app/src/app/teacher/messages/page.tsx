import type { Metadata } from "next";
import { MessagesPage } from "@/components/messages/messages-page";

export const metadata: Metadata = { title: "Messages" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <MessagesPage role="teacher" tab={tab} />;
}
