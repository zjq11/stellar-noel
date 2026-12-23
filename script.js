(() => {
  "use strict";

  const canvas = document.getElementById("starScene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const igniteButton = document.getElementById("igniteButton");
  const igniteLabel = igniteButton.querySelector(".button-label");
  const soundButton = document.getElementById("soundButton");
  const soundLabel = soundButton.querySelector(".sound-label");
  const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const TAU = Math.PI * 2;
  const palette = {
    warm: "#ffe0ad",
    gold: "#f4bd6d",
    amber: "#e79a50",
    ivory: "#fff7e6",
    ice: "#b8e5e2",
    mint: "#b9f2da",
  };
  const rgb = {
    warm: [255, 224, 173],
    gold: [244, 189, 109],
    amber: [231, 154, 80],
    ivory: [255, 247, 230],
    ice: [184, 229, 226],
    mint: [185, 242, 218],
  };

  function mulberry32(seed) {
    return function random() {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const random = mulberry32(20261225);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (start, end, amount) => start + (end - start) * amount;
  const smoothstep = (value) => value * value * (3 - 2 * value);

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let reducedMotion = reduceMotionQuery.matches;
  let view = {};
  let backgroundGradient = null;
  let glowSprites = {};
  let backgroundStars = [];
  let milkyStars = [];
  let treeStars = [];
  let garlands = [];
  let motes = [];
  let shootingStars = [];
  let bursts = [];
  let shockwaves = [];

  const state = {
    time: 0,
    intro: reducedMotion ? 1 : 0,
    spin: 0.55,
    spinVelocity: 0.065,
    dragging: false,
    dragPointerId: null,
    dragLastX: 0,
    dragLastY: 0,
    dragDistance: 0,
    dragStartedAt: 0,
    pointerX: 0,
    pointerY: 0,
    smoothPointerX: 0,
    smoothPointerY: 0,
    wishBoost: 0,
    wishTarget: 0,
    ignited: false,
    lastFrame: 0,
    nextShootingStar: 4.2,
    lastTouch: 0,
  };

  function makeGlowSprite(color, rays = false) {
    const sprite = document.createElement("canvas");
    sprite.width = 96;
    sprite.height = 96;
    const brush = sprite.getContext("2d");
    const [r, g, b] = color;
    const center = 48;
    const halo = brush.createRadialGradient(center, center, 0, center, center, center);
    halo.addColorStop(0, "rgba(255,255,255,1)");
    halo.addColorStop(0.1, `rgba(${r},${g},${b},1)`);
    halo.addColorStop(0.27, `rgba(${r},${g},${b},0.66)`);
    halo.addColorStop(0.58, `rgba(${r},${g},${b},0.15)`);
    halo.addColorStop(1, `rgba(${r},${g},${b},0)`);
    brush.fillStyle = halo;
    brush.fillRect(0, 0, 96, 96);

    if (rays) {
      brush.globalCompositeOperation = "lighter";
      const horizontal = brush.createLinearGradient(3, 0, 93, 0);
      horizontal.addColorStop(0, `rgba(${r},${g},${b},0)`);
      horizontal.addColorStop(0.5, `rgba(${r},${g},${b},0.72)`);
      horizontal.addColorStop(1, `rgba(${r},${g},${b},0)`);
      brush.fillStyle = horizontal;
      brush.fillRect(3, 47.2, 90, 1.6);

      const vertical = brush.createLinearGradient(0, 3, 0, 93);
      vertical.addColorStop(0, `rgba(${r},${g},${b},0)`);
      vertical.addColorStop(0.5, `rgba(${r},${g},${b},0.64)`);
      vertical.addColorStop(1, `rgba(${r},${g},${b},0)`);
      brush.fillStyle = vertical;
      brush.fillRect(47.2, 3, 1.6, 90);
    }

    return sprite;
  }

  function buildSprites() {
    glowSprites = {};
    Object.keys(rgb).forEach((name) => {
      glowSprites[name] = makeGlowSprite(rgb[name], false);
      glowSprites[`${name}-ray`] = makeGlowSprite(rgb[name], true);
    });
  }

  function buildBackground() {
    backgroundStars = [];
    milkyStars = [];
    const starCount = width < 600 ? 300 : 470;

    for (let i = 0; i < starCount; i += 1) {
      const toneRoll = random();
      const tone = toneRoll > 0.8 ? "ice" : toneRoll > 0.55 ? "warm" : toneRoll > 0.12 ? "ivory" : "gold";
      backgroundStars.push({
        x: random(),
        y: random() * 0.94,
        size: 0.7 + Math.pow(random(), 4) * 3.1,
        alpha: 0.26 + random() * 0.68,
        phase: random() * TAU,
        speed: 0.35 + random() * 1.25,
        tone,
        ray: random() > 0.94,
        drift: (random() - 0.5) * 2.4,
      });
    }

    for (let i = 0; i < 230; i += 1) {
      const spread = (random() + random() + random() - 1.5) * 0.16;
      const along = random();
      milkyStars.push({
        x: along,
        y: 0.72 - along * 0.47 + spread,
        size: 0.55 + random() * 1.15,
        alpha: 0.12 + random() * 0.38,
        phase: random() * TAU,
        speed: 0.25 + random() * 0.6,
        tone: random() > 0.48 ? "ice" : "ivory",
      });
    }
  }

  function buildTree() {
    treeStars = [];
    garlands = [];

    const strandCount = width < 600 ? 7 : 9;
    const pointsPerStrand = width < 600 ? 40 : 52;
    const turns = 3.15;
    const strandPalette = ["gold", "ice", "warm", "mint"];

    for (let strand = 0; strand < strandCount; strand += 1) {
      const points = [];
      const tone = strandPalette[strand % strandPalette.length];
      const offset = (strand / strandCount) * TAU;

      for (let i = 0; i <= pointsPerStrand; i += 1) {
        const progress = i / pointsPerStrand;
        const t = 0.025 + progress * 0.955;
        const theta = offset + progress * turns * TAU;
        const radial = 1.025 + Math.sin(progress * 28 + strand) * 0.018;
        const point = {
          t,
          theta,
          radial,
          size: 5.2 + (i % 7 === 0 ? 4.8 : random() * 2.3),
          phase: random() * TAU,
          speed: 0.9 + random() * 1.2,
          alpha: i % 5 === 0 ? 0.98 : 0.56 + random() * 0.28,
          tone,
          large: i % 7 === 0,
        };
        points.push(point);
        treeStars.push({ ...point, garland: true });
      }

      garlands.push({ points, tone });
    }

    const volumeCount = width < 600 ? 560 : 860;
    const volumePalette = ["ivory", "warm", "ice", "gold", "ivory", "ice", "mint"];
    for (let i = 0; i < volumeCount; i += 1) {
      const t = 0.02 + Math.pow(random(), 0.92) * 0.97;
      const theta = random() * TAU;
      const roll = random();
      const radial = roll < 0.68 ? 0.84 + random() * 0.18 : 0.22 + random() * 0.64;
      const toneIndex = Math.floor(Math.pow(random(), 0.72) * volumePalette.length);
      const sizeRoll = random();

      treeStars.push({
        t,
        theta,
        radial,
        size: sizeRoll > 0.965 ? 7.5 + random() * 4.5 : 3.2 + Math.pow(random(), 1.8) * 4.3,
        phase: random() * TAU,
        speed: 0.42 + random() * 1.75,
        alpha: 0.32 + random() * 0.62,
        tone: volumePalette[toneIndex],
        garland: false,
        large: sizeRoll > 0.965,
        ray: sizeRoll > 0.986,
      });
    }

    const topOrnaments = 52;
    for (let i = 0; i < topOrnaments; i += 1) {
      const t = 0.04 + random() * 0.92;
      const theta = random() * TAU;
      treeStars.push({
        t,
        theta,
        radial: 1.06 + random() * 0.05,
        size: 9 + random() * 8,
        phase: random() * TAU,
        speed: 0.75 + random() * 1.1,
        alpha: 0.8 + random() * 0.2,
        tone: i % 4 === 0 ? "gold" : i % 4 === 1 ? "ice" : i % 4 === 2 ? "warm" : "amber",
        garland: false,
        large: true,
        ray: i % 9 === 0,
      });
    }
  }

  function buildMotes() {
    motes = [];
    const count = width < 600 ? 42 : 74;
    for (let i = 0; i < count; i += 1) {
      motes.push({
        x: random(),
        y: random(),
        size: 3 + Math.pow(random(), 2) * 7,
        speed: 0.012 + random() * 0.025,
        drift: (random() - 0.5) * 0.012,
        phase: random() * TAU,
        sway: 14 + random() * 30,
        alpha: 0.16 + random() * 0.42,
        tone: random() > 0.6 ? "ice" : random() > 0.35 ? "ivory" : "gold",
      });
    }
  }

  function updateView() {
    const stacked = width <= 960 && height >= width * 1.05;
    if (stacked) {
      const treeHeight = Math.min(height * 0.39, 430, width * 0.78);
      const topY = Math.max(68, height * 0.07);
      view = {
        stacked: true,
        treeX: width * 0.5,
        topY,
        baseY: topY + treeHeight,
        treeHeight,
        spread: treeHeight * 0.35,
        horizonY: topY + treeHeight,
      };
    } else {
      const treeHeight = Math.min(height * 0.78, 790);
      const baseY = height * 0.87;
      const spread = Math.min(treeHeight * 0.355, width * 0.205);
      view = {
        stacked: false,
        treeX: width * (width < 1120 ? 0.725 : 0.732),
        topY: baseY - treeHeight,
        baseY,
        treeHeight,
        spread,
        horizonY: height * 0.845,
      };
    }
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    updateView();
    buildBackground();
    backgroundGradient = ctx.createLinearGradient(0, 0, 0, height);
    backgroundGradient.addColorStop(0, "#020708");
    backgroundGradient.addColorStop(0.42, "#061417");
    backgroundGradient.addColorStop(0.76, "#091717");
    backgroundGradient.addColorStop(1, "#060d0d");
  }

  function drawMilkyWay(time) {
    const parallaxX = state.smoothPointerX * 13;
    const parallaxY = state.smoothPointerY * 8;
    ctx.save();
    ctx.translate(width * 0.63 + parallaxX, height * 0.33 + parallaxY);
    ctx.rotate(-0.56);

    const bandHeight = Math.max(120, height * 0.17);
    const band = ctx.createLinearGradient(0, -bandHeight, 0, bandHeight);
    band.addColorStop(0, "rgba(80, 145, 142, 0)");
    band.addColorStop(0.38, "rgba(92, 147, 142, 0.035)");
    band.addColorStop(0.52, "rgba(211, 190, 142, 0.075)");
    band.addColorStop(0.68, "rgba(84, 136, 141, 0.04)");
    band.addColorStop(1, "rgba(70, 120, 128, 0)");
    ctx.fillStyle = band;
    ctx.fillRect(-width, -bandHeight, width * 2, bandHeight * 2);

    ctx.globalCompositeOperation = "lighter";
    milkyStars.forEach((star) => {
      const x = (star.x - 0.5) * width * 1.35 + parallaxX * 0.25;
      const y = (star.y - 0.52) * height * 1.2 + parallaxY * 0.25;
      const twinkle = 0.68 + Math.sin(time * star.speed + star.phase) * 0.32;
      const [r, g, b] = rgb[star.tone];
      ctx.fillStyle = `rgba(${r},${g},${b},${star.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(x, y, star.size, 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawBackgroundStars(time) {
    const motion = reducedMotion ? 0.15 : 1;
    const shiftX = -state.smoothPointerX * 8;
    const shiftY = -state.smoothPointerY * 5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    backgroundStars.forEach((star) => {
      const driftX = Math.sin(time * 0.07 + star.phase) * star.drift * motion;
      const x = star.x * width + shiftX * (0.5 + star.size * 0.16) + driftX;
      const y = star.y * height + shiftY * (0.5 + star.size * 0.16);
      const twinkle = smoothstep(0.5 + 0.5 * Math.sin(time * star.speed + star.phase));
      const alpha = star.alpha * (0.3 + twinkle * 0.7);
      const sprite = glowSprites[`${star.tone}${star.ray ? "-ray" : ""}`];
      const drawSize = star.ray ? star.size * 8.5 : 4.5 + star.size * 4.1;

      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
    });

    ctx.restore();
  }

  function drawDistantRidge(points, baseY, fillStyle, strokeStyle, time) {
    void time;
    ctx.beginPath();
    ctx.moveTo(-20, height + 20);
    ctx.lineTo(-20, baseY);

    for (let i = 0; i < points.length; i += 1) {
      const point = points[i];
      const x = point.x * width;
      const y = baseY - point.height * (view.treeHeight + 70);
      if (i === 0) {
        ctx.lineTo(x, y);
      } else {
        const previous = points[i - 1];
        const previousX = previous.x * width;
        const previousY = baseY - previous.height * (view.treeHeight + 70);
        const midX = (previousX + x) / 2;
        ctx.bezierCurveTo(midX, previousY, midX, y, x, y);
      }
    }

    ctx.lineTo(width + 20, baseY);
    ctx.lineTo(width + 20, height + 20);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, baseY);
    points.forEach((point, index) => {
      const x = point.x * width;
      const y = baseY - point.height * (view.treeHeight + 70);
      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        const previous = points[index - 1];
        const previousX = previous.x * width;
        const previousY = baseY - previous.height * (view.treeHeight + 70);
        const midX = (previousX + x) / 2;
        ctx.bezierCurveTo(midX, previousY, midX, y, x, y);
      }
    });
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawLandscape() {
    const horizon = view.horizonY;
    const bottomGradient = ctx.createLinearGradient(0, horizon - 80, 0, height);
    bottomGradient.addColorStop(0, "rgba(6, 17, 18, 0)");
    bottomGradient.addColorStop(0.32, "rgba(4, 12, 13, 0.72)");
    bottomGradient.addColorStop(1, "rgba(2, 7, 8, 0.98)");

    const farRidge = [
      { x: -0.15, height: 0.05 },
      { x: 0.03, height: 0.15 },
      { x: 0.16, height: 0.075 },
      { x: 0.34, height: 0.161 },
      { x: 0.51, height: 0.09 },
      { x: 0.68, height: 0.14 },
      { x: 0.86, height: 0.055 },
      { x: 1.08, height: 0.12 },
    ];
    const nearRidge = [
      { x: -0.15, height: 0.015 },
      { x: 0.08, height: 0.074 },
      { x: 0.26, height: 0.035 },
      { x: 0.43, height: 0.094 },
      { x: 0.62, height: 0.038 },
      { x: 0.81, height: 0.082 },
      { x: 0.96, height: 0.022 },
      { x: 1.12, height: 0.06 },
    ];

    drawDistantRidge(
      farRidge,
      horizon + view.treeHeight * 0.035,
      "rgba(7, 22, 23, 0.78)",
      "rgba(166, 199, 188, 0.11)",
      state.time,
    );
    drawDistantRidge(
      nearRidge,
      horizon + view.treeHeight * 0.07,
      "rgba(3, 11, 12, 0.98)",
      "rgba(196, 214, 196, 0.08)",
      state.time,
    );

    ctx.fillStyle = bottomGradient;
    ctx.fillRect(0, horizon - 60, width, height - horizon + 60);

    ctx.save();
    ctx.translate(view.treeX, view.baseY + view.treeHeight * 0.025);
    ctx.scale(1, 0.28 + view.treeHeight * 0.00025);
    const groundGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, view.spread * 2.3);
    const glowStrength = 0.12 + state.wishBoost * 0.09;
    groundGlow.addColorStop(0, `rgba(241, 173, 89, ${glowStrength})`);
    groundGlow.addColorStop(0.36, `rgba(209, 140, 70, ${glowStrength * 0.35})`);
    groundGlow.addColorStop(1, "rgba(179, 116, 54, 0)");
    ctx.fillStyle = groundGlow;
    ctx.beginPath();
    ctx.arc(0, 0, view.spread * 2.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function projectPoint(point, rotation, offsetX, offsetY) {
    const angle = point.theta + rotation;
    const coneRadius = view.spread * Math.pow(point.t, 1.11) * point.radial;
    const x = view.treeX + Math.cos(angle) * coneRadius;
    const z = Math.sin(angle) * point.radial;
    const depthScale = 1 + z * 0.145;
    const y = view.topY + point.t * view.treeHeight + z * view.spread * 0.07;
    return {
      x: x + offsetX * (0.4 + point.t * 0.5),
      y: y + offsetY * (0.22 + point.t * 0.3),
      z,
      depthScale,
    };
  }

  function applyTreeTransform(point, rotation, offsetX, offsetY) {
    const projected = projectPoint(point, rotation, offsetX, offsetY);
    projected.x = view.treeX + (projected.x - view.treeX) * projected.depthScale;
    return projected;
  }

  function drawGarlands(rotation, offsetX, offsetY, brightness, front, time) {
    ctx.lineCap = "round";
    garlands.forEach((garland, garlandIndex) => {
      const [r, g, b] = rgb[garland.tone];
      ctx.beginPath();
      let drawing = false;
      garland.points.forEach((point) => {
        const projected = applyTreeTransform(point, rotation, offsetX, offsetY);
        const pointIsFront = projected.z >= 0;
        if (pointIsFront === front) {
          if (!drawing) {
            ctx.moveTo(projected.x, projected.y);
          } else {
            ctx.lineTo(projected.x, projected.y);
          }
          drawing = true;
        } else {
          drawing = false;
        }
      });

      const shimmer = 0.78 + Math.sin(time * 0.7 + garlandIndex * 0.9) * 0.22;
      ctx.strokeStyle = `rgba(${r},${g},${b},${(front ? 0.17 : 0.055) * brightness * shimmer})`;
      ctx.lineWidth = front ? 0.85 : 0.65;
      ctx.stroke();
    });
  }

  function drawTreeStar(point, rotation, offsetX, offsetY, brightness, front, time, intro) {
    const projected = applyTreeTransform(point, rotation, offsetX, offsetY);
    if ((projected.z >= 0) !== front) {
      return;
    }

    const depthAlpha = lerp(0.43, 1, (projected.z + 1) * 0.5);
    const twinkle = 0.72 + 0.28 * Math.sin(time * point.speed + point.phase);
    const introSettle = 0.82 + intro * 0.18;
    const alpha = clamp(point.alpha * depthAlpha * twinkle * brightness * introSettle, 0, 1);
    const tone = point.ray ? `${point.tone}-ray` : point.tone;
    const size = point.size * (0.82 + projected.z * 0.1) * (0.82 + intro * 0.2);
    const sprite = glowSprites[tone];

    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, projected.x - size / 2, projected.y - size / 2, size, size);
  }

  function drawTopStar(time, intro, offsetX, offsetY) {
    const x = view.treeX + offsetX * 0.22;
    const y = view.topY - Math.max(7, view.spread * 0.035) + offsetY * 0.1;
    const pulse = 0.9 + Math.sin(time * 1.8) * 0.1;
    const size = (view.spread * 1.05 + 30) * pulse * (0.64 + intro * 0.36);
    const rotation = time * 0.07;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.9 * (0.58 + intro * 0.42);
    ctx.drawImage(glowSprites.warm, -size / 2, -size / 2, size, size);

    ctx.rotate(rotation);
    const longRay = view.spread * (0.55 + intro * 0.22) * pulse;
    const shortRay = longRay * 0.48;
    const rayGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, longRay * 1.15);
    rayGradient.addColorStop(0, "rgba(255, 247, 225, 0.96)");
    rayGradient.addColorStop(0.18, "rgba(255, 211, 142, 0.82)");
    rayGradient.addColorStop(0.55, "rgba(244, 180, 98, 0.2)");
    rayGradient.addColorStop(1, "rgba(244, 180, 98, 0)");
    ctx.fillStyle = rayGradient;

    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * TAU;
      const length = i % 2 === 0 ? longRay : shortRay;
      const inner = i % 2 === 0 ? 3.2 : 2.2;
      const px = Math.cos(angle) * length;
      const py = Math.sin(angle) * length;
      const nx = Math.cos(angle + Math.PI / 2) * inner;
      const ny = Math.sin(angle + Math.PI / 2) * inner;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
      ctx.lineTo(nx, ny);
    }
    ctx.closePath();
    ctx.fill();

    ctx.rotate(-rotation * 2.1);
    ctx.globalAlpha = 0.94;
    const core = Math.max(15, view.spread * 0.13) * (0.76 + intro * 0.24);
    ctx.drawImage(glowSprites["ivory-ray"], -core, -core, core * 2, core * 2);
    ctx.restore();
  }

  function drawTree(time) {
    const intro = reducedMotion ? 1 : smoothstep(clamp(state.intro, 0, 1));
    const ambient = 0.74 + intro * 0.26;
    const brightness = ambient + state.wishBoost * 0.28;
    const motion = reducedMotion ? 0.18 : 1;
    const rotation = state.spin + state.time * 0.058 * motion;
    const offsetX = state.smoothPointerX * 10 * motion;
    const offsetY = state.smoothPointerY * 6 * motion;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    drawGarlands(rotation, offsetX, offsetY, brightness * (0.58 + intro * 0.42), false, time);
    ctx.globalAlpha = 1;
    treeStars.forEach((star) => {
      if (!star.garland) {
        drawTreeStar(star, rotation, offsetX, offsetY, brightness, false, time, intro);
      }
    });
    treeStars.forEach((star) => {
      if (star.garland) {
        drawTreeStar(star, rotation, offsetX, offsetY, brightness, false, time, intro);
      }
    });

    drawGarlands(rotation, offsetX, offsetY, brightness * (0.58 + intro * 0.42), true, time);
    ctx.globalAlpha = 1;
    treeStars.forEach((star) => {
      if (!star.garland) {
        drawTreeStar(star, rotation, offsetX, offsetY, brightness, true, time, intro);
      }
    });
    treeStars.forEach((star) => {
      if (star.garland) {
        drawTreeStar(star, rotation, offsetX, offsetY, brightness, true, time, intro);
      }
    });

    // A quiet luminous core gives the cone depth without hiding the individual stars.
    const coreGradient = ctx.createRadialGradient(
      view.treeX,
      view.topY + view.treeHeight * 0.6,
      0,
      view.treeX,
      view.topY + view.treeHeight * 0.6,
      view.spread * 1.5,
    );
    coreGradient.addColorStop(0, `rgba(243, 183, 97, ${0.055 * brightness * intro})`);
    coreGradient.addColorStop(0.5, `rgba(120, 189, 179, ${0.026 * brightness * intro})`);
    coreGradient.addColorStop(1, "rgba(24, 72, 70, 0)");
    ctx.fillStyle = coreGradient;
    ctx.beginPath();
    ctx.arc(
      view.treeX,
      view.topY + view.treeHeight * 0.6,
      view.spread * 1.5,
      0,
      TAU,
    );
    ctx.fill();

    ctx.restore();
    drawTopStar(time, intro, offsetX, offsetY);
  }

  function spawnShootingStar(origin = null) {
    if (shootingStars.length > 5) {
      return;
    }

    let x;
    let y;
    let vx;
    let vy;
    let tone;

    if (origin) {
      const angle = -1.25 + (random() - 0.5) * 1.4;
      const speed = 230 + random() * 190;
      x = origin.x;
      y = origin.y;
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed;
      tone = random() > 0.42 ? "warm" : "ice";
    } else {
      x = width * (0.48 + random() * 0.48);
      y = height * (0.03 + random() * 0.25);
      vx = -(210 + random() * 180);
      vy = 115 + random() * 80;
      tone = random() > 0.5 ? "warm" : "ice";
    }

    shootingStars.push({
      x,
      y,
      vx,
      vy,
      life: 0,
      maxLife: 0.95 + random() * 0.55,
      length: 0.12 + random() * 0.05,
      size: 11 + random() * 8,
      tone,
    });
  }

  function spawnBurst(originX, originY, count = 42) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * TAU;
      const speed = 28 + Math.pow(random(), 1.6) * 205;
      bursts.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.9 + random() * 1.3,
        size: 5 + random() * 10,
        tone: random() > 0.6 ? "ice" : random() > 0.35 ? "warm" : "gold",
      });
    }
  }

  function celebrate(origin = null) {
    const starX = view.treeX;
    const starY = view.topY - Math.max(7, view.spread * 0.035);
    const burstOrigin = origin || { x: starX, y: starY };
    const count = reducedMotion ? 20 : 48;

    spawnBurst(burstOrigin.x, burstOrigin.y, count);
    shockwaves.push({
      x: burstOrigin.x,
      y: burstOrigin.y,
      life: 0,
      maxLife: 1.35,
      radius: 8,
      maxRadius: Math.max(view.spread * 2.2, 210),
    });
    spawnShootingStar({ x: starX, y: starY });
    if (!reducedMotion) {
      spawnShootingStar({ x: starX, y: starY });
      spawnShootingStar({ x: width * 0.67, y: height * 0.14 });
    }
  }

  function drawShootingStars(dt) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
      const star = shootingStars[i];
      star.life += dt;
      star.x += star.vx * dt;
      star.y += star.vy * dt;

      if (star.life >= star.maxLife) {
        shootingStars.splice(i, 1);
        continue;
      }

      const progress = star.life / star.maxLife;
      const alpha = Math.sin(progress * Math.PI);
      const tailX = star.x - star.vx * star.length;
      const tailY = star.y - star.vy * star.length;
      const [r, g, b] = rgb[star.tone];
      const gradient = ctx.createLinearGradient(tailX, tailY, star.x, star.y);
      gradient.addColorStop(0, `rgba(${r},${g},${b},0)`);
      gradient.addColorStop(0.7, `rgba(${r},${g},${b},${alpha * 0.55})`);
      gradient.addColorStop(1, `rgba(255,255,255,${alpha})`);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(star.x, star.y);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.drawImage(
        glowSprites[`${star.tone}-ray`],
        star.x - star.size / 2,
        star.y - star.size / 2,
        star.size,
        star.size,
      );
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function drawBursts(dt) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const drag = Math.pow(0.92, dt * 60);

    for (let i = bursts.length - 1; i >= 0; i -= 1) {
      const particle = bursts[i];
      particle.life += dt;
      if (particle.life >= particle.maxLife) {
        bursts.splice(i, 1);
        continue;
      }

      particle.vx *= drag;
      particle.vy = particle.vy * drag + 22 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;

      const progress = particle.life / particle.maxLife;
      const alpha = Math.pow(1 - progress, 1.35);
      const size = particle.size * (1 - progress * 0.35);
      const sprite = glowSprites[`${particle.tone}${progress < 0.45 ? "-ray" : ""}`];
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, particle.x - size / 2, particle.y - size / 2, size, size);
    }

    ctx.restore();
  }

  function drawShockwaves(dt) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const wave = shockwaves[i];
      wave.life += dt;
      if (wave.life >= wave.maxLife) {
        shockwaves.splice(i, 1);
        continue;
      }
      const progress = wave.life / wave.maxLife;
      const radius = lerp(wave.radius, wave.maxRadius, 1 - Math.pow(1 - progress, 2.2));
      const alpha = Math.pow(1 - progress, 2) * 0.36;
      ctx.strokeStyle = `rgba(255, 221, 166, ${alpha})`;
      ctx.lineWidth = lerp(1.6, 0.4, progress);
      ctx.beginPath();
      ctx.ellipse(wave.x, wave.y, radius, radius * 0.66, -0.15, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMotes(dt, time) {
    const motion = reducedMotion ? 0.12 : 1;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    motes.forEach((mote, index) => {
      mote.y += mote.speed * dt * motion;
      mote.x += mote.drift * dt * motion;
      if (mote.y > 1.08) {
        mote.y = -0.08;
        mote.x = random();
      }
      if (mote.x > 1.08) mote.x = -0.08;
      if (mote.x < -0.08) mote.x = 1.08;

      const sway = Math.sin(time * 0.35 + mote.phase + index) * mote.sway * motion;
      const x = mote.x * width + sway + state.smoothPointerX * 15;
      const y = mote.y * height + state.smoothPointerY * 7;
      const twinkle = 0.58 + Math.sin(time * 0.8 + mote.phase) * 0.42;
      ctx.globalAlpha = mote.alpha * twinkle;
      ctx.drawImage(glowSprites[mote.tone], x - mote.size / 2, y - mote.size / 2, mote.size, mote.size);
    });
    ctx.restore();
  }

  function updateState(dt) {
    state.time += dt;
    if (!reducedMotion) {
      state.intro = clamp(state.intro + dt / 2.2, 0, 1);
    }
    state.smoothPointerX += (state.pointerX - state.smoothPointerX) * Math.min(1, dt * 4.5);
    state.smoothPointerY += (state.pointerY - state.smoothPointerY) * Math.min(1, dt * 4.5);
    state.wishBoost += (state.wishTarget - state.wishBoost) * Math.min(1, dt * 1.8);

    if (state.ignited) {
      state.wishTarget = 0.5;
    }

    const baseVelocity = reducedMotion ? 0 : 0.065;
    if (!state.dragging) {
      state.spinVelocity += (baseVelocity - state.spinVelocity) * Math.min(1, dt * 1.2);
      state.spin += state.spinVelocity * dt;
    }

    state.nextShootingStar -= dt;
    if (state.nextShootingStar <= 0) {
      if (!reducedMotion) {
        spawnShootingStar();
      }
      state.nextShootingStar = (reducedMotion ? 13 : 5.5) + random() * 5;
    }
  }

  function render(dt) {
    const time = state.time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = backgroundGradient;
    ctx.fillRect(0, 0, width, height);

    drawMilkyWay(time);
    drawBackgroundStars(time);
    drawShootingStars(dt);
    drawLandscape();
    drawShockwaves(dt);
    drawTree(time);
    drawBursts(dt);
    drawMotes(dt, time);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  function frame(timestamp) {
    if (!state.lastFrame) {
      state.lastFrame = timestamp;
    }
    const dt = Math.min((timestamp - state.lastFrame) / 1000, 0.034);
    state.lastFrame = timestamp;
    updateState(dt);
    render(dt);
    window.requestAnimationFrame(frame);
  }

  function getCanvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    };
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === "mouse") {
      return;
    }
    state.dragging = true;
    state.dragPointerId = event.pointerId;
    state.dragLastX = event.clientX;
    state.dragLastY = event.clientY;
    state.dragDistance = 0;
    state.dragStartedAt = performance.now();
    state.spinVelocity = 0;
    canvas.classList.add("is-dragging");
    canvas.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (state.dragging && event.pointerId === state.dragPointerId) {
      const deltaX = event.clientX - state.dragLastX;
      const deltaY = event.clientY - state.dragLastY;
      const elapsed = Math.max(8, performance.now() - state.dragStartedAt);
      state.dragDistance += Math.abs(deltaX) + Math.abs(deltaY) * 0.35;
      state.spin += deltaX * 0.0062;
      state.spinVelocity = clamp((deltaX / elapsed) * 0.0062 * 1000, -2.8, 2.8);
      state.pointerX = clamp((event.clientX / width - 0.5) * 2, -1, 1);
      state.pointerY = clamp((event.clientY / height - 0.5) * 2, -1, 1);
      state.dragLastX = event.clientX;
      state.dragLastY = event.clientY;
      state.dragStartedAt = performance.now();
      return;
    }

    state.pointerX = clamp((event.clientX / width - 0.5) * 2, -1, 1);
    state.pointerY = clamp((event.clientY / height - 0.5) * 2, -1, 1);
  }

  function finishDrag(event) {
    if (!state.dragging || event.pointerId !== state.dragPointerId) {
      return;
    }
    const wasTap = state.dragDistance < 8;
    state.dragging = false;
    state.dragPointerId = null;
    canvas.classList.remove("is-dragging");
    canvas.releasePointerCapture?.(event.pointerId);

    if (wasTap) {
      const point = getCanvasPoint(event);
      const top = view.topY - 24;
      const bottom = view.baseY + 30;
      if (point.y >= top && point.y <= bottom) {
        igniteScene(point);
      }
    }
  }

  function igniteScene(origin = null) {
    const now = performance.now();
    if (now - state.lastTouch < 160) {
      return;
    }
    state.lastTouch = now;
    const firstIgnite = !state.ignited;
    state.ignited = true;
    state.wishBoost = Math.min(1, state.wishBoost + 0.72);
    state.wishTarget = 0.5;
    igniteButton.classList.add("is-lit");
    igniteButton.setAttribute("aria-pressed", "true");
    igniteLabel.textContent = firstIgnite ? "星光已点亮" : "再亮一点";
    celebrate(origin);
  }

  // A small Web Audio soundscape: soft D-major drone with sparse glass-like bell notes.
  class AmbientSoundscape {
    constructor() {
      this.audioContext = null;
      this.master = null;
      this.filter = null;
      this.playing = false;
      this.noteTimer = null;
      this.activeNodes = new Set();
      this.noteIndex = 0;
      this.notes = [587.33, 659.25, 739.99, 880, 987.77, 1108.73, 880, 739.99];
    }

    create() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        return false;
      }

      this.audioContext = new AudioContextClass();
      this.master = this.audioContext.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.audioContext.destination);

      this.filter = this.audioContext.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 2100;
      this.filter.Q.value = 0.35;
      this.filter.connect(this.master);

      const drone = [
        { frequency: 146.83, gain: 0.036, detune: -4, type: "sine" },
        { frequency: 220, gain: 0.024, detune: 5, type: "sine" },
        { frequency: 293.66, gain: 0.018, detune: -6, type: "triangle" },
        { frequency: 369.99, gain: 0.012, detune: 4, type: "sine" },
      ];

      drone.forEach((voice, index) => {
        const oscillator = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();
        const lfo = this.audioContext.createOscillator();
        const lfoGain = this.audioContext.createGain();

        oscillator.type = voice.type;
        oscillator.frequency.value = voice.frequency;
        oscillator.detune.value = voice.detune;
        gain.gain.value = voice.gain;

        lfo.frequency.value = 0.055 + index * 0.017;
        lfoGain.gain.value = voice.gain * 0.42;
        lfo.connect(lfoGain);
        lfoGain.connect(gain.gain);

        oscillator.connect(gain);
        gain.connect(this.filter);
        oscillator.start();
        lfo.start();
        this.activeNodes.add(oscillator);
        this.activeNodes.add(lfo);
      });

      return true;
    }

    async start() {
      if (!this.audioContext && !this.create()) {
        return false;
      }

      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume();
      }

      const now = this.audioContext.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.exponentialRampToValueAtTime(0.68, now + 2.2);
      this.playing = true;
      this.scheduleNote(700);
      return true;
    }

    stop() {
      if (!this.audioContext || !this.master) {
        return;
      }
      const now = this.audioContext.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      this.playing = false;
      window.clearTimeout(this.noteTimer);
      this.noteTimer = null;
    }

    scheduleNote(delay = 0) {
      window.clearTimeout(this.noteTimer);
      this.noteTimer = window.setTimeout(() => {
        if (!this.playing || !this.audioContext) {
          return;
        }
        this.playBell(this.notes[this.noteIndex % this.notes.length]);
        this.noteIndex += 1;
        this.scheduleNote(2300 + random() * 1700);
      }, delay);
    }

    playBell(frequency) {
      const now = this.audioContext.currentTime;
      const oscillator = this.audioContext.createOscillator();
      const overtone = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      const overtoneGain = this.audioContext.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      overtone.type = "sine";
      overtone.frequency.value = frequency * 2.01;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
      overtoneGain.gain.setValueAtTime(0.0001, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.017, now + 0.02);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

      oscillator.connect(gain);
      overtone.connect(overtoneGain);
      gain.connect(this.filter);
      overtoneGain.connect(this.filter);
      oscillator.start(now);
      overtone.start(now);
      oscillator.stop(now + 3.5);
      overtone.stop(now + 2.2);
    }

    async resumeIfNeeded() {
      if (this.playing && this.audioContext?.state === "suspended") {
        await this.audioContext.resume();
      }
    }

    async suspendIfNeeded() {
      if (this.playing && this.audioContext?.state === "running") {
        await this.audioContext.suspend();
      }
    }
  }

  const soundscape = new AmbientSoundscape();

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);
  canvas.addEventListener("pointerleave", () => {
    if (!state.dragging) {
      state.pointerX = 0;
      state.pointerY = 0;
    }
  });

  igniteButton.addEventListener("click", () => igniteScene());

  soundButton.addEventListener("click", async () => {
    if (soundscape.playing) {
      soundscape.stop();
      soundButton.classList.remove("is-playing");
      soundButton.setAttribute("aria-pressed", "false");
      soundButton.setAttribute("aria-label", "开启环境音乐");
      soundButton.title = "开启环境音乐";
      soundLabel.textContent = "环境音";
      return;
    }

    const started = await soundscape.start();
    if (!started) {
      soundButton.setAttribute("aria-label", "当前浏览器不支持环境音乐");
      soundButton.title = "当前浏览器不支持环境音乐";
      return;
    }

    soundButton.classList.add("is-playing");
    soundButton.setAttribute("aria-pressed", "true");
    soundButton.setAttribute("aria-label", "关闭环境音乐");
    soundButton.title = "关闭环境音乐";
    soundLabel.textContent = "音乐已开启";
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      soundscape.suspendIfNeeded();
    } else {
      soundscape.resumeIfNeeded();
    }
  });

  const motionChangeHandler = (event) => {
    reducedMotion = event.matches;
    if (reducedMotion) {
      state.intro = 1;
      state.spinVelocity = 0;
    }
  };
  if (reduceMotionQuery.addEventListener) {
    reduceMotionQuery.addEventListener("change", motionChangeHandler);
  } else {
    reduceMotionQuery.addListener(motionChangeHandler);
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resize();
      buildTree();
      buildMotes();
    }, 120);
  });

  window.addEventListener("pointermove", (event) => {
    if (!state.dragging) {
      state.pointerX = clamp((event.clientX / width - 0.5) * 2, -1, 1);
      state.pointerY = clamp((event.clientY / height - 0.5) * 2, -1, 1);
    }
  });

  buildSprites();
  resize();
  buildTree();
  buildMotes();
  window.requestAnimationFrame(frame);
})();
