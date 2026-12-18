import { t } from "./i18n.js";
export const isAlbum = (mode) => mode === 3 || mode === 4;

export const SCENE_MS = {
  open: 3400,
  album: 1850,
  focus: 1350,
  returnToTree: 1450,
  rider: 4800,
  handoff: 3600,
  gift: 2100,
  giftPage: 1250,
  caption: 320,
};
export function playbackSeconds(story) {
  return Math.min(60, Math.max(2, Number(story.secondsPerPhoto) || 5));
}
export function nextSlide(current, step, count) {
  return Math.max(0, Math.min(count, current + Math.sign(step)));
}
export function giftsFrom(story) {
  if (!story.gifts?.length)
    return [
      {
        type: "photo",
        src: /^(?:data:|blob:|\.\/)/.test(story.photos[0][0])
          ? story.photos[0][0]
          : "./photos/" + story.photos[0][0] + ".jpg",
        title: t("圣诞快乐"),
      },
    ];
  return story.gifts.map((g) => {
    if (["photo", "animated", "live", "video", "audio"].includes(g.type) && typeof g.src === "string" && g.src.trim()) return g;
    if (g.type === "letter" && typeof g.text === "string" && g.text.trim()) return g;
    throw new Error("请检查 story.json 中的礼物类型和内容");
  });
}

// Between photo (4) and parcel (5), all particles are on the rider at 4.6.
export const RIDER = 4.6;
export const RIDER_HOLD = 5;
export function riderCountdown(remaining, delta, paused) {
  return paused ? remaining : Math.max(0, remaining - Math.min(0.1, Math.max(0, delta)));
}

// A single parcel can hold several pages. Only an explicit replay button starts over.
export function giftAction(mode, index, count, explicit = false) {
  if (mode === 5) return "open";
  if (mode !== 6) return null;
  if (index + 1 < count) return "page";
  return explicit ? "replay" : "stay";
}
