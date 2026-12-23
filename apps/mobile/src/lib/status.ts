import type { CourseStatus, UserStatus } from "@learnova/shared-types";
import { colors, tones } from "@learnova/design-tokens";

type Tone = { fg: string; bg: string };

const neutral: Tone = { fg: colors.muted, bg: colors.background };

export const userStatusTone: Record<UserStatus, Tone> = {
  ACTIVE: tones.success,
  INVITED: tones.info,
  INACTIVE: neutral,
  SUSPENDED: tones.danger,
};

export const courseStatusTone: Record<CourseStatus, Tone> = {
  PUBLISHED: tones.success,
  DRAFT: tones.warning,
  ARCHIVED: neutral,
};
