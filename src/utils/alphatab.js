// src/utils/alphatab.js
import * as alphaTab from '@coderline/alphatab';

export const initAlphaTab = (container, options = {}) => {
  const defaultOptions = {
    core: {
      engine: 'html5',
      useWorkers: false,
      fontDirectory: '/font/' 
    },
    display: {
      layoutMode: 'page',
      staveProfile: 'Tab' // <--- 将 'Score' 修改为 'Tab'
    },
    player: {
      enablePlayer: false
    }
  };

  const mergedOptions = { ...defaultOptions, ...options };
  return new alphaTab.AlphaTabApi(container, mergedOptions);
};