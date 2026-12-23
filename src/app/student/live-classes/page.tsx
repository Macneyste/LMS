import type { Metadata } from "next";
import { ClassList } from "@/components/classes/class-list";
import { PageHeader } from "@/components/layout/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth";
import { getClassesForTab, type ClassTab } from "@/lib/data/classes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Live Classes" };

const tabs: { value: ClassTab; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "active", label: "Active" },
  { value: "recorded", label: "Recorded" },
];

export default async function StudentLiveClasses({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireRole("student");
  const { tab: raw } = await searchParams;
  const tab = (tabs.find((t) => t.value === raw)?.value ?? "upcoming") as ClassTab;
  const supabase = await createClient();
  const items = await getClassesForTab(supabase, tab);

  return (
    <>
      <PageHeader title="Live Classes" subtitle="Join live sessions and watch recordings" backHref="/student/dashboard" />
      <TabLinks
        full
        className="mb-5 md:inline-flex md:w-auto"
        tabs={tabs.map((t) => ({ label: t.label, href: `/student/live-classes?tab=${t.value}`, active: t.value === tab }))}
      />
      <ClassList
        items={items}
        timeZone={user.timeZone}
        hrefFor={(item) => `/student/live-classes/${item.id}`}
        emptyTitle={tab === "active" ? "No classes are live right now" : tab === "recorded" ? "No recordings yet" : "No upcoming classes"}
        showRecording={tab === "recorded"}
      />
    </>
  );
}
