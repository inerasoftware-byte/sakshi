(() => {
  const bar = document.getElementById('install'), help = document.getElementById('installhelp');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let prompt = null;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.warn);
  if (standalone) return;
  bar.hidden = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; bar.hidden = false; });
  addEventListener('appinstalled', () => { bar.hidden = true; });
  document.getElementById('installbtn').onclick = async () => {
    if (prompt) { prompt.prompt(); await prompt.userChoice; prompt = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    help.textContent = ios
      ? 'Tap the Share button, then "Add to Home Screen".'
      : 'Open this link in Chrome or Edge, open the browser menu, then choose "Install app" or "Add to Home screen". If it is already installed, open it from your apps.';
  };
  document.getElementById('installclose').onclick = () => { bar.hidden = true; };
})();
