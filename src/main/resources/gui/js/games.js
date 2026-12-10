import { $, storage, toast } from './dom.js';
import { getJson, startServer } from './api.js';

/** How long a server is shown as "starting" after pressing start, if it does not answer yet */
const STARTING_GRACE_MS = 10 * 60 * 1000;
const STATUS_TIMEOUT_MS = 3000;
const STATUS_POLL_MS = 15_000;

const startedRecently = (id) => {
    const started = Number.parseInt(storage.get(`started-${id}`), 10);
    return Number.isFinite(started) && Date.now() - started < STARTING_GRACE_MS;
};

const setBadge = (id, state, text) => {
    const badge = document.querySelector(`[data-id="${CSS.escape(id)}"] .badge`);
    if (!badge) return;
    badge.className = `badge ${state}`;
    badge.textContent = text;
};

const pollStatus = async (game) => {
    if (!game.statusUrl) return setBadge(game.id, 'offline', 'Unknown');
    try {
        const status = await getJson(game.statusUrl, { timeout: STATUS_TIMEOUT_MS });
        if (status.status !== 'running') return setBadge(game.id, 'starting', 'Starting');
        const players = status.maxPlayers ? `${status.players}/${status.maxPlayers}` : status.players;
        setBadge(game.id, 'running', `Running · ${players} players`);
    } catch {
        // No answer means stopped, or booting and not serving the API yet
        if (startedRecently(game.id)) setBadge(game.id, 'starting', 'Starting');
        else setBadge(game.id, 'offline', 'Offline');
    }
};

/* ---- Password dialog ---- */

const dialog = $('pw-dialog');
let pending = null;

const askStart = (game, card) => {
    pending = { game, card };
    $('pw-title').textContent = `Start ${game.name}`;
    $('pw-input').value = '';
    dialog.showModal();
    $('pw-input').focus();
};

const submitStart = async () => {
    const password = $('pw-input').value;
    if (!pending || !password) return;
    const { game, card } = pending;
    card.disabled = true;
    try {
        await startServer(game.id, password);
        storage.set(`started-${game.id}`, String(Date.now()));
        setBadge(game.id, 'starting', 'Starting');
        toast(`${game.name} is starting. This takes a few minutes.`);
    } catch {
        toast('Failed to start the game. Wrong password?');
    } finally {
        card.disabled = false;
    }
};

export const initGames = (games) => {
    const grid = $('games');
    const template = $('game-card');

    const cards = games.map((game) => {
        const card = template.content.firstElementChild.cloneNode(true);
        card.dataset.id = game.id;
        card.querySelector('img').src = game.logo;
        card.querySelector('.name').textContent = game.name;
        card.querySelector('.host').textContent = game.hostname ?? game.id;
        card.addEventListener('click', () => askStart(game, card));
        return card;
    });
    grid.replaceChildren(...cards);
    grid.setAttribute('aria-busy', 'false');

    $('pw-cancel').addEventListener('click', () => dialog.close());
    $('pw-form').addEventListener('submit', submitStart);

    const pollAll = () => games.forEach(pollStatus);
    pollAll();
    setInterval(pollAll, STATUS_POLL_MS);
};
