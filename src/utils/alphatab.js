let alphaTabModulePromise = null;

const loadAlphaTab = () => {
  if (!alphaTabModulePromise) {
    alphaTabModulePromise = import('@coderline/alphatab');
  }
  return alphaTabModulePromise;
};

export const initAlphaTab = async (container, options = {}) => {
  const alphaTab = await loadAlphaTab();
  const baseUrl = import.meta.env.BASE_URL || '/';
  const defaultOptions = {
    core: {
      engine: 'html5',
      useWorkers: false,
      fontDirectory: `${baseUrl}font/`
    },
    display: {
      layoutMode: 'page',
      staveProfile: 'Tab'
    },
    player: {
      enablePlayer: false
    }
  };

  const mergedOptions = {
    ...defaultOptions,
    ...options,
    core: { ...defaultOptions.core, ...(options.core || {}) },
    display: { ...defaultOptions.display, ...(options.display || {}) },
    player: { ...defaultOptions.player, ...(options.player || {}) }
  };

  return new alphaTab.AlphaTabApi(container, mergedOptions);
};
