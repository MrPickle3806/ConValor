(function (CV) {
  "use strict";

  const colors = ["#ff527d", "#ffb421", "#03bfab", "#4285ff", "#9b64ff", "#ff7948"];
  const tau = 2 * Math.PI;
  const range = (min, max) => min + Math.random() * (max - min);
  const particles = (count, make) => Array.from({ length: count }, (_, i) => make(i));
  const clamp = n => Math.max(0, Math.min(1, n));

  function sparkle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r * 0.78, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r * 0.78, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }

  // As posições dependem do tempo decorrido, independentemente da taxa de quadros.
  function confetti(ctx, small) {
    const pieces = particles(small ? 98 : 190, i => ({
      side: i % 2, color: colors[i % colors.length], size: range(5, small ? 9 : 12),
      delay: range(0, 0.44), flight: range(2.4, 3.76), reach: range(0.08, 1.05),
      lift: range(0.58, 1.23), spin: range(-6, 6), phase: range(0, tau), shape: i % 5
    }));
    return (time, w, h) => {
      for (const p of pieces) {
        const t = (time - p.delay) / p.flight;
        if (t < 0 || t > 1) continue;
        const travel = 1 - Math.exp(-5 * t);
        const x = (p.side ? w : 0) + (p.side ? -1 : 1) * p.reach * w * travel;
        const y = (0.88 - p.lift * (travel - t) * 1.22 + 0.21 * t * t) * h;
        const r = p.size;
        ctx.save();
        ctx.translate(x + Math.sin(12 * t + p.phase) * 15, y);
        ctx.rotate(p.phase + p.spin * time);
        ctx.scale(1, 0.2 + 0.8 * Math.abs(Math.cos(9 * time + p.phase)));
        ctx.fillStyle = ctx.strokeStyle = p.color;
        if (p.shape === 0) {
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-r, -r);
          ctx.bezierCurveTo(2 * r, -r, -2 * r, r, r, r);
          ctx.stroke();
        } else if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, r / 2, 0, tau);
          ctx.fill();
        } else {
          ctx.fillRect(-r / 2, -r / 3, r, r * 0.66);
        }
        ctx.restore();
      }
    };
  }

  function balloons(ctx, small) {
    const items = particles(small ? 7 : 12, i => ({
      x: (i % 2 ? 0.97 : 0.03) + (i % 2 ? -1 : 1) * range(0.03, 0.31),
      delay: i * (small ? 0.23 : 0.14), duration: range(2.45, 3.05),
      phase: range(0, tau), radius: range(0.72, 1.19), color: colors[(i * 5) % colors.length]
    }));
    return (time, w, h) => {
      for (const b of items) {
        const t = (time - b.delay) / b.duration;
        if (t < 0 || t > 1) continue;
        const r = b.radius * Math.min(39, w * 0.063, h * 0.056);
        const sway = Math.sin(b.phase + time * 3);
        ctx.save();
        ctx.translate(b.x * w + sway * r * 0.55, h + 1.4 * r - t * (h + 6 * r));
        ctx.rotate(sway * 0.12);
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.bezierCurveTo(r * 0.8, 2 * r, -r, 2.6 * r, sway * r * 0.6, r * 3.9);
        ctx.stroke();
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.lineTo(-r * 0.14, r * 1.39);
        ctx.lineTo(r * 0.14, r * 1.39);
        ctx.fill();
        const gloss = ctx.createRadialGradient(-0.33 * r, -0.51 * r, 0, 0, 0, 1.28 * r);
        gloss.addColorStop(0, "#ffffff");
        gloss.addColorStop(0.32, b.color);
        gloss.addColorStop(0.78, b.color);
        gloss.addColorStop(1, b.color + "97");
        ctx.fillStyle = gloss;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, 1.19 * r, 0, 0, tau);
        ctx.fill();
        ctx.stroke();
        sparkle(ctx, -r * 1.18, r * 1.54, r * (0.24 + 0.1 * sway), "#ffc132");
        ctx.restore();
      }
    };
  }

  function fireworks(ctx, small) {
    const bursts = [0.22, 0.78, 0.5, 0.16, 0.83, 0.57].map((x, i) => ({
      x, y: range(0.22, 0.53), delay: i * 0.44, color: colors[i],
      rays: particles(small ? 24 : 40, j => ({
        angle: tau * j / (small ? 24 : 40), size: range(0.45, 1.12), gold: j % 3 === 0
      }))
    }));
    ctx.lineCap = "round";
    return (time, w, h) => {
      for (const burst of bursts) {
        const age = time - burst.delay;
        if (age < 0 || age > 1.95) continue;
        const x = burst.x * w, y = burst.y * h;
        ctx.save();
        if (age < 0.55) {
          const rise = t => y + (h - y) * (1 - t / 0.55) ** 2;
          const tip = rise(age), tail = rise(age - 0.09);
          const trail = ctx.createLinearGradient(0, tip, 0, tail);
          trail.addColorStop(0, burst.color);
          trail.addColorStop(1, burst.color + "00");
          ctx.fillStyle = trail;
          ctx.fillRect(x - 1.5, tip, 3, tail - tip);
          sparkle(ctx, x, tip, 10, "#ffae28");
        } else {
          const t = (age - 0.55) / 1.4;
          ctx.globalAlpha *= clamp((1 - t) * 2);
          ctx.translate(x, y + t * t * h * 0.17);
          const size = Math.min(w * 0.27, h * 0.24);
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
          glow.addColorStop(0, burst.color + "38");
          glow.addColorStop(1, burst.color + "00");
          ctx.fillStyle = glow;
          ctx.fillRect(-size, -size, 2 * size, 2 * size);
          for (const ray of burst.rays) {
            const radius = size * ray.size * (1 - (1 - t) ** 4);
            const dx = Math.cos(ray.angle) * radius, dy = Math.sin(ray.angle) * radius;
            const color = ray.gold ? "#ffbf25" : burst.color;
            ctx.strokeStyle = color;
            ctx.lineWidth = small ? 1.7 : 2.4;
            ctx.beginPath();
            ctx.moveTo(dx * (0.62 + t * 0.38), dy * (0.62 + t * 0.38) - t * 6);
            ctx.lineTo(dx, dy);
            ctx.stroke();
            sparkle(ctx, dx, dy, (ray.gold ? 9 : 5) * (1 - t), color);
            if (ray.gold) sparkle(ctx, dx * 0.51, dy * 0.51, 5 * Math.sin(t * Math.PI), color);
          }
        }
        ctx.restore();
      }
    };
  }

  function stars(ctx, small) {
    const comets = particles(8, i => ({
      delay: 0.36 * i, y: (i * 3 % 8) / 12 + 0.12, radius: range(0.8, 1.15),
      color: colors[i % colors.length], phase: range(0, tau)
    }));
    return (time, w, h) => {
      for (const star of comets) {
        const t = (time - star.delay) / 1.65;
        if (t < 0 || t > 1) continue;
        const r = (small ? 17 : 24) * star.radius;
        const x = w * (1.08 - t * 1.48);
        const y = h * (star.y + t * 0.63 - 0.16);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-Math.atan2(h * 0.63, w * 1.48));
        for (let i = 0; i < 12; i++) {
          const d = (i + 1) * r * 0.85;
          const wave = Math.sin(star.phase + 8 * time - i * 0.85);
          sparkle(ctx, d, wave * r * 0.74, r * 0.45 * (1 - i / 12), i % 2 ? "#ffbe25" : star.color);
        }
        ctx.rotate(star.phase + 3.5 * time);
        ctx.lineJoin = "round";
        ctx.lineWidth = r * 0.11;
        ctx.strokeStyle = "#f6981e";
        const gold = ctx.createLinearGradient(0, -r, 0, r);
        gold.addColorStop(0, "#fff6ad");
        gold.addColorStop(0.65, "#ffd033");
        gold.addColorStop(1, "#ffad1e");
        ctx.fillStyle = gold;
        ctx.beginPath();
        for (let j = 0; j < 10; j++) {
          const angle = j * tau / 10, length = j % 2 ? r * 0.5 : r;
          ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        sparkle(ctx, -r * 0.22, -r * 0.16, r * 0.29, "#fff");
        ctx.restore();
      }
    };
  }

  const effects = { confetti, balloons, fireworks, stars };
  let dispose;

  function stop() {
    dispose?.();
    dispose = null;
  }

  function play() {
    stop();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (reduced?.matches || document.hidden || !window.requestAnimationFrame) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const names = Object.keys(effects);
    const name = names[Math.floor(Math.random() * names.length)];
    canvas.className = "birthday-celebration";
    canvas.dataset.birthdayEffect = name;
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);

    let left, w, h, frame, start;
    function resize() {
      left = document.getElementById("main")?.getBoundingClientRect().left || 0;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth - left;
      h = canvas.clientHeight;
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, left * ratio, 0);
    }
    resize();
    const draw = effects[name](ctx, w < 640);
    function animate(now) {
      start ??= now;
      const time = (now - start) / 1000;
      if (time >= 4.2) return stop();
      ctx.clearRect(-left, 0, w + left, h);
      ctx.globalAlpha = clamp((4.2 - time) / 0.55);
      draw(time, w, h);
      frame = requestAnimationFrame(animate);
    }

    const escape = event => { if (event.key === "Escape") stop(); };
    document.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("resize", resize);
    reduced?.addEventListener?.("change", stop);
    dispose = () => {
      cancelAnimationFrame(frame);
      canvas.remove();
      document.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("resize", resize);
      reduced?.removeEventListener?.("change", stop);
    };
    frame = requestAnimationFrame(animate);
  }

  CV.BirthdayCelebration = { play, stop };
})(window.CV);
