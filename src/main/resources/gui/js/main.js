import { $ } from './dom.js';
import { getJson } from './api.js';
import { initTheme } from './theme.js';
import { initGames } from './games.js';
import { renderStats } from './stats.js';

initTheme();

try {
    const games = await getJson('games-1.json');
    initGames(games);

    try {
        renderStats(await getJson('stats.json'), games);
    } catch {
        $('stats-info').textContent = 'No statistics available yet. They are updated weekly.';
    }
} catch {
    $('games').setAttribute('aria-busy', 'false');
    $('games').textContent = 'Could not load the server list.';
    $('stats-info').textContent = '';
}
