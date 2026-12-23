/**
 * Academic rules used by the calculation services on the API and by the
 * clients when they need to label a value. The defaults below can be
 * overridden by the `grading` and `attendance` system settings.
 */

export interface GradeBand {
  letter: string;
  /** Minimum grade points on the 10-point scale. */
  minPoints: number;
  label: string;
}

/** 10-point scale used throughout Learnova (percentage ÷ 10 = grade points). */
export const DEFAULT_GRADE_SCALE: GradeBand[] = [
  { letter: "A", minPoints: 9, label: "Outstanding" },
  { letter: "A-", minPoints: 8.5, label: "Excellent" },
  { letter: "B+", minPoints: 8, label: "Very good" },
  { letter: "B", minPoints: 7, label: "Good" },
  { letter: "C", minPoints: 6, label: "Satisfactory" },
  { letter: "D", minPoints: 5, label: "Pass" },
  { letter: "F", minPoints: 0, label: "Fail" },
];

export const GPA_SCALE_MAX = 10;

export interface AttendanceRules {
  /** Late arrivals count as attended. */
  lateCountsAsPresent: boolean;
  /** Excused absences are removed from the denominator. */
  excludeExcused: boolean;
}

export const DEFAULT_ATTENDANCE_RULES: AttendanceRules = {
  lateCountsAsPresent: true,
  excludeExcused: true,
};

const round = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON) * f) / f;
};

/** Divide safely: a zero or missing denominator yields `null`, never NaN. */
export function safeRatio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return numerator / denominator;
}

/** Percentage in [0, 100] rounded to whole numbers, or null when undefined. */
export function percentage(numerator: number, denominator: number, digits = 0): number | null {
  const r = safeRatio(numerator, denominator);
  if (r === null) return null;
  return round(Math.min(Math.max(r * 100, 0), 100), digits);
}

/** Grade points on the 10-point scale from a percentage score. */
export function pointsFromPercentage(pct: number): number {
  return round(Math.min(Math.max(pct, 0), 100) / 10, 2);
}

export function gradeLetter(points: number, scale: GradeBand[] = DEFAULT_GRADE_SCALE): string {
  const sorted = [...scale].sort((a, b) => b.minPoints - a.minPoints);
  for (const band of sorted) {
    if (points + 1e-9 >= band.minPoints) return band.letter;
  }
  return sorted[sorted.length - 1]?.letter ?? "F";
}

/** Assignment score: obtained ÷ maximum × 100. */
export function assignmentScore(marks: number, maximumMarks: number): number | null {
  return percentage(marks, maximumMarks, 2);
}

export interface CourseGradeInput {
  /** Grade points for the course on the 10-point scale. */
  points: number;
  credits: number;
}

/** Credit-weighted GPA on the 10-point scale; null when nothing is published. */
export function weightedGpa(courses: CourseGradeInput[]): number | null {
  const valid = courses.filter((c) => Number.isFinite(c.points) && c.credits > 0);
  const credits = valid.reduce((s, c) => s + c.credits, 0);
  if (credits === 0) return null;
  const total = valid.reduce((s, c) => s + c.points * c.credits, 0);
  return round(total / credits, 2);
}

/** Label shown under the GPA ("Excellent" in the reference). */
export function gpaLabel(gpa: number | null): string {
  if (gpa === null) return "No grades yet";
  if (gpa >= 9) return "Outstanding";
  if (gpa >= 8) return "Excellent";
  if (gpa >= 7) return "Very good";
  if (gpa >= 6) return "Good";
  if (gpa >= 5) return "Satisfactory";
  return "Needs improvement";
}

export interface AttendanceCounts {
  present: number;
  late: number;
  absent: number;
  excused: number;
}

/** Attended sessions ÷ eligible sessions × 100 under the given rules. */
export function attendanceRate(counts: AttendanceCounts, rules: AttendanceRules = DEFAULT_ATTENDANCE_RULES): number | null {
  const attended = counts.present + (rules.lateCountsAsPresent ? counts.late : 0);
  const eligible = counts.present + counts.late + counts.absent + (rules.excludeExcused ? 0 : counts.excused);
  return percentage(attended, eligible);
}

/** Goal progress: current ÷ target × 100, capped at 100. */
export function goalProgress(currentValue: number, targetValue: number): number {
  return percentage(currentValue, targetValue) ?? 0;
}

/**
 * Streak from a set of activity days (YYYY-MM-DD in the student's timezone).
 * The current streak survives until the end of the day after the last
 * activity; the longest streak is the longest run of consecutive days.
 */
export function computeStreak(days: Iterable<string>, today: string): { current: number; longest: number; lastActivityDate: string | null } {
  const unique = [...new Set(days)].sort();
  if (unique.length === 0) return { current: 0, longest: 0, lastActivityDate: null };

  const toDay = (key: string) => Math.round(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86_400_000);
  const nums = unique.map(toDay);

  let longest = 1;
  let run = 1;
  for (let i = 1; i < nums.length; i++) {
    run = nums[i] - nums[i - 1] === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  const last = nums[nums.length - 1];
  const gap = toDay(today) - last;
  let current = 0;
  if (gap <= 1) {
    current = 1;
    for (let i = nums.length - 1; i > 0 && nums[i] - nums[i - 1] === 1; i--) current++;
  }
  return { current, longest, lastActivityDate: unique[unique.length - 1] };
}
