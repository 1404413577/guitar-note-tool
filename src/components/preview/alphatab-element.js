import { initAlphaTab } from '@/utils/alphatab.js';

class AlphaTabScoreElement extends HTMLElement {
  static get observedAttributes() {
    return ['data-tex'];
  }

  constructor() {
    super();
    this.api = null;
    this.observer = null;
    this.resizeObserver = null;
    this.renderFrame = null;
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
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.renderFrame) cancelAnimationFrame(this.renderFrame);
    this.renderFrame = null;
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

  formatError(error) {
    const message = error?.message || '曲谱解析失败，请检查 AlphaTex 语法';
    const line = error?.line ?? error?.position?.line ?? message.match(/line\s+(\d+)/i)?.[1];
    const column = error?.column ?? error?.position?.column ?? message.match(/column\s+(\d+)/i)?.[1];
    const location = line ? `（第 ${line} 行${column ? `，第 ${column} 列` : ''}）` : '';
    return `${message}${location}`;
  }

  renderStatus(message, state, options = {}) {
    this.replaceChildren();
    const status = document.createElement('div');
    status.className = `alpha-tab-status is-${state}`;
    status.setAttribute('role', state === 'error' ? 'alert' : 'status');
    const summary = document.createElement('div');
    summary.className = 'alpha-tab-status-message';
    summary.textContent = message;
    status.append(summary);

    if (options.source) {
      const source = document.createElement('pre');
      source.className = 'alpha-tab-error-source';
      source.textContent = options.source
        .split('\n')
        .map((line, index) => `${String(index + 1).padStart(3, ' ')} | ${line}`)
        .join('\n');
      status.append(source);
    }

    if (options.retry) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'alpha-tab-retry';
      retry.textContent = '重新加载';
      retry.addEventListener('click', () => this.load());
      status.append(retry);
    }
    this.append(status);
  }

  observeResize() {
    if (!('ResizeObserver' in window) || !this.api) return;
    let previousWidth = Math.round(this.getBoundingClientRect().width);
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(entries => {
      const nextWidth = Math.round(entries[0]?.contentRect?.width || 0);
      if (!nextWidth || Math.abs(nextWidth - previousWidth) < 2) return;
      previousWidth = nextWidth;
      if (this.renderFrame) cancelAnimationFrame(this.renderFrame);
      this.renderFrame = requestAnimationFrame(() => {
        this.renderFrame = null;
        this.api?.render?.();
      });
    });
    this.resizeObserver.observe(this);
  }

  async load() {
    if (this.isLoading || this.api || !this.isConnected) return;
    this.isLoading = true;
    this.renderStatus('正在加载曲谱...', 'loading');

    try {
      const source = this.getSource();
      if (!source.trim()) throw new Error('AlphaTex 内容为空');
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
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.api?.destroy();
        this.api = null;
        this.isLoading = false;
        this.renderStatus(this.formatError(error), 'error', { source: this.pendingSource || source, retry: true });
        finishRender?.();
      });
      this.pendingSource = source;
      this.api.tex(this.pendingSource);
      await renderComplete;
      if (this.api) this.observeResize();
    } catch (error) {
      this.api = null;
      this.renderStatus(this.formatError(error), 'error', { source: this.getSource(), retry: true });
    } finally {
      this.isLoading = false;
    }
  }
}

if (typeof window !== 'undefined' && !customElements.get('alpha-tab-score')) {
  customElements.define('alpha-tab-score', AlphaTabScoreElement);
}
