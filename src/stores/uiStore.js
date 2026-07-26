import { defineStore } from 'pinia';

const THEME_KEY = 'guitar_learning_theme';
const VALID_THEMES = new Set(['system', 'light', 'dark']);
let themeMediaQuery = null;
let themeMediaListener = null;

const readThemePreference = () => {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return VALID_THEMES.has(value) ? value : 'system';
  } catch {
    return 'system';
  }
};

const prefersDark = () => typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const useUiStore = defineStore('uiStore', {
  state: () => ({
    sidebarWidth: 280,
    isSidebarOpen: false,
    themePreference: readThemePreference(),
    systemDark: prefersDark()
  }),

  getters: {
    resolvedTheme: state => state.themePreference === 'system'
      ? (state.systemDark ? 'dark' : 'light')
      : state.themePreference,
    isDarkMode() {
      return this.resolvedTheme === 'dark';
    },
    themeLabel: state => ({ system: '跟随系统', light: '浅色', dark: '深色' })[state.themePreference]
  },

  actions: {
    setSidebarWidth(width) {
      this.sidebarWidth = Math.min(400, Math.max(220, width));
    },

    openSidebar() {
      this.isSidebarOpen = true;
    },

    closeSidebar() {
      this.isSidebarOpen = false;
    },

    applyTheme() {
      if (typeof document === 'undefined') return;
      document.documentElement.classList.toggle('dark', this.isDarkMode);
      document.documentElement.style.colorScheme = this.resolvedTheme;
    },

    setTheme(theme) {
      if (!VALID_THEMES.has(theme)) return;
      this.themePreference = theme;
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // The selected theme still applies for the current session.
      }
      this.applyTheme();
    },

    initializeTheme() {
      this.themePreference = readThemePreference();
      this.systemDark = prefersDark();
      this.applyTheme();

      if (typeof window === 'undefined' || !window.matchMedia) return;
      if (themeMediaQuery && themeMediaListener) {
        themeMediaQuery.removeEventListener?.('change', themeMediaListener);
      }
      themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      themeMediaListener = event => {
        this.systemDark = event.matches;
        if (this.themePreference === 'system') this.applyTheme();
      };
      themeMediaQuery.addEventListener?.('change', themeMediaListener);
    }
  }
});
