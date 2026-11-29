import { afterNextRender, Component, DestroyRef, ElementRef, inject, NgZone, viewChild } from '@angular/core';

interface Point {
  x: number;
  y: number;
}

interface Spark extends Point {
  drift: number;
  fall: number;
  life: number;
  duration: number;
  radius: number;
}

const maxSparks = 36;
const lengths = [0, 11, 10, 9, 8, 7, 7, 7, 7, 7];
const widths = [8, 7.5, 7, 6, 5, 3.6, 3.1, 2.7, 2.4, 2.2];
const bronze = '#9B650F';

@Component({
  selector: 'wh-login-scorpion',
  template: '<canvas #canvas></canvas>',
  styles: [`
    :host { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
    canvas { display: block; width: 100%; height: 100%; }
  `],
})
export class LoginScorpion {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly destroy = inject(DestroyRef);
  private readonly zone = inject(NgZone);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.connect(this.canvas().nativeElement)));
  }

  private connect(canvas: HTMLCanvasElement): void {
    const document = canvas.ownerDocument;
    const window = document.defaultView;
    if (!window?.matchMedia || !window.ResizeObserver) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mouse = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
    const screen = canvas.closest('main');
    if (!screen) return;

    const segments: Point[] = lengths.map(() => ({ x: 0, y: 0 }));
    const pose = lengths.map(() => ({ x: 0, y: 0 }));
    const target = { x: 0, y: 0 };
    const head = segments[0];
    const sparks: Spark[] = [];
    let sparkDistance = 0;
    let size = 1;
    let typingUntil = 0;
    let nextBurst = 0;
    let typingPhase = 0;
    let typingStrength = 0;
    let canvasBounds: DOMRect;
    const listeners = new AbortController();
    const options = { passive: true, signal: listeners.signal };
    let frame: number | null = null;
    let previous = 0;
    let direction = 0;
    let stride = 0;
    let opacity = 0;
    let present = false;
    let width = 0;
    let height = 0;
    let pixelRatio = 0;

    const enabled = () => !document.hidden && !motion.matches && mouse.matches;
    const clear = () => context.clearRect(0, 0, width, height);

    const reset = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      present = false;
      opacity = 0;
      previous = 0;
      sparks.length = 0;
      typingUntil = 0;
      nextBurst = 0;
      typingPhase = 0;
      typingStrength = 0;
      sparkDistance = 0;
      clear();
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      canvasBounds = bounds;
      size = bounds.width >= 690 ? Math.min(1.35, 1.12 + (bounds.width - 690) / 1400) : 1.08;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      if (width === bounds.width && height === bounds.height && pixelRatio === scale) return;
      width = bounds.width;
      height = bounds.height;
      pixelRatio = scale;
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      if (present || opacity > .01) queue();
    };

    function queue(): void {
      if (frame === null && enabled()) frame = window!.requestAnimationFrame(tick);
    }

    function tick(now: number): void {
      frame = null;
      if (!enabled()) { reset(); return; }
      const elapsed = previous ? Math.min(now - previous, 32) : 16;
      previous = now;
      const ease = 1 - Math.exp(-elapsed / 75);
      const dx = target.x - head.x;
      const dy = target.y - head.y;
      const distance = Math.hypot(dx, dy);
      const typing = now < typingUntil;
      const responding = typing || typingStrength > .01;
      const moving = (present || responding) && distance > .25;
      const responseEase = 1 - Math.exp(-elapsed / (typing ? 70 : 150));
      typingStrength += ((typing ? 1 : 0) - typingStrength) * responseEase;
      typingPhase = (typingPhase + elapsed * .018) % (2 * Math.PI);

      if (moving) {
        head.x += dx * ease;
        head.y += dy * ease;
        const turn = Math.atan2(dy, dx) - direction;
        direction += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
        stride += Math.min(distance * ease, 12) * .22;
      }

      let tailError = 0;
      let rearAngle = direction + Math.PI;
      for (let index = 1; index < segments.length; index++) {
        const ahead = segments[index - 1];
        const point = segments[index];
        rearAngle += index > 4 ? .32 : 0;
        const trailing = Math.atan2(point.y - ahead.y, point.x - ahead.x);
        const bend = rearAngle - trailing;
        const angle = trailing + Math.atan2(Math.sin(bend), Math.cos(bend)) * ease * (moving ? .38 : .8);
        const x = ahead.x + Math.cos(angle) * lengths[index] * size;
        const y = ahead.y + Math.sin(angle) * lengths[index] * size;
        tailError = Math.max(tailError, Math.hypot(x - point.x, y - point.y));
        point.x = x;
        point.y = y;
      }

      const opacityTarget = present || typing ? .88 : 0;
      opacity += (opacityTarget - opacity) * (1 - Math.exp(-elapsed / 95));
      for (let index = 0; index < segments.length; index++) {
        const point = segments[index];
        const swing = Math.sin(typingPhase - index * .55) * typingStrength * size * (1.4 + index * .55);
        pose[index].x = point.x - Math.sin(direction) * swing;
        pose[index].y = point.y + Math.cos(direction) * swing;
      }

      const tail = pose[pose.length - 3];
      if (moving) {
        sparkDistance += distance * ease;
        if (sparkDistance >= 9 && sparks.length < maxSparks) {
          sparks.push(goldSpark(tail.x, tail.y, size));
          sparkDistance %= 9;
        }
      }
      if (typing && now >= nextBurst) {
        const count = Math.min(3, maxSparks - sparks.length);
        for (let index = 0; index < count; index++) {
          const spread = (index - 1) * 5 * size;
          sparks.push(goldSpark(tail.x + spread, tail.y, size));
        }
        nextBurst = now + 145;
      }

      clear();
      drawSparks(context!, sparks, elapsed / 1000, opacity);
      if (opacity > .01) {
        context!.globalAlpha = opacity;
        const energy = Math.min(1, distance / 45);

        drawScorpion(context!, pose, direction, stride, present || responding ? energy : 0, size, typingStrength, typingPhase);
      }

      if (moving || responding || (present && tailError > .035) ||
          Math.abs(opacityTarget - opacity) > .01 || sparks.length) {
        queue();
      } else {
        previous = 0;
      }
    }

    const aim = (clientX: number, clientY: number) => {
      const inset = 10 * size;
      target.x = Math.max(inset, Math.min(width - inset, clientX - canvasBounds.left + 13 * size));
      target.y = Math.max(inset, Math.min(height - inset, clientY - canvasBounds.top - 19 * size));
      if (opacity >= .06) return;

      opacity = .45;
      sparkDistance = 0;
      direction = target.x < width / 2 ? Math.PI / 2 : -Math.PI / 2;
      let angle = direction + Math.PI;
      head.x = target.x;
      head.y = target.y;
      for (let index = 1; index < segments.length; index++) {
        angle += index > 4 ? .32 : 0;
        segments[index].x = segments[index - 1].x + Math.cos(angle) * lengths[index] * size;
        segments[index].y = segments[index - 1].y + Math.sin(angle) * lengths[index] * size;
      }
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !enabled()) return;
      canvasBounds = canvas.getBoundingClientRect();
      const { clientX, clientY } = event;
      if (clientX < canvasBounds.left || clientX >= canvasBounds.right ||
          clientY < canvasBounds.top || clientY >= canvasBounds.bottom) {
        leave();
        return;
      }
      aim(clientX, clientY);
      present = true;
      queue();
    };

    const type = (event: Event) => {
      const field = event.target;
      if (!enabled() || !(field instanceof window.HTMLInputElement) ||
          (field.id !== 'admin-email' && field.id !== 'admin-password')) return;

      // Only the input event and field geometry are used. Credential values stay in the form.
      if (!present) {
        canvasBounds = canvas.getBoundingClientRect();
        const bounds = field.getBoundingClientRect();
        aim(bounds.right - 30, bounds.bottom + 36);
      }
      typingUntil = window.performance.now() + 180;
      queue();
    };

    const leave = () => {
      if (!present) return;
      present = false;
      queue();
    };

    const observer = new window.ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    window.addEventListener('pointermove', move, { ...options, capture: true });
    screen.addEventListener('pointerleave', leave, options);
    screen.addEventListener('input', type, { ...options, capture: true });

    document.addEventListener('visibilitychange', reset, options);
    motion.addEventListener('change', reset, options);
    mouse.addEventListener('change', reset, options);
    this.destroy.onDestroy(() => {
      listeners.abort();
      observer.disconnect();
      reset();
    });
  }
}

function goldSpark(x: number, y: number, size: number): Spark {
  const duration = .35 + Math.random() * .3;
  return {
    x, y, duration, life: duration, drift: (Math.random() - .5) * 34 * size,
    fall: (10 + Math.random() * 22) * size, radius: (.55 + Math.random() * .85) * size,
  };
}

function drawSparks(context: CanvasRenderingContext2D, sparks: Spark[], elapsed: number, opacity: number): void {
  context.save();
  context.shadowColor = '#F3D48D';
  context.shadowBlur = 5;
  for (let index = sparks.length - 1; index >= 0; index--) {
    const spark = sparks[index];
    spark.life -= elapsed;
    if (spark.life <= 0) {
      sparks.splice(index, 1);
      continue;
    }
    spark.x += spark.drift * elapsed;
    spark.y += spark.fall * elapsed;
    spark.fall += 45 * elapsed;
    context.globalAlpha = opacity * (spark.life / spark.duration) * .82;
    context.fillStyle = index % 3 === 0 ? '#D69C32' : '#F3D48D';
    context.beginPath();
    context.ellipse(spark.x, spark.y, spark.radius, spark.radius * 1.35, 0, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawScorpion(
  context: CanvasRenderingContext2D, points: readonly Point[], direction: number, stride: number, energy: number, size: number, glow: number, typingPhase: number,
): void {
  context.lineCap = 'round';
  context.lineJoin = 'round';

  for (let index = points.length - 1; index >= 0; index--) {
    const point = points[index];
    const ahead = points[index - 1];
    const heading = ahead ? Math.atan2(ahead.y - point.y, ahead.x - point.x) : direction;
    const width = widths[index];
    context.save();
    context.translate(point.x, point.y);
    context.rotate(heading);
    context.scale(size, size);

    if (index < 4) drawLegs(context, index, stride, energy, glow, typingPhase);
    const metal = context.createLinearGradient(0, -width, 0, width);
    metal.addColorStop(0, bronze);
    metal.addColorStop(.28, '#F3D48D');
    metal.addColorStop(.45, '#FFD66B');
    metal.addColorStop(.63, '#D69C32');
    metal.addColorStop(1, bronze);
    context.beginPath();
    if (index === points.length - 1) {
      context.moveTo(4, -2);
      context.quadraticCurveTo(-3, -6, -8, 2);
      context.quadraticCurveTo(-3, 0, 2, 2);
      context.closePath();
    } else {
      context.ellipse(0, 0, index === 0 ? 7 : lengths[index] * .61, width, 0, 0, Math.PI * 2);
    }
    context.fillStyle = metal;
    context.strokeStyle = '#68410C';
    context.lineWidth = .8;
    if (index === 0 || index === points.length - 1 || (glow > .05 && index < 4)) {
      context.shadowColor = glow > .05 ? '#FFD66BD0' : '#FFD66B88';
      context.shadowBlur = 5 + glow * 5;
    }
    context.fill();
    context.shadowBlur = 0;
    context.stroke();
    context.restore();
  }
}

function drawLegs(context: CanvasRenderingContext2D, index: number, stride: number, energy: number, glow: number, typingPhase: number): void {
  for (const side of [-1, 1]) {
    const angle = index * 1.6 + side * 1.5;
    const step = Math.sin(stride + angle) * energy * 3 + Math.sin(typingPhase + angle) * glow * 1.8;
    const forward = index === 0 ? 14 : 1 - index * 2;
    const end = index === 0 ? 20 : forward - 7;
    context.beginPath();
    context.moveTo(2, side * 4);
    context.lineTo(forward + step, side * (index === 0 ? 10 : 15));
    context.lineTo(end + step, side * 13);
    context.strokeStyle = bronze;
    context.lineWidth = 2.6;
    context.stroke();
    context.strokeStyle = '#F3D48D';
    context.lineWidth = 1.2;
    context.stroke();
    if (index === 0) {
      context.beginPath();
      context.moveTo(end + step, side * 13);
      context.quadraticCurveTo(end + step + 4, side * 12, end + step + 5, side * 8);
      context.moveTo(end + step, side * 13);
      context.quadraticCurveTo(end + step + 5, side * 16, end + step + 7, side * 12);
      context.stroke();
    }
  }
}
