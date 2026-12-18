import {
  PILE,
  TREE_RISE,
  winterPhase,
  snowfallMs,
  snowHeight,
  snowfallLayers,
} from "../src/winter.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  giftsFrom,
  giftAction,
  nextSlide,
  playbackSeconds,
  RIDER,
  RIDER_HOLD,
  riderCountdown,
} from "../src/story.js";
import { flight, drop, anatomy } from "../src/delivery.js";
import { fit, memorySize } from "../src/galaxy.js";

test("the album ends instead of wrapping, even for one photo", () => {
  assert.equal(nextSlide(0, -1, 10), 0);
  assert.equal(nextSlide(0, 1, 1), 1);
  assert.equal(nextSlide(8, 1, 10), 9);
  assert.equal(nextSlide(9, 1, 10), 10);
});
test("timing stays finite and readable", () => {
  assert.equal(playbackSeconds({}), 5);
  assert.equal(playbackSeconds({ secondsPerPhoto: -2 }), 2);
  assert.equal(playbackSeconds({ secondsPerPhoto: 6 }), 6);
});
test("fallback and invalid gifts", () => {
  assert.equal(
    giftsFrom({ photos: [["m", "memory"]] })[0].src,
    "./photos/m.jpg",
  );
  assert.throws(() => giftsFrom({ gifts: [{ type: "letter" }] }));
});
test("aspect ratio is preserved for landscape and portrait photos", () => {
  assert.deepEqual(
    fit({ naturalWidth: 400, naturalHeight: 800 }, 300, 400),
    [200, 400],
  );
  assert.deepEqual(
    fit({ naturalWidth: 800, naturalHeight: 400 }, 300, 400),
    [300, 150],
  );
});
test("arrival starts at a distance, parcel lands at centre as rider exits", () => {
  assert.ok(flight(4.32, 400)[2] < flight(4.65, 400)[2]);
  assert.ok(flight(5, 400)[0] > 400);
  assert.equal(drop(5)[0], 0);
  assert.ok(Math.abs(drop(5)[1]) < 0.001);
});

test("the photo fills the phone width and uses the taller desktop canvas", () => {
  const square = { naturalWidth: 900, naturalHeight: 900 };
  assert.deepEqual(memorySize(square, 390, 844), [390, 390]);
  assert.deepEqual(memorySize(square, 1280, 800), [688, 688]);
  assert.deepEqual(memorySize(square, 1280, 800, 1), [768, 768]);
  const wide = { naturalWidth: 1600, naturalHeight: 900 };
  const [w, h] = memorySize(wide, 1280, 800);
  assert.ok(w > 1200 && h >= 688);
});

test("rider stays centred before parcel handoff, independent of motion preferences", () => {
  assert.ok(RIDER_HOLD >= 4 && RIDER_HOLD <= 6);
  for (const halfWidth of [360, 800]) {
    const [x, y, scale] = flight(RIDER, halfWidth);
    assert.equal(x, 0);
    assert.ok(Math.abs(y) < 40 && scale >= 1);
    assert.ok(drop(RIDER)[2] > 0.25 && drop(RIDER)[2] < 0.35);
  }
  let left = RIDER_HOLD;
  assert.equal(riderCountdown(left, 100, true), left);
  assert.ok(riderCountdown(left, 100, false) >= left - 0.1);
  for (let i = 0; i < Math.round(RIDER_HOLD * 10) - 2; i++)
    left = riderCountdown(left, 0.1, false);
  assert.ok(left > 0);
  assert.equal(
    riderCountdown(
      riderCountdown(riderCountdown(left, 0.1, false), 0.1, false),
      0.1,
      false,
    ),
    0,
  );
  assert.equal(riderCountdown(Infinity, 10, false), Infinity);
});

test("only the settled bank can become the tree", () => {
  assert.equal(snowfallMs(), 10000);
  for (const duration of [4000, 10000, 60000]) {
    assert.ok(winterPhase(duration - 1, duration) < PILE);
    assert.equal(winterPhase(duration, duration), PILE);
    assert.ok(winterPhase(duration + 1, duration) > PILE);
    assert.equal(winterPhase(duration + TREE_RISE, duration), 2);
  }
});

test("snow settles within the bank and only a few flakes pass near the lens", () => {
  for (let i = -100; i <= 100; i++) {
    const height = snowHeight(i / 100);
    assert.ok(height > 0.14 && height < 0.28);
  }
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const flakes = snowfallLayers(w, h);
    const near = flakes.filter((f) => f.size > 12);
    assert.ok(near.length >= 4 && near.length < flakes.length * 0.15);
    assert.ok(near.every((f) => f.speed > 0.09));
    assert.deepEqual(flakes, snowfallLayers(w, h));
  }
});
test("the courier approaches from high up, gives up the parcel before leaving", () => {
  for (const [x, y] of [
    [360, 779],
    [800, 500],
  ]) {
    const high = flight(4.12, x, y),
      low = flight(RIDER, x, y);
    assert.ok(high[1] >= 0.78 * y && high[2] < 0.2 && low[2] > 1);
    assert.ok(drop(4.6)[1] > drop(4.72)[1]);
    assert.ok(drop(4.72)[1] > drop(4.814)[1]);
    assert.ok(drop(4.814)[1] < -160 && drop(4.814)[0] === 0);
    assert.ok(flight(4.814, x, y)[0] === 0);
    assert.ok(flight(4.95, x, y)[0] > x);
  }
  assert.equal(anatomy(235, 436), 0); // the new reference has an empty mitten
  assert.ok(existsSync("assets/santa.webp"));
});
test("one open, then pages, then a quiet ending unless replay is requested", () => {
  assert.equal(giftAction(5, 0, 2), "open");
  assert.equal(giftAction(6, 0, 2), "page");
  assert.equal(giftAction(6, 1, 2), "stay");
  assert.equal(giftAction(6, 0, 1), "stay");
  assert.equal(giftAction(6, 1, 2, true), "replay");
});
