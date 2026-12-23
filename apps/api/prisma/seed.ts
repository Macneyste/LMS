/**
 * Learnova development seed.
 *
 * Creates development accounts and a realistic semester of activity so that
 * every dashboard value is calculated from records, never hard-coded:
 *   Courses enrolled 8 · Classes today 3 · Assignments due 2 · Attendance 92 %
 *   Overall progress 72 % (20 % in progress, 8 % not started) · Streak 12 days
 *   GPA 8.6 / 10 · Achievements 12 / 20 · Goals 80 % complete
 *
 * Dates are relative to the moment the seed runs, in SEED_TIMEZONE.
 * Every account's password comes from SEED_USER_PASSWORD. The seed refuses to
 * run in production and does nothing if the development accounts exist.
 */
import { createHash } from "node:crypto";
import { env } from "../src/config/env";
import { hashPassword } from "../src/lib/password";
import { prisma } from "../src/lib/prisma";
import { evaluateAchievements } from "../src/services/achievements.service";
import { scoreGrade } from "../src/services/grades.service";
import { recalculateCourseProgress, refreshStreak } from "../src/services/progress.service";
import { DEFAULT_SYSTEM_SETTINGS } from "../src/services/settings.service";
import { addDaysToKey, dateFromKey, todayKey, zonedInstant } from "../src/utils/dates";
import { ACHIEVEMENTS, BADGE_AGE_DAYS, COURSES, GRADED, LESSONS, OPEN_ASSIGNMENTS, PEOPLE, SAMPLE_VIDEO } from "./seed-data";

if (env.NODE_ENV === "production" || env.NODE_ENV === "staging") {
  console.error("Refusing to seed development data in production or staging.");
  process.exit(1);
}

const PASSWORD = process.env.SEED_USER_PASSWORD;
if (!PASSWORD || PASSWORD.length < 10) {
  console.error("Set SEED_USER_PASSWORD (at least 10 characters) to seed development accounts.");
  process.exit(1);
}

const TZ = process.env.SEED_TIMEZONE || "Asia/Kolkata";
const TODAY = todayKey(TZ);
const NOW = Date.now();
const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Stable RFC 9562 (version 5 layout) UUID from a key, so re-seeding is deterministic. */
function sid(key: string): string {
  const h = createHash("sha1").update(`learnova:${key}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

/** Deterministic pseudo-random integer in [0, mod). */
function roll(seed: string, mod: number): number {
  const h = createHash("md5").update(seed).digest();
  return h.readUInt32BE(0) % mod;
}

const at = (days: number, time: string) => zonedInstant(addDaysToKey(TODAY, days), time, TZ);
const ago = (ms: number) => new Date(NOW - ms);
const user = (key: string) => sid(`user:${key}`);
const course = (code: string) => sid(`course:${code}`);

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: PEOPLE[0].email } });
  if (existing) {
    console.log("Development data already present — nothing to do. Run `npm run db:reset` for a fresh database.");
    return;
  }

  console.log(`Seeding Learnova development data (timezone ${TZ}, today ${TODAY})…`);
  const passwordHash = await hashPassword(PASSWORD!);

  // ---------------------------------------------------------------- settings
  const yr = Number(TODAY.slice(0, 4));
  await prisma.systemSetting.createMany({
    data: [
      { key: "institution", value: { ...DEFAULT_SYSTEM_SETTINGS.institution, name: "Learnova", shortName: "Learnova", supportEmail: "support@learnova.edu" } },
      { key: "academic", value: { ...DEFAULT_SYSTEM_SETTINGS.academic, currentTermName: `Semester 3 · ${yr}–${String(yr + 1).slice(2)}`, defaultTimezone: TZ } },
    ],
  });
  const termId = sid("term:current");
  await prisma.academicTerm.createMany({
    data: [
      { id: sid("term:previous"), name: `Semester 2 · ${yr - 1}–${String(yr).slice(2)}`, code: `S2-${yr - 1}`, startDate: dateFromKey(addDaysToKey(TODAY, -260)), endDate: dateFromKey(addDaysToKey(TODAY, -75)), isCurrent: false },
      { id: termId, name: `Semester 3 · ${yr}–${String(yr + 1).slice(2)}`, code: `S3-${yr}`, startDate: dateFromKey(addDaysToKey(TODAY, -65)), endDate: dateFromKey(addDaysToKey(TODAY, 110)), isCurrent: true },
    ],
  });
  const categoryId = sid("category:core");
  await prisma.courseCategory.create({ data: { id: categoryId, name: "Computer Science Core", slug: "computer-science-core", description: "Core courses of the B.Tech Computer Science programme." } });

  // ------------------------------------------------------------------ people
  let studentNo = 0;
  let teacherNo = 0;
  for (const p of PEOPLE) {
    const id = user(p.key);
    const createdAt = ago(p.joinedDaysAgo * DAY);
    await prisma.user.create({
      data: {
        id,
        email: p.email,
        firstName: p.firstName,
        lastName: p.lastName,
        role: p.role,
        status: "ACTIVE",
        passwordHash,
        avatarUrl: p.avatar ?? null,
        emailVerifiedAt: createdAt,
        passwordChangedAt: createdAt,
        lastLoginAt: ago(roll(`login:${p.key}`, 72) * HOUR),
        createdAt,
        setting: { create: { timezone: TZ } },
        ...(p.role === "STUDENT"
          ? { studentProfile: { create: { studentNumber: `STU-${yr}-${String(++studentNo).padStart(4, "0")}`, enrollmentDate: dateFromKey(addDaysToKey(TODAY, -p.joinedDaysAgo)), academicLevel: "Year 2", program: "B.Tech Computer Science" } } }
          : {}),
        ...(p.role === "TEACHER"
          ? { teacherProfile: { create: { teacherNumber: `TCH-${String(++teacherNo).padStart(4, "0")}`, title: p.title, department: "Computer Science", specialization: p.specialization, qualification: "Ph.D. Computer Science" } } }
          : {}),
        ...(p.role === "ADMIN" ? { adminProfile: { create: { adminNumber: "ADM-0001", jobTitle: "Academic Administrator", department: "Registrar" } } } : {}),
      },
    });
  }
  const students = PEOPLE.filter((p) => p.role === "STUDENT");
  const classmates = students.filter((p) => p.key !== "ananya");

  // ----------------------------------------------------------------- courses
  for (const [i, c] of COURSES.entries()) {
    await prisma.course.create({
      data: {
        id: course(c.code),
        categoryId,
        title: c.title,
        code: c.code,
        description: c.description,
        color: c.color,
        icon: c.icon,
        status: "PUBLISHED",
        credits: 4,
        startDate: dateFromKey(addDaysToKey(TODAY, c.current ? -65 : -260)),
        endDate: dateFromKey(addDaysToKey(TODAY, c.current ? 110 : -75)),
        createdById: user("admin"),
        createdAt: ago((220 + i) * DAY),
        publishedAt: ago(215 * DAY),
        teachers: { create: { teacherId: user(c.teacher), assignedById: user("admin"), assignedAt: ago(215 * DAY) } },
      },
    });
  }

  // ------------------------------------------------------------- enrollments
  await prisma.enrollment.createMany({
    data: [
      ...COURSES.map((c) => ({
        studentId: user("ananya"),
        courseId: course(c.code),
        academicTermId: c.current ? termId : sid("term:previous"),
        status: c.current ? ("ACTIVE" as const) : ("COMPLETED" as const),
        enrolledById: user("admin"),
        enrolledAt: ago((c.current ? 60 : 200) * DAY),
        completedAt: c.current ? null : ago(70 * DAY),
      })),
      ...classmates.flatMap((p) =>
        COURSES.filter((c) => c.current).map((c, i) => ({
          studentId: user(p.key),
          courseId: course(c.code),
          academicTermId: termId,
          status: "ACTIVE" as const,
          enrolledById: user("admin"),
          enrolledAt: ago(p.joinedDaysAgo * DAY + i * HOUR),
        })),
      ),
    ],
  });

  // ------------------------------------------------------- modules & lessons
  type LessonRow = { id: string; code: string; title: string; status: "C" | "I" | "N"; index: number; duration: number };
  const lessonRows: LessonRow[] = [];
  for (const c of COURSES) {
    const modules = [...new Set(LESSONS[c.code].map(([m]) => m))];
    for (const [mi, m] of modules.entries()) {
      await prisma.module.create({
        data: { id: sid(`module:${c.code}:${mi + 1}`), courseId: course(c.code), title: m, description: `Module ${mi + 1} of ${c.title}.`, position: mi + 1, published: true, createdAt: ago(210 * DAY) },
      });
    }
    const perModule = new Map<string, number>();
    const data = LESSONS[c.code].map(([m, title, status], index) => {
      const pos = (perModule.get(m) ?? 0) + 1;
      perModule.set(m, pos);
      const id = sid(`lesson:${c.code}:${index}`);
      const duration = (15 + roll(`${c.code}${title}`, 30)) * 60;
      lessonRows.push({ id, code: c.code, title, status, index, duration });
      return {
        id,
        moduleId: sid(`module:${c.code}:${modules.indexOf(m) + 1}`),
        title,
        description: `${title} — part of ${c.title}.`,
        content: `In this lesson we explore ${title} as part of ${c.title}.\n\nWatch the video walkthrough, then work through the examples in your own notebook. Try to explain each idea in your own words before moving on.\n\nKey takeaways\n• Understand the core idea behind ${title}.\n• Recognise where it is used in real systems.\n• Practise with the exercises linked in the course resources.`,
        videoUrl: SAMPLE_VIDEO,
        duration,
        position: pos,
        published: true,
        isRequired: true,
        createdAt: ago(200 * DAY),
      };
    });
    await prisma.lesson.createMany({ data });
  }

  // --------------------------------------------------------- lesson progress
  const current = new Set(COURSES.filter((c) => c.current).map((c) => c.code));
  const recentTouch: Record<string, number> = { "Arrays & Linked List": 1, Normalization: 3, "Memory Allocation": 5, "Data Link Layer": 8 };
  const ananyaProgress = lessonRows
    .filter((l) => l.status !== "N")
    .map((l, i) => {
      const done = l.status === "C";
      const doneAt = current.has(l.code) ? ago((lessonRows.length - i) * 7 * HOUR + 40 * DAY - 30 * DAY) : ago((150 - (i % 120)) * DAY);
      const pct = done ? 100 : l.title === "Arrays & Linked List" ? 70 : 15 + roll(`progress:${l.title}`, 55);
      const touched = done ? doneAt : ago((recentTouch[l.title] ?? 24 + i) * HOUR);
      return {
        studentId: user("ananya"),
        lessonId: l.id,
        progressPercentage: pct,
        completed: done,
        completedAt: done ? doneAt : null,
        lastPosition: done ? l.duration : Math.round((l.duration * pct) / 100),
        watchedDuration: done ? l.duration : Math.round((l.duration * pct) / 100),
        startedAt: new Date(touched.getTime() - 2 * DAY),
        updatedAt: touched,
      };
    });
  await prisma.lessonProgress.createMany({ data: ananyaProgress });

  const classmateProgress = classmates.flatMap((p) =>
    COURSES.filter((c) => c.current).flatMap((c) => {
      const lessons = lessonRows.filter((l) => l.code === c.code);
      const doneCount = Math.max(1, Math.round(lessons.length * (0.2 + roll(p.key + c.code, 70) / 100)));
      return lessons.slice(0, doneCount + 1).map((l, idx) => {
        const done = idx < doneCount;
        const pct = done ? 100 : 10 + roll(p.key + l.title, 70);
        return {
          studentId: user(p.key),
          lessonId: l.id,
          progressPercentage: pct,
          completed: done,
          completedAt: done ? ago((38 - Math.min(idx, 37)) * DAY) : null,
          lastPosition: Math.round((l.duration * pct) / 100),
          watchedDuration: Math.round((l.duration * pct) / 100),
          startedAt: ago((40 - Math.min(idx, 39)) * DAY),
          updatedAt: ago(Math.max(0, 38 - idx) * DAY + roll(p.key, 20) * HOUR),
        };
      });
    }),
  );
  await prisma.lessonProgress.createMany({ data: classmateProgress });

  for (const s of students) {
    for (const c of COURSES) {
      if (s.key !== "ananya" && !c.current) continue;
      await recalculateCourseProgress(user(s.key), course(c.code));
    }
  }

  // ----------------------------------------------------------- live classes
  const teacherOf = (code: string) => user(COURSES.find((c) => c.code === code)!.teacher);
  const titleOf = (code: string) => COURSES.find((c) => c.code === code)!.title;

  const today = [
    { code: "DS", start: "09:00", end: "10:00", title: "Linked List Operations", description: "Insertion, deletion and reversal of singly linked lists." },
    { code: "DB", start: "11:30", end: "12:30", title: "Normal Forms in Practice", description: "Working through 1NF, 2NF, 3NF and BCNF with real schemas." },
    { code: "OS", start: "14:00", end: "15:00", title: "Paging & TLBs", description: "Address translation, page tables and translation look-aside buffers." },
  ];
  for (const t of today) {
    const id = sid(`class:today:${t.code}`);
    await prisma.liveClass.create({
      data: { id, courseId: course(t.code), teacherId: teacherOf(t.code), title: t.title, description: t.description, roomId: `lv-${id}`, startTime: at(0, t.start), endTime: at(0, t.end), status: "SCHEDULED", recordingEnabled: true, createdAt: ago(6 * DAY) },
    });
  }

  const rotation = ["DS", "DB", "OS", "CN"];
  const past = Array.from({ length: 25 }, (_, i) => {
    const k = i + 1;
    const code = rotation[(k - 1) % 4];
    const start = k % 2 === 1 ? "08:00" : "11:00";
    const end = k % 2 === 1 ? "09:00" : "12:00";
    return { k, code, start, end, id: sid(`class:past:${k}`) };
  });
  for (const p of past) {
    await prisma.liveClass.create({
      data: {
        id: p.id,
        courseId: course(p.code),
        teacherId: teacherOf(p.code),
        title: `${titleOf(p.code)} · Session ${26 - p.k}`,
        description: `Weekly live session for ${titleOf(p.code)}.`,
        roomId: `lv-${p.id}`,
        startTime: at(-p.k, p.start),
        endTime: at(-p.k, p.end),
        startedAt: at(-p.k, p.start),
        endedAt: at(-p.k, p.end),
        status: "COMPLETED",
        recordingEnabled: p.k <= 12,
        createdAt: ago((p.k + 7) * DAY),
        ...(p.k <= 12
          ? { recordings: { create: { title: `${titleOf(p.code)} · Session ${26 - p.k} recording`, url: SAMPLE_VIDEO, durationSeconds: 3600, status: "PUBLISHED", publishedAt: at(-p.k, p.end) } } }
          : {}),
      },
    });
  }

  const upcoming: [number, number, string, string][] = [
    [1, 1, "CN", "10:00"], [1, 2, "DS", "14:00"], [2, 1, "DB", "09:00"], [2, 2, "OS", "15:00"], [3, 1, "DS", "09:00"],
    [3, 2, "CN", "11:30"], [4, 1, "OS", "10:00"], [5, 1, "DB", "11:00"], [6, 1, "DS", "09:00"], [7, 1, "CN", "14:00"],
  ];
  for (const [d, s, code, start] of upcoming) {
    const id = sid(`class:next:${d}:${s}`);
    const [h, m] = start.split(":").map(Number);
    await prisma.liveClass.create({
      data: { id, courseId: course(code), teacherId: teacherOf(code), title: `${titleOf(code)} · Live Session`, description: `Upcoming live session for ${titleOf(code)}.`, roomId: `lv-${id}`, startTime: at(d, start), endTime: at(d, `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`), status: "SCHEDULED", createdAt: ago(2 * DAY) },
    });
  }

  // -------------------------------------------- attendance & participation
  const attendance = past.flatMap((p) =>
    students.map((s) => {
      let status: "PRESENT" | "ABSENT" | "LATE" = "PRESENT";
      if (s.key === "ananya") status = p.k === 3 || p.k === 16 ? "ABSENT" : "PRESENT";
      else if (roll(`${s.key}:att:${p.k}`, 10) === 0) status = "ABSENT";
      else if (roll(`${s.key}:late:${p.k}`, 25) === 0) status = "LATE";
      return { studentId: user(s.key), liveClassId: p.id, status, recordedById: teacherOf(p.code), recordedAt: at(-p.k, p.end) };
    }),
  );
  await prisma.attendance.createMany({ data: attendance });
  await prisma.liveClassParticipant.createMany({
    data: [
      ...past.map((p) => ({ liveClassId: p.id, userId: teacherOf(p.code), role: "HOST" as const, firstJoinedAt: at(-p.k, p.start), lastJoinedAt: at(-p.k, p.start), leftAt: at(-p.k, p.end), durationSeconds: 3600 })),
      ...attendance
        .filter((a) => a.status !== "ABSENT")
        .map((a) => {
          const p = past.find((x) => x.id === a.liveClassId)!;
          const late = a.status === "LATE" ? 12 * 60_000 : 0;
          return { liveClassId: a.liveClassId, userId: a.studentId, firstJoinedAt: new Date(at(-p.k, p.start).getTime() + late), lastJoinedAt: new Date(at(-p.k, p.start).getTime() + late), leftAt: at(-p.k, p.end), durationSeconds: 3600 - late / 1000 };
        }),
    ],
  });

  // ------------------------------------------- assignments, submissions, grades
  for (const c of COURSES) {
    const sort = COURSES.indexOf(c);
    for (const [idx, [title, marks]] of GRADED[c.code].entries()) {
      const gradedAt = c.current ? ago(((4 - idx) * 7 + 3) * DAY) : ago((60 + (sort - 4) * 20 + (4 - idx) * 4) * DAY);
      const due = c.code === "DS" ? gradedAt : new Date(gradedAt.getTime() - 2 * DAY + 6 * HOUR);
      const assignmentId = sid(`assignment:${c.code}:${idx}`);
      await prisma.assignment.create({
        data: {
          id: assignmentId,
          courseId: course(c.code),
          teacherId: user(c.teacher),
          title,
          description: `Complete the ${title} and upload your work as a PDF or document.`,
          instructions: `Read the brief carefully, show your working and cite any sources you use.\n\nSubmit a single PDF or Word document.`,
          priority: (["LOW", "MEDIUM", "HIGH"] as const)[roll(title, 3)],
          maximumMarks: 100,
          dueDate: due,
          status: "PUBLISHED",
          publishedAt: new Date(gradedAt.getTime() - 14 * DAY),
          createdAt: new Date(gradedAt.getTime() - 14 * DAY),
        },
      });

      const takers = c.current ? students : students.filter((s) => s.key === "ananya");
      for (const s of takers) {
        const m = s.key === "ananya" ? marks : 58 + roll(`${s.key}:marks:${title}`, 41);
        const submittedAt = s.key === "ananya" ? new Date(gradedAt.getTime() - 2 * DAY) : new Date(gradedAt.getTime() - 2 * DAY - roll(s.key + title, 20) * HOUR);
        const submissionId = sid(`submission:${s.key}:${c.code}:${idx}`);
        const g = scoreGrade(m, 100);
        const at2 = s.key === "ananya" ? gradedAt : new Date(gradedAt.getTime() + roll(s.key + c.code, 6) * HOUR);
        await prisma.submission.create({
          data: {
            id: submissionId,
            assignmentId,
            studentId: user(s.key),
            answerText: s.key === "ananya" ? `My solution for ${title} is attached. Thank you!` : `Submission for ${title}.`,
            progressPercentage: 100,
            status: "GRADED",
            submittedAt,
            isLate: submittedAt > due,
            createdAt: new Date(gradedAt.getTime() - 6 * DAY),
            grade: {
              create: {
                teacherId: user(c.teacher),
                marks: m,
                ...g,
                feedback:
                  s.key !== "ananya"
                    ? "Reviewed — see inline comments."
                    : m >= 95
                      ? "Outstanding work — every part is correct and clearly explained."
                      : m >= 88
                        ? "Great work! Clear reasoning and well-structured answers."
                        : m >= 80
                          ? "Good effort. Review the highlighted sections to tighten your explanations."
                          : "Solid start. Revisit the core concepts and attempt the practice set again.",
                gradedAt: at2,
                publishedAt: at2,
              },
            },
          },
        });
      }
    }
  }

  for (const o of OPEN_ASSIGNMENTS) {
    const c = COURSES.find((x) => x.code === o.code)!;
    const assignmentId = sid(`assignment:open:${o.key}`);
    await prisma.assignment.create({
      data: {
        id: assignmentId,
        courseId: course(o.code),
        teacherId: user(c.teacher),
        title: o.title,
        description: o.description,
        instructions: `${o.description}\n\nUpload your answer as a PDF, Word document or images of your working.`,
        priority: o.priority,
        maximumMarks: 100,
        dueDate: at(o.dueInDays, "23:59"),
        status: "PUBLISHED",
        publishedAt: ago(5 * DAY),
        createdAt: ago(5 * DAY),
      },
    });
    await prisma.submission.create({
      data: {
        assignmentId,
        studentId: user("ananya"),
        answerText: o.submitted ? "Worksheet answers attached." : "Draft in progress.",
        progressPercentage: o.progress,
        status: o.submitted ? "SUBMITTED" : "DRAFT",
        submittedAt: o.submitted ? ago(20 * HOUR) : null,
        createdAt: ago(3 * DAY),
      },
    });
    for (const s of classmates) {
      if (roll(`${s.key}:open:${o.key}`, 3) !== 0) continue;
      await prisma.submission.create({
        data: { assignmentId, studentId: user(s.key), answerText: "Submitted for review.", progressPercentage: 100, status: "SUBMITTED", submittedAt: ago((2 + roll(s.key + o.key, 40)) * HOUR), createdAt: ago(2 * DAY) },
      });
    }
  }

  // ---------------------------------------------------------- study planner
  const ananya = user("ananya");
  await prisma.studyPlan.createMany({
    data: [
      { studentId: ananya, title: "Lunch Break", notes: "Recharge before the afternoon class.", kind: "BREAK", startsAt: at(0, "12:30"), endsAt: at(0, "13:30"), createdAt: ago(DAY) },
      { studentId: ananya, courseId: course("CN"), title: "Computer Networks", notes: "Self-study: subnetting practice set.", kind: "STUDY", startsAt: at(0, "15:30"), endsAt: at(0, "16:30"), reminderMinutes: 15, createdAt: ago(DAY) },
      { studentId: ananya, courseId: course("DS"), title: "Data Structures", notes: "Revise heaps and priority queues.", kind: "REVISION", startsAt: at(1, "18:00"), endsAt: at(1, "19:00"), reminderMinutes: 30, createdAt: ago(DAY) },
      { studentId: ananya, courseId: course("OS"), title: "Operating Systems", notes: "Finish the OS case study outline.", kind: "STUDY", startsAt: at(2, "17:00"), endsAt: at(2, "18:30"), reminderMinutes: 30, createdAt: ago(DAY) },
      ...Array.from({ length: 12 }, (_, i) => {
        const d = i + 1;
        const code = rotation[(d - 1) % 4];
        return { studentId: ananya, courseId: course(code), title: titleOf(code), notes: "Evening revision session.", kind: "REVISION" as const, startsAt: at(-d, "18:00"), endsAt: at(-d, "19:00"), status: "COMPLETED" as const, completedAt: at(-d, "19:00"), createdAt: ago((d + 1) * DAY) };
      }),
    ],
  });

  // ------------------------------------------------------------- study goals
  const goal = (title: string, unit: string, target: number, value: number, targetIn: number, status: "ACTIVE" | "COMPLETED", createdDaysAgo: number, completedDaysAgo?: number, courseCode?: string) => ({
    studentId: ananya,
    courseId: courseCode ? course(courseCode) : null,
    title,
    unit,
    targetValue: target,
    currentValue: value,
    targetDate: dateFromKey(addDaysToKey(TODAY, targetIn)),
    status,
    createdAt: ago(createdDaysAgo * DAY),
    completedAt: completedDaysAgo === undefined ? null : ago(completedDaysAgo * DAY),
  });
  await prisma.studyGoal.createMany({
    data: [
      goal("Complete DSA Module", "%", 100, 72, 5, "ACTIVE", 20, undefined, "DS"),
      goal("Read 2 Books this Month", "books", 2, 1, 8, "ACTIVE", 15),
      goal("Finish Computer Architecture", "%", 100, 100, -80, "COMPLETED", 120, 82, "CA"),
      goal("Complete Discrete Maths Revision", "chapters", 8, 8, -75, "COMPLETED", 110, 76, "DM"),
      goal("Build the Web Technology Project", "%", 100, 100, -72, "COMPLETED", 100, 73, "WT"),
      goal("Finish Software Engineering Capstone", "%", 100, 100, -70, "COMPLETED", 95, 71, "SE"),
      goal("Solve 50 DSA Problems", "problems", 50, 50, -20, "COMPLETED", 45, 22, "DS"),
      goal("Attend Every OS Class for a Week", "classes", 2, 2, -14, "COMPLETED", 25, 15, "OS"),
      goal("Read Clean Code", "books", 1, 1, -10, "COMPLETED", 40, 11),
      goal("Submit 3 Database Assignments", "assignments", 3, 3, -6, "COMPLETED", 30, 7, "DB"),
    ],
  });

  // --------------------------------------------- learning activity & streaks
  // Ananya: an 18-day run last month and the current 12-day run ending today.
  const activityDays = [...Array.from({ length: 12 }, (_, i) => i), ...Array.from({ length: 18 }, (_, i) => 33 + i)];
  await prisma.learningActivity.createMany({
    data: activityDays.map((d, i) => {
      const code = rotation[i % 4];
      const occurredAt = at(-d, d === 0 ? "07:30" : "19:00");
      return { studentId: ananya, type: d % 3 === 0 ? ("LESSON_COMPLETED" as const) : ("LESSON_PROGRESS" as const), courseId: course(code), minutes: 30 + roll(`min:${d}`, 60), occurredAt, activityDate: dateFromKey(addDaysToKey(TODAY, -d)) };
    }),
  });
  for (const s of classmates) {
    const run = roll(`${s.key}:streak`, 9);
    const gap = roll(`${s.key}:gap`, 2);
    const longest = 6 + roll(`${s.key}:longest`, 12);
    const days = [...Array.from({ length: run }, (_, i) => i + gap), ...Array.from({ length: longest }, (_, i) => run + gap + 3 + i)];
    await prisma.learningActivity.createMany({
      data: days.map((d) => ({ studentId: user(s.key), type: "LESSON_PROGRESS" as const, minutes: 20 + roll(`${s.key}${d}`, 50), occurredAt: at(-d, "18:30"), activityDate: dateFromKey(addDaysToKey(TODAY, -d)) })),
    });
  }
  for (const s of students) await refreshStreak(user(s.key));

  // --------------------------------------------------- conversations & messages
  const direct = async (a: string, b: string, msgs: { from: string; body: string; agoMs: number; read: boolean }[]) => {
    const [x, y] = [user(a), user(b)].sort();
    const conversationId = sid(`conversation:${x}:${y}`);
    const last = Math.min(...msgs.map((m) => m.agoMs));
    await prisma.conversation.create({
      data: {
        id: conversationId,
        type: "DIRECT",
        directKey: `${x}:${y}`,
        createdById: user(msgs[0].from),
        lastMessageAt: ago(last),
        createdAt: ago(Math.max(...msgs.map((m) => m.agoMs))),
        participants: { create: [{ userId: x }, { userId: y }] },
      },
    });
    for (const [i, m] of msgs.entries()) {
      const id = sid(`message:${conversationId}:${i}`);
      const recipient = m.from === a ? b : a;
      await prisma.message.create({
        data: { id, conversationId, senderId: user(m.from), body: m.body, createdAt: ago(m.agoMs), ...(m.read ? { receipts: { create: { userId: user(recipient), readAt: ago(m.agoMs - 60_000) } } } : {}) },
      });
    }
    // lastReadAt = time of the latest message each participant has read (or sent).
    for (const key of [a, b]) {
      const seen = msgs.filter((m) => m.from === key || m.read).map((m) => m.agoMs);
      if (seen.length) {
        await prisma.conversationParticipant.update({
          where: { conversationId_userId: { conversationId, userId: user(key) } },
          data: { lastReadAt: ago(Math.min(...seen) - 1000) },
        });
      }
    }
  };
  await direct("mehta", "ananya", [
    { from: "mehta", body: "Hi Ananya, great work on the Stack & Queue lab — full marks!", agoMs: 2 * DAY + 3 * HOUR, read: true },
    { from: "ananya", body: "Thank you, Professor! I had a doubt about reversing a linked list in place.", agoMs: 2 * DAY + 2 * HOUR, read: true },
    { from: "mehta", body: "Try the iterative approach with three pointers: prev, curr and next. We will walk through it in today's live class.", agoMs: 50 * 60_000, read: false },
  ]);
  await direct("iyer", "ananya", [
    { from: "iyer", body: "Reminder: the Database Normalization assignment is due this week.", agoMs: DAY + 4 * HOUR, read: true },
    { from: "ananya", body: "Thanks, Prof. Iyer. I am about 60% done and will submit before the deadline.", agoMs: DAY + 3 * HOUR, read: true },
  ]);
  await direct("admin", "mehta", [
    { from: "admin", body: "Hi Arjun, could you share the mid-term schedule for Data Structures?", agoMs: 3 * DAY, read: true },
    { from: "mehta", body: "Sure, I have posted it as a course announcement.", agoMs: 2 * DAY + 20 * HOUR, read: true },
  ]);
  await direct("s01", "mehta", [{ from: "s01", body: "Sir, can I submit DSA Module 3 a day late?", agoMs: 5 * HOUR, read: false }]);

  // ----------------------------------------------- announcements & resources
  await prisma.announcement.createMany({
    data: [
      { authorId: user("admin"), title: "Welcome to Semester 3", body: "Classes, assignments and live sessions for the new semester are now available on Learnova. Check your schedule and set your study goals for the month.", publishedAt: ago(20 * DAY), createdAt: ago(20 * DAY) },
      { courseId: course("DS"), authorId: user("mehta"), title: "Mid-term schedule", body: "The Data Structures mid-term covers modules 1–3 and will be held next week during the regular live class slot.", publishedAt: ago(2 * DAY + 21 * HOUR), createdAt: ago(2 * DAY + 21 * HOUR) },
      { courseId: course("DB"), authorId: user("iyer"), title: "Normalization office hours", body: "I am holding extra office hours this week for the normalization assignment. Bring your functional dependency questions!", publishedAt: ago(DAY + 6 * HOUR), createdAt: ago(DAY + 6 * HOUR) },
    ],
  });
  await prisma.resource.createMany({
    data: [
      { courseId: course("DS"), uploadedById: user("mehta"), title: "Linked lists — reference", description: "Overview of singly, doubly and circular linked lists.", url: "https://en.wikipedia.org/wiki/Linked_list", type: "LINK", createdAt: ago(30 * DAY) },
      { courseId: course("DS"), uploadedById: user("mehta"), title: "Big-O notation explained", description: "Asymptotic analysis cheat sheet and examples.", url: "https://en.wikipedia.org/wiki/Big_O_notation", type: "LINK", createdAt: ago(45 * DAY) },
      { courseId: course("DS"), uploadedById: user("mehta"), title: "Lecture recording: Trees", description: "Recording of the binary trees live session.", url: SAMPLE_VIDEO, type: "VIDEO", createdAt: ago(12 * DAY) },
      { courseId: course("DB"), uploadedById: user("iyer"), title: "PostgreSQL tutorial", description: "Official PostgreSQL tutorial for SQL practice.", url: "https://www.postgresql.org/docs/current/tutorial.html", type: "LINK", createdAt: ago(40 * DAY) },
      { courseId: course("DB"), uploadedById: user("iyer"), title: "Database normalization", description: "Reference on normal forms with worked examples.", url: "https://en.wikipedia.org/wiki/Database_normalization", type: "LINK", createdAt: ago(9 * DAY) },
      { courseId: course("OS"), uploadedById: user("verma"), title: "Operating Systems: Three Easy Pieces", description: "Free online textbook used throughout the course.", url: "https://pages.cs.wisc.edu/~remzi/OSTEP/", type: "LINK", createdAt: ago(50 * DAY) },
      { courseId: course("OS"), uploadedById: user("verma"), title: "Paging — reference", description: "Background reading for today's live class.", url: "https://en.wikipedia.org/wiki/Memory_paging", type: "LINK", createdAt: ago(3 * DAY) },
      { courseId: course("CN"), uploadedById: user("rao"), title: "The OSI model", description: "Layer-by-layer summary of the OSI reference model.", url: "https://en.wikipedia.org/wiki/OSI_model", type: "LINK", createdAt: ago(35 * DAY) },
      { courseId: course("CN"), uploadedById: user("rao"), title: "Wireshark user guide", description: "Guide for the packet analysis lab.", url: "https://www.wireshark.org/docs/wsug_html_chunked/", type: "LINK", createdAt: ago(6 * DAY) },
    ],
  });

  await prisma.calendarEvent.create({
    data: { ownerId: ananya, title: "Study group: Trees", description: "Revision with classmates in the library.", type: "PERSONAL", startsAt: at(3, "16:00"), endsAt: at(3, "17:30"), location: "Central Library, Room 2", color: "success", reminderMinutes: 30 },
  });

  // ------------------------------------------------------------ achievements
  await prisma.achievement.createMany({
    data: ACHIEVEMENTS.map((a, i) => ({ ...a, criteria: a.criteria as never, position: i + 1 })),
  });
  for (const s of students) await evaluateAchievements(user(s.key), { notify: false, earnedAt: ago(DAY) });
  const ananyaBadges = await prisma.studentAchievement.findMany({ where: { studentId: ananya }, include: { achievement: true } });
  for (const b of ananyaBadges) {
    const days = BADGE_AGE_DAYS[b.achievement.key] ?? 140;
    await prisma.studentAchievement.update({ where: { id: b.id }, data: { earnedAt: ago(days * DAY), celebratedAt: ago(days * DAY) } });
  }

  // ----------------------------------------------------------- notifications
  await prisma.notification.createMany({
    data: [
      { userId: ananya, type: "LIVE_CLASS", title: "Live class today at 09:00 AM", body: "Data Structures with Prof. Mehta — Linked List Operations", link: `/student/live-classes/${sid("class:today:DS")}`, createdAt: ago(30 * 60_000) },
      { userId: ananya, type: "DEADLINE", title: "DSA Module 3 is due soon", body: "Due in 2 days — you are 82% done.", link: `/student/assignments/${sid("assignment:open:dsa3")}`, createdAt: ago(2 * HOUR) },
      { userId: ananya, type: "MESSAGE", title: "New message from Prof. Mehta", body: "Try the iterative approach with three pointers…", link: `/student/messages`, createdAt: ago(50 * 60_000) },
      { userId: ananya, type: "ACHIEVEMENT", title: "Badge earned: Study Streak", body: "10 days in a row", link: "/student/achievements", readAt: ago(20 * HOUR), createdAt: ago(DAY) },
      { userId: ananya, type: "GRADE", title: "Assignment graded", body: "Tree Traversal Quiz — grade A", link: `/student/assignments/${sid("assignment:DS:4")}`, readAt: ago(2 * DAY), createdAt: ago(3 * DAY) },
      { userId: user("mehta"), type: "MESSAGE", title: "New message from Rahul Gupta", body: "Sir, can I submit DSA Module 3 a day late?", link: "/teacher/messages", createdAt: ago(5 * HOUR) },
      { userId: user("mehta"), type: "SUBMISSION", title: "Submissions waiting for review", body: "DSA Module 3 has new submissions to grade.", link: `/teacher/assignments/${sid("assignment:open:dsa3")}`, createdAt: ago(3 * HOUR) },
      { userId: user("admin"), type: "ENROLLMENT", title: "New enrollment", body: "Siddharth Menon enrolled in 4 courses.", link: "/admin/enrollments", createdAt: ago(DAY) },
    ],
  });

  const counts = {
    users: await prisma.user.count(),
    courses: await prisma.course.count(),
    lessons: await prisma.lesson.count(),
    liveClasses: await prisma.liveClass.count(),
    assignments: await prisma.assignment.count(),
    grades: await prisma.grade.count(),
    attendance: await prisma.attendance.count(),
    ananyaBadges: ananyaBadges.length,
  };
  console.log("Seed complete:", counts);
  console.log(`Sign in with any seeded email (e.g. ${PEOPLE[5].email}) and SEED_USER_PASSWORD.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
