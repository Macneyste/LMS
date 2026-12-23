import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Message, Role } from "@/lib/types";

export interface Contact {
  id: string;
  full_name: string;
  avatar_url: string | null;
  role: Role;
  subtitle?: string;
}

export interface Conversation {
  other: Contact;
  last: Message;
  unread: number;
}

const contactSelect = "id, full_name, avatar_url, role";

export async function getConversations(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("messages")
    .select("*")
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(1000);
  const messages = (data ?? []) as Message[];
  const map = new Map<string, { last: Message; unread: number }>();
  for (const m of messages) {
    const other = m.sender_id === userId ? m.receiver_id : m.sender_id;
    const entry = map.get(other) ?? { last: m, unread: 0 };
    if (m.receiver_id === userId && !m.is_read) entry.unread += 1;
    map.set(other, entry);
  }
  if (!map.size) return [] as Conversation[];
  const { data: people } = await supabase.from("profiles").select(contactSelect).in("id", [...map.keys()]);
  const byId = new Map(((people ?? []) as Contact[]).map((p) => [p.id, p]));
  return [...map.entries()]
    .map(([id, v]) => ({
      other: byId.get(id) ?? { id, full_name: "Unknown user", avatar_url: null, role: "student" as Role },
      ...v,
    }))
    .sort((a, b) => b.last.created_at.localeCompare(a.last.created_at));
}

export async function getThread(supabase: SupabaseClient, userId: string, otherId: string, limit = 200) {
  const { data } = await supabase
    .from("messages")
    .select("*")
    .or(`and(sender_id.eq.${userId},receiver_id.eq.${otherId}),and(sender_id.eq.${otherId},receiver_id.eq.${userId})`)
    .order("created_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as Message[]).reverse();
}

export async function getContact(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("profiles").select(contactSelect).eq("id", id).maybeSingle();
  return (data as Contact | null) ?? null;
}

export async function canMessage(supabase: SupabaseClient, otherId: string) {
  const { data } = await supabase.rpc("can_message", { p_other: otherId });
  return Boolean(data);
}

/** People the signed-in user may start a conversation with. */
export async function getContacts(supabase: SupabaseClient, userId: string, role: Role) {
  const out = new Map<string, Contact>();
  const add = (c: Contact | null | undefined, subtitle?: string) => {
    if (!c || c.id === userId) return;
    const existing = out.get(c.id);
    if (existing) {
      if (subtitle && existing.subtitle && !existing.subtitle.includes(subtitle)) existing.subtitle += `, ${subtitle}`;
      return;
    }
    out.set(c.id, { ...c, subtitle });
  };

  const { data: admins } = await supabase.from("profiles").select(contactSelect).eq("role", "admin").eq("status", "active");
  for (const a of (admins ?? []) as Contact[]) add(a, "Administrator");

  if (role === "student") {
    const { data: enrolled } = await supabase
      .from("enrollments")
      .select("course:courses(code, course_teachers(teacher:profiles!course_teachers_teacher_id_fkey(id, full_name, avatar_url, role)))")
      .eq("student_id", userId)
      .in("status", ["active", "completed"]);
    type Row = { course: { code: string; course_teachers: { teacher: Contact | null }[] } | null };
    for (const row of (enrolled ?? []) as unknown as Row[]) {
      for (const ct of row.course?.course_teachers ?? []) add(ct.teacher, row.course?.code);
    }
  } else if (role === "teacher") {
    const { data: teachers } = await supabase.from("profiles").select(contactSelect).eq("role", "teacher").eq("status", "active");
    for (const t of (teachers ?? []) as Contact[]) add(t, "Teacher");
    const { data: mine } = await supabase.from("course_teachers").select("course_id, course:courses(code)").eq("teacher_id", userId);
    const courseIds = (mine ?? []).map((r) => r.course_id as string);
    if (courseIds.length) {
      const { data: students } = await supabase
        .from("enrollments")
        .select("course:courses(code), student:profiles!enrollments_student_id_fkey(id, full_name, avatar_url, role)")
        .in("course_id", courseIds)
        .in("status", ["active", "completed"]);
      type Row = { course: { code: string } | null; student: Contact | null };
      for (const row of (students ?? []) as unknown as Row[]) add(row.student, row.course?.code);
    }
  } else {
    const { data: everyone } = await supabase.from("profiles").select(contactSelect).eq("status", "active").order("full_name").limit(500);
    for (const p of (everyone ?? []) as Contact[]) add(p, p.role[0].toUpperCase() + p.role.slice(1));
  }

  const order: Record<Role, number> = { admin: 0, teacher: 1, student: 2 };
  return [...out.values()].sort((a, b) => order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name));
}
