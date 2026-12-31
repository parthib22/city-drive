// Installing as an app: needs HTTPS (or localhost), so a file opened from disk is left alone
const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
let offer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; });
if (secure && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// returns a message for the settings menu
export async function install() {
  if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && offer === null || navigator.standalone) return 'Already running as an app';
  if (!secure) return 'Open the game from an HTTPS link to install it';
  if (offer) {
    const prompt = offer; offer = null; // each offer can be used once
    prompt.prompt();
    return (await prompt.userChoice).outcome === 'accepted' ? 'Installing' : 'Install cancelled';
  }
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return 'In Safari, tap Share, then Add to Home Screen';
  return 'Use your browser menu: Install app or Add to Home screen. It may already be installed';
}
