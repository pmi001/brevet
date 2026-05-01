(function () {
  const catalogEl = document.getElementById('catalog-data');
  const CATALOG = catalogEl ? JSON.parse(catalogEl.textContent || '{}') : {};

  const subjectNav = document.getElementById('subject-nav');
  const themeNav = document.getElementById('theme-nav');
  const workspaceTitle = document.getElementById('workspace-title');
  const workspaceSubtitle = document.getElementById('workspace-subtitle');
  const workspaceStatus = document.getElementById('workspace-status');
  const sidebarToggle = document.getElementById('sidebar-toggle');

  const tabCourse = document.getElementById('tab-course');
  const tabRevision = document.getElementById('tab-revision');
  const tabExercise = document.getElementById('tab-exercise');
  const panelCourse = document.getElementById('panel-course');
  const panelRevision = document.getElementById('panel-revision');
  const panelExercise = document.getElementById('panel-exercise');

  const courseRequest = document.getElementById('course-request');
  const courseGenerate = document.getElementById('course-generate');
  const courseOutput = document.getElementById('course-output');

  const revisionGenerate = document.getElementById('revision-generate');
  const revisionCorrect = document.getElementById('revision-correct');
  const revisionOutput = document.getElementById('revision-output');
  const revisionResults = document.getElementById('revision-results');
  const revisionProgressBar = document.getElementById('revision-progress-bar');
  const revisionProgressLabel = document.getElementById('revision-progress-label');
  const revisionProgressState = document.getElementById('revision-progress-state');
  const revisionSteps = Array.from(document.querySelectorAll('[data-revision-step]'));

  const exerciseRequest = document.getElementById('exercise-request');
  const exerciseGenerate = document.getElementById('exercise-generate');
  const exerciseOutput = document.getElementById('exercise-output');
  const exerciseAnswer = document.getElementById('exercise-answer');
  const exerciseCorrect = document.getElementById('exercise-correct');
  const exerciseCorrection = document.getElementById('exercise-correction');
  const exerciseHint = document.getElementById('exercise-hint');
  const exerciseHintOutput = document.getElementById('exercise-hint-output');

  const STORAGE_KEY = 'soutien-scolaire-3e-workspace-v1';
  const SIDEBAR_KEY = 'soutien-scolaire-3e-sidebar-collapsed-v1';
  const MATH_DELIMITERS = [
    { left: '\\(', right: '\\)', display: false },
    { left: '\\[', right: '\\]', display: true },
    { left: '$$', right: '$$', display: true },
    { left: '$', right: '$', display: false },
  ];

  const defaults = getDefaultSelection();
  const state = normalizeState(loadState() || {
    subject: defaults.subject,
    theme: defaults.theme,
    activeTab: 'course',
    workspaces: {},
  });

  let busy = false;
  let sidebarCollapsed = loadSidebarCollapsed();

  function getDefaultSelection() {
    const subjects = Object.keys(CATALOG);
    const subject = subjects[0] || '';
    const themes = subject && Array.isArray(CATALOG[subject]) ? CATALOG[subject] : [];
    return { subject, theme: themes[0] || '' };
  }

  function blankWorkspace() {
    return {
      course: {
        prompt: '',
        content: '',
        figure: null,
        history: [],
      },
      exercise: {
        prompt: '',
        content: '',
        figure: null,
        answer: '',
        correction: '',
        evaluation: '',
        hint: '',
        hintLevel: 0,
        history: [],
      },
      revision: {
        prompt: '',
        quiz: null,
        answers: {},
        result: null,
        raw: '',
        resultRaw: '',
        history: [],
        seed: null,
      },
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function loadSidebarCollapsed() {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Ignore storage quota issues in the browser.
    }
  }

  function saveSidebarCollapsed() {
    try {
      localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed ? '1' : '0');
    } catch (error) {
      // Ignore storage quota issues in the browser.
    }
  }

  function normalizeState(raw) {
    const normalized = {
      subject: typeof raw.subject === 'string' ? raw.subject : defaults.subject,
      theme: typeof raw.theme === 'string' ? raw.theme : defaults.theme,
      activeTab: raw.activeTab === 'revision' ? 'revision' : raw.activeTab === 'exercise' ? 'exercise' : 'course',
      workspaces: raw.workspaces && typeof raw.workspaces === 'object' ? raw.workspaces : {},
    };

    if (!CATALOG[normalized.subject]) {
      normalized.subject = defaults.subject;
    }

    const subjectThemes = Array.isArray(CATALOG[normalized.subject]) ? CATALOG[normalized.subject] : [];
    if (!subjectThemes.includes(normalized.theme)) {
      normalized.theme = subjectThemes[0] || '';
    }

    if (!normalized.workspaces[normalized.subject]) {
      normalized.workspaces[normalized.subject] = {};
    }
    subjectThemes.forEach((theme) => {
      if (!normalized.workspaces[normalized.subject][theme]) {
        normalized.workspaces[normalized.subject][theme] = blankWorkspace();
      } else {
        normalized.workspaces[normalized.subject][theme] = normalizeWorkspace(normalized.workspaces[normalized.subject][theme]);
      }
    });

    return normalized;
  }

  function normalizeWorkspace(workspace) {
    const safe = blankWorkspace();
    if (!workspace || typeof workspace !== 'object') {
      return safe;
    }

    if (workspace.course && typeof workspace.course === 'object') {
      safe.course.prompt = typeof workspace.course.prompt === 'string' ? workspace.course.prompt : '';
      safe.course.content = typeof workspace.course.content === 'string' ? workspace.course.content : '';
      safe.course.figure = workspace.course.figure && typeof workspace.course.figure === 'object' ? workspace.course.figure : null;
      safe.course.history = Array.isArray(workspace.course.history) ? workspace.course.history.slice(-6) : [];
    }

    if (workspace.exercise && typeof workspace.exercise === 'object') {
      safe.exercise.prompt = typeof workspace.exercise.prompt === 'string' ? workspace.exercise.prompt : '';
      safe.exercise.content = typeof workspace.exercise.content === 'string' ? workspace.exercise.content : '';
      safe.exercise.figure = workspace.exercise.figure && typeof workspace.exercise.figure === 'object' ? workspace.exercise.figure : null;
      safe.exercise.answer = typeof workspace.exercise.answer === 'string' ? workspace.exercise.answer : '';
      safe.exercise.correction = typeof workspace.exercise.correction === 'string' ? workspace.exercise.correction : '';
      safe.exercise.evaluation = typeof workspace.exercise.evaluation === 'string' ? workspace.exercise.evaluation : '';
      safe.exercise.hint = typeof workspace.exercise.hint === 'string' ? workspace.exercise.hint : '';
      safe.exercise.hintLevel = Number.isInteger(workspace.exercise.hintLevel) ? workspace.exercise.hintLevel : 0;
      safe.exercise.history = Array.isArray(workspace.exercise.history) ? workspace.exercise.history.slice(-6) : [];
    }

    if (workspace.revision && typeof workspace.revision === 'object') {
      safe.revision.prompt = typeof workspace.revision.prompt === 'string' ? workspace.revision.prompt : '';
      safe.revision.quiz = workspace.revision.quiz && typeof workspace.revision.quiz === 'object' ? workspace.revision.quiz : null;
      safe.revision.answers = workspace.revision.answers && typeof workspace.revision.answers === 'object' ? workspace.revision.answers : {};
      safe.revision.result = workspace.revision.result && typeof workspace.revision.result === 'object' ? workspace.revision.result : null;
      safe.revision.raw = typeof workspace.revision.raw === 'string' ? workspace.revision.raw : '';
      safe.revision.resultRaw = typeof workspace.revision.resultRaw === 'string' ? workspace.revision.resultRaw : '';
      safe.revision.history = Array.isArray(workspace.revision.history) ? workspace.revision.history.slice(-6) : [];
      safe.revision.seed = Number.isFinite(workspace.revision.seed) ? workspace.revision.seed : null;
    }

    return safe;
  }

  function currentWorkspace() {
    if (!state.workspaces[state.subject]) {
      state.workspaces[state.subject] = {};
    }
    if (!state.workspaces[state.subject][state.theme]) {
      state.workspaces[state.subject][state.theme] = blankWorkspace();
    } else {
      state.workspaces[state.subject][state.theme] = normalizeWorkspace(state.workspaces[state.subject][state.theme]);
    }
    return state.workspaces[state.subject][state.theme];
  }

  function subjectThemes(subject) {
    return Array.isArray(CATALOG[subject]) ? CATALOG[subject] : [];
  }

  function setStatus(text) {
    workspaceStatus.textContent = text;
  }

  function updateSidebarToggleLabel() {
    const label = sidebarCollapsed ? 'Afficher le plan' : 'Masquer le plan';
    if (sidebarToggle) sidebarToggle.textContent = label;
  }

  function applySidebarState() {
    const shell = document.querySelector('.app-shell');
    if (shell) {
      shell.classList.toggle('sidebar-collapsed', sidebarCollapsed);
    }
    updateSidebarToggleLabel();
  }

  function toggleSidebar() {
    sidebarCollapsed = !sidebarCollapsed;
    saveSidebarCollapsed();
    applySidebarState();
  }

  function setBusy(nextBusy, label) {
    busy = nextBusy;
    courseGenerate.disabled = busy;
    if (revisionGenerate) revisionGenerate.disabled = busy;
    if (revisionCorrect) revisionCorrect.disabled = busy;
    exerciseGenerate.disabled = busy;
    exerciseCorrect.disabled = busy;
    exerciseHint.disabled = busy;
    document.querySelectorAll('.quick-btn').forEach((button) => {
      button.disabled = busy;
    });
    setStatus(label || (busy ? 'Génération en cours…' : 'Prêt'));
  }

  function clampHistory(history) {
    return Array.isArray(history) ? history.slice(-6) : [];
  }

  function renderSubjects() {
    subjectNav.innerHTML = '';
    Object.entries(CATALOG).forEach(([subject, themes]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `nav-btn${subject === state.subject ? ' active' : ''}`;
      button.innerHTML = `<span class="title">${subject}</span><span class="meta">${themes.length} thème${themes.length > 1 ? 's' : ''}</span>`;
      button.addEventListener('click', () => {
        if (state.subject === subject) return;
        state.subject = subject;
        const firstTheme = subjectThemes(subject)[0] || '';
        state.theme = firstTheme;
        state.activeTab = 'course';
        ensureWorkspace(subject, firstTheme);
        saveState();
        renderAll();
      });
      subjectNav.appendChild(button);
    });
  }

  function renderThemes() {
    themeNav.innerHTML = '';
    const themes = subjectThemes(state.subject);
    themes.forEach((theme) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `nav-btn${theme === state.theme ? ' active' : ''}`;
      button.innerHTML = `<span class="title">${theme}</span><span class="meta">3e</span>`;
      button.addEventListener('click', () => {
        if (state.theme === theme) return;
        state.theme = theme;
        state.activeTab = 'course';
        ensureWorkspace(state.subject, theme);
        saveState();
        renderAll();
      });
      themeNav.appendChild(button);
    });
  }

  function renderHeader() {
    workspaceTitle.textContent = `${state.subject}${state.theme ? ` · ${state.theme}` : ''}`;
    if (!state.theme) {
      workspaceSubtitle.textContent = 'Choisis un thème du programme pour lancer le travail.';
      return;
    }

    const modeLabel = state.activeTab === 'revision'
      ? 'questionnaire de révision'
      : state.activeTab === 'exercise'
        ? 'exercices guidés'
        : 'conversation de cours';
    workspaceSubtitle.textContent = `Travail guidé en ${state.subject.toLowerCase()} pour la classe de 3e. Le ${modeLabel} s'adapte aux interactions de l'élève.`;
  }

  function renderTabs() {
    const tabButtons = [tabCourse, tabRevision, tabExercise].filter(Boolean);
    tabButtons.forEach((button) => {
      const tab = button.dataset.tab;
      button.classList.toggle('active', tab === state.activeTab);
    });
    panelCourse.classList.toggle('active', state.activeTab === 'course');
    if (panelRevision) {
      panelRevision.classList.toggle('active', state.activeTab === 'revision');
    }
    panelExercise.classList.toggle('active', state.activeTab === 'exercise');
  }

  function renderQuickActions() {
    document.querySelectorAll('[data-course-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        const workspace = currentWorkspace();
        workspace.course.prompt = button.dataset.coursePreset || '';
        courseRequest.value = workspace.course.prompt;
        saveState();
        fetchWorkspaceContent('course');
      });
    });

    document.querySelectorAll('[data-exercise-preset]').forEach((button) => {
      button.addEventListener('click', () => {
        const workspace = currentWorkspace();
        workspace.exercise.prompt = button.dataset.exercisePreset || '';
        exerciseRequest.value = workspace.exercise.prompt;
        saveState();
        fetchWorkspaceContent('exercise');
      });
    });

    document.querySelectorAll('[data-hint-level]').forEach((button) => {
      button.addEventListener('click', () => {
        const level = parseInt(button.dataset.hintLevel || '1', 10) || 1;
        fetchWorkspaceContent('hint', { hintLevel: level });
      });
    });
  }

  function createChatBubble(role, content, figure = null) {
    const isUser = (role || '').toLowerCase().includes('élève') || (role || '').toLowerCase().includes('user') || (role || '').toLowerCase().includes('toi');
    const bubble = document.createElement('div');
    bubble.className = `chat-message ${isUser ? 'user' : 'assistant'}`;

    const label = document.createElement('span');
    label.className = 'chat-role';
    label.textContent = isUser ? 'Toi' : 'IA';
    bubble.appendChild(label);

    const body = document.createElement('div');
    body.className = 'chat-content';
    if (figure) {
      const figureHost = document.createElement('div');
      renderFigure(figureHost, figure);
      body.appendChild(figureHost);
    }
    const textHost = document.createElement('div');
    renderMarkdown(textHost, content || '');
    body.appendChild(textHost);
    bubble.appendChild(body);

    return bubble;
  }

  function ensureWorkspace(subject, theme) {
    if (!state.workspaces[subject]) {
      state.workspaces[subject] = {};
    }
    if (!state.workspaces[subject][theme]) {
      state.workspaces[subject][theme] = blankWorkspace();
    } else {
      state.workspaces[subject][theme] = normalizeWorkspace(state.workspaces[subject][theme]);
    }
    return state.workspaces[subject][theme];
  }

  function protectMathForMarkdown(text) {
    const placeholder = {
      inlineOpen: '\uE001',
      inlineClose: '\uE002',
      blockOpen: '\uE003',
      blockClose: '\uE004',
    };

    return (text || '')
      .replace(/\\\(/g, placeholder.inlineOpen)
      .replace(/\\\)/g, placeholder.inlineClose)
      .replace(/\\\[/g, placeholder.blockOpen)
      .replace(/\\\]/g, placeholder.blockClose);
  }

  function restoreMathPlaceholders(html) {
    return (html || '')
      .replace(/\uE001/g, '\\(')
      .replace(/\uE002/g, '\\)')
      .replace(/\uE003/g, '\\[')
      .replace(/\uE004/g, '\\]');
  }

  function markdownToSafeHtml(text) {
    const raw = window.marked ? window.marked.parse(protectMathForMarkdown(text || '')) : `<p>${(text || '').replace(/\n/g, '<br>')}</p>`;
    const sanitized = window.DOMPurify ? window.DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } }) : raw;
    return restoreMathPlaceholders(sanitized);
  }

  function renderMathIn(container) {
    if (window.renderMathInElement) {
      try {
        window.renderMathInElement(container, {
          delimiters: MATH_DELIMITERS,
          throwOnError: false,
          strict: false,
        });
      } catch (error) {
        // Ignore rendering errors in formulas.
      }
    }
  }

  function renderMarkdown(container, text) {
    container.innerHTML = markdownToSafeHtml(text || '');
    renderMathIn(container);
  }

  function renderFigure(container, figure) {
    container.innerHTML = '';
    if (!figure || typeof figure !== 'object') return;

    const w = figure.width || 400;
    const h = figure.height || 300;

    if (Array.isArray(figure.functions)) {
      renderFunctionGraph(container, figure, w, h);
    } else if (Array.isArray(figure.elements)) {
      renderGeometry(container, figure, w, h);
    }
  }

  function renderGeometry(container, figure, w, h) {
    const elements = figure.elements || [];
    let xMin = figure.xMin;
    let xMax = figure.xMax;
    let yMin = figure.yMin;
    let yMax = figure.yMax;

    if (xMin == null || xMax == null || yMin == null || yMax == null) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      elements.forEach((el) => {
        if (el.center) {
          const radius = el.radius || 0;
          minX = Math.min(minX, el.center[0] - radius);
          maxX = Math.max(maxX, el.center[0] + radius);
          minY = Math.min(minY, el.center[1] - radius);
          maxY = Math.max(maxY, el.center[1] + radius);
        }
        if (el.from && el.to) {
          minX = Math.min(minX, el.from[0], el.to[0]);
          maxX = Math.max(maxX, el.from[0], el.to[0]);
          minY = Math.min(minY, el.from[1], el.to[1]);
          maxY = Math.max(maxY, el.from[1], el.to[1]);
        }
        if (Array.isArray(el.points)) {
          el.points.forEach((point) => {
            minX = Math.min(minX, point[0]);
            maxX = Math.max(maxX, point[0]);
            minY = Math.min(minY, point[1]);
            maxY = Math.max(maxY, point[1]);
          });
        }
        if (el.coords) {
          minX = Math.min(minX, el.coords[0]);
          maxX = Math.max(maxX, el.coords[0]);
          minY = Math.min(minY, el.coords[1]);
          maxY = Math.max(maxY, el.coords[1]);
        }
      });

      if (minX === Infinity) minX = 0;
      if (maxX === -Infinity) maxX = 5;
      if (minY === Infinity) minY = 0;
      if (maxY === -Infinity) maxY = 5;

      const padX = (maxX - minX) * 0.1 || 1;
      const padY = (maxY - minY) * 0.1 || 1;
      xMin = xMin ?? (minX - padX);
      xMax = xMax ?? (maxX + padX);
      yMin = yMin ?? (minY - padY);
      yMax = yMax ?? (maxY + padY);
    }

    const scaleX = w / (xMax - xMin);
    const scaleY = h / (yMax - yMin);
    const scale = Math.min(scaleX, scaleY);
    const ox = (w - (xMax - xMin) * scale) / 2 - xMin * scale;
    const oy = h - (h - (yMax - yMin) * scale) / 2 + yMin * scale;

    function toSvg(x, y) {
      return [ox + x * scale, oy - y * scale];
    }

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);

    elements.forEach((el) => {
      const type = (el.type || '').toLowerCase();
      if (type === 'circle' && el.center && el.radius != null) {
        const [cx, cy] = toSvg(el.center[0], el.center[1]);
        const circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', el.radius * scale);
        circle.setAttribute('fill', 'none');
        circle.setAttribute('stroke', '#cbd5e1');
        circle.setAttribute('stroke-width', '2');
        svg.appendChild(circle);
      } else if (type === 'line' && el.from && el.to) {
        const [x1, y1] = toSvg(el.from[0], el.from[1]);
        const [x2, y2] = toSvg(el.to[0], el.to[1]);
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        line.setAttribute('stroke', '#cbd5e1');
        line.setAttribute('stroke-width', '2');
        svg.appendChild(line);
      } else if (type === 'polygon' && Array.isArray(el.points) && el.points.length) {
        const points = el.points.map((point) => toSvg(point[0], point[1]).join(',')).join(' ');
        const polygon = document.createElementNS(ns, 'polygon');
        polygon.setAttribute('points', points);
        polygon.setAttribute('fill', 'rgba(56, 189, 248, 0.12)');
        polygon.setAttribute('stroke', '#cbd5e1');
        polygon.setAttribute('stroke-width', '2');
        svg.appendChild(polygon);
        if (el.label) {
          const center = centroid(el.points);
          const [tx, ty] = toSvg(center[0], center[1]);
          const text = document.createElementNS(ns, 'text');
          text.setAttribute('x', tx);
          text.setAttribute('y', ty);
          text.setAttribute('text-anchor', 'middle');
          text.setAttribute('dominant-baseline', 'middle');
          text.setAttribute('font-size', '14');
          text.setAttribute('fill', '#e2e8f0');
          text.textContent = el.label;
          svg.appendChild(text);
        }
      } else if (type === 'point' && el.coords) {
        const [px, py] = toSvg(el.coords[0], el.coords[1]);
        const point = document.createElementNS(ns, 'circle');
        point.setAttribute('cx', px);
        point.setAttribute('cy', py);
        point.setAttribute('r', 4);
        point.setAttribute('fill', '#e2e8f0');
        svg.appendChild(point);
        if (el.label) {
          const text = document.createElementNS(ns, 'text');
          text.setAttribute('x', px + 10);
          text.setAttribute('y', py);
          text.setAttribute('text-anchor', 'start');
          text.setAttribute('dominant-baseline', 'middle');
          text.setAttribute('font-size', '12');
          text.setAttribute('fill', '#e2e8f0');
          text.textContent = el.label;
          svg.appendChild(text);
        }
      }
    });

    const wrap = document.createElement('div');
    wrap.className = 'figure-container';
    wrap.appendChild(svg);
    container.appendChild(wrap);
  }

  function centroid(points) {
    const sum = points.reduce((acc, point) => {
      acc.x += point[0];
      acc.y += point[1];
      return acc;
    }, { x: 0, y: 0 });
    return [sum.x / points.length, sum.y / points.length];
  }

  function renderFunctionGraph(container, figure, w, h) {
    const xMin = figure.xMin ?? -5;
    const xMax = figure.xMax ?? 5;
    const yMin = figure.yMin ?? -5;
    const yMax = figure.yMax ?? 5;
    const padding = { left: 40, right: 20, top: 20, bottom: 40 };
    const plotW = w - padding.left - padding.right;
    const plotH = h - padding.top - padding.bottom;
    const scaleX = plotW / (xMax - xMin);
    const scaleY = plotH / (yMax - yMin);
    const ox = padding.left - xMin * scaleX;
    const oy = padding.top + yMax * scaleY;

    function toSvg(x, y) {
      return [ox + x * scaleX, oy - y * scaleY];
    }

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);

    const [x0, y0] = toSvg(0, 0);
    const axisX = document.createElementNS(ns, 'line');
    axisX.setAttribute('x1', padding.left);
    axisX.setAttribute('y1', oy);
    axisX.setAttribute('x2', w - padding.right);
    axisX.setAttribute('y2', oy);
    axisX.setAttribute('stroke', '#94a3b8');
    axisX.setAttribute('stroke-width', '1');

    const axisY = document.createElementNS(ns, 'line');
    axisY.setAttribute('x1', ox);
    axisY.setAttribute('y1', padding.top);
    axisY.setAttribute('x2', ox);
    axisY.setAttribute('y2', h - padding.bottom);
    axisY.setAttribute('stroke', '#94a3b8');
    axisY.setAttribute('stroke-width', '1');

    svg.appendChild(axisX);
    svg.appendChild(axisY);

    function evalExpr(expr, x) {
      if (window.Parser && typeof window.Parser.evaluate === 'function') {
        return window.Parser.evaluate(expr.replace(/\^/g, '**'), { x });
      }
      const compact = expr.replace(/\s/g, '').replace(/\^/g, '**');
      const match = compact.match(/^([+-]?\d*\.?\d*)\*?x([+-]\d*\.?\d*)?$/);
      if (match) {
        const a = parseFloat(match[1]);
        const coefficient = Number.isFinite(a) ? a : (match[1] === '-' ? -1 : 1);
        return coefficient * x + (parseFloat(match[2]) || 0);
      }
      return NaN;
    }

    (figure.functions || []).forEach((f) => {
      const expr = (f.expr || '').trim();
      const color = f.color || '#38bdf8';
      const points = [];
      const step = (xMax - xMin) / 200;

      for (let x = xMin; x <= xMax; x += step) {
        try {
          const y = evalExpr(expr, x);
          if (Number.isFinite(y) && y >= yMin - 1 && y <= yMax + 1) {
            points.push(toSvg(x, y));
          }
        } catch (error) {
          // Ignore invalid points.
        }
      }

      if (points.length < 2) return;

      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M' + points.map((point, index) => (index ? 'L' : '') + point[0] + ',' + point[1]).join(' '));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2.2');
      svg.appendChild(path);
    });

    const wrap = document.createElement('div');
    wrap.className = 'figure-container';
    wrap.appendChild(svg);
    container.appendChild(wrap);
  }

  function updateCoursePanel() {
    const workspace = currentWorkspace();
    courseRequest.value = workspace.course.prompt;
    courseOutput.innerHTML = '';

    const history = Array.isArray(workspace.course.history) ? workspace.course.history : [];
    if (!history.length && !workspace.course.content) {
      courseOutput.innerHTML = '<div class="empty-state">Sélectionne une matière et un thème pour commencer.</div>';
      return;
    }

    history.forEach((entry) => {
      if (entry && entry.content) {
        const shouldAttachFigure = (entry.role || '').toLowerCase().includes('ia') && workspace.course.figure && entry.content === workspace.course.content;
        courseOutput.appendChild(createChatBubble(entry.role || 'assistant', entry.content, shouldAttachFigure ? workspace.course.figure : null));
      }
    });

    if (workspace.course.content && !history.length) {
      courseOutput.appendChild(createChatBubble('assistant', workspace.course.content, workspace.course.figure));
    }
  }

  function setRevisionAnswer(questionId, type, value) {
    const workspace = currentWorkspace();
    workspace.revision.answers = workspace.revision.answers || {};
    workspace.revision.answers[questionId] = { type, value };
    saveState();
    updateRevisionProgress(workspace);
  }

  function countRevisionAnswers(workspace) {
    const quiz = workspace.revision.quiz;
    const questions = quiz && Array.isArray(quiz.questions) ? quiz.questions : [];
    const answers = workspace.revision.answers || {};
    const answered = questions.reduce((count, question) => {
      const entry = answers[question.id];
      const value = entry && typeof entry.value === 'string' ? entry.value.trim() : '';
      return count + (value ? 1 : 0);
    }, 0);
    return {
      answered,
      total: questions.length || 20,
    };
  }

  function getRevisionStep(workspace) {
    if (workspace.revision.result) return 'correct';
    if (workspace.revision.quiz) return 'answer';
    return 'start';
  }

  function updateRevisionProgress(workspace) {
    const step = getRevisionStep(workspace);
    const { answered, total } = countRevisionAnswers(workspace);
    const ratio = total > 0 ? Math.min(100, Math.round((answered / total) * 100)) : 0;

    if (revisionProgressBar) {
      revisionProgressBar.style.width = `${ratio}%`;
    }
    if (revisionProgressLabel) {
      revisionProgressLabel.textContent = `${answered} / ${total} répondues`;
    }
    if (revisionProgressState) {
      revisionProgressState.textContent = step === 'start'
        ? 'Prêt'
        : step === 'answer'
          ? 'En réponse'
          : 'Corrigé';
    }

    revisionSteps.forEach((node) => {
      const nodeStep = node.dataset.revisionStep;
      const isActive = nodeStep === step;
      const isDone = step === 'correct' && (nodeStep === 'start' || nodeStep === 'answer');
      node.classList.toggle('active', isActive);
      node.classList.toggle('done', isDone);
    });

    if (revisionGenerate) {
      revisionGenerate.textContent = workspace.revision.quiz ? 'Régénérer le questionnaire' : 'Démarrer le questionnaire';
    }
    if (revisionCorrect) {
      revisionCorrect.textContent = workspace.revision.result ? 'Relancer la correction' : 'Corriger mes réponses';
      revisionCorrect.disabled = !workspace.revision.quiz;
    }
  }

  function createRevisionQuestion(question, index) {
    const questionId = question.id || `q${index + 1}`;
    const card = document.createElement('div');
    card.className = 'revision-question';

    const head = document.createElement('div');
    head.className = 'revision-question-head';

    const number = document.createElement('span');
    number.className = 'revision-question-number';
    number.textContent = `Question ${index + 1}`;
    head.appendChild(number);

    const qText = document.createElement('div');
    qText.className = 'revision-question-text';
    renderMarkdown(qText, question.question || '');
    head.appendChild(qText);

    card.appendChild(head);

    const answerHost = document.createElement('div');
    answerHost.className = 'revision-answer-host';

    const questionType = (question.type || '').toLowerCase();
    if (questionType.includes('mcq') || questionType.includes('qcm') || questionType.includes('choice')) {
      const choices = Array.isArray(question.choices) ? question.choices : [];
      choices.forEach((choice, choiceIndex) => {
        const optionLabel = document.createElement('label');
        optionLabel.className = 'revision-choice';

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `rev-${questionId}`;
        radio.value = choice;
        radio.checked = currentWorkspace().revision.answers?.[questionId]?.value === choice;
        radio.addEventListener('change', () => {
          setRevisionAnswer(questionId, 'mcq', choice);
        });

        const optionText = document.createElement('span');
        optionText.textContent = choice;

        optionLabel.appendChild(radio);
        optionLabel.appendChild(optionText);
        answerHost.appendChild(optionLabel);
      });
    } else {
      const textarea = document.createElement('textarea');
      textarea.rows = 2;
      textarea.placeholder = 'Saisis ta réponse...';
      textarea.value = currentWorkspace().revision.answers?.[questionId]?.value || '';
      textarea.addEventListener('input', (event) => {
        setRevisionAnswer(questionId, 'text', event.target.value);
      });
      answerHost.appendChild(textarea);
    }

    card.appendChild(answerHost);
    return card;
  }

  function updateRevisionPanel() {
    const workspace = currentWorkspace();
    const quiz = workspace.revision.quiz;
    const result = workspace.revision.result;
    const raw = workspace.revision.raw;
    const resultRaw = workspace.revision.resultRaw;

    updateRevisionProgress(workspace);

    revisionOutput.innerHTML = '';
    revisionResults.innerHTML = '';

    if (!quiz || !Array.isArray(quiz.questions)) {
      if (raw) {
        const rawHost = document.createElement('div');
        rawHost.className = 'revision-raw';
        renderMarkdown(rawHost, raw);
        revisionOutput.appendChild(rawHost);
      } else {
        revisionOutput.innerHTML = '<div class="empty-state">Le questionnaire de 20 questions apparaîtra ici.</div>';
      }
    } else {
      const title = document.createElement('div');
      title.className = 'revision-quiz-header';
      title.innerHTML = `<h3>${quiz.title ? quiz.title : 'Questionnaire de révision'}</h3><p>Réponds aux 20 questions, puis corrige tes réponses.</p>`;
      revisionOutput.appendChild(title);

      const list = document.createElement('div');
      list.className = 'revision-quiz-list';
      quiz.questions.forEach((question, index) => {
        list.appendChild(createRevisionQuestion(question, index));
      });
      revisionOutput.appendChild(list);
    }

    if (!result) {
      if (resultRaw) {
        const rawHost = document.createElement('div');
        rawHost.className = 'revision-raw';
        renderMarkdown(rawHost, resultRaw);
        revisionResults.appendChild(rawHost);
      } else {
        revisionResults.innerHTML = '<div class="empty-state">La correction et le score apparaîtront ici.</div>';
      }
    } else {
      const summary = document.createElement('div');
      summary.className = 'revision-result-summary';
      summary.innerHTML = '';

      const scoreLine = document.createElement('div');
      scoreLine.className = 'revision-score';
      scoreLine.textContent = `${result.score ?? 0}/${result.total ?? 20}`;
      summary.appendChild(scoreLine);

      if (result.summary) {
        const text = document.createElement('div');
        text.className = 'revision-summary-text';
        renderMarkdown(text, result.summary);
        summary.appendChild(text);
      }

      revisionResults.appendChild(summary);

      if (Array.isArray(result.questions) && result.questions.length) {
        const details = document.createElement('div');
        details.className = 'revision-result-list';
        result.questions.forEach((item, index) => {
          const row = document.createElement('div');
          row.className = 'revision-result-item';
          const title = document.createElement('strong');
          title.textContent = `Question ${index + 1}`;
          const feedback = document.createElement('div');
          feedback.className = 'revision-result-feedback';
          feedback.textContent = `${item.result || 'unknown'} - ${item.feedback || ''}`;
          row.appendChild(title);
          row.appendChild(feedback);
          details.appendChild(row);
        });
        revisionResults.appendChild(details);
      }
    }
  }

  function updateExercisePanel() {
    const workspace = currentWorkspace();
    exerciseRequest.value = workspace.exercise.prompt;
    exerciseAnswer.value = workspace.exercise.answer;

    if (workspace.exercise.content) {
      renderMarkdown(exerciseOutput, workspace.exercise.content);
      if (workspace.exercise.figure) {
        const figureHost = document.createElement('div');
        exerciseOutput.prepend(figureHost);
        renderFigure(figureHost, workspace.exercise.figure);
      }
    } else {
      exerciseOutput.innerHTML = '<p class="empty-state">Les exercices apparaîtront ici.</p>';
    }

    if (workspace.exercise.correction || workspace.exercise.evaluation) {
      exerciseCorrection.innerHTML = '';
      if (workspace.exercise.evaluation) {
        const evalBox = document.createElement('div');
        evalBox.className = 'content-section';
        renderMarkdown(evalBox, `## Évaluation\n\n${workspace.exercise.evaluation}`);
        exerciseCorrection.appendChild(evalBox);
      }
      if (workspace.exercise.correction) {
        const corrBox = document.createElement('div');
        corrBox.className = 'content-section';
        renderMarkdown(corrBox, `## Correction\n\n${workspace.exercise.correction}`);
        exerciseCorrection.appendChild(corrBox);
      }
    } else {
      exerciseCorrection.innerHTML = '<p class="empty-state">Les corrections et évaluations apparaîtront ici.</p>';
    }

    if (workspace.exercise.hint) {
      exerciseHintOutput.innerHTML = '';
      renderMarkdown(exerciseHintOutput, workspace.exercise.hint);
    } else {
      exerciseHintOutput.innerHTML = '<p class="empty-state">Les indices apparaîtront ici.</p>';
    }
  }

  function renderAll() {
    applySidebarState();
    renderSubjects();
    renderThemes();
    renderTabs();
    renderHeader();
    updateCoursePanel();
    updateRevisionPanel();
    updateExercisePanel();
    saveState();
  }

  function setTab(tab) {
    state.activeTab = tab === 'revision' ? 'revision' : tab === 'exercise' ? 'exercise' : 'course';
    renderTabs();
    renderHeader();
    saveState();
  }

  async function fetchWorkspaceContent(mode, options = {}) {
    if (busy) return;
    const workspace = currentWorkspace();
    const subject = state.subject;
    const theme = state.theme;
    const isCourse = mode === 'course';
    const prompt = isCourse ? workspace.course.prompt : workspace.exercise.prompt;
    const history = isCourse ? workspace.course.history : workspace.exercise.history;
    const payload = {
      matiere: subject,
      theme,
      mode,
      demande: prompt,
      history,
      nombre: inferRequestedCount(prompt),
    };

    if (mode === 'correction') {
      payload.demande = workspace.exercise.content || workspace.exercise.prompt;
      payload.enonce = workspace.exercise.content || workspace.exercise.prompt;
      payload.reponse = workspace.exercise.answer;
      payload.question_index = null;
    }

    if (mode === 'hint') {
      payload.mode = 'hint';
      payload.demande = workspace.exercise.content || workspace.exercise.prompt;
      payload.enonce = workspace.exercise.content || workspace.exercise.prompt;
      payload.reponse = workspace.exercise.answer;
      payload.hint_level = options.hintLevel || 1;
    }

    if (mode === 'revision') {
      payload.mode = 'revision';
      payload.demande = workspace.course.content || workspace.revision.prompt || 'Crée un questionnaire de révision sur ce thème.';
      payload.history = workspace.course.history.length ? workspace.course.history : workspace.revision.history;
      payload.seed = options.seed || Date.now();
    }

    if (mode === 'revision_check') {
      payload.mode = 'revision_check';
      payload.demande = workspace.course.content || workspace.revision.prompt || 'Corrige le questionnaire de révision.';
      payload.quiz = workspace.revision.quiz || {};
      payload.answers = workspace.revision.answers || {};
      payload.history = workspace.course.history.length ? workspace.course.history : workspace.revision.history;
      payload.seed = workspace.revision.seed || null;
    }

    setBusy(
      true,
      mode === 'course'
        ? 'Génération du rappel…'
        : mode === 'exercise'
          ? 'Génération des exercices…'
          : mode === 'revision'
            ? 'Génération du questionnaire…'
            : mode === 'revision_check'
              ? 'Correction du questionnaire…'
              : mode === 'hint'
                ? 'Recherche d\'indice…'
                : 'Correction en cours…',
    );

    try {
      const response = await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erreur lors de la génération.');
      }

      if (mode === 'course') {
        workspace.course.content = data.content || '';
        workspace.course.figure = data.figure || null;
        workspace.course.history = clampHistory([
          ...workspace.course.history,
          { role: 'élève', content: prompt || 'Rappel de cours' },
          { role: 'ia', content: workspace.course.content },
        ]);
        workspace.course.prompt = '';
        courseRequest.value = '';
        updateCoursePanel();
      } else if (mode === 'revision') {
        workspace.revision.quiz = data.quiz || null;
        workspace.revision.raw = data.content || '';
        workspace.revision.result = null;
        workspace.revision.seed = payload.seed || null;
        workspace.revision.history = clampHistory([
          ...workspace.revision.history,
          { role: 'élève', content: payload.demande || 'Questionnaire de révision' },
          { role: 'ia', content: data.content || 'Questionnaire généré' },
        ]);
        workspace.revision.answers = {};
        updateRevisionPanel();
      } else if (mode === 'exercise') {
        workspace.exercise.content = data.content || '';
        workspace.exercise.figure = data.figure || null;
        workspace.exercise.correction = '';
        workspace.exercise.evaluation = '';
        workspace.exercise.hint = '';
        workspace.exercise.hintLevel = 0;
        workspace.exercise.history = clampHistory([
          ...workspace.exercise.history,
          { role: 'élève', content: prompt || 'Exercices demandés' },
          { role: 'ia', content: workspace.exercise.content },
        ]);
        renderMarkdown(exerciseOutput, workspace.exercise.content || 'Aucun contenu retourné.');
        if (workspace.exercise.figure) {
          const figureHost = document.createElement('div');
          exerciseOutput.prepend(figureHost);
          renderFigure(figureHost, workspace.exercise.figure);
        }
        exerciseCorrection.innerHTML = '<p class="empty-state">Les corrections et évaluations apparaîtront ici.</p>';
        exerciseHintOutput.innerHTML = '<p class="empty-state">Les indices apparaîtront ici.</p>';
      } else if (mode === 'correction') {
        workspace.exercise.correction = data.correction || data.content || '';
        workspace.exercise.evaluation = data.evaluation || '';
        workspace.exercise.history = clampHistory([
          ...workspace.exercise.history,
          { role: 'élève', content: workspace.exercise.answer || 'Réponse envoyée pour correction' },
          { role: 'ia', content: [workspace.exercise.evaluation, workspace.exercise.correction].filter(Boolean).join('\n\n') },
        ]);
        exerciseCorrection.innerHTML = '';
        if (workspace.exercise.evaluation) {
          const evalBox = document.createElement('div');
          renderMarkdown(evalBox, `## Évaluation\n\n${workspace.exercise.evaluation}`);
          exerciseCorrection.appendChild(evalBox);
        }
        if (workspace.exercise.correction) {
          const corrBox = document.createElement('div');
          renderMarkdown(corrBox, `## Correction\n\n${workspace.exercise.correction}`);
          exerciseCorrection.appendChild(corrBox);
        }
      } else if (mode === 'hint') {
        workspace.exercise.hint = data.content || '';
        workspace.exercise.hintLevel = data.hint_level || options.hintLevel || 1;
        workspace.exercise.history = clampHistory([
          ...workspace.exercise.history,
          { role: 'élève', content: `Demande d'indice niveau ${workspace.exercise.hintLevel}` },
          { role: 'ia', content: workspace.exercise.hint },
        ]);
        if (workspace.exercise.hint) {
          renderMarkdown(exerciseHintOutput, workspace.exercise.hint);
        }
      } else if (mode === 'revision_check') {
        workspace.revision.result = data.result || null;
        workspace.revision.resultRaw = data.content || '';
        workspace.revision.history = clampHistory([
          ...workspace.revision.history,
          { role: 'élève', content: 'Correction du questionnaire' },
          { role: 'ia', content: data.content || 'Correction générée' },
        ]);
        updateRevisionPanel();
      }

      saveState();
      setStatus('Contenu généré');
    } catch (error) {
      const message = error && error.message ? error.message : 'Erreur réseau.';
      if (mode === 'course') {
        courseOutput.innerHTML = `<p class="error">${message}</p>`;
      } else if (mode === 'revision') {
        revisionOutput.innerHTML = `<p class="error">${message}</p>`;
      } else if (mode === 'revision_check') {
        revisionResults.innerHTML = `<p class="error">${message}</p>`;
      } else if (mode === 'exercise') {
        exerciseOutput.innerHTML = `<p class="error">${message}</p>`;
      } else {
        exerciseCorrection.innerHTML = `<p class="error">${message}</p>`;
      }
      setStatus('Erreur');
    } finally {
      setBusy(false);
    }
  }

  function inferRequestedCount(text) {
    const source = (text || '').toLowerCase();
    const match = source.match(/\b([1-5])\b/);
    if (match) return parseInt(match[1], 10);
    if (source.includes('deux')) return 2;
    if (source.includes('trois')) return 3;
    if (source.includes('quatre')) return 4;
    if (source.includes('cinq')) return 5;
    return 3;
  }

  function bindEvents() {
    tabCourse.addEventListener('click', () => setTab('course'));
    if (tabRevision) {
      tabRevision.addEventListener('click', () => setTab('revision'));
    }
    tabExercise.addEventListener('click', () => setTab('exercise'));
    if (sidebarToggle) {
      sidebarToggle.addEventListener('click', toggleSidebar);
    }

    courseRequest.addEventListener('input', (event) => {
      const workspace = currentWorkspace();
      workspace.course.prompt = event.target.value;
      saveState();
    });

    exerciseRequest.addEventListener('input', (event) => {
      const workspace = currentWorkspace();
      workspace.exercise.prompt = event.target.value;
      saveState();
    });

    exerciseAnswer.addEventListener('input', (event) => {
      const workspace = currentWorkspace();
      workspace.exercise.answer = event.target.value;
      saveState();
    });

    exerciseHint.addEventListener('click', () => {
      const workspace = currentWorkspace();
      const nextLevel = Math.min(3, (workspace.exercise.hintLevel || 0) + 1 || 1);
      fetchWorkspaceContent('hint', { hintLevel: nextLevel });
    });

    courseGenerate.addEventListener('click', () => fetchWorkspaceContent('course'));
    if (revisionGenerate) {
      revisionGenerate.addEventListener('click', () => fetchWorkspaceContent('revision', { seed: Date.now() }));
    }
    if (revisionCorrect) {
      revisionCorrect.addEventListener('click', () => {
        const workspace = currentWorkspace();
        if (!workspace.revision.quiz) {
          setStatus('Génère d\'abord le questionnaire de révision.');
          return;
        }
        fetchWorkspaceContent('revision_check');
      });
    }
    exerciseGenerate.addEventListener('click', () => fetchWorkspaceContent('exercise'));
    exerciseCorrect.addEventListener('click', () => fetchWorkspaceContent('correction'));
  }

  function initDefaults() {
    const workspace = currentWorkspace();
    if (!workspace.course.prompt) {
      workspace.course.prompt = 'Explique-moi ce thème simplement.';
    }
    if (!workspace.exercise.prompt) {
      workspace.exercise.prompt = 'Propose-moi des exercices progressifs sur ce thème.';
    }
    saveState();
  }

  function start() {
    if (!CATALOG || Object.keys(CATALOG).length === 0) {
      workspaceTitle.textContent = 'Catalogue indisponible';
      workspaceSubtitle.textContent = 'Aucune matière n’a été chargée.';
      setStatus('Erreur de catalogue');
      return;
    }

    initDefaults();
    bindEvents();
    renderQuickActions();
    renderAll();
  }

  start();
})();
