/** Upload limits (bytes) and accepted types per purpose. */
export const MB = 1024 * 1024;

export const MIME_GROUPS = {
  image: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  pdf: ["application/pdf"],
  word: [
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  powerpoint: [
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
  excel: [
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
  ],
  video: ["video/mp4", "video/webm", "video/quicktime"],
  text: ["text/plain"],
  archive: ["application/zip"],
} as const;

const documents = [...MIME_GROUPS.pdf, ...MIME_GROUPS.word, ...MIME_GROUPS.powerpoint, ...MIME_GROUPS.excel, ...MIME_GROUPS.text];

export const UPLOAD_RULES = {
  AVATAR: { maxBytes: 5 * MB, mime: [...MIME_GROUPS.image] },
  COURSE_THUMBNAIL: { maxBytes: 5 * MB, mime: [...MIME_GROUPS.image] },
  LESSON_VIDEO: { maxBytes: 1024 * MB, mime: [...MIME_GROUPS.video] },
  LESSON_RESOURCE: { maxBytes: 50 * MB, mime: [...documents, ...MIME_GROUPS.image, ...MIME_GROUPS.archive] },
  ASSIGNMENT_ATTACHMENT: { maxBytes: 50 * MB, mime: [...documents, ...MIME_GROUPS.image, ...MIME_GROUPS.archive] },
  SUBMISSION_ATTACHMENT: { maxBytes: 50 * MB, mime: [...documents, ...MIME_GROUPS.image, ...MIME_GROUPS.archive] },
  MESSAGE_ATTACHMENT: { maxBytes: 20 * MB, mime: [...documents, ...MIME_GROUPS.image] },
  RESOURCE: { maxBytes: 200 * MB, mime: [...documents, ...MIME_GROUPS.image, ...MIME_GROUPS.video, ...MIME_GROUPS.archive] },
  RECORDING: { maxBytes: 4096 * MB, mime: [...MIME_GROUPS.video] },
  EXPORT: { maxBytes: 50 * MB, mime: ["application/pdf", ...MIME_GROUPS.excel] },
} as const;

export const PAGINATION = {
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;

export const PASSWORD_RULES = {
  minLength: 10,
  maxLength: 128,
} as const;

export const AUTH_LIMITS = {
  maxFailedLogins: 5,
  lockMinutes: 15,
  resetCodeAttempts: 5,
  resetTokenMinutes: 30,
  invitationDays: 7,
  emailVerificationHours: 24,
} as const;
