import { getStorage } from "./context";

/**
 * Runtime resolution of media URLs (production activation §2A).
 *
 * A media asset's durable identity is its `storageKey` — that is what the bytes are filed under, and it
 * never changes. The URL a browser should fetch is a function of the key AND of where the app is running
 * right now: it differs between a laptop on :3000, a staging host, a production domain, and an S3 bucket.
 *
 * Persisting that URL, as this code used to, freezes one origin into every row. The bytes survive a
 * domain change; the rows point at the old host and 404. Resolving here instead means moving origins is
 * a config change, not a database rewrite.
 *
 * Never store what any of these return.
 */

/** The minimum an asset must carry for a URL to be derivable. */
export interface AssetRef {
  storageKey: string;
}

/**
 * Canonical URL for an asset, authorized by the viewer's session.
 *
 * Customer media is private, so this is not a public link: the media route checks the session (or a
 * signature) before serving bytes. Use it for anything rendered inside the app.
 */
export function mediaUrl(asset: AssetRef): string {
  return getStorage().publicUrl(asset.storageKey);
}

/**
 * Time-limited URL that works without a session.
 *
 * Needed when something outside the app must fetch the bytes — a platform pulling a video to publish,
 * or a share link. Prefer `mediaUrl` everywhere else; a signed URL is a bearer token in a query string.
 */
export function mediaSignedUrl(asset: AssetRef, expiresInSec?: number): Promise<string> {
  return getStorage().signedUrl(asset.storageKey, expiresInSec);
}

/** Attaches a freshly resolved `url` to an asset for an API response or a server component. */
export function withMediaUrl<T extends AssetRef>(asset: T): T & { url: string } {
  return { ...asset, url: mediaUrl(asset) };
}

/** `withMediaUrl` over a list. */
export function withMediaUrls<T extends AssetRef>(assets: T[]): (T & { url: string })[] {
  return assets.map(withMediaUrl);
}
