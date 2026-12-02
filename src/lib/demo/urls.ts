// Demo mode only: the in-browser backend keeps files as local blobs.
// Storage "signed links" are mapped to those blob: links here.
const map = new Map<string, string>();

function keyOf(url: string): string | null {
  const i = url.indexOf("/object/sign/");
  if (i === -1) return null;
  return decodeURIComponent(url.slice(i + "/object/sign/".length).split("?")[0]);
}

export function registerDemoUrl(key: string, blobUrl: string) {
  map.set(key, blobUrl);
}

/** Returns a playable link for a storage link (no change outside demo mode). */
export function resolveUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  const key = keyOf(url);
  return (key && map.get(key)) || url;
}
export const DEMO_ADMIN_EMAIL = "admin@storytune.demo";
