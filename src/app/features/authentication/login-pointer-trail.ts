import { afterNextRender, Component, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';

const colors = ['#dca132', '#f1cc85', '#fff0ad'];
const maxParticles = 100;

@Component({
  selector: 'wh-login-pointer-trail',
  template: '',
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 1;
      overflow: clip;
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      :host { display: none; }
    }
  `,
})
export class LoginPointerTrail {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.start()));
  }

  private start(): void {
    const layer = this.host;
    const screen = layer.parentElement;
    const view = layer.ownerDocument.defaultView;
    if (!screen || !view?.matchMedia || typeof layer.animate !== 'function') return;

    const reducedMotion = view.matchMedia('(prefers-reduced-motion: reduce)');
    const compact = view.matchMedia('(max-width: 68rem)');
    const active = new Map<HTMLElement, Animation>();
    let frame: number | undefined;
    let lastEmission = -Infinity;
    let latest: PointerEvent;

    const move = (event: PointerEvent) => {
      if (reducedMotion.matches || !event.isPrimary) return;
      latest = event;
      frame ??= view.requestAnimationFrame(emit);
    };

    const emit = (time: number) => {
      frame = undefined;
      const touch = latest.pointerType === 'touch';
      if (reducedMotion.matches || time - lastEmission < (touch ? 48 : 32)) return;

      const bounds = layer.getBoundingClientRect();
      const x = latest.clientX - bounds.left;
      const y = latest.clientY - bounds.top;
      if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return;

      lastEmission = time;
      const count = touch || compact.matches ? 2 : 2 + Math.floor(Math.random() * 3);
      for (let index = 0; index < count && active.size < maxParticles; index++) {
        const particle = layer.ownerDocument.createElement('span');
        const size = 2 + Math.random() * 4;
        const color = colors[Math.floor(Math.random() * colors.length)];
        const drift = (Math.random() - 0.5) * 48;
        const fall = 40 + Math.random() * 64;
        const opacity = 0.65 + Math.random() * 0.3;
        particle.style.cssText = `
          position: absolute; left: ${x - size / 2}px; top: ${y - size / 2}px;
          width: ${size}px; height: ${size}px; border-radius: 50%;
          background: ${color}; box-shadow: 0 0 5px ${color}, 0 0 9px #9d5c253b;
        `;
        layer.append(particle);
        const animation = particle.animate([
          { transform: 'translate3d(0, 0, 0) scale(.72)', opacity: opacity * 0.65, easing: 'ease-in' },
          { transform: `translate3d(${drift * 0.3}px, ${fall * 0.22}px, 0) scale(1.12)`, opacity, offset: 0.26 },
          { transform: `translate3d(${drift}px, ${fall}px, 0) scale(.55)`, opacity: 0 },
        ], { duration: 580 + Math.random() * 370, fill: 'both' });
        active.set(particle, animation);
        const remove = () => {
          active.delete(particle);
          particle.remove();
        };
        void animation.finished.then(remove, remove);
      }
    };

    const clear = () => {
      if (frame !== undefined) view.cancelAnimationFrame(frame);
      frame = undefined;
      for (const [particle, animation] of active) {
        animation.cancel();
        particle.remove();
      }
      active.clear();
    };
    const motionChanged = () => { if (reducedMotion.matches) clear(); };

    screen.addEventListener('pointermove', move, { passive: true });
    reducedMotion.addEventListener('change', motionChanged);
    this.destroyRef.onDestroy(() => {
      screen.removeEventListener('pointermove', move);
      reducedMotion.removeEventListener('change', motionChanged);
      clear();
    });
  }
}
