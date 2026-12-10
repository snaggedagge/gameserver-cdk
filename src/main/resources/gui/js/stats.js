import { $ } from './dom.js';

const money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoursFmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

const th = (text) => Object.assign(document.createElement('th'), { textContent: text });
const td = (text, className = '') => Object.assign(document.createElement('td'), { textContent: text, className });

const costCell = (cost, hours, className) => {
    const cell = td(`${money.format(cost)} $`, className);
    const small = document.createElement('small');
    small.textContent = `${hoursFmt.format(hours)} h`;
    cell.append(small);
    return cell;
};

const row = (...cells) => {
    const tr = document.createElement('tr');
    tr.append(...cells);
    return tr;
};

const sum = (values) => values.reduce((a, b) => a + b, 0);

export const renderStats = (stats, games) => {
    const names = new Map(games.map((g) => [g.id, g.name]));
    const { months } = stats;

    // Per server: one {cost, hours} entry per month
    const servers = Object.keys(stats.servers).sort().map((id) => ({
        name: names.get(id) ?? id,
        cost: months.map((_, i) => stats.servers[id].cost?.[i] ?? 0),
        hours: months.map((_, i) => stats.servers[id].hours?.[i] ?? 0),
    }));

    $('stats-head').replaceChildren(row(th('Server'), ...months.map(th), th('Total')));

    $('stats-body').replaceChildren(...servers.map((s) => row(
        td(s.name),
        ...months.map((_, i) => costCell(s.cost[i], s.hours[i])),
        costCell(sum(s.cost), sum(s.hours), 'total'),
    )));

    const colCost = months.map((_, i) => sum(servers.map((s) => s.cost[i])));
    const colHours = months.map((_, i) => sum(servers.map((s) => s.hours[i])));
    $('stats-foot').replaceChildren(row(
        td('All'),
        ...months.map((_, i) => costCell(colCost[i], colHours[i])),
        costCell(sum(colCost), sum(colHours)),
    ));

    $('stats-wrap').hidden = false;
    $('stats-info').textContent =
        'Total cost (all resources) and EC2 hours per server. Updated weekly, last updated ' +
        `${new Date(stats.generated).toLocaleDateString()}. Current month is incomplete.`;
};
