// The look, chosen per device: dark, white, pink, or the same as the phone. Runs before the first paint, so nothing flashes.
(() => {
  const GROUND = { dark: '#060510', white: '#FFFFFF', pink: '#311D28' };
  const KEY = 'daily-coach-look', light = matchMedia('(prefers-color-scheme: light)');
  const read = () => { try { return localStorage.getItem(KEY) || 'dark'; } catch { return 'dark'; } };
  const show = () => {
    const look = read() === 'phone' ? (light.matches ? 'white' : 'dark') : read(), white = look === 'white';
    document.documentElement.dataset.look = look;
    document.documentElement.style.background = GROUND[look] || '';
    document.querySelector('meta[name="theme-color"]').content = GROUND[look] || GROUND.dark;
    document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content = white ? 'default' : 'black';
  };
  light.addEventListener('change', show);
  addEventListener('storage', (e) => { if (e.key === KEY) show(); });
  window.look = { read, set(v) { try { localStorage.setItem(KEY, v); } catch { return false; } show(); return true; } };
  show();
})();
