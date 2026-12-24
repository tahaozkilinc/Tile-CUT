import type { AppServices } from '../../app/types';
import { t } from '../../i18n';
import { addEnergy, formatWait, MAX_ENERGY, REFILL_COINS, viewEnergy } from '../../meta/energy';
import type { PanelHandle } from '../components';
import { button, icon, openPanel, toast } from '../components';
import { h } from '../dom';

/** Small "5/5" chip with a countdown to the next point; updates itself every second. */
export function energyChip(app: AppServices, onClick: () => void): { el: HTMLElement; dispose: () => void } {
  const count = h('span', { class: 'energy-chip__count' });
  const timer = h('span', { class: 'energy-chip__timer' });
  const el = h(
    'button',
    { class: 'coin-chip energy-chip', attrs: { type: 'button' }, on: { click: onClick } },
    icon('energy', 'energy-chip__icon'),
    count,
    timer,
  );
  const tick = (): void => {
    const v = viewEnergy(app.save.data.energy, Date.now());
    count.textContent = String(v.value);
    timer.textContent = v.value < MAX_ENERGY ? formatWait(v.nextIn) : '';
    el.setAttribute('aria-label', t('energy.label', { n: v.value, max: MAX_ENERGY }));
  };
  tick();
  const id = window.setInterval(tick, 1000);
  return { el, dispose: () => window.clearInterval(id) };
}

/** Shown when a level needs energy and there is none: wait, watch a video, or pay coins. */
export function openEnergyPanel(app: AppServices, onReady: () => void): PanelHandle {
  const status = h('p', { class: 'energy-panel__next' });
  const bar = h('div', { class: 'energy-bar' });
  let id = 0;
  const refresh = (): void => {
    const v = viewEnergy(app.save.data.energy, Date.now());
    bar.replaceChildren(
      ...Array.from({ length: MAX_ENERGY }, (_, i) =>
        h('span', { class: i < v.value ? 'energy-bar__cell is-on' : 'energy-bar__cell' }, icon('energy')),
      ),
    );
    status.textContent =
      v.value >= MAX_ENERGY ? t('energy.full') : t('energy.next', { time: formatWait(v.nextIn) });
    if (v.value > 0) {
      window.clearInterval(id);
      void panel.close().then(onReady);
    }
  };
  const gain = (points: number): void => {
    app.save.update((d) => (d.energy = addEnergy(d.energy, Date.now(), points)));
    app.audio.coin();
    refresh();
  };
  const actions: HTMLElement[] = [];
  if (app.ads.available) {
    actions.push(
      button({
        label: t('energy.watch'),
        icon: 'ad',
        tone: 'primary',
        onClick: () => {
          void app.ads.showRewarded('energy').then((r) => {
            if (r === 'rewarded') gain(1);
          });
        },
      }),
    );
  }
  actions.push(
    button({
      label: t('energy.buy', { n: REFILL_COINS }),
      icon: 'coin',
      tone: 'secondary',
      onClick: () => {
        if (app.save.data.coins < REFILL_COINS) {
          toast(t('energy.noCoins'), 'warn');
          return;
        }
        app.save.update((d) => (d.coins -= REFILL_COINS));
        gain(MAX_ENERGY);
      },
    }),
    button({ label: t('energy.wait'), tone: 'warm', onClick: () => void panel.close() }),
  );
  const panel = openPanel({
    title: t('energy.title'),
    body: [
      h('div', { class: 'intro-art' }, icon('energy', 'intro-art__icon')),
      bar,
      status,
      h('p', { text: t('energy.text') }),
    ],
    actions,
    className: 'panel--energy',
    onClose: () => window.clearInterval(id),
  });
  refresh();
  id = window.setInterval(refresh, 1000);
  return panel;
}
