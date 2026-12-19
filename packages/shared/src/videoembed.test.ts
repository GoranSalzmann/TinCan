// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { parseVideoEmbed, VIDEO_FRAME_ORIGINS, videoEmbedSrc } from "./videoembed.js";

const ID = "M7lc1UVf-VE";
const yt = (over: object = {}) => ({ provider: "youtube", id: ID, start: 0, vertical: false, ...over });
const tw = (kind: string, id: string, start = 0) => ({ provider: "twitch", kind, id, start });
const vi = (over: object = {}) => ({ provider: "vimeo", id: "76979871", hash: null, start: 0, ...over });

describe("parseVideoEmbed", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`, yt()],
    [`http://youtube.com/watch?v=${ID}&list=PLC77007E23FF423C6&index=2`, yt()],
    [`https://m.youtube.com/watch?app=desktop&v=${ID}`, yt()],
    [`https://music.youtube.com/watch?v=${ID}`, yt()],
    [`https://WWW.YouTube.com/watch/?v=${ID}`, yt()],
    [`https://youtu.be/${ID}?si=abc`, yt()],
    [`https://youtu.be/${ID}?t=90`, yt({ start: 90 })],
    [`https://www.youtube.com/watch?v=${ID}&t=1h2m3s`, yt({ start: 3723 })],
    [`https://www.youtube.com/watch?v=${ID}&t=43s`, yt({ start: 43 })],
    [`https://www.youtube.com/watch?v=${ID}#t=2m`, yt({ start: 120 })],
    [`https://www.youtube.com/embed/${ID}?start=12`, yt({ start: 12 })],
    [`https://www.youtube-nocookie.com/embed/${ID}`, yt()],
    [`https://www.youtube.com/live/${ID}?feature=share`, yt()],
    [`https://youtube.com/shorts/${ID}`, yt({ vertical: true })],
    ["https://www.twitch.tv/Some_Channel", tw("channel", "Some_Channel")],
    ["https://m.twitch.tv/somechannel/", tw("channel", "somechannel")],
    ["https://www.twitch.tv/videos/40464143?t=1h2m3s", tw("video", "40464143", 3723)],
    ["https://www.twitch.tv/somechannel/v/40464143", tw("video", "40464143")],
    ["https://www.twitch.tv/somechannel/clip/FunnyClip-a_B9?filter=clips", tw("clip", "FunnyClip-a_B9")],
    [
      "https://clips.twitch.tv/IncredulousAbstemiousFennelImGlitch",
      tw("clip", "IncredulousAbstemiousFennelImGlitch"),
    ],
    ["https://clips.twitch.tv/embed?clip=FunnyClip&parent=evil.example", tw("clip", "FunnyClip")],
    ["https://vimeo.com/76979871", vi()],
    ["https://vimeo.com/76979871#t=1m2s", vi({ start: 62 })],
    ["https://vimeo.com/76979871/abcdef0123?share=copy", vi({ hash: "abcdef0123" })],
    ["https://player.vimeo.com/video/76979871?h=abcdef0123", vi({ hash: "abcdef0123" })],
    ["https://vimeo.com/channels/staffpicks/76979871", vi()],
    ["https://vimeo.com/groups/shortfilms/videos/76979871", vi()],
    ["https://vimeo.com/showcase/123/video/76979871", vi()],
    ["https://streamable.com/moo", { provider: "streamable", id: "moo" }],
    ["https://www.streamable.com/e/5rneah?autoplay=1", { provider: "streamable", id: "5rneah" }],
    ["https://streamable.com/o/5rneah", { provider: "streamable", id: "5rneah" }],
  ])("reads %s", (link, want) => {
    expect(parseVideoEmbed(link)).toEqual(want);
  });

  it.each([
    // Hosts that only look like a provider.
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://notyoutube.com/watch?v=${ID}`,
    `https://evil.youtube.com/watch?v=${ID}`,
    `https://youtube.com@evil.example/watch?v=${ID}`,
    `https://www.youtube.com:pw@evil.example/watch?v=${ID}`,
    `https://evil.example/https://www.youtube.com/watch?v=${ID}`,
    `https://evil.example\\@www.youtube.com/watch?v=${ID}`,
    `https://evil.example#@www.youtube.com/watch?v=${ID}`,
    `https://youtube.com./watch?v=${ID}`,
    `https://youtube.co/watch?v=${ID}`,
    `https://yоutube.com/watch?v=${ID}`, // a Cyrillic "о"
    `https://xn--yutube-wqf.com/watch?v=${ID}`,
    "https://twitch.tv.evil.example/somechannel",
    "https://player-twitch.tv/somechannel",
    "https://vimeo.com.evil.example/76979871",
    "https://streamable.com.evil.example/moo",
    // Right host, but not as a plain web link.
    `https://user@www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com:8443/watch?v=${ID}`,
    `javascript:alert(1)//www.youtube.com/watch?v=${ID}`,
    `ftp://www.youtube.com/watch?v=${ID}`,
    `//www.youtube.com/watch?v=${ID}`,
    "not a link",
    "",
  ])("has no player for %s", (link) => {
    expect(parseVideoEmbed(link)).toBeNull();
  });

  it.each([
    "https://www.youtube.com/",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/watch?v=short",
    `https://www.youtube.com/watch?v=${ID}x`,
    `https://www.youtube.com/watch?v=${ID}%26autoplay`,
    `https://www.youtube.com/watch?v=%22onload%3D`,
    "https://www.youtube.com/embed/..%2f..%2fevil1",
    `https://www.youtube.com/embed/${ID}/extra`,
    "https://www.youtube.com/@somechannel",
    "https://www.youtube.com/playlist?list=PLC77007E23FF423C6",
    "https://youtu.be/",
    "https://www.twitch.tv/",
    "https://www.twitch.tv/directory",
    "https://www.twitch.tv/directory/category/chess",
    "https://www.twitch.tv/somechannel/about",
    "https://www.twitch.tv/some-channel",
    "https://www.twitch.tv/videos/12ab",
    "https://www.twitch.tv/somechannel&channel=other",
    "https://clips.twitch.tv/",
    "https://clips.twitch.tv/a%26parent%3Devil",
    "https://vimeo.com/features",
    "https://vimeo.com/76979871/nothex",
    "https://player.vimeo.com/video/76979871?h=%26x",
    "https://streamable.com/login",
    "https://streamable.com/",
    "https://streamable.com/e/",
    "https://streamable.com/e/moo/x",
    "https://streamable.com/x/moo",
    "https://streamable.com/MOO!",
  ])("has no player for %s, which is not a video", (link) => {
    expect(parseVideoEmbed(link)).toBeNull();
  });

  it("starts at the beginning when the time makes no sense", () => {
    for (const t of ["-5", "abc", "1x", "", "999999999", "25h", "1e9", "h"])
      expect(parseVideoEmbed(`https://youtu.be/${ID}?t=${t}`), t).toEqual(yt());
  });
});

describe("videoEmbedSrc", () => {
  const page = { protocol: "https:", hostname: "chat.example.com", port: "" };
  const src = (link: string, at = page) => videoEmbedSrc(parseVideoEmbed(link)!, at);

  it("builds each player's address from the parsed parts", () => {
    expect(src(`https://youtu.be/${ID}?t=90`)).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1&rel=0&start=90`,
    );
    expect(src("https://twitch.tv/somechannel")).toBe(
      "https://player.twitch.tv/?channel=somechannel&parent=chat.example.com&autoplay=true",
    );
    expect(src("https://twitch.tv/videos/40464143?t=1m")).toBe(
      "https://player.twitch.tv/?video=v40464143&parent=chat.example.com&autoplay=true&time=60s",
    );
    expect(src("https://clips.twitch.tv/embed?clip=FunnyClip&parent=evil.example")).toBe(
      "https://clips.twitch.tv/embed?clip=FunnyClip&parent=chat.example.com&autoplay=true",
    );
    expect(src("https://vimeo.com/76979871/abcdef0123#t=5s")).toBe(
      "https://player.vimeo.com/video/76979871?h=abcdef0123&autoplay=1&dnt=1#t=5s",
    );
    expect(src("https://streamable.com/moo?src=https://evil.example")).toBe(
      "https://streamable.com/e/moo?autoplay=1",
    );
  });

  it("uses only origins the Content-Security-Policy lists", () => {
    for (const link of [
      `https://youtu.be/${ID}`,
      "https://twitch.tv/somechannel",
      "https://clips.twitch.tv/FunnyClip",
      "https://vimeo.com/76979871",
      "https://streamable.com/moo",
    ])
      expect(VIDEO_FRAME_ORIGINS).toContain(/^https:\/\/[^/]+/.exec(src(link)!)![0]);
  });

  it("has no Twitch player where Twitch would refuse the page", () => {
    const at = (protocol: string, hostname: string, port = "") =>
      src("https://twitch.tv/somechannel", { protocol, hostname, port });
    expect(at("http:", "localhost", "5173")).toContain("parent=localhost");
    expect(at("https:", "chat.example.com")).not.toBeNull();
    expect(at("https:", "chat.example.com", "8443")).toBeNull();
    expect(at("http:", "chat.example.com")).toBeNull();
    expect(at("https:", "192.168.1.5")).toBeNull();
    expect(at("https:", "[fd00::1]")).toBeNull();
    expect(
      src(`https://youtu.be/${ID}`, { protocol: "http:", hostname: "192.168.1.5", port: "8080" }),
    ).not.toBeNull();
  });
});
