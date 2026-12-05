/** @file Recognizes a group link (full URL or `/groups/<id>` path), e.g. from a scanned QR code. */

const GROUP_PATH = /\/groups\/([^/?#\s]+)/;

/** The `/groups/<id>` path in `text`, or null when it holds no group link. */
export function extractGroupPath(text: string): string | null {
  const trimmed = text.trim();
  let path = trimmed;
  try {
    path = new URL(trimmed).pathname;
  } catch {
    // Not a full URL: look for the path in the text itself.
  }
  const id = path.match(GROUP_PATH)?.[1];
  return id ? `/groups/${id}` : null;
}
