// Runs before first paint. Keep it tiny and dependency free (classic script, not a module).
(() => {
    let choice = 'auto';
    try { choice = localStorage.getItem('theme') || 'auto'; } catch { /* storage blocked */ }

    const month = new Date().getMonth();
    const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
    const seasonal = month === 11 ? 'christmas' : month === 3 ? 'easter' : month >= 5 && month <= 7 ? 'summer' : month === 9 ? 'halloween' : null;
    const theme = choice !== 'auto' ? choice : seasonal ?? (prefersDark ? 'dark' : 'light');

    document.documentElement.dataset.choice = choice;
    document.documentElement.dataset.theme = theme;
})();
