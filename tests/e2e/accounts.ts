import path from "node:path";

export type RoleKey = "admin" | "teacher" | "student";

export const accounts: Record<RoleKey, { email: string; segment: string }> = {
  admin: { email: process.env.E2E_ADMIN ?? "admin@learnova.edu", segment: "admin" },
  teacher: { email: process.env.E2E_TEACHER ?? "mehta@learnova.edu", segment: "teacher" },
  student: { email: process.env.E2E_STUDENT ?? "ananya.sharma@learnova.edu", segment: "student" },
};

export const password = () => {
  const value = process.env.E2E_PASSWORD;
  if (!value) throw new Error("Set E2E_PASSWORD to the development account password (SEED_USER_PASSWORD).");
  return value;
};

export const stateFile = (role: RoleKey) => path.join(__dirname, "..", ".auth", `${role}.json`);
