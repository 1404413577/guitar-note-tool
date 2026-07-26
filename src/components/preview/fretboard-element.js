import { playGuitarNote } from '@/utils/audio.js';
import { analyzeFretboard } from '@/utils/musicTheory.js';
import { parseFretboard } from '@/utils/fretboard.js';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const MARKER_COLORS = { R: '#d34b4b', B: '#337ecc', G: '#529b2e', Y: '#b88230', P: '#7f56b3' };

const createElement = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
};

const createSvgElement = (tag, attributes = {}, text) => {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
  if (text != null) element.textContent = text;
  return element;
};

const parseMarker = value => {
  const source = String(value || '').trim();
  const match = source.match(/^([RBGYP])?([\[\(])(.*?)([\]\)])$/);
  if (!match) return { text: source, color: 'var(--el-color-primary)', shape: 'circle' };
  return {
    text: match[3],
    color: match[1] ? MARKER_COLORS[match[1]] : 'var(--el-color-primary)',
    shape: match[2] === '[' ? 'square' : 'circle'
  };
};

const getBlockIndex = element => Number.parseInt(element.getAttribute('data-block-index'), 10) || 0;

class FretboardElement extends HTMLElement {
  static get observedAttributes() {
    return ['data-board', 'data-block-index'];
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue && this.isConnected) this.render();
  }

  getSource() {
    try {
      return decodeURIComponent(this.getAttribute('data-board') || '');
    } catch {
      return '';
    }
  }

  dispatchAction(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {
      bubbles: true,
      composed: true,
      detail: { ...detail, blockIndex: getBlockIndex(this) }
    }));
  }

  render() {
    const rawData = this.getSource();
    const model = parseFretboard(rawData);
    this.replaceChildren();

    if (model.strings.length === 0) {
      const error = createElement('div', 'fretboard-empty', '指板内容无效，请至少保留一行弦与品格。');
      error.setAttribute('role', 'alert');
      this.append(error);
      return;
    }

    const card = createElement('section', 'fretboard-card');
    card.setAttribute('aria-label', '交互式吉他指板');
    card.append(this.renderToolbar(model, rawData));
    if (model.warnings.length) {
      const warning = createElement('div', 'fretboard-warning', model.warnings.join('；'));
      warning.setAttribute('role', 'status');
      card.append(warning);
    }
    card.append(this.renderBoard(model, rawData));
    const analysis = analyzeFretboard(model.strings, model.config);
    if (analysis.notes.length) card.append(this.renderAnalysis(analysis));
    this.append(card);
  }

  renderToolbar(model, rawData) {
    const toolbar = createElement('div', 'fretboard-toolbar');
    const meta = createElement('div', 'fretboard-meta');
    const tuningLabel = model.config.tuningTokens.map(token => token.replace(/-?\d$/, '')).join(' ');
    [
      `调弦 ${tuningLabel}`,
      model.config.capo ? `变调夹 ${model.config.capo} 品` : '无变调夹',
      model.config.startFret === 0 ? '包含空弦' : '从 1 品开始',
      model.config.view === 'left' ? '左手视图' : '右手视图',
      model.config.key === 'auto' ? '调性自动' : `调性 ${model.config.key}`
    ].forEach(label => meta.append(createElement('span', 'fretboard-meta-item', label)));

    const settingsButton = createElement('button', 'fretboard-settings-button', '指板设置');
    settingsButton.type = 'button';
    settingsButton.setAttribute('aria-label', '配置调弦、变调夹、视图和调性');
    settingsButton.addEventListener('click', () => this.dispatchAction('fretboard-settings', { rawData, model }));
    toolbar.append(meta, settingsButton);
    return toolbar;
  }

  renderBoard(model, rawData) {
    const strings = model.strings;
    const numStrings = strings.length;
    const numFrets = Math.max(1, ...strings.map(stringData => stringData.frets.length));
    const stringSpacing = 44;
    const fretSpacing = 52;
    const paddingX = 44;
    const paddingY = 36;
    const boardWidth = numFrets * fretSpacing;
    const boardHeight = Math.max(1, numStrings - 1) * stringSpacing;
    const svg = createSvgElement('svg', {
      class: 'fretboard-svg',
      width: boardWidth + paddingX * 2,
      height: boardHeight + paddingY * 2,
      viewBox: `${-paddingX} ${-paddingY} ${boardWidth + paddingX * 2} ${boardHeight + paddingY * 2}`,
      role: 'group',
      'aria-label': `${numStrings} 弦，${numFrets} 品指板`
    });

    strings.forEach((stringData, stringIndex) => {
      const y = stringIndex * stringSpacing;
      svg.append(
        createSvgElement('text', {
          x: -16,
          y: y + 5,
          class: 'fretboard-string-label',
          'text-anchor': 'end'
        }, stringData.displayName || stringData.name),
        createSvgElement('line', {
          x1: 0,
          y1: y,
          x2: boardWidth,
          y2: y,
          class: 'fretboard-string',
          'stroke-width': stringIndex > (numStrings / 2 - 1) ? 2 : 1
        })
      );
    });

    for (let fretLine = 0; fretLine <= numFrets; fretLine += 1) {
      const x = fretLine * fretSpacing;
      svg.append(createSvgElement('line', {
        x1: x,
        y1: 0,
        x2: x,
        y2: boardHeight,
        class: 'fretboard-fret',
        'stroke-width': fretLine === 0 || fretLine === numFrets ? 4 : 2
      }));
    }

    for (let fretIndex = 0; fretIndex < numFrets; fretIndex += 1) {
      const fretNumber = fretIndex + model.config.startFret;
      if (fretNumber !== 0 && ![3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(fretNumber)) continue;
      const visualIndex = model.config.view === 'left' ? numFrets - fretIndex - 1 : fretIndex;
      svg.append(createSvgElement('text', {
        x: visualIndex * fretSpacing + fretSpacing / 2,
        y: boardHeight + 28,
        class: 'fretboard-fret-label',
        'text-anchor': 'middle'
      }, fretNumber));
    }

    const interactionLayer = createSvgElement('g', { class: 'interaction-layer' });
    strings.forEach((stringData, stringIndex) => {
      for (let fretIndex = 0; fretIndex < numFrets; fretIndex += 1) {
        const markerValue = stringData.frets[fretIndex] || '';
        const visualIndex = model.config.view === 'left' ? numFrets - fretIndex - 1 : fretIndex;
        const x = visualIndex * fretSpacing + fretSpacing / 2;
        const y = stringIndex * stringSpacing;
        if (markerValue) {
          const marker = parseMarker(markerValue);
          const shape = marker.shape === 'square'
            ? createSvgElement('rect', { x: x - 12, y: y - 12, width: 24, height: 24, rx: 4, fill: marker.color })
            : createSvgElement('circle', { cx: x, cy: y, r: 12, fill: marker.color });
          svg.append(shape, createSvgElement('text', {
            x,
            y: y + 4,
            class: 'fretboard-marker-label',
            'text-anchor': 'middle'
          }, marker.text));
        }

        const zone = createSvgElement('rect', {
          class: 'fret-zone',
          x: visualIndex * fretSpacing,
          y: y - stringSpacing / 2,
          width: fretSpacing,
          height: stringSpacing,
          tabindex: 0,
          role: 'button',
          'aria-label': `${stringData.displayName || `第 ${stringIndex + 1} 弦`}，${fretIndex + model.config.startFret === 0 ? '空弦' : `第 ${fretIndex + model.config.startFret} 品`}`,
          'data-string': stringIndex,
          'data-fret': fretIndex
        });
        interactionLayer.append(zone);
      }
    });
    svg.append(interactionLayer);

    const activate = target => {
      const zone = target.closest?.('.fret-zone');
      if (!zone) return;
      const stringIndex = Number(zone.getAttribute('data-string'));
      const fretIndex = Number(zone.getAttribute('data-fret'));
      const stringData = strings[stringIndex];
      playGuitarNote(stringData.baseMidi + model.config.capo, fretIndex + model.config.startFret);
      this.dispatchAction('fret-click', {
        sIdx: stringIndex,
        fIdx: fretIndex,
        currentVal: stringData.frets[fretIndex] || '',
        rawData,
        model
      });
    };
    interactionLayer.addEventListener('click', event => activate(event.target));
    interactionLayer.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate(event.target);
    });
    const scroll = createElement('div', 'fretboard-scroll');
    scroll.append(svg);
    return scroll;
  }

  renderAnalysis(analysis) {
    const panel = createElement('div', 'fret-analysis-panel');
    panel.setAttribute('aria-live', 'polite');
    const noteText = analysis.noteDetails
      .map(note => note.degree ? `${note.name}(${note.degree})` : note.name)
      .join(' · ');
    panel.append(createElement('div', 'analysis-row', `音名：${noteText}；最低音：${analysis.bass}`));

    analysis.chordDetails.forEach((chord, index) => {
      const details = [
        chord.label,
        `构成 ${chord.composition.join(' ')}`,
        chord.rootOmitted ? '省略根音' : '',
        chord.missing.length ? `省略 ${chord.missing.join(' ')}` : '',
        `匹配 ${chord.score}`
      ].filter(Boolean).join(' · ');
      const row = createElement('div', `analysis-row chord${index === 0 ? ' is-primary' : ''}`);
      row.append(createElement('strong', '', chord.name), document.createTextNode(` ${details}`));
      panel.append(row);
    });

    analysis.scaleDetails.forEach((scale, index) => {
      const row = createElement('div', `analysis-row scale${index === 0 ? ' is-primary' : ''}`);
      row.append(createElement('strong', '', scale.name), document.createTextNode(` · 已覆盖 ${scale.coverage}% · ${scale.degrees}`));
      panel.append(row);
    });
    return panel;
  }
}

if (typeof window !== 'undefined' && !customElements.get('svg-fretboard')) {
  customElements.define('svg-fretboard', FretboardElement);
}
