// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import {
  parseVideoEmbed,
  VIDEO_PROVIDERS,
  videoEmbedSrc,
  type LinkPreview,
  type VideoEmbed,
} from "@tincan/shared";
import { useT } from "../../core/i18n/index.js";
import { Button } from "../../ui/Button.js";
import { claimPlayback, releasePlayback, type Playable } from "./media.js";

/**
 * What the players need and no more. They run on their own origin, so `allow-same-origin` gives them their own
 * storage, not ours. Without `allow-top-navigation` they cannot take the chat away; new windows ("Watch on
 * YouTube") are allowed and are ordinary pages.
 */
const SANDBOX =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation";
const ALLOW = "autoplay; encrypted-media; fullscreen; picture-in-picture";

export interface VideoPlayer {
  embed: VideoEmbed | null;
  /** The player's address, or null when this link is shown as an ordinary card. */
  src: string | null;
  provider: string;
  playing: boolean;
  /** The browser refused the frame: the server's Content-Security-Policy does not list the site yet. */
  blocked: boolean;
  /** True after the player was closed, so focus can go back to the play button. */
  closed: boolean;
  play: () => void;
  close: () => void;
}

/** The player for one preview. Its address is built from the parsed link, never taken from the server's answer. */
export function useVideoPlayer(p: Pick<LinkPreview, "url" | "player">): VideoPlayer {
  const embed = useMemo(() => (p.player ? parseVideoEmbed(p.url) : null), [p.player, p.url]);
  const src = useMemo(() => (embed ? videoEmbedSrc(embed, window.location) : null), [embed]);
  const [state, setState] = useState<"idle" | "playing" | "blocked" | "closed">("idle");
  const playing = state === "playing" && src !== null;

  // One thing plays at a time. A frame of another site cannot be paused from here, so it is closed.
  useEffect(() => {
    if (!playing) return;
    const self: Playable = { paused: false, pause: () => setState("idle") };
    claimPlayback(self);
    return () => releasePlayback(self);
  }, [playing]);

  return {
    embed,
    src,
    provider: embed ? VIDEO_PROVIDERS[embed.provider].name : "",
    playing,
    blocked: state === "blocked",
    closed: state === "closed",
    play: useCallback(() => {
      // The listener must be there before the frame is: the browser reports a refused frame only once.
      const origin = src ? new URL(src).origin : "";
      const onViolation = (e: SecurityPolicyViolationEvent) => {
        if (!/^(frame|child|default)-src/.test(e.effectiveDirective || e.violatedDirective)) return;
        if (!e.blockedURI.startsWith(origin)) return;
        setState("blocked");
      };
      document.addEventListener("securitypolicyviolation", onViolation);
      setTimeout(() => document.removeEventListener("securitypolicyviolation", onViolation), 5000);
      setState("playing");
    }, [src]),
    close: useCallback(() => setState("closed"), []),
  };
}

/** The still picture (from this server) with a play button. Nothing is loaded from the video site yet. */
export function VideoPlayButton({
  player,
  title,
  image,
}: {
  player: VideoPlayer;
  title: string;
  image: { src: string; width: number | null; height: number | null } | null;
}) {
  const t = useT();
  const noticeId = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (player.closed) button.current?.focus({ preventScroll: true });
  }, [player.closed]);
  if (player.blocked)
    return (
      <p role="alert" className="m-0 mt-1 text-sm text-text-muted">
        {t("video.blocked", { provider: player.provider })}
      </p>
    );
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={t("video.play", { title })}
        aria-describedby={noticeId}
        onClick={player.play}
        className={`group relative mt-1 block max-w-full cursor-pointer overflow-hidden rounded-md border-0 bg-bg-input p-0 ${image ? "w-fit" : "h-24 w-full"}`}
      >
        {image ? (
          <img
            src={image.src}
            alt=""
            loading="lazy"
            {...(image.width && image.height ? { width: image.width, height: image.height } : {})}
            className="block max-h-60 max-w-full object-cover"
          />
        ) : null}
        <span
          aria-hidden="true"
          className="absolute inset-0 m-auto flex size-12 items-center justify-center rounded-full bg-bg-video-label text-text-on-video group-hover:bg-accent group-hover:text-text-on-accent"
        >
          <Play size={22} />
        </span>
      </button>
      <p id={noticeId} className="m-0 text-xs text-text-muted">
        {t("video.notice", { provider: player.provider })}
      </p>
    </>
  );
}

/** The provider's player, in place of the picture. Nothing of ours is drawn over it: the providers forbid that. */
export function VideoFrame({ player, title }: { player: VideoPlayer; title: string }) {
  const t = useT();
  const group = useRef<HTMLDivElement>(null);
  const label = t("video.player", { provider: player.provider, title });
  // The button that had focus is gone. The group takes it, so the next Tab goes on from here.
  useEffect(() => group.current?.focus({ preventScroll: true }), []);
  if (!player.src || !player.embed) return null;
  const vertical = player.embed.provider === "youtube" && player.embed.vertical;
  // The smallest heights the sites allow for their players. On a phone the frame uses the card's full width.
  const size = vertical ? "mx-auto aspect-[9/16] h-[min(70vh,36rem)]" : "aspect-video w-full";
  const min = player.embed.provider === "twitch" ? "min-h-[300px]" : "min-h-[200px]";
  return (
    <div
      ref={group}
      role="group"
      aria-label={label}
      tabIndex={-1}
      className="mt-1 flex flex-col gap-2 outline-none max-sm:-mx-2"
    >
      <iframe
        src={player.src}
        title={label}
        sandbox={SANDBOX}
        allow={ALLOW}
        referrerPolicy="strict-origin-when-cross-origin"
        className={`block max-w-full rounded-md border-0 bg-bg-video ${size} ${min}`}
      />
      <Button type="button" variant="ghost" className="self-start" onClick={player.close}>
        <X aria-hidden="true" size={14} />
        {t("video.close")}
      </Button>
    </div>
  );
}
