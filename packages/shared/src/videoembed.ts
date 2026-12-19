// SPDX-License-Identifier: AGPL-3.0-or-later

// This package is compiled without the DOM and Node types; browsers and Node both have these two.
interface Query {
  get(name: string): string | null;
  set(name: string, value: string): void;
}
interface URL {
  readonly protocol: string;
  readonly hostname: string;
  readonly port: string;
  readonly username: string;
  readonly password: string;
  readonly pathname: string;
  readonly hash: string;
  readonly href: string;
  readonly searchParams: Query;
}
declare const URL: new (url: string) => URL;
declare const URLSearchParams: new (query: string) => Query;

/**
 * Video players for links in messages (23 §9). A link is reduced to a provider and an id that passes a strict
 * pattern; the player's address is then built here from those parts. Nothing a member or a provider wrote is ever
 * used as a frame address.
 */
export type VideoEmbed =
  | { provider: "youtube"; id: string; start: number; vertical: boolean }
  | { provider: "twitch"; kind: "channel" | "video" | "clip"; id: string; start: number }
  | { provider: "vimeo"; id: string; hash: string | null; start: number }
  | { provider: "streamable"; id: string };

export type VideoProvider = VideoEmbed["provider"];

export interface VideoProviderInfo {
  name: string;
  /** The provider's own domains. Denying any of them (or a parent) switches its player off. */
  domains: readonly string[];
  /** Every origin its player is loaded from. Together these are the `frame-src` of the web client. */
  frameOrigins: readonly string[];
}

/** Dailymotion is left out on purpose: its current player needs an id tied to a partner account. */
export const VIDEO_PROVIDERS: Readonly<Record<VideoProvider, VideoProviderInfo>> = {
  youtube: {
    name: "YouTube",
    domains: ["youtube.com", "youtube-nocookie.com"],
    frameOrigins: ["https://www.youtube-nocookie.com"],
  },
  twitch: {
    name: "Twitch",
    domains: ["twitch.tv"],
    frameOrigins: ["https://player.twitch.tv", "https://clips.twitch.tv"],
  },
  vimeo: { name: "Vimeo", domains: ["vimeo.com"], frameOrigins: ["https://player.vimeo.com"] },
  streamable: { name: "Streamable", domains: ["streamable.com"], frameOrigins: ["https://streamable.com"] },
};

/** The only origins the web client may frame, for the Content-Security-Policy. */
export const VIDEO_FRAME_ORIGINS: readonly string[] = Object.values(VIDEO_PROVIDERS).flatMap(
  (p) => p.frameOrigins,
);

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const TWITCH_LOGIN = /^[A-Za-z0-9_]{2,25}$/;
const TWITCH_VIDEO = /^\d{1,12}$/;
const TWITCH_CLIP = /^[A-Za-z0-9_-]{4,100}$/;
const VIMEO_ID = /^\d{1,12}$/;
const VIMEO_HASH = /^[0-9a-f]{6,20}$/;
const STREAMABLE_ID = /^[a-z0-9]{3,10}$/;

/** First path segments on twitch.tv that are pages of the site, not channels. */
const TWITCH_PAGES = new Set(
  "bits clips collections communities dashboard directory downloads drops embed following friends inventory jobs login logout messages moderator p payments popout prime privacy search security settings signup store subscriptions team tos turbo user videos wallet".split(
    " ",
  ),
);
/** Pages on streamable.com that look like a video id. */
const STREAMABLE_PAGES = new Set(
  "about api blog careers clipper contact create developers discover dmca download editor faq features help home login logout pricing privacy recover register search settings signup support terms tools upload videos".split(
    " ",
  ),
);

const MAX_START = 24 * 3600;

/** `90`, `90s` or `1h2m3s` as seconds; anything else is the beginning. */
function seconds(value: string | null): number {
  const m = /^(?=\d)(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(value ?? "");
  if (!m) return 0;
  const total = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return total <= MAX_START ? total : 0;
}

/** `#t=…`, as YouTube and Vimeo links may carry it. */
const fragmentTime = (u: URL): string | null => new URLSearchParams(u.hash.slice(1)).get("t");

function youtube(id: string | null | undefined, u: URL, vertical = false): VideoEmbed | null {
  if (!id || !YOUTUBE_ID.test(id)) return null;
  const start = seconds(u.searchParams.get("t") ?? u.searchParams.get("start") ?? fragmentTime(u));
  return { provider: "youtube", id, start, vertical };
}

function twitch(
  kind: "channel" | "video" | "clip",
  id: string | null | undefined,
  u: URL,
): VideoEmbed | null {
  const pattern = { channel: TWITCH_LOGIN, video: TWITCH_VIDEO, clip: TWITCH_CLIP }[kind];
  if (!id || !pattern.test(id)) return null;
  return { provider: "twitch", kind, id, start: kind === "video" ? seconds(u.searchParams.get("t")) : 0 };
}

function vimeo(id: string | undefined, hash: string | null | undefined, u: URL): VideoEmbed | null {
  if (!id || !VIMEO_ID.test(id)) return null;
  // A hash that is there but malformed would only load an error: no player.
  if (hash && !VIMEO_HASH.test(hash)) return null;
  return { provider: "vimeo", id, hash: hash || null, start: seconds(fragmentTime(u)) };
}

type Matcher = (path: string[], u: URL) => VideoEmbed | null;

const youtubeSite: Matcher = (path, u) => {
  const [a, b] = path;
  if (path.length === 1 && a === "watch") return youtube(u.searchParams.get("v"), u);
  if (path.length !== 2) return null;
  if (a === "shorts") return youtube(b, u, true);
  return a === "live" || a === "embed" || a === "v" ? youtube(b, u) : null;
};

const twitchSite: Matcher = (path, u) => {
  const [a = "", b, c] = path;
  if (path.length === 2 && a === "videos") return twitch("video", b, u);
  if (TWITCH_PAGES.has(a.toLowerCase())) return null;
  if (path.length === 1) return twitch("channel", a, u);
  if (path.length !== 3 || !TWITCH_LOGIN.test(a)) return null;
  if (b === "clip") return twitch("clip", c, u);
  return b === "v" || b === "video" ? twitch("video", c, u) : null;
};

const vimeoSite: Matcher = (path, u) => {
  const [a, b, c, d] = path;
  const h = u.searchParams.get("h");
  if (path.length === 1) return vimeo(a, h, u);
  if (path.length === 2) return vimeo(a, b, u);
  if (path.length === 3 && a === "channels") return vimeo(c, h, u);
  if (path.length === 4 && ((a === "groups" && c === "videos") || (a === "showcase" && c === "video")))
    return vimeo(d, h, u);
  return null;
};

const streamable: Matcher = (path) => {
  // `/e/<id>` and `/o/<id>` are the player's own addresses.
  const [id, ...rest] = path[0] === "e" || path[0] === "o" ? path.slice(1) : path;
  if (rest.length > 0) return null;
  if (!id || !STREAMABLE_ID.test(id) || STREAMABLE_PAGES.has(id)) return null;
  return { provider: "streamable", id };
};

/** Whole host names. There are no patterns or suffixes here, so a lookalike cannot match. */
const HOSTS = new Map<string, Matcher>([
  ["youtube.com", youtubeSite],
  ["www.youtube.com", youtubeSite],
  ["m.youtube.com", youtubeSite],
  ["music.youtube.com", youtubeSite],
  ["youtube-nocookie.com", youtubeSite],
  ["www.youtube-nocookie.com", youtubeSite],
  ["youtu.be", (path, u) => (path.length === 1 ? youtube(path[0], u) : null)],
  ["twitch.tv", twitchSite],
  ["www.twitch.tv", twitchSite],
  ["m.twitch.tv", twitchSite],
  [
    "clips.twitch.tv",
    (path, u) =>
      path.length === 1
        ? twitch("clip", path[0] === "embed" ? u.searchParams.get("clip") : path[0], u)
        : null,
  ],
  ["vimeo.com", vimeoSite],
  ["www.vimeo.com", vimeoSite],
  [
    "player.vimeo.com",
    (path, u) =>
      path.length === 2 && path[0] === "video" ? vimeo(path[1], u.searchParams.get("h"), u) : null,
  ],
  ["streamable.com", streamable],
  ["www.streamable.com", streamable],
]);

/** The video a link points to, or null when it is not a link we have a player for. */
export function parseVideoEmbed(link: string): VideoEmbed | null {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || u.port) return null;
  const match = HOSTS.get(u.hostname);
  if (!match) return null;
  // Ids never need escaping, so an escaped path simply fails the patterns. One trailing slash is fine.
  return match(u.pathname.replace(/^\//, "").replace(/\/$/, "").split("/"), u);
}

const isIpAddress = (host: string): boolean => /^[\d.]+$/.test(host) || host.startsWith("[");

/**
 * The address of the player for a page at `page`, started because someone pressed play. Null when the provider
 * would refuse that page: Twitch takes a `parent` host name, without port, that is not an IP address, and lets
 * itself be framed by https pages on the default port only (except on localhost).
 */
export function videoEmbedSrc(
  e: VideoEmbed,
  page: { protocol: string; hostname: string; port: string },
): string | null {
  const build = (base: string, params: Record<string, string | null>, fragment = ""): string => {
    const u = new URL(base);
    for (const [k, v] of Object.entries(params)) if (v !== null) u.searchParams.set(k, v);
    return u.href + fragment;
  };
  switch (e.provider) {
    case "youtube":
      return build(`https://www.youtube-nocookie.com/embed/${e.id}`, {
        autoplay: "1",
        playsinline: "1",
        rel: "0",
        start: e.start ? String(e.start) : null,
      });
    case "twitch": {
      const parent = page.hostname;
      if (!parent || isIpAddress(parent)) return null;
      // Twitch answers `frame-ancestors https://<parent>`, which is the default port of https and nothing else.
      if (parent !== "localhost" && (page.protocol !== "https:" || page.port)) return null;
      if (e.kind === "clip")
        return build("https://clips.twitch.tv/embed", { clip: e.id, parent, autoplay: "true" });
      return build("https://player.twitch.tv/", {
        [e.kind]: e.kind === "video" ? `v${e.id}` : e.id,
        parent,
        autoplay: "true",
        time: e.start ? `${e.start}s` : null,
      });
    }
    case "vimeo":
      return build(
        `https://player.vimeo.com/video/${e.id}`,
        { h: e.hash, autoplay: "1", dnt: "1" },
        e.start ? `#t=${e.start}s` : "",
      );
    case "streamable":
      return build(`https://streamable.com/e/${e.id}`, { autoplay: "1" });
  }
}
