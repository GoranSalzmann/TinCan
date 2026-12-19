// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LinkPreview } from "@tincan/shared";
import { PreviewCard } from "./LinkPreviews.js";
import { claimPlayback } from "./media.js";

const video = (over: Partial<LinkPreview> = {}): LinkPreview => ({
  url: "https://www.youtube.com/watch?v=M7lc1UVf-VE&t=90",
  siteName: "YouTube",
  title: "A talk",
  description: null,
  image: "a".repeat(64),
  imageWidth: 640,
  imageHeight: 360,
  video: true,
  player: true,
  ...over,
});
const show = (over: Partial<LinkPreview> = {}) =>
  render(<PreviewCard preview={video(over)} onRemove={null} />);
const frame = (c: HTMLElement) => c.querySelector("iframe");
const playButton = () => screen.getByRole("button", { name: /^Play video/ });

describe("the video player in a preview card", () => {
  it("loads nothing from the video site before the click, and says what the click does", () => {
    const { container } = show();
    expect(frame(container)).toBeNull();
    expect(container.innerHTML).not.toContain("youtube-nocookie");
    expect(container.querySelector("img")!.getAttribute("src")).toMatch(/^\/api\/v1\/link-previews\/image\//);
    expect(playButton()).toHaveAccessibleName("Play video: A talk");
    expect(playButton()).toHaveAccessibleDescription(/from YouTube, which then sees your address/);
    expect(playButton().tagName).toBe("BUTTON"); // Enter and Space come with it
    expect(screen.getByRole("link", { name: "A talk" })).toHaveAttribute("href", video().url);
  });

  it("puts a locked-down frame in place of the picture", () => {
    const { container } = show();
    fireEvent.click(playButton());
    const f = frame(container)!;
    expect(f.getAttribute("src")).toBe(
      "https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?autoplay=1&playsinline=1&rel=0&start=90",
    );
    expect(f).toHaveAttribute("title", "YouTube player: A talk");
    expect(f).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    expect(f.getAttribute("sandbox")!.split(" ").sort()).toEqual([
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-presentation",
      "allow-same-origin",
      "allow-scripts",
    ]);
    expect(f.getAttribute("allow")).not.toMatch(/camera|microphone|display-capture|geolocation/);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("group", { name: "YouTube player: A talk" })).toHaveFocus();
  });

  it("goes back to the picture on close, with focus on the play button", () => {
    const { container } = show();
    fireEvent.click(playButton());
    fireEvent.click(screen.getByRole("button", { name: "Close player" }));
    expect(frame(container)).toBeNull();
    expect(playButton()).toHaveFocus();
  });

  it("tells Twitch the host name this server runs on", () => {
    const { container } = show({ url: "https://www.twitch.tv/somechannel", title: null, image: null });
    expect(screen.getByRole("link", { name: "twitch.tv/somechannel" })).toBeInTheDocument();
    fireEvent.click(playButton());
    expect(new URL(frame(container)!.src).searchParams.get("parent")).toBe(window.location.hostname);
  });

  it("stays an ordinary card when the server or the link does not allow a player", () => {
    for (const over of [
      { player: false },
      { url: "https://youtube.com.evil.example/watch?v=M7lc1UVf-VE" },
      { url: "https://www.youtube.com/@channel" },
    ]) {
      const { container, unmount } = show(over);
      expect(screen.queryByRole("button")).toBeNull();
      expect(container.querySelector("img")!.closest("a")).toHaveAttribute("href", over.url ?? video().url);
      unmount();
    }
  });

  it("keeps the link and explains itself when the server's policy blocks the frame", () => {
    const { container } = show();
    fireEvent.click(playButton());
    const violation = (blockedURI: string) =>
      act(() => {
        document.dispatchEvent(
          Object.assign(new Event("securitypolicyviolation"), {
            effectiveDirective: "frame-src",
            blockedURI,
          }),
        );
      });
    violation("https://elsewhere.example");
    expect(frame(container)).not.toBeNull();
    violation("https://www.youtube-nocookie.com");
    expect(frame(container)).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("not set up to show YouTube videos");
    expect(screen.getByRole("link", { name: "A talk" })).toBeInTheDocument();
  });

  it("plays one thing at a time", () => {
    const { container } = render(
      <>
        <PreviewCard preview={video({ title: "One" })} onRemove={null} />
        <PreviewCard preview={video({ title: "Two" })} onRemove={null} />
      </>,
    );
    const own = { paused: false, pause: vi.fn() };
    claimPlayback(own);
    fireEvent.click(screen.getByRole("button", { name: "Play video: One" }));
    expect(own.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Play video: Two" }));
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(frame(container)).toHaveAttribute("title", "YouTube player: Two");
    act(() => claimPlayback(own));
    expect(frame(container)).toBeNull();
  });
});
