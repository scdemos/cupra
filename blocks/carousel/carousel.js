import { createOptimizedPicture } from '../../scripts/aem.js';
import { createTag } from '../../scripts/shared.js';

const AUTOPLAY_MS = 7000;
const DETACHED_TICKS = 3;

function showSlide(block, index, { focus = false } = {}) {
  const slides = [...block.querySelectorAll('.carousel-slide')];
  const count = slides.length;
  const next = (index + count) % count;
  block.dataset.activeSlide = next;

  if (slides[next]) releasePictures(slides[next]);
  slides.forEach((slide, i) => {
    const active = i === next;
    slide.classList.toggle('active', active);
    slide.setAttribute('aria-hidden', String(!active));
    slide.querySelectorAll('a, button').forEach((el) => {
      if (active) el.removeAttribute('tabindex');
      else el.setAttribute('tabindex', '-1');
    });
  });

  block.querySelectorAll('.carousel-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === next);
    dot.setAttribute('aria-current', i === next ? 'true' : 'false');
  });

  /* showcase thumbnails scroll sideways on small screens: keep the active one in view */
  const strip = block.querySelector('.carousel-thumbs');
  const activeDot = strip?.querySelector('.carousel-dot.active');
  if (activeDot && strip.scrollWidth > strip.clientWidth) {
    const offset = activeDot.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    const left = strip.scrollLeft + offset - (strip.clientWidth - activeDot.offsetWidth) / 2;
    strip.scrollTo({ left, behavior: 'smooth' });
  }

  if (focus) slides[next].querySelector('h1, h2, h3')?.focus({ preventScroll: true });
}

/**
 * Slides after the first sit in the viewport behind it, so `loading="lazy"` still fetches them
 * and they compete with the first slide (the LCP image). Their sources wait until the first
 * slide's picture has loaded or the slide is shown.
 * @param {Element} picture
 */
function holdPicture(picture) {
  picture.querySelectorAll('source[srcset]').forEach((source) => {
    source.dataset.srcset = source.getAttribute('srcset');
    source.removeAttribute('srcset');
  });
  const img = picture.querySelector('img');
  if (img?.getAttribute('src')) {
    img.dataset.src = img.getAttribute('src');
    img.removeAttribute('src');
  }
}

/** Restores the sources held by holdPicture. @param {Element} scope */
function releasePictures(scope) {
  scope.querySelectorAll('source[data-srcset]').forEach((source) => {
    source.setAttribute('srcset', source.dataset.srcset);
    delete source.dataset.srcset;
  });
  scope.querySelectorAll('img[data-src]').forEach((img) => {
    img.setAttribute('src', img.dataset.src);
    delete img.dataset.src;
  });
}

function buildSlide(row, index) {
  const slide = createTag('div', {
    class: 'carousel-slide',
    role: 'group',
    'aria-roledescription': 'slide',
    id: `carousel-slide-${index}`,
  });
  const [mediaCell, contentCell] = [...row.children];
  const img = mediaCell?.querySelector('picture img');
  if (img) {
    const optimized = createOptimizedPicture(img.src, img.alt || '', index === 0, [
      { media: '(min-width: 900px)', width: '2000' },
      { width: '900' },
    ]);
    if (index === 0) optimized.querySelector('img')?.setAttribute('fetchpriority', 'high');
    else holdPicture(optimized);
    slide.append(createTag('div', { class: 'carousel-slide-media' }, optimized));
  }
  const content = createTag('div', { class: 'carousel-slide-content' });
  if (contentCell) content.append(...contentCell.childNodes);
  const heading = content.querySelector('h1, h2, h3');
  if (heading) heading.setAttribute('tabindex', '-1');
  slide.setAttribute('aria-label', heading?.textContent.trim() || `Slide ${index + 1}`);
  slide.append(content);
  return slide;
}

function startAutoplay(block) {
  if (!block.classList.contains('autoplay')
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let timer;
  let userPaused = false;
  const track = block.querySelector('.carousel-slides');
  const toggle = createTag('button', { type: 'button', class: 'carousel-toggle', 'aria-label': 'Pause slides' });
  // Content can be decorated before it is on the page (e.g. a dialog's carousel), so a
  // carousel off the page is waited for, and dropped once it has left or never arrives.
  let mounted = false;
  let missed = 0;
  const advance = () => {
    if (!block.isConnected) {
      missed += 1;
      if (mounted || missed >= DETACHED_TICKS) clearInterval(timer);
      return;
    }
    mounted = true;
    missed = 0;
    showSlide(block, Number(block.dataset.activeSlide) + 1);
  };
  const stop = () => {
    clearInterval(timer);
    block.classList.add('paused');
    track.setAttribute('aria-live', 'polite');
  };
  const start = () => {
    if (userPaused) return;
    clearInterval(timer);
    block.classList.remove('paused');
    // rotating slides must not be announced while they change by themselves
    track.setAttribute('aria-live', 'off');
    timer = setInterval(advance, AUTOPLAY_MS);
  };
  // WCAG 2.2.2: moving content needs a visible way to pause it
  toggle.addEventListener('click', () => {
    userPaused = !userPaused;
    toggle.setAttribute('aria-label', userPaused ? 'Play slides' : 'Pause slides');
    toggle.classList.toggle('is-paused', userPaused);
    if (userPaused) stop();
    else start();
  });
  block.querySelector('.carousel-controls')?.prepend(toggle);
  block.style.setProperty('--carousel-interval', `${AUTOPLAY_MS}ms`);
  block.addEventListener('mouseenter', stop);
  block.addEventListener('mouseleave', start);
  block.addEventListener('focusin', stop);
  block.addEventListener('focusout', (e) => { if (!block.contains(e.relatedTarget)) start(); });
  start();
}

function buildControls(block, count) {
  // focus stays on the control so Next can be pressed again (WAI-ARIA carousel pattern)
  const go = (delta) => showSlide(block, Number(block.dataset.activeSlide) + delta);
  const prev = createTag('button', { type: 'button', class: 'carousel-prev', 'aria-label': 'Previous slide' });
  const next = createTag('button', { type: 'button', class: 'carousel-next', 'aria-label': 'Next slide' });
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));

  const dots = createTag('ol', { class: 'carousel-dots', 'aria-label': 'Choose slide' });
  for (let i = 0; i < count; i += 1) {
    const dot = createTag('button', {
      type: 'button',
      class: 'carousel-dot',
      'aria-label': `Show slide ${i + 1} of ${count}`,
      'aria-controls': `carousel-slide-${i}`,
    });
    dot.addEventListener('click', () => showSlide(block, i));
    dots.append(createTag('li', {}, dot));
  }

  block.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  });
  return createTag('div', { class: 'carousel-controls' }, [prev, dots, next]);
}

/**
 * `showcase`: the dots become a strip of labelled thumbnails, one per slide, from each row's
 * optional third cell (a picture and a label; without it the slide's heading is the label).
 * @param {Element} block
 * @param {Element[]} thumbs third cells, in slide order
 */
function buildThumbs(block, thumbs) {
  const dots = block.querySelector('.carousel-dots');
  if (!dots) return;
  dots.classList.add('carousel-thumbs');
  [...dots.querySelectorAll('.carousel-dot')].forEach((dot, i) => {
    const cell = thumbs[i];
    const img = cell?.querySelector('picture img');
    const label = cell?.textContent.trim()
      || block.querySelectorAll('.carousel-slide')[i]?.querySelector('h1, h2, h3')?.textContent.trim() || '';
    if (img) dot.append(createOptimizedPicture(img.src, '', false, [{ width: '320' }]));
    dot.append(createTag('span', { class: 'carousel-thumb-label' }, label));
    dot.setAttribute('aria-label', label || dot.getAttribute('aria-label'));
  });
}

/**
 * Carousel: each row is a slide (image cell, content cell).
 * Variants: `whats-new` is a light, compact look for announcements in a dialog (the line above
 * a slide's heading becomes its label); `autoplay` rotates slides with a progress indicator
 * (pause button; also paused
 * on hover/focus); `showcase` labels the dots with thumbnails.
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.children];
  const showcase = block.classList.contains('showcase');
  const thumbs = showcase ? rows.map((row) => {
    const cell = row.children[2];
    cell?.remove();
    return cell;
  }) : [];
  block.setAttribute('role', 'region');
  block.setAttribute('aria-roledescription', 'carousel');
  block.setAttribute('aria-label', 'Featured');

  const track = createTag('div', { class: 'carousel-slides' });
  rows.forEach((row, i) => track.append(buildSlide(row, i)));
  block.replaceChildren(track);

  if (rows.length > 1) block.append(buildControls(block, rows.length));
  if (showcase) buildThumbs(block, thumbs);
  showSlide(block, 0);
  /* the other slides load once the first slide's picture has (or after 3 s at the latest) */
  const release = () => releasePictures(block);
  const lcp = block.querySelector('.carousel-slide-media img');
  if (!lcp || lcp.complete) setTimeout(release, 0);
  else {
    lcp.addEventListener('load', release, { once: true });
    lcp.addEventListener('error', release, { once: true });
    setTimeout(release, 3000);
  }
  if (rows.length > 1) startAutoplay(block);
}
