import { $, storage } from './dom.js';

const CHOICES = ['auto', 'light', 'dark', 'christmas', 'easter', 'summer', 'halloween'];
const LABELS = { auto: '🌓 Auto', light: '☀️ Light', dark: '🌙 Dark', christmas: '🎄 Christmas', easter: '🐣 Easter', summer: '☀️ Summer', halloween: '🎃 Halloween' };
const SNOWFLAKES = 40;
const EGGS = ['🥚', '🐣', '🌷', '🐰', '🌼'];
const EGG_COUNT = 16;
const SUMMER = ['☀️', '🌊', '🍦', '🌴', '🦋', '🫧'];
const SUMMER_COUNT = 14;
const SPOOKY = ['🎃', '🦇', '👻', '🕸️', '🕷️'];
const SPOOKY_COUNT = 16;

const root = document.documentElement;
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

/** Auto means christmas during December and easter during April and summer from June to August and halloween during October, otherwise follow the OS. */
const resolve = (choice) => {
    if (choice !== 'auto') return choice;
    const month = new Date().getMonth();
    if (month === 11) return 'christmas';
    if (month === 3) return 'easter';
    if (month >= 5 && month <= 7) return 'summer';
    if (month === 9) return 'halloween';
    return darkQuery.matches ? 'dark' : 'light';
};

const apply = (choice) => {
    root.dataset.choice = choice;
    root.dataset.theme = resolve(choice);
    const button = $('theme-btn');
    button.textContent = LABELS[choice];
    button.title = `Theme: ${choice} (click to change)`;
};

const createParticle = (className, text, size) => {
    const particle = document.createElement('span');
    particle.className = className;
    particle.textContent = text;
    particle.style.cssText = `
            left: ${Math.random() * 100}%;
            font-size: ${size}px;
            animation-duration: ${8 + Math.random() * 12}s;
            animation-delay: ${-Math.random() * 20}s;
            --drift: ${Math.random() * 80 - 40}px;`;
    return particle;
};

/** Both sets are created; CSS shows the one matching the active theme. */
const createParticles = () => {
    const flakes = Array.from({ length: SNOWFLAKES }, () =>
        createParticle('flake', Math.random() < 0.5 ? '❄' : '❅', 10 + Math.random() * 14));
    const eggs = Array.from({ length: EGG_COUNT }, () =>
        createParticle('egg', EGGS[Math.floor(Math.random() * EGGS.length)], 18 + Math.random() * 12));
    const sun = Array.from({ length: SUMMER_COUNT }, () =>
        createParticle('sun', SUMMER[Math.floor(Math.random() * SUMMER.length)], 18 + Math.random() * 12));
    const spooks = Array.from({ length: SPOOKY_COUNT }, () =>
        createParticle('spook', SPOOKY[Math.floor(Math.random() * SPOOKY.length)], 18 + Math.random() * 12));
    $('snow').replaceChildren(...flakes, ...eggs, ...sun, ...spooks);
};

export const initTheme = () => {
    apply(root.dataset.choice);
    createParticles();

    $('theme-btn').addEventListener('click', () => {
        const next = CHOICES[(CHOICES.indexOf(root.dataset.choice) + 1) % CHOICES.length];
        storage.set('theme', next);
        apply(next);
    });

    darkQuery.addEventListener('change', () => {
        if (root.dataset.choice === 'auto') apply('auto');
    });
};
