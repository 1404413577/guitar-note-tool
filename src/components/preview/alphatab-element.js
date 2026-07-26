import { initAlphaTab } from '@/utils/alphatab.js';

class AlphaTabScoreElement extends HTMLElement {
  static get observedAttributes() {
    return ['data-tex'];
  }

  constructor() {
    super();
    this.api = null;
    this.observer = null;
    this.isLoading = false;
    this.pendingSource = '';
  }

  connectedCallback() {
    this.classList.add('alpha-tab-score');
    this.renderStatus('曲谱将在进入视口后加载', 'idle');

    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          this.observer?.disconnect();
          this.observer = null;
          this.load();
        }
      }, { rootMargin: '240px' });
      this.observer.observe(this);
    } else {
      this.load();
    }
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.observer = null;
    this.api?.destroy();
    this.api = null;
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (name !== 'data-tex' || oldValue === newValue) return;
    this.pendingSource = this.getSource();
    if (this.api) this.api.tex(this.pendingSource);
  }

  getSource() {
    try {
      return decodeURIComponent(this.getAttribute('data-tex') || '');
    } catch {
      return '';
    }
  }

  renderStatus(message, state) {
    this.replaceChildren();
    const status = document.createElement('div');
    status.className = `alpha-tab-status is-${state}`;
    status.textContent = message;
    status.setAttribute('role', state === 'error' ? 'alert' : 'status');
    this.append(status);
  }

  async load() {
    if (this.isLoading || this.api || !this.isConnected) return;
    this.isLoading = true;
    this.renderStatus('正在加载曲谱...', 'loading');

    try {
      const renderer = document.createElement('div');
      renderer.className = 'alpha-tab-renderer';
      this.replaceChildren(renderer);
      this.api = await initAlphaTab(renderer);
      if (!this.isConnected) {
        this.api.destroy();
        this.api = null;
        return;
      }
      let finishRender = null;
      const renderComplete = new Promise(resolve => {
        finishRender = resolve;
        const timeout = setTimeout(resolve, 8000);
        this.api.renderFinished?.on?.(() => {
          clearTimeout(timeout);
          resolve();
        });
      });
      this.api.error?.on?.(error => {
        this.api?.destroy();
        this.api = null;
        this.renderStatus(error?.message || '曲谱解析失败，请检查 AlphaTex 语法', 'error');
        finishRender?.();
      });
      this.pendingSource = this.getSource();
      this.api.tex(this.pendingSource);
      await renderComplete;
    } catch (error) {
      this.api = null;
      this.renderStatus(error?.message || '曲谱加载失败', 'error');
    } finally {
      this.isLoading = false;
    }
  }
}

if (typeof window !== 'undefined' && !customElements.get('alpha-tab-score')) {
  customElements.define('alpha-tab-score', AlphaTabScoreElement);
}
