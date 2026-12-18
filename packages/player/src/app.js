import { giftMedia } from "./gift-media.js";
import { t, setLanguage } from "./i18n.js";
import { winterWeather, winterPhase, snowfallMs, TREE_RISE } from "./winter.js";
import { paintGalaxy, memorySize, skyLayout, openSky, advanceSky, skyIndex } from "./galaxy.js";
import { progress } from "./delivery.js";
import { controls } from "./controls.js";
import {
  RIDER,
  RIDER_HOLD,
  riderCountdown,
  isAlbum,
  giftsFrom,
  giftAction,
  nextSlide,
  playbackSeconds,
  SCENE_MS,
} from "./story.js";
import { random, glow, star, landscape, envelope } from "./art.js";
import { particles } from "./particles.js";
import { camera } from "./camera.js";
import { recording } from "./recording.js";
import { handDebug } from "./hand-debug.js";
import { loadSettings } from "./gesture-settings.js";
import { music } from "./music.js";
export function startPlayer({ loadStory, modelUrl, vision, editor }) {
  const studio = Boolean(editor);
  if (studio) document.documentElement.classList.add("studio");
  document.getElementById("camera").hidden = !vision;
  const $ = (id) => document.getElementById(id);
  const stage = $("stage"),
    art = $("envelope"),
    hint = $("act"),
    sky = $("sky"),
    ctx = sky.getContext("2d"),
    notice = $("notice");
  const audio = music($("sound"), !studio),
    tau = 2 * Math.PI,
    rand = random(1724);
  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
  const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    mix = (a, b, t) => a + (b - a) * t;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W,
    H,
    U,
    D,
    engine,
    story,
    cards,
    frame = [0, 0],
    skyFrame = [0, 0, 0],
    previewOpening = 1,
    unfold = 0,
    exposure = 0,
    phase = 0,
    goal = 0,
    turn = 0,
    zoom = 1,
    offset = 0,
    wanted = 0,
    mode = 0;
  let timer,
    captionTimer,
    ready = false,
    opening = false,
    animation = null,
    grip = null,
    gripTime = 0,
    cursor = -1,
    armed = false,
    selectedAt = 0;
  const finger = { x: 9000, y: 9000 },
    trail = [],
    pointers = new Map();
  let pressed,
    prevGap = 0,
    tilt = 0,
    pointTime = 0;
  const flakes = Array.from({ length: 208 }, () => [rand(), rand(), rand(), rand()]);
  const ribbon = Array.from({ length: 1050 }, () => [rand() * tau, rand() - 0.5, rand(), rand()]);
  for (let i = 0; i < 6; i++)
    $("flake").innerHTML +=
      '<path transform="rotate(' + i * 60 + ')" d="M0 0V-13M-3 -8L0 -10.5L3 -8M-2 -4L0 -6L2 -4"/>';
  document.querySelectorAll("nav svg").forEach((x) => x.setAttribute("viewBox", "0 0 24 24"));
  const toast = (s, d = 3100, guidance = false) => {
    if (guidance && !ui.hintsVisible) return;
    notice.classList.toggle("guidance", guidance);
    clearTimeout(timer);
    notice.textContent = s;
    if (d) timer = setTimeout(() => (notice.textContent = ""), d);
  };
  const index = () => wanted;
  let painting;
  let galaxyReady = false,
    galaxyJob,
    gifts = [],
    giftIndex = 0,
    localGift,
    elapsed = 0,
    playing = true,
    ending = false,
    manualVisit = false,
    giftVeil = 0,
    riderSeconds = 0,
    riderRemaining = 0;
  let snowMs,
    slideSeconds,
    segments,
    sceneClock = 0;
  const ui = controls(stage, async (file) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      URL.revokeObjectURL(url);
      toast(t("请选择可以打开的照片"));
      return;
    }
    let photo = gifts.find((g) => g.type === "photo");
    if (!photo) {
      photo = { type: "photo", title: t("给你的照片") };
      gifts.push(photo);
    }
    photo.src = url;
    if (localGift) URL.revokeObjectURL(localGift);
    localGift = url;
    if (mode >= 5 && photo === gifts[giftIndex]) prepareGift();
    toast(t("照片已更换，仅本次预览有效"), 3100, true);
  }, (visible) => {
    if (!visible && notice.classList.contains("guidance")) toast("");
    if (visible && !animation && $("camPanel").dataset.state === "ready") showCameraHelp();
  });
  const media = giftMedia($("giftMedia"), audio, t);
  function prepareGift() {
    const gift = gifts[giftIndex],
      img = $("giftImage");
    media.prepare(gift);
    $("message").hidden = gift.type !== "letter";
    $("message").textContent =
      gift.type === "letter" ? [gift.title, gift.text].filter(Boolean).join("\n\n") : "";
    img.hidden = gift.type !== "photo";
    if (!img.hidden) {
      img.onerror = () => {
        img.hidden = true;
        $("message").hidden = false;
        $("message").textContent = gift.text || t("圣诞快乐");
        toast(t("礼物照片未能加载，请检查文件"));
      };
      img.alt = gift.title || t("礼物照片");
      img.src = gift.src;
    }
  }
  function updatePlay() {
    $("play").classList.toggle("paused", !playing);
    $("play").title = playing ? t("暂停播放") : t("继续播放");
    $("play").setAttribute("aria-label", $("play").title);
  }
  function togglePlay() {
    if (!isAlbum(mode) || animation) return;
    if (mode === 4) {
      playing = true;
      move(3, 560);
    } else playing = !playing;
    updatePlay();
  }
  $("play").onclick = togglePlay;
  function finishAlbum() {
    if (animation || !isAlbum(mode)) return;
    if (mode === 3) {
      ending = true;
      move(4, 420);
    } else {
      ending = false;
      giftIndex = 0;
      prepareGift();
      manualVisit = false;
      move(RIDER, SCENE_MS.rider);
    }
  }
  function clock(dt) {
    if (mode === RIDER && !animation) {
      riderRemaining = riderCountdown(riderRemaining, dt, document.hidden || ui.paused);
      if (!riderRemaining) move(5, SCENE_MS.handoff);
      return;
    }
    if (
      !isAlbum(mode) ||
      animation ||
      document.hidden ||
      ui.paused ||
      pressed ||
      Math.abs(phase - mode) > 0.03
    )
      return;
    if (playing) elapsed += dt;
    segments[wanted].style.setProperty("--p", Math.min(1, elapsed / slideSeconds));
    if (playing && elapsed >= slideSeconds) step(1);
  }

  const cameraHelp = () => [
    t("张开手掌拆信"),
    t("拇指食指轻捏，让文字落成雪"),
    t("张开手掌展开回忆 · 双手缩放"),
    t("掌心朝镜头，左右轻挥 · 捏合放大 · 握拳收起"),
    t("掌心朝镜头，左右轻挥 · 捏合返回 · 握拳收起"),
    t("捏合指尖，拆开礼物"),
    t("捏合指尖继续"),
  ];
  function labels() {
    if (studio) editor.onScene(mode);
    const visiting = mode === RIDER;
    stage.dataset.scene = visiting ? "santa" : mode;
    $("visit").hidden = mode < 5;
    const album = isAlbum(mode),
      gift = gifts[giftIndex];
    $("back").hidden = mode < 3;
    $("replay").hidden = mode === 0;
    $("reveal").setAttribute("aria-hidden", mode !== 6);
    hint.hidden = album || (visiting && Number.isFinite(riderRemaining));
    $("play").hidden = $("track").hidden = !album;
    hint.textContent = visiting
      ? t("收下礼物")
      : [
          t("轻触火漆"),
          t("让字落成雪"),
          t("展开回忆"),
          "",
          "",
          t("拆开礼物"),
          gifts[giftIndex + 1]
            ? gifts[giftIndex + 1].type === "letter"
              ? t("读留言")
              : gifts[giftIndex + 1].type === "photo" ? t("看下一张") : t("下一份礼物")
            : t("再看一遍"),
        ][mode];
    hint.classList.toggle("replay", mode === 6 && !gifts[giftIndex + 1]);
    hint.disabled = !!animation;
    const current = story.photos[index()],
      cap = $("caption"),
      showCaption = album || (mode === 6 && gift.type !== "letter");
    clearTimeout(captionTimer);
    cap.hidden = !showCaption;
    cap.classList.remove("visible");
    cap.firstElementChild.textContent = mode === 6 ? gift.title || "" : current[1];
    cap.lastElementChild.textContent =
      mode === 6 ? (gift.type === "letter" ? "" : gift.text || "") : current[2];
    if (showCaption && !animation)
      captionTimer = setTimeout(
        () => cap.classList.add("visible"),
        studio || reduced ? 0 : SCENE_MS.caption,
      );
    $("reading").textContent = visiting
      ? t("驯鹿拉着红色雪橇，圣诞老人来送礼物了。")
      : mode === 1
        ? story.letter.join(" ")
        : mode === 6 && gift.type === "letter"
          ? gift.text
          : album || mode === 6
            ? cap.innerText
            : "";
    segments.forEach((el, i) => {
      el.classList.toggle("now", i === wanted);
      el.style.setProperty("--p", i < wanted ? 1 : 0);
    });
    updatePlay();
    fitText();
  }
  function fitText() {
    if (!ready) return;
    const message = $("message"),
      cap = $("caption");
    message.style.fontSize = "";
    cap.style.fontSize = "";
    const fit = (el, limit) => {
      let size = parseFloat(getComputedStyle(el).fontSize);
      while (el.offsetHeight > limit && size > 9) el.style.fontSize = --size + "px";
    };
    if (mode === 6 && !message.hidden) {
      $("reveal").style.width = Math.min(W * 0.91, H * 0.79) + "px";
      fit(message, H * 0.58);
    }
    if (!cap.hidden) {
      fit(cap, H * 0.15);
      cap.style.top = isAlbum(mode)
        ? ""
        : Math.min(H * 0.77, H * 0.94 - 48 - cap.offsetHeight) + "px";
    }
  }
  function resize() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    U = Math.min(W / 720, H / 1000);
    D = Math.min(devicePixelRatio, 2);
    stage.style.setProperty("--unit", U + "px");
    $("crack").style.width = art.style.width = 644.44 * U + "px";
    sky.width = W * D;
    sky.height = H * D;
    ctx.setTransform(D, 0, 0, D, 0, 0);
    landscape($("night"), W, H, D);
    galaxyReady = false;
    galaxyJob = paintGalaxy($("galaxy"), W, H, D);
    engine?.resize(W, H, U);
    fitText();
  }
  // Only the rendered pose follows the hands. Until confirmation the current
  // scene, page, audio and slideshow remain untouched.
  function unfoldingPhase() {
    if (!unfold || reduced) return phase;
    if (mode === 1) return 1 + 0.08 * unfold;
    if (mode === 2) return 2 + 0.235 * unfold;
    if (mode === 3) return 3 + 0.74 * unfold;
    if (mode === 4) return 4 - 0.74 * unfold;
    if (mode === RIDER) return RIDER + 0.25 * unfold;
    if (mode === 5) return 5 + 0.32 * unfold;
    return phase;
  }
  function move(to, duration) {
    if (!ready || animation) return;
    grip = null;
    armed = false;
    clearCursor();
    if (to === 1) {
      audio.start();
      audio.chime([86, 90, 93]);
      opening = true;
    }
    if (to === 2) {
      audio.chime([90, 85, 81, 78]);
      zoom = 1;
    }
    if (to > 2) audio.chime([81, 86]);
    if (to === 6 && mode === 5) audio.chime([74, 78, 81, 86, 90, 93, 97]);
    if (to === 3 && mode === 2) {
      elapsed = 0;
      playing = !(cam.precise && cam.active);
    }
    if (to === 3 && mode === 4) elapsed = 0;
    if (to === 4) playing = false;
    $("play").hidden = $("track").hidden = true;
    if (to === RIDER) riderSeconds = 0;
    goal = to;
    animation = {
      from: unfoldingPhase(),
      unfold: reduced ? 0 : unfold,
      start: performance.now(),
      duration: reduced ? 450 : duration,
    };
    unfold = 0;
    hint.disabled = true;
    clearTimeout(captionTimer);
    $("caption").classList.remove("visible");
    if (to < 2) stage.style.cursor = "default";
  }
  function arrive() {
    phase = goal;
    mode = goal;
    animation = null;
    opening = false;
    selectedAt = performance.now();
    audio.stage(mode);
    if (mode === 4 && ending) {
      finishAlbum();
      return;
    }
    if (mode === RIDER) {
      riderRemaining = manualVisit ? Infinity : RIDER_HOLD;
      audio.chime([86, 90, 93, 86, 93, 98]);
    }
    if (mode === 6 && !studio && !document.hidden) media.play();
    if (mode === 5) audio.chime([74, 81, 85, 90]);
    if (mode === 2) {
      wanted = offset = 0;
      elapsed = 0;
    }
    if (mode === 1) audio.chime([81, 85, 90]);
    if (mode === 2) audio.chime([74, 81, 86, 90, 93]);
    labels();
    if (cam.active) showCameraHelp();
  }
  function showCameraHelp() {
    if (debug?.visible || !ui.hintsVisible) return;
    if ((mode === RIDER && Number.isFinite(riderRemaining)) ||
        (mode === 6 && giftIndex + 1 === gifts.length)) return toast("");
    const text = cam.precise || cam.far ? cam.help(mode) : cameraHelp()[mode];
    toast(text ?? "", isAlbum(mode) ? 3400 : 2400, true);
  }
  function act(explicit = false) {
    if (animation || !ready) return;
    if (mode === RIDER) {
      if (!Number.isFinite(riderRemaining)) {
        audio.start();
        move(5, SCENE_MS.handoff);
      }
      return;
    }
    const action = giftAction(mode, giftIndex, gifts.length, explicit);
    if (action === "open") return move(6, SCENE_MS.gift);
    if (action === "stay") return;
    if (action === "replay") return $("replay").click();
    if (action === "page") {
      media.pause();
      // A page turn within the opened gift. Never traverse the lid animation backwards.
      giftVeil = 0;
      move(6, SCENE_MS.giftPage);
      animation.page = true;
      return;
    }
    if (mode === 3) {
      togglePlay();
      return;
    }
    if (mode === 4) playing = !(cam.precise && cam.active);
    move(
      [1, 2, 3, 2, 3][mode],
      [SCENE_MS.open, snowMs + TREE_RISE, SCENE_MS.album, 1250, 650][mode],
    );
  }
  function step(by) {
    if (!isAlbum(mode) || animation) return;
    const next = nextSlide(wanted, by, cards.length);
    if (next === cards.length) {
      finishAlbum();
      return;
    }
    wanted = next;
    elapsed = 0;
    audio.chime([74 + [0, 2, 4, 7, 9][index() % 5]]);
    labels();
  }
  function choose(i) {
    if (animation || mode < 2 || mode > 4) return;
    if (mode === 2) {
      wanted = offset = i;
      elapsed = 0;
      move(4, SCENE_MS.focus);
    } else if (mode === 4) act();
    else if (i === wanted) move(4, 560);
    else step(i - wanted);
  }
  function clearCursor() {
    finger.x = finger.y = 9000;
    cursor = -1;
    cards?.forEach((c) => c.classList.remove("focus"));
  }
  function point(x, y, hand = false) {
    pointTime = performance.now();
    finger.x = (x - W / 2) / U;
    finger.y = (H / 2 - y) / U;
    tilt = clamp(x / W) * 2 - 1;
    trail.push({ x, y, t: performance.now() });
    if (trail.length > 32) trail.shift();
    if (hand) {
      const el = debug?.visible
        ? document.elementsFromPoint(x, y).find((node) => node.matches(".photo"))
        : document.elementFromPoint(x, y)?.closest(".photo");
      cursor = el ? Number(el.dataset.id) : -1;
      cards.forEach((c, i) => c.classList.toggle("focus", i === cursor));
    }
  }
  function scale(d) {
    zoom = clamp(zoom * d, 0.68, 1.26);
  }
  // The visual cursor follows the camera independently of scene hit testing.
  const tip = $("tiplight");
  let lostTimer;
  function hideTip() {
    clearTimeout(lostTimer);
    tip.style.display = "none";
  }
  const gestureSettings = loadSettings();
  const debug =
    vision
      ? handDebug($("video"), gestureSettings, () => {
          if (!ready) return "页面加载中";
          if (ui.paused) return "菜单打开时暂停手势操作";
          if (animation) return "正在转场，暂不响应新动作";
          if (!isAlbum(mode)) return "进入星空回忆后可挥手翻页";
          return "";
        })
      : null;
  // Only near mode needs screen coordinates. Distance mode works entirely
  // in shoulder widths and never samples the location of a hidden button.
  function gesturePage() {
    const key = [mode, wanted, giftIndex, W, H].join("/");
    if (isAlbum(mode)) return { key, album: true };
    if (cam.far) return { key };
    let cy, snowflake = false;
    if (mode === 0) cy = H / 2 + 26 * U;
    else if (mode === 2) cy = H / 2 - 314 * zoom * U;
    else if (mode === 5) cy = H / 2 - 116 * U;
    else {
      // The hidden footer keeps its layout, so switching hints never moves a target.
      snowflake = true;
      const rect = hint.getBoundingClientRect();
      cy = rect.top + rect.height / 2;
    }
    const radius = Math.max(24, 65 * U);
    return {
      key,
      target: { cx: W / 2, cy, snowflake, height: H, radius, scale: Math.min(W, H) * 0.32 },
    };
  }
  const cam = camera(
    $("video"),
    (type, v) => {
      if (type === "lost") {
        armed = false;
        grip = null;
        clearCursor();
        clearTimeout(lostTimer);
        lostTimer = setTimeout(hideTip, 180);
        return;
      }
      if (type === "pointer") {
        clearTimeout(lostTimer);
        const x = clamp(v.tipX * W, 7, W - 7);
        const y = clamp(v.tipY * H, 7, H - 7);
        Object.assign(tip.style, {
          display: "block",
          left: x - 7 + "px",
          top: y - 7 + "px",
        });
        if (ready && !animation && !ui.paused) point(x, y, true);
        return;
      }
      if (!ready || animation || ui.paused) return;
      if (type === "confirm" || type === "returnTree") {
        debug?.record(type === "returnTree" ? "返回圣诞树" : "确认");
        if (type === "returnTree") {
          if (isAlbum(mode)) backToTree();
        } else if (isAlbum(mode)) choose(wanted);
        else act();
        return;
      }
      if (type === "zoom" && mode === 2) {
        scale(v);
        clearCursor();
        grip = null;
      }
      if ((type === "swipe" || type === "pinch") && !reduced) {
        tip.animate(
          [{ transform: "scale(1.9)", background: "#ffe1a4" }, { transform: "scale(1)" }],
          { duration: 260, easing: "ease-out" },
        );
      }
      if (type === "open" && mode === 0) {
        debug?.record("张掌 · 拆信");
        act();
      }
      if (type === "pinch") {
        debug?.record("捏合");
        if (mode <= 1 || mode >= RIDER) act();
        else if (mode >= 2) choose(cursor < 0 ? index() : cursor);
      }
      if (type === "closed" && mode === 4) {
        debug?.record("握拳 · 返回圣诞树");
        move(2, 1650);
      }
      if (type === "swipe" && isAlbum(mode)) {
        grip = null;
        armed = false;
        if (v < 0 && wanted === 0) {
          debug?.record("已是第一张");
          if (!debug?.visible)
            toast(t(cam.precise ? "已是第一张" : "已是第一张，向左挥看下一张"), 1700, true);
          return false;
        } else {
          step(v);
          const direction = v > 0 ? "下一张" : "上一张";
          debug?.record(
            ending || goal === RIDER
              ? "相册播放完毕"
              : t(direction) + " · " + (wanted + 1) + " / " + cards.length,
          );
        }
      }
      // Partial finger curls while pinching or waving must not shrink the album.
      if (type === "move" && mode === 2) {
        if (performance.now() - selectedAt < 550) return;
        if (v.open < 0.2) armed = true;
        if (armed) {
          grip = 2 + v.open;
          gripTime = performance.now();
        }
        if (v.open < 0.34) turn += v.dx * 3.2;
      }
      if (
        ((type === "open" && mode === 2) || (type === "closed" && mode === 3)) &&
        performance.now() - selectedAt > 450
      ) {
        debug?.record(mode === 2 ? "张掌 · 展开回忆" : "握拳 · 返回圣诞树");
        move(mode === 2 ? 3 : 2, Math.max(460, Math.abs(phase - (mode === 2 ? 3 : 2)) * 1450));
      }
    },
    (on, message) => {
      if (message === "ready" && cam.precise && isAlbum(mode)) {
        playing = false;
        elapsed = 0;
        updatePlay();
      }
      stage.classList.toggle("distance", on && message === "ready" && cam.precise && cam.far);
      if (!on) unfold = 0;
      debug?.status(on, message);
      if (!on) hideTip();
      $("camera").setAttribute("aria-pressed", String(on));
      if (debug?.visible) return toast("");
      if (message === "ready") {
        toast("");
        showCameraHelp();
      } else toast(message, message === t("正在唤醒手势魔法…") ? 0 : 3800, on);
    },
    () => ready && !animation && !ui.paused && isAlbum(mode),
    {
      t,
      vision,
      debug,
      settings: gestureSettings,
      paused: () => ui.paused,
      page: () =>
        !ready ||
        animation ||
        document.hidden ||
        pressed ||
        pointers.size ||
        (isAlbum(mode) && Math.abs(offset - wanted) > 0.04) ||
        (mode === RIDER && Number.isFinite(riderRemaining)) ||
        (mode === 6 && giftIndex + 1 === gifts.length)
          ? null
          : gesturePage(),
      unlock: () => audio.unlock(),
    },
  );
  debug?.connect(cam);
  const movies = recording(cam, audio, t);
  $("camera").onclick = () => {
    audio.unlock();
    cam.toggle();
  };
  $("replay").onclick = () => {
    if (!ready) return;
    phase = mode = goal = wanted = offset = turn = unfold = 0;
    media.clear();
    ending = manualVisit = false;
    giftVeil = 0;
    elapsed = giftIndex = 0;
    playing = true;
    pressed = null;
    pointers.clear();
    zoom = 1;
    grip = animation = null;
    opening = armed = false;
    cards.forEach((el) => (el.style.display = "none"));
    audio.stage(0);
    audio.chime([81, 78, 74]);
    toast("");
    clearCursor();
    labels();
  };
  function previewRider() {
    if (animation) return;
    clearCursor();
    ending = false;
    grip = null;
    pressed = null;
    pointers.clear();
    phase = mode = goal = 4;
    manualVisit = true;
    giftVeil = 0;
    media.clear();
    prepareGift();
    labels();
    move(RIDER, SCENE_MS.rider);
  }
  $("visit").onclick = previewRider;
  hint.onclick = () => act(true);
  function backToTree() {
    if (!ready || mode < 3) return;
    if (mode > 4 || goal >= RIDER || ending) {
      $("replay").click();
      phase = mode = goal = 2;
      audio.stage(2);
      labels();
    } else if (!animation) move(2, SCENE_MS.returnToTree);
  }
  $("back").onclick = backToTree;
  window.addEventListener("pagehide", cam.stop);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && cam.active) cam.stop();
    if (document.hidden && !sleeping) media.pause();
  });
  window.addEventListener("keydown", (e) => {
    if (!ready || animation || e.repeat || e.target.closest?.("#handDebug")) return;
    if (ui.paused) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const d = e.key === "ArrowRight" ? 1 : -1;
      if (mode === 2) turn += d * 0.4;
      else step(d);
    }
    if (e.key === "Escape" && mode >= 3) backToTree();
    if ((e.key === "Enter" || e.key === " ") && !e.target.closest("button")) {
      e.preventDefault();
      if (mode === 3 && e.key === "Enter") choose(index());
      else act();
    }
  });
  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest("nav,footer,#handDebug,dialog") || !ready || animation) return;
    const pos = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, pos);
    stage.setPointerCapture(e.pointerId);
    if (pointers.size > 1) {
      pressed = null;
      prevGap = 0;
      return;
    }
    pressed = {
      ...pos,
      last: pos.x,
      el: e.target.closest(".photo"),
      dragged: false,
    };
  });
  stage.addEventListener("pointermove", (e) => {
    if (!ready || e.target.closest("nav,footer,#handDebug,dialog")) return;
    point(e.clientX, e.clientY);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && mode === 2) {
      const [a, b] = [...pointers.values()],
        gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (prevGap > 0) scale(gap / prevGap);
      prevGap = gap;
      return;
    }
    if (!pressed || animation) return;
    const dx = e.clientX - pressed.last;
    if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 9) pressed.dragged = true;
    if (mode === 2) turn -= dx / (U * 245);
    if (isAlbum(mode))
      offset = clamp(
        offset - dx / Math.min(W * 0.58, H * 0.48),
        Math.max(0, wanted - 0.89),
        Math.min(cards.length - 1, wanted + 0.89),
      );
    pressed.last = e.clientX;
  });
  stage.addEventListener("pointerup", (e) => {
    pointers.delete(e.pointerId);
    if (e.pointerType !== "mouse") clearCursor();
    const p = pressed;
    pressed = null;
    if (!p || animation) return;
    if (p.dragged) {
      if (isAlbum(mode) && Math.abs(p.x - e.clientX) > 30) step(p.x > e.clientX ? 1 : -1);
      return;
    }
    if (isAlbum(mode) && (p.x < W * 0.19 || p.x > W * 0.81)) step(p.x < W * 0.19 ? -1 : 1);
    else if (p.el) choose(Number(p.el.dataset.id));
    else if (mode !== 2 || e.detail === 2 || Math.abs(e.clientX - W / 2) < U * 240) act();
  });
  stage.addEventListener("pointercancel", (e) => {
    pointers.delete(e.pointerId);
    pressed = null;
    clearCursor();
  });
  stage.addEventListener("pointerleave", () => {
    if (!pressed) clearCursor();
  });
  let wheelTime = 0;
  stage.addEventListener(
    "wheel",
    (e) => {
      if (animation || ui.paused || e.target.closest("#handDebug")) return;
      if (mode === 2) scale(Math.exp(-e.deltaY * 0.0014));
      if (isAlbum(mode) && performance.now() - wheelTime > 320) {
        step(Math.sign(e.deltaY || e.deltaX));
        wheelTime = performance.now();
      }
    },
    { passive: true },
  );

  function layoutPhotos(time, phase) {
    const fade = manualVisit ? 0 : 1 - progress(phase, 4, 4.18);
    if (phase < 1.79 || fade === 0) {
      if (lastPhase >= 1.79 && lastPhase < 4.18) cards.forEach((el) => (el.style.display = "none"));
      return;
    }
    $("photos").classList.toggle("branches", phase < 2.22);
    painting = cards[skyIndex(offset, wanted)].firstChild;
    const expand = progress(phase, 2.22, 3),
      focus = ease(phase - 3),
      n = cards.length;
    const sweep =
      mode === 2 && (unfold || animation?.unfold) ? progress(phase, 2, 2.22) * 210 : 0;
    const active = skyLayout(painting, W, H, focus);
    frame = [active.w / (2 * U), active.h / (2 * U)];
    skyFrame = [active.w / 2, active.h / 2, active.center];
    for (let i = 0; i < n; i++) {
      const el = cards[i],
        img = el.firstChild;
      const delta = i - offset,
        abs = Math.abs(delta);
      const t = 0.23 + (0.74 * (i + 0.5)) / n,
        angle = i * 2.4 + 0.51 - turn;
      const R = (t * 214 + 22) * zoom,
        z = Math.cos(angle) * R,
        proj = 930 / (930 - z);
      const alpha =
        mix(clamp((z / R + 0.19) * 2.45) * ease((phase - 1.79) * 6), 1 - ease(abs), expand) * fade;
      if (alpha < 0.005) {
        el.style.display = "none";
        continue;
      }
      const { w, h, center } = skyLayout(img, W, H, focus);
      const treeSize = (90 + 8 * t) * U * zoom * proj;
      const width = mix(treeSize, w, expand),
        height = mix(treeSize, h, expand);
      const x = mix(Math.sin(angle) * (R + sweep) * proj * U, delta * w * 0.63, expand);
      const y = mix(
        (575 * t - 278) * zoom * U * proj + Math.sin(time + i * 4) * 3 * U,
        center - H * 0.5,
        expand,
      );
      const rx = mix(Math.sin(angle) * 34, -delta * 24, expand);
      el.style.display = "block";
      el.style.opacity = alpha * (1 - progress(phase, 2, 2.22));
      el.style.width = width + "px";
      el.style.height = height + "px";
      el.style.transform =
        "translate(-50%,-50%) translate(" +
        x +
        "px," +
        y +
        "px) perspective(1100px) rotateY(" +
        rx +
        "deg) rotate(" +
        (Math.sin(i * 3.3) * 12 + 4) * (1 - expand) +
        "deg)";
      el.style.zIndex = String(Math.round(mix(z + 500, 800 - abs * 60, expand)));
      el.style.pointerEvents = alpha > 0.35 && !animation ? "auto" : "none";
      el.tabIndex = animation || alpha < 0.35 ? -1 : 0;
    }
  }
  function finale(phase, veil) {
    const reveal = $("reveal");
    reveal.style.opacity = progress(phase, 5.46, 5.98) * (1 - veil);
    if (phase <= 5) return;
    const image = $("giftImage");
    painting = image.hidden ? null : image;
    const [width, height] = painting
      ? memorySize(image, W, H)
      : [Math.min(W * 0.91, H * 0.79), H * 0.41];
    reveal.style.width = width + "px";
    reveal.style.height = painting ? height + "px" : "auto";
    frame = [width / (2 * U), height / (2 * U)];
  }
  function air(t, now, phase) {
    ctx.clearRect(0, 0, W, H);
    const x = W * 0.5,
      y = H * 0.5;
    const cosmos = progress(phase, 2.03, 2.95);
    if (!galaxyReady && phase >= 1 && W && H) {
      const deadline = performance.now() + (cosmos ? 5 : 3);
      do {
        galaxyReady = galaxyJob.next().done;
      } while (!galaxyReady && performance.now() < deadline);
    }
    $("galaxy").style.opacity = galaxyReady ? cosmos : 0;
    const viewing = manualVisit ? 0 : progress(phase, 2.05, 2.9) * (1 - progress(phase, 4, 4.19));
    $("galaxy").style.setProperty("--horizon", 1 - viewing);
    sky.style.zIndex = viewing > 0 && phase <= 4 ? "1" : "";
    if (viewing > 0) {
      const skyLight = progress(phase, 2.33, 2.5) * (1 - progress(phase, 4, 4.12));
      openSky(ctx, W, H, skyFrame, t, exposure, skyLight);
    }
    if (phase > 4) {
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = progress(phase, 4, 4.21) * (1 - progress(phase, 5.56, 6));
      ctx.translate(x, y);
      ctx.scale(Math.max(W * 0.46, U * 500), Math.max(H * 0.45, U * 455));
      const night = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1.36);
      night.addColorStop(0, "#020518dc");
      night.addColorStop(0.38, "#020619c2");
      night.addColorStop(1, "#02061900");
      ctx.fillStyle = night;
      ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
      ctx.restore();
      if (phase > 4.73 && phase < 5.28) {
        const focus = progress(phase, 4.89, 5);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = progress(phase, 4.73, 4.812) * (1 - progress(phase, 5.01, 5.28));
        ctx.translate(x, y + U * (326 - 111 * focus));
        ctx.scale(1, 0.13);
        glow(ctx, 0, 0, 285 * U, "#ffb9568a");
        ctx.restore();
      }
      if (phase > 5 && phase < 5.86) {
        const flash = progress(phase, 5.01, 5.37) * (1 - progress(phase, 5.43, 5.86));
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = flash;
        const origin = y - U * (15 + progress(phase, 5.13, 5.66) * 146);
        glow(ctx, x, origin, U * 155, "#ffad4c9f");
        glow(ctx, x, origin, U * 68, "#fff8d2e8");
        star(ctx, x, origin, U * 64 * flash);
        ctx.restore();
      }
    }
    ctx.globalCompositeOperation = "lighter";
    const intro = 1 - ease(phase * 1.3);
    if (intro > 0.001) {
      ctx.globalAlpha = intro;
      glow(ctx, x, y, 420 * U, "#ffbb472d");
      for (const [a, b, c, d] of ribbon) {
        const angle = a + t * 0.27;
        const px = Math.cos(angle) * (386 + b * 48) * U,
          py = Math.sin(angle) * (133 + 32 * b) * U;
        const X = x + px,
          Y = y + py - px * 0.25 + 18 * U * b;
        ctx.globalAlpha = intro * (0.28 + 0.7 * c) * (0.6 + 0.4 * Math.sin(d * 6 + t * 2));
        ctx.fillStyle = c > 0.67 ? "#ffda82" : "#fffde0";
        ctx.fillRect(X, Y, 0.55 + 1.75 * c * U, 0.55 + 1.75 * c * U);
        if (d > 0.98) {
          glow(ctx, X, Y, 16 * U, "#ffad39bb");
          star(ctx, X, Y, 9 * U);
        }
      }
    }
    if (phase >= 1.7 && phase < 3) {
      // A soft volume of evergreen behind the diaphanous needles.
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = ease((phase - 1.7) / 0.27) * (1 - ease((phase - 2) * 1.6));
      ctx.translate(x, y);
      ctx.scale(zoom * U, zoom * U);
      for (let j = 0; j < 24; j++) {
        const t = j / 23;
        if (phase < 2 && 1 - t > progress(phase, 1.7, 1.97)) continue;
        const width = 13 + 216 * t,
          top = -317 + t * 553;
        const mat = ctx.createLinearGradient(-width, 0, width, 0);
        mat.addColorStop(0, "#021c2600");
        mat.addColorStop(0.5, "#001b2b8e");
        mat.addColorStop(1, "#00152400");
        ctx.fillStyle = mat;
        ctx.beginPath();
        ctx.moveTo(-width * 0.58, top);
        ctx.lineTo(-width, top + 84);
        ctx.quadraticCurveTo(0, top + 123, width, top + 84);
        ctx.lineTo(width * 0.58, top);
        ctx.fill();
      }
      ctx.restore();
    }
    if (phase >= 1.84 && phase < 3) {
      const alpha = ease((phase - 1.84) * 7) * (1 - progress(phase, 2, 2.52));
      // The star atop the tree rises to become the opening point in the sky.
      ctx.globalAlpha = ease((phase - 1.84) * 7) * (1 - progress(phase, 2.33, 2.5));
      const sy = mix(y - 314 * zoom * U, H * 0.1, progress(phase, 2, 2.4));
      glow(ctx, x, sy, 101 * U * zoom, "#ffae3280");
      star(ctx, x, sy, 20 * zoom * U);
      // The fairy lights rotate with the same depth projection as the shader.
      for (let j = 0; j < 220; j++) {
        const v = j / 220,
          angle = v * 7.3 * tau + 1.4,
          a = angle - turn;
        if (Math.cos(a) < -0.2) continue;
        const rad = (15 + 207 * v) * zoom;
        const scale = (930 * U) / (930 - rad * Math.cos(a));
        const X = x + Math.sin(a) * rad * scale,
          Y = y - (269 - 580 * v + 9 * Math.sin(angle * 2.1)) * zoom * scale;
        const f = 0.5 + 0.5 * Math.sin(t * 2.25 + j * 0.63);
        ctx.globalAlpha = alpha * (0.55 + 0.45 * f);
        glow(ctx, X, Y, scale * (8 + f * 14), "#ffac34ac");
        if (j % 4 === 0) star(ctx, X, Y, (3 + 7 * f) * scale);
      }
      ctx.globalAlpha = alpha;
      glow(ctx, x, y + 330 * zoom * U, 275 * U, "#ff9c3725");
      const pulse = (phase - 1.84) / 0.16;
      if (pulse < 1) {
        ctx.strokeStyle = "rgba(255,230,158," + (1 - pulse) * 0.8 + ")";
        ctx.beginPath();
        ctx.arc(x, sy, pulse * U * 650, 0, tau);
        ctx.stroke();
      }
    }
    const ambient = 1 - progress(phase, 1, 1.12) * (1 - progress(phase, 1.63, 2));
    for (const [a, b, c, d] of flakes) {
      if (!ambient) break;
      const X = a * W + Math.sin(d * 32 + t * 0.53) * 24,
        Y = ((b + t * (0.007 + d * 0.025)) % 1) * H;
      ctx.globalAlpha = ambient * (phase > 0.67 && phase < 1.4 ? 0.23 : 0.76) * (0.3 + 0.6 * c);
      if (cosmos > 0.01) ctx.globalAlpha *= 1 - cosmos * (0.65 - 0.31 * Math.sin(t + c * 51));
      if (d > 0.95) glow(ctx, X, Y, 3 + 5 * c, "#d2e7ffae");
      else {
        ctx.fillStyle = "#e5f1ff";
        ctx.beginPath();
        ctx.arc(X, Y, 0.36 + 1.33 * c, 0, tau);
        ctx.fill();
      }
    }
    winterWeather(ctx, W, H, phase, t, D, $("night"));
    while (trail.length && now - trail[0].t > 450) trail.shift();
    for (const q of trail) {
      ctx.globalAlpha = clamp(1 - (now - q.t) / 450);
      glow(ctx, q.x, q.y, 7, "#ffac35a0");
      star(ctx, q.x, q.y, 4);
    }
    ctx.globalAlpha = 1;
  }
  function clearStaticPoint() {
    finger.x = finger.y = 9000;
  }
  let last = 0, frameId, sleeping = false, sleptAt, resumeCamera;
  const screen = $("sleepScreen");
  const standbyKey = "snow-letter.sleep.v1:" + location.pathname + location.search;
  function standby(reconnect = cam.active) {
    if (!ready || sleeping || $("standby").disabled) return;
    sleeping = true;
    sleptAt = performance.now();
    resumeCamera = reconnect;
    cancelAnimationFrame(frameId);
    pressed = grip = null;
    pointers.clear();
    clearCursor();
    if (cam.active) cam.stop();
    audio.sleep();
    media.sleep();
    screen.showModal();
    try {
      sessionStorage.setItem(standbyKey, JSON.stringify({
        mode, wanted, giftIndex, playing, turn, zoom, elapsed, resumeCamera,
      }));
    } catch {}
  }
  function wake() {
    if (!sleeping) return;
    sleeping = false;
    try { sessionStorage.removeItem(standbyKey); } catch {}
    screen.close();
    last = performance.now();
    if (animation) animation.start += last - sleptAt;
    audio.wake();
    media.wake();
    if (resumeCamera && !cam.active && !$("camera").hidden) cam.toggle();
    frameId = requestAnimationFrame(render);
  }
  $("standby").onclick = () => standby();
  $("wake").onclick = wake;
  screen.oncancel = (event) => { event.preventDefault(); wake(); };
  window.addEventListener("keydown", (event) => {
    if (!sleeping) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat && [" ", "Enter", "Escape"].includes(event.key)) wake();
  }, true);
  function restoreStandby() {
    if (studio) return;
    let state;
    try { state = JSON.parse(sessionStorage.getItem(standbyKey)); } catch {}
    if (!state || ![0,1,2,3,4,RIDER,5,6].includes(state.mode)) return;
    phase = mode = goal = state.mode;
    wanted = offset = clamp(state.wanted | 0, 0, cards.length - 1);
    giftIndex = clamp(state.giftIndex | 0, 0, gifts.length - 1);
    playing = !!state.playing;
    turn = Number(state.turn) || 0;
    zoom = clamp(Number(state.zoom) || 1, 0.68, 1.26);
    elapsed = Number(state.elapsed) || 0;
    if (mode >= RIDER) prepareGift();
    if (mode === RIDER) riderRemaining = Infinity;
    audio.stage(mode);
    labels();
    standby(state.resumeCamera === true);
    return true;
  }
  function render(now) {
    if (sleeping) return;
    const elapsedFrame = Math.min(0.4, (now - last) / 1000);
    const dt = Math.min(0.07, elapsedFrame);
    last = now;
    if (!document.hidden) sceneClock += dt;
    const time = reduced ? 0 : sceneClock;
    if (!document.hidden && !ui.paused && (goal === RIDER || mode === RIDER))
      riderSeconds += Math.min(0.1, elapsedFrame);
    clock(elapsedFrame);
    if (animation) {
      const winter = mode === 1 && goal === 2;
      if (winter || goal === RIDER || (goal === 5 && mode === RIDER)) {
        if (!document.hidden && !ui.paused)
          animation.played =
            (animation.played || 0) + Math.min(120, Math.max(0, now - animation.start));
        animation.start = now;
      }
      const elapsed = clamp((animation.played ?? now - animation.start) / animation.duration);
      const a = animation.page ? mix(animation.unfold * 0.19, 1, elapsed) : elapsed;
      if (winter && !animation.rise && a >= snowMs / (snowMs + TREE_RISE)) {
        audio.chime([66, 69, 74, 78, 81, 85, 90]);
        animation.rise = true;
      }
      phase = winter
        ? winterPhase(a * (snowMs + TREE_RISE), snowMs)
        : mix(animation.from, goal, animation.from < 2 || mode === RIDER ? a : ease(a));
      // Carry the partial melt into the full configured snowfall time.
      if (winter && phase < 1.6 && animation.unfold)
        phase = mix(animation.from, 1.6, (phase - 1) / 0.6);
      if (animation.page) {
        giftVeil = Math.sin(a * Math.PI) ** 2;
        if (a >= 0.5 && !animation.changed) {
          animation.changed = true;
          giftIndex++;
          prepareGift();
        }
      }
      if (a === 1) {
        giftVeil = 0;
        arrive();
      }
    } else if (mode === 2 || mode === 3) {
      if (grip !== null && now - gripTime > 420) grip = null;
      phase = mix(phase, grip ?? mode, 1 - Math.exp(-dt * 7));
      if (Math.abs(phase - mode) < 0.002) phase = mode;
      if (mode === 2 && !pressed && !reduced && grip === null) turn += dt * 0.115;
    }
    if (!pressed && !ui.paused && !document.hidden) {
      offset = reduced ? wanted : advanceSky(offset, wanted, dt);
    }
    if (!document.hidden && !ui.paused) previewOpening = Math.min(1, previewOpening + dt / 1.65);
    const amount = animation || pressed || ui.paused ? 0 : cam.spread;
    unfold = mix(unfold, amount, 1 - Math.exp(-dt * 16));
    if (unfold < 0.002) unfold = 0;
    const veil = mode === 6 && unfold && !reduced ? Math.sin(0.19 * unfold * Math.PI) ** 2 : giftVeil;
    drawScene(time, now, unfoldingPhase(), veil);
    frameId = requestAnimationFrame(render);
  }
  function drawScene(time, now, phase, veil) {
    const distance = Math.abs(offset - Math.round(offset));
    exposure =
      (reduced ? 1 : Math.min(previewOpening, 1 - 2 * distance)) * progress(phase, 2.16, 3);
    if (now - pointTime > 850 && !pressed) clearStaticPoint();
    const visible = 1 - ease(phase / 0.3);
    const crack = $("crack");
    if (opening || (mode === 0 && unfold)) {
      // Only the seal cracks before release. Rendering the paper particles
      // early would put a second, unrotated envelope behind the cover.
      const tear = reduced ? 0 : (opening ? animation.unfold : unfold) * 0.9;
      const progress = ease(mix(tear, 1, clamp(phase / 0.15)));
      crack.style.opacity = progress * (1 - ease((phase - 0.17) / 0.14));
      crack.style.strokeDashoffset = 1 - progress;
    } else crack.style.opacity = 0;
    art.style.opacity = visible;
    $("title").style.opacity = 1 - ease(phase / 0.19);
    crack.style.transform = art.style.transform =
      "translate(-50%,-50%) translateY(" +
      U * (16 + Math.sin(time * 1.25) * 6) +
      "px) perspective(900px) rotateY(" +
      tilt * 6 +
      "deg) rotate(" +
      -4 * visible +
      "deg) scale(" +
      (1 + phase * 0.08) +
      ")";
    stage.style.cursor = animation ? "default" : mode === 2 ? "grab" : "pointer";
    layoutPhotos(time, phase);
    finale(phase, veil);
    air(time, now, phase);
    if (phase > 0 || opening)
      engine.paint(
        phase,
        time,
        turn,
        zoom,
        offset,
        finger,
        frame,
        manualVisit && phase < 5 ? null : painting,
        veil,
        reduced ? null : riderSeconds,
        exposure,
        (H / 2 - skyFrame[2]) / U,
      );
    else if (lastPhase) engine.paint(0, time, turn, zoom, offset, finger, frame, null, 0);
    const origin = mode === 0 ? 26 : mode === 2 ? -314 * zoom : mode === 5 ? -116 : 0;
    cam.paint(now, !ui.hintsVisible, reduced, unfold, H / 2 + origin * U);
    movies.frame(now);
    lastPhase = phase;
  }
  let lastPhase = 0;
  function setCover(data) {
    setLanguage(data.language);
    if (!studio) ui.restoreHints();
    document.title = [t("雪落成信"), data.heading].filter(Boolean).join(" · ");
    const title = $("title");
    title.setAttribute("aria-label", data.heading);
    title.getContext("2d").clearRect(0, 0, title.width, title.height);
    title.getContext("2d").drawImage(data.art.heading, 0, 0);
    art.setAttribute("aria-label", data.inscription);
  }
  async function init() {
    resize();
    window.addEventListener("resize", resize);
    story = await loadStory();
    if (!story.photos?.length || !story.letter?.join("").trim())
      throw new Error("story.json needs photos and letter text");
    setCover(story);
    envelope(art, story.art.inscription);
    syncPages(true);
    const model = new Image();
    model.src = modelUrl;
    await model.decode();
    try {
      engine = particles($("magic"), art, story.art.body, model, editor?.viewportWidth);
    } catch (error) {
      console.warn("WebGL unavailable", error);
      engine = simplePlayer();
    }
    engine.resize(W, H, U);
    ready = true;
    $("standby").disabled = false;
    if (restoreStandby()) return;
    if (studio) {
      editor.connect(preview);
    } else {
      const preview = new URLSearchParams(location.search).get("preview");
      if (preview === "album") {
        previewOpening = 0;
        phase = mode = goal = 3;
        playing = false;
        labels();
      } else if (preview === "tree") {
        phase = mode = goal = 2;
        labels();
      } else if (preview === "snow") {
        phase = mode = goal = 1;
        labels();
        act();
      } else if (preview === "santa") previewRider();
      else labels();
    }
    frameId = requestAnimationFrame(render);
  }
  function syncPages(rebuild) {
    gifts = giftsFrom(story);
    snowMs = snowfallMs(story.snowSeconds);
    slideSeconds = playbackSeconds(story);
    if (!rebuild) {
      cards.forEach((card, i) => (card.firstChild.alt = story.photos[i][1]));
      return;
    }
    $("track").replaceChildren();
    $("photos").replaceChildren();
    segments = story.photos.map(() => {
      const i = document.createElement("i");
      $("track").append(i);
      return i;
    });
    cards = story.photos.map(([id, title], i) => {
      const el = document.createElement("button"),
        img = new Image();
      el.className = "photo";
      el.dataset.id = i;
      el.style.display = "none";
      img.src = id;
      img.alt = title;
      img.onerror = () => {
        el.disabled = true;
        toast(t("无法读取相册照片"), 5500);
      };
      el.append(img);
      el.onclick = (e) => {
        if (!e.detail) choose(i);
      };
      $("photos").append(el);
      return el;
    });
  }
  function preview({ story: next, scene, photo, gift }) {
    const repaint = story.art.inscription !== next.art.inscription;
    if (story.language !== next.language || story.art.heading !== next.art.heading || repaint)
      setCover(next);
    const rewrite = story.art.body !== next.art.body;
    const rebuild =
      story.photos.length !== next.photos.length ||
      next.photos.some((p, i) => p[0] !== story.photos[i][0]);
    if (repaint) {
      art.width = 1200;
      envelope(art, next.art.inscription);
    }
    if (repaint || rewrite) engine.updateText(rewrite ? next.art.body : null, repaint ? art : null);
    story = next;
    syncPages(rebuild);
    animation = pressed = grip = null;
    pointers.clear();
    clearCursor();
    opening = ending = manualVisit = armed = playing = false;
    giftVeil = elapsed = 0;
    zoom = 1;
    riderSeconds = 0;
    previewOpening = 1;
    phase = mode = goal = scene;
    wanted = offset = scene === 3 ? Math.min(photo, cards.length - 1) : 0;
    giftIndex = scene === 6 ? Math.min(gift, gifts.length - 1) : 0;
    cards.forEach((el) => (el.style.display = "none"));
    if (scene >= 5) prepareGift();
    else media.clear();
    audio.stage(mode);
    labels();
    if (scene === 1 && next.runSnow) act();
  }
  // A readable slideshow on devices where the browser disables WebGL 2.
  function simplePlayer() {
    const layer = document.createElement("div");
    layer.className = "simple";
    stage.append(layer);
    $("magic").hidden = true;
    if ($("debugToggle")) $("debugToggle").hidden = true;
    document.documentElement.classList.add("simple-mode");
    $("camera").hidden = $("camSettings").hidden = $("recMenu").hidden = true;
    toast(t("当前浏览器使用简洁播放模式"), 4000);
    let key;
    return {
      resize() {},
      updateText() {
        key = null;
      },
      paint(s) {
        const n = Math.round(s);
        const image = isAlbum(n)
          ? cards[wanted].firstChild.src
          : n === 6 && !$("giftImage").hidden
            ? $("giftImage").src
            : "";
        const label = n === 1 ? story.letter.join("\n") : n === 2 ? "🎄" : n === 5 ? "🎁" : "";
        if (key === image + label) return;
        key = image + label;
        layer.textContent = label;
        layer.style.fontSize = n === 1 ? "min(4vw,5vh)" : "16vh";
        if (image) {
          const img = new Image();
          img.src = image;
          layer.append(img);
        }
      },
    };
  }
  init().catch((e) => {
    console.error(e);
    toast(t("未能载入，请检查浏览器 WebGL 支持和网页资源后刷新"), 0);
  });
}
