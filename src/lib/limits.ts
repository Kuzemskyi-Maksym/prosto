export const LIMITS = {
  /** Original file picked by the user; photos are shrunk in the browser before sending. */
  fileBytes: 15 * 1024 * 1024,
  /** Vercel rejects request bodies over 4.5 MB. */
  requestBytes: 4_200_000,
  textChars: 20_000,
  pages: 4,
} as const;
