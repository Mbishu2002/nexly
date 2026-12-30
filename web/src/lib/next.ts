/** Only same-site paths, so a crafted link cannot bounce to another site. */
export function safeNext(raw: string | null): string | null {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") && !/^\/sign-(in|up)/.test(raw) ? raw : null;
}
