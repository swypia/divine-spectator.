// Fullscreen on/off, with the older "webkit" names as a fallback.
// iPhone Safari does not allow fullscreen for web pages, so `fullscreen.supported`
// is false there and the button is hidden instead of doing nothing.
const root = document.documentElement;

const requestFn = root.requestFullscreen || root.webkitRequestFullscreen;
const exitFn = document.exitFullscreen || document.webkitExitFullscreen;

export const fullscreen = {
  supported: !!requestFn && !!exitFn,

  isOn() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  },

  async toggle() {
    try {
      if (this.isOn()) {
        await exitFn.call(document);
        try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch { /* ignore */ }
      } else {
        await requestFn.call(root);
        // Phones: also ask for landscape (only works while fullscreen)
        try {
          if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
        } catch { /* not supported: the rotate overlay handles it */ }
      }
    } catch (e) {
      console.warn('Fullscreen failed', e);
    }
  },

  onChange(fn) {
    document.addEventListener('fullscreenchange', fn);
    document.addEventListener('webkitfullscreenchange', fn);
  },
};
