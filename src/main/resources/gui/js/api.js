const START_URL = 'https://game-management-api.dkarlsso.com/start';

export const getJson = async (url, { timeout } = {}) => {
    const response = await fetch(url, {
        cache: 'no-store',
        signal: timeout ? AbortSignal.timeout(timeout) : undefined,
    });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json();
};

export const startServer = async (id, password) => {
    const query = new URLSearchParams({ id, password });
    const response = await fetch(`${START_URL}?${query}`);
    if (!response.ok) throw new Error(`Start failed: HTTP ${response.status}`);
};
