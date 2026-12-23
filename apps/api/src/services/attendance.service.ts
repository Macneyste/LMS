import { attendanceRate, type AttendanceCounts } from "@learnova/constants";
import type { Prisma } from "../generated/prisma/client";
import { prisma, type Db } from "../lib/prisma";
import { getSystemSettings } from "./settings.service";

/**
 * Attendance = attended eligible sessions ÷ eligible sessions × 100, where
 * "late" counts as attended and "excused" is removed from the denominator
 * (both configurable under Settings → Academic rules).
 */

export async function attendanceCounts(where: Prisma.AttendanceWhereInput, db: Db = prisma): Promise<AttendanceCounts & { total: number }> {
  const rows = await db.attendance.groupBy({ by: ["status"], where, _count: { _all: true } });
  const counts: AttendanceCounts = { present: 0, late: 0, absent: 0, excused: 0 };
  for (const r of rows) counts[r.status.toLowerCase() as keyof AttendanceCounts] = r._count._all;
  return { ...counts, total: counts.present + counts.late + counts.absent + counts.excused };
}

export async function attendanceSummary(where: Prisma.AttendanceWhereInput, db: Db = prisma) {
  const settings = await getSystemSettings();
  const counts = await attendanceCounts(where, db);
  const rate = attendanceRate(counts, settings.attendance);
  return {
    ...counts,
    attended: counts.present + (settings.attendance.lateCountsAsPresent ? counts.late : 0),
    rate,
    minimumPercentage: settings.attendance.minimumPercentage,
  };
}

/** Per-course attendance for a student. */
export async function courseAttendance(studentId: string, range: { start?: Date; end?: Date } = {}, db: Db = prisma, courseIds?: string[]) {
  const settings = await getSystemSettings();
  const rows = await db.attendance.findMany({
    where: {
      studentId,
      liveClass: { startTime: { gte: range.start, lt: range.end }, ...(courseIds ? { courseId: { in: courseIds } } : {}) },
    },
    select: { status: true, liveClass: { select: { course: { select: { id: true, title: true, code: true, color: true, icon: true } } } } },
  });
  const map = new Map<string, { course: (typeof rows)[number]["liveClass"]["course"]; counts: AttendanceCounts }>();
  for (const r of rows) {
    const c = r.liveClass.course;
    if (!map.has(c.id)) map.set(c.id, { course: c, counts: { present: 0, late: 0, absent: 0, excused: 0 } });
    map.get(c.id)!.counts[r.status.toLowerCase() as keyof AttendanceCounts]++;
  }
  return [...map.values()].map(({ course, counts }) => ({
    course,
    ...counts,
    total: counts.present + counts.late + counts.absent + counts.excused,
    rate: attendanceRate(counts, settings.attendance),
  }));
}
