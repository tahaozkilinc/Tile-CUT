import { t } from '../i18n';
import type { PatternId } from '../meta/patterns';
import { patternPreview } from '../render/patterns';
import { h } from './dom';

/** Full intro length; the game loads underneath, so this is not added to the start-up time. */
const SPLASH_MS = 3000;
const SPLASH_REDUCED_MS = 900;
/** Exit length, kept in step with .splash.is-leaving in screens.css. */
const LEAVE_MS = 480;
/** Tiles that fly in and snap into the board behind the name, row by row. */
const BOARD: readonly PatternId[] = [
  'moroccoStar',
  'turkiyeTulip',
  'uzbekStar',
  'portugalScroll',
  'iranMedallion',
  'mexicoTalavera',
  'indiaOgee',
  'azulejo',
  'zellige',
];
/** Where each tile starts its flight, in tile widths from its place. */
const FLIGHTS: readonly (readonly [number, number, number])[] = [
  [-4, -5, -40],
  [0, -7, 25],
  [4, -5, 50],
  [-6, 0, -60],
  [0, 6, 90],
  [6, 0, 35],
  [-4, 6, 45],
  [0, 8, -30],
  [4, 6, -55],
];
const SPARKS = 14;

/** Letters that pop in one by one, each its own span so it can bounce. */
function word(text: string, offset: number): HTMLElement {
  const el = h('span', { class: 'splash__word' });
  [...text].forEach((ch, i) => {
    const letter = h('span', { class: 'splash__letter', text: ch });
    letter.style.setProperty('--i', String(offset + i));
    el.appendChild(letter);
  });
  return el;
}

function board(): HTMLElement {
  const el = h('div', { class: 'splash__board', attrs: { 'aria-hidden': 'true' } });
  BOARD.forEach((id, i) => {
    const [dx, dy, rot] = FLIGHTS[i];
    const tile = h('span', { class: 'splash__tile' });
    const src = patternPreview(id, 96);
    if (src) tile.style.backgroundImage = `url(${src})`;
    tile.style.setProperty('--i', String(i));
    tile.style.setProperty('--dx', String(dx));
    tile.style.setProperty('--dy', String(dy));
    tile.style.setProperty('--rot', `${rot}deg`);
    el.appendChild(tile);
  });
  return el;
}

function sparks(): HTMLElement {
  const el = h('div', { class: 'splash__sparks', attrs: { 'aria-hidden': 'true' } });
  for (let i = 0; i < SPARKS; i++) {
    const spark = h('span', { class: `splash__spark splash__spark--${i % 3}` });
    const a = (i / SPARKS) * Math.PI * 2 + (i % 2) * 0.2;
    const r = 120 + (i % 4) * 28;
    spark.style.setProperty('--x', `${Math.round(Math.cos(a) * r)}px`);
    spark.style.setProperty('--y', `${Math.round(Math.sin(a) * r * 0.8)}px`);
    spark.style.setProperty('--d', `${(i % 5) * 0.03}s`);
    el.appendChild(spark);
  }
  return el;
}

/**
 * Opening title, bright and bouncy: light rays turn behind a board of world tiles that fly in and
 * snap into place, the name pops up letter by letter with a gloss sweep and a burst of sparkles,
 * then a ribbon with the tagline. A tap skips it. It plays while the game loads, once per launch.
 */
export function playSplash(host: HTMLElement): Promise<void> {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const words = t('app.title').split(' ');
  let offset = 0;
  const title = h('h1', { class: 'splash__title', attrs: { 'aria-label': t('app.title') } });
  for (const w of words) {
    title.appendChild(word(w, offset));
    offset += w.length;
  }
  const el = h(
    'div',
    { class: reduced ? 'splash splash--still' : 'splash', attrs: { role: 'presentation' } },
    h('div', { class: 'splash__rays', attrs: { 'aria-hidden': 'true' } }),
    h(
      'div',
      { class: 'splash__center' },
      board(),
      sparks(),
      h(
        'div',
        { class: 'splash__logo' },
        title,
        h('span', { class: 'splash__shine', attrs: { 'aria-hidden': 'true' } }),
      ),
      h('p', { class: 'splash__ribbon' }, h('span', { text: t('app.tagline') })),
    ),
  );
  host.appendChild(el);
  return new Promise((resolve) => {
    let done = false;
    const leave = (): void => {
      if (done) return;
      done = true;
      el.classList.add('is-leaving');
      window.setTimeout(() => {
        el.remove();
        resolve();
      }, LEAVE_MS);
    };
    const timer = window.setTimeout(leave, reduced ? SPLASH_REDUCED_MS : SPLASH_MS);
    el.addEventListener(
      'pointerdown',
      () => {
        window.clearTimeout(timer);
        leave();
      },
      { once: true },
    );
  });
}

/** Test runs and direct level links open straight into the game. */
export function splashWanted(search: string): boolean {
  const p = new URLSearchParams(search);
  return !p.has('autotest') && !p.has('level') && !p.has('nosplash');
}
