/**
 * PromptLens — AI Prompt & Output Evaluator
 * Main Application Logic (100% Client-Side Vanilla JS)
 */

(function () {
  'use strict';

  const TASKS = window.PROMPTLENS_TASKS || [];
  const TECHNIQUES = window.PROMPTLENS_TECHNIQUES || {};
  const RUBRIC = window.PROMPTLENS_RUBRIC || [];
  const ANALYZER_EXAMPLES = window.PROMPTLENS_ANALYZER_EXAMPLES || {};

  // Application state
  const state = {
    activeTaskId: TASKS[0]?.id || '',
    showRawPrompt: false,
    showSourceContext: true,
    activeTechnique: null,
    pinnedTechnique: null,
    mobileTab: 'basic', // 'basic' | 'engineered'
    sampleIndex: 0,
    scores: {
      accuracy: 4,
      hallucinations: 4,
      formatting: 4,
      clarity: 4,
      constraints: 4
    }
  };

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 6L9 17l-5-5"></path>
      </svg>
      <span>${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 240);
    }, 2200);
  }

  async function copyToClipboard(text, toastMsg, triggerBtn) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(toastMsg || 'Copied!');

      if (triggerBtn) {
        const label = triggerBtn.querySelector('span');
        const originalText = label ? label.textContent : null;
        if (label) {
          label.textContent = 'Copied!';
          setTimeout(() => {
            label.textContent = originalText;
          }, 1400);
        }
      }
    } catch (err) {
      showToast('Copy failed — please select and copy manually.');
    }
  }

  /* ------------------------------------------------------------------------
     Lightweight Syntax Highlighter (safe HTML-escaped tokenization)
     ------------------------------------------------------------------------ */

  function highlightJson(code) {
    const escaped = escapeHtml(code);
    return escaped.replace(
      /(&quot;(?:\\.|(?!&quot;)[\s\S])*&quot;)(\s*:)?|\b(true|false|null)\b|-?\b\d+(?:\.\d+)?\b/g,
      (match, str, colon, boolNull) => {
        if (str) {
          if (colon) {
            return `<span class="syn-key">${str}</span><span class="syn-punc">${colon}</span>`;
          }
          return `<span class="syn-str">${str}</span>`;
        }
        if (boolNull) {
          return `<span class="syn-bool">${match}</span>`;
        }
        return `<span class="syn-num">${match}</span>`;
      }
    );
  }

  function highlightPython(code) {
    const escaped = escapeHtml(code);
    const tokenRegex =
      /(#(?![0-9]+;|x[0-9a-fA-F]+;)[^\n]*)|(&quot;(?:\\.|(?!&quot;)[^\n])*&quot;|&#039;(?:\\.|(?!&#039;)[^\n])*&#039;)|\b(from|import|def|return|for|in|if|else|elif|not|and|or|try|except|assert|is|as|class|with|pass|None|True|False)\b|\b(isinstance|list|dict|set|str|int|float|bool|Iterable|get|lower|strip|append|extend|fromkeys)\b|\b\d+(?:\.\d+)?\b/g;

    return escaped.replace(tokenRegex, (match, comment, str, kw, fn) => {
      if (comment) return `<span class="syn-comment">${comment}</span>`;
      if (str) return `<span class="syn-str">${str}</span>`;
      if (kw) {
        if (kw === 'None' || kw === 'True' || kw === 'False') {
          return `<span class="syn-bool">${kw}</span>`;
        }
        return `<span class="syn-kw">${kw}</span>`;
      }
      if (fn) return `<span class="syn-fn">${fn}</span>`;
      return `<span class="syn-num">${match}</span>`;
    });
  }

  function highlightFormula(code) {
    const escaped = escapeHtml(code);
    return escaped
      .split('\n')
      .map((line) => {
        if (line.trim().startsWith('--')) {
          return `<span class="syn-comment">${line}</span>`;
        }
        return line.replace(
          /(&quot;[^&]*?&quot;|"[^"]*")|\b(SUMIFS|SUMIF|XLOOKUP|VLOOKUP|IFERROR|INDEX|MATCH|TRIM|IF)\b|([A-Za-z0-9_]+!)|(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)/g,
          (match, str, fn, sheet, cell) => {
            if (str) return `<span class="syn-str">${str}</span>`;
            if (fn) return `<span class="syn-kw">${fn}</span>`;
            if (sheet) return `<span class="syn-fn">${sheet}</span>`;
            if (cell) return `<span class="syn-key">${cell}</span>`;
            return match;
          }
        );
      })
      .join('\n');
  }

  function highlightMarkdown(code) {
    const escaped = escapeHtml(code);
    return escaped
      .split('\n')
      .map((line) => {
        if (line.startsWith('|')) {
          return `<span class="syn-key">${line}</span>`;
        }
        return line.replace(
          /(\*\*[^*]+\*\*)|(\*[^*\n]+\*)|(&quot;[^&]+&quot;)/g,
          (match, bold, italic, quoted) => {
            if (bold) return `<span class="syn-kw">${bold}</span>`;
            if (italic) return `<span class="syn-num">${italic}</span>`;
            if (quoted) return `<span class="syn-str">${quoted}</span>`;
            return match;
          }
        );
      })
      .join('\n');
  }

  function renderCode(el, content, lang) {
    if (!el) return;
    if (lang === 'json') {
      el.innerHTML = highlightJson(content);
    } else if (lang === 'python') {
      el.innerHTML = highlightPython(content);
    } else if (lang === 'formula') {
      el.innerHTML = highlightFormula(content);
    } else if (lang === 'markdown') {
      el.innerHTML = highlightMarkdown(content);
    } else {
      el.textContent = content;
    }
  }

  /* ------------------------------------------------------------------------
     Theme Management
     ------------------------------------------------------------------------ */

  function initTheme() {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;

    function syncLabel() {
      const isDark = document.documentElement.classList.contains('dark');
      btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }

    syncLabel();

    btn.addEventListener('click', () => {
      const isDark = document.documentElement.classList.toggle('dark');
      try {
        localStorage.setItem('promptlens-theme', isDark ? 'dark' : 'light');
      } catch (e) {
        // Ignore storage errors in private contexts
      }
      syncLabel();
    });
  }

  /* ------------------------------------------------------------------------
     Mobile Nav Menu
     ------------------------------------------------------------------------ */

  function initMobileNav() {
    const toggle = document.getElementById('mobile-menu-toggle');
    const nav = document.getElementById('mobile-nav');
    const openIcon = document.getElementById('menu-open-icon');
    const closeIcon = document.getElementById('menu-close-icon');
    if (!toggle || !nav) return;

    function setOpen(open) {
      nav.classList.toggle('hidden', !open);
      openIcon?.classList.toggle('hidden', open);
      closeIcon?.classList.toggle('hidden', !open);
      toggle.setAttribute('aria-expanded', String(open));
    }

    toggle.addEventListener('click', () => {
      const isHidden = nav.classList.contains('hidden');
      setOpen(isHidden);
    });

    nav.querySelectorAll('.mobile-nav-link').forEach((link) => {
      link.addEventListener('click', () => setOpen(false));
    });
  }

  /* ------------------------------------------------------------------------
     Section A: Task Selector & Side-by-Side Comparison
     ------------------------------------------------------------------------ */

  function getActiveTask() {
    return TASKS.find((t) => t.id === state.activeTaskId) || TASKS[0];
  }

  function renderTaskTabs() {
    const container = document.getElementById('task-tabs');
    if (!container) return;

    container.innerHTML = TASKS.map((task, idx) => {
      const selected = task.id === state.activeTaskId;
      return `
        <button
          type="button"
          role="tab"
          aria-selected="${selected}"
          data-task-id="${task.id}"
          class="task-pill px-3.5 py-2 rounded-lg text-xs sm:text-[13px] font-medium inline-flex items-center gap-2"
        >
          <span class="font-mono text-[11px] opacity-60">0${idx + 1}</span>
          <span>${escapeHtml(task.shortTitle)}</span>
        </button>
      `;
    }).join('');

    container.querySelectorAll('[data-task-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.getAttribute('data-task-id');
        if (nextId === state.activeTaskId) return;
        state.activeTaskId = nextId;
        state.activeTechnique = null;
        state.pinnedTechnique = null;
        renderTaskTabs();
        renderActiveTask();
      });
    });
  }

  function setTechniqueFocus(techId) {
    state.activeTechnique = techId;
    const tooltip = document.getElementById('technique-tooltip');
    const badges = document.querySelectorAll('#technique-badges .tech-badge');
    const segments = document.querySelectorAll('#engineered-prompt-annotated .prompt-segment');

    badges.forEach((b) => {
      const active = b.getAttribute('data-tech') === techId;
      b.classList.toggle('is-active', active);
    });

    segments.forEach((seg) => {
      const segTech = seg.getAttribute('data-tech');
      if (!techId) {
        seg.classList.remove('is-dimmed', 'is-focused');
      } else if (segTech === techId) {
        seg.classList.remove('is-dimmed');
        seg.classList.add('is-focused');
      } else {
        seg.classList.add('is-dimmed');
        seg.classList.remove('is-focused');
      }
    });

    if (tooltip) {
      if (techId && TECHNIQUES[techId]) {
        const t = TECHNIQUES[techId];
        tooltip.innerHTML = `<span><strong class="font-semibold text-zinc-950 dark:text-zinc-50">${escapeHtml(t.label)}:</strong> ${escapeHtml(t.explanation)}</span>`;
      } else {
        tooltip.textContent =
          'Hover or click a technique badge above to see how it improves reliability and reduces hallucinations.';
      }
    }
  }

  function renderActiveTask() {
    const task = getActiveTask();
    if (!task) return;

    // Task header metadata
    document.getElementById('active-task-title').textContent = task.title;
    document.getElementById('active-task-category').textContent = task.category;
    document.getElementById('active-task-focus').textContent = task.focusTag;
    document.getElementById('active-task-description').textContent = task.description;

    // Delta bar
    const gain = task.engineered.score - task.basic.score;
    document.getElementById('delta-basic').textContent = `Basic: ${task.basic.score}%`;
    document.getElementById('delta-engineered').textContent = `Engineered: ${task.engineered.score}%`;
    document.getElementById('delta-gain').textContent = `+${gain} pts`;

    // Source input panel
    document.getElementById('source-context-label').textContent = task.sourceLabel;
    renderCode(document.getElementById('source-context-code'), task.sourceCode, task.sourceLanguage);

    // Basic Card
    document.getElementById('basic-score-badge').textContent = `${task.basic.score}%`;
    document.getElementById('basic-prompt-text').textContent = task.basic.prompt;
    renderCode(document.getElementById('basic-output-code'), task.basic.output, task.basic.outputLanguage);

    const issuesList = document.getElementById('basic-issues-list');
    issuesList.innerHTML = task.basic.issues
      .map((issue) => {
        const isHigh = issue.severity === 'high';
        const pillClass = isHigh
          ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
          : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30';
        const dotClass = isHigh ? 'bg-rose-500' : 'bg-amber-500';
        return `
          <li class="text-xs leading-relaxed">
            <span class="inline-flex items-center gap-1.5 font-medium px-2 py-0.5 rounded-full border ${pillClass} mr-1.5 mb-0.5">
              <span class="w-1.5 h-1.5 rounded-full ${dotClass}" aria-hidden="true"></span>
              ${escapeHtml(issue.label)}
            </span>
            <span class="text-zinc-600 dark:text-zinc-400">${escapeHtml(issue.detail)}</span>
          </li>
        `;
      })
      .join('');

    // Engineered Card
    document.getElementById('engineered-score-badge').textContent = `${task.engineered.score}%`;

    // Interactive technique badges
    const uniqueTechs = [...new Set(task.engineered.segments.map((s) => s.tech))];
    const badgeWrap = document.getElementById('technique-badges');
    badgeWrap.innerHTML = uniqueTechs
      .map((techId) => {
        const tech = TECHNIQUES[techId];
        if (!tech) return '';
        return `
          <button
            type="button"
            class="tech-badge ${tech.colorClass}"
            data-tech="${tech.id}"
            aria-label="${escapeHtml(tech.label)}: ${escapeHtml(tech.explanation)}"
          >
            ${escapeHtml(tech.label)}
          </button>
        `;
      })
      .join('');

    badgeWrap.querySelectorAll('.tech-badge').forEach((badge) => {
      const id = badge.getAttribute('data-tech');
      badge.addEventListener('mouseenter', () => setTechniqueFocus(id));
      badge.addEventListener('mouseleave', () => setTechniqueFocus(state.pinnedTechnique));
      badge.addEventListener('focus', () => setTechniqueFocus(id));
      badge.addEventListener('blur', () => setTechniqueFocus(state.pinnedTechnique));
      badge.addEventListener('click', () => {
        state.pinnedTechnique = state.pinnedTechnique === id ? null : id;
        setTechniqueFocus(state.pinnedTechnique);
      });
    });

    // Annotated prompt segments
    const annotatedWrap = document.getElementById('engineered-prompt-annotated');
    annotatedWrap.innerHTML = task.engineered.segments
      .map((seg) => {
        const tech = TECHNIQUES[seg.tech];
        return `
          <div class="prompt-segment prompt-segment-${seg.tech}" data-tech="${seg.tech}" tabindex="0" role="button" aria-label="Highlight ${escapeHtml(tech?.label || seg.tech)} technique">
            <span class="inline-block text-[10px] font-sans font-semibold uppercase tracking-wider mb-0.5 opacity-80">${escapeHtml(tech?.label || seg.tech)}</span>
            <div class="text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words">${escapeHtml(seg.text)}</div>
          </div>
        `;
      })
      .join('');

    annotatedWrap.querySelectorAll('.prompt-segment').forEach((seg) => {
      const id = seg.getAttribute('data-tech');
      seg.addEventListener('mouseenter', () => setTechniqueFocus(id));
      seg.addEventListener('mouseleave', () => setTechniqueFocus(state.pinnedTechnique));
      seg.addEventListener('click', () => {
        state.pinnedTechnique = state.pinnedTechnique === id ? null : id;
        setTechniqueFocus(state.pinnedTechnique);
      });
      seg.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          state.pinnedTechnique = state.pinnedTechnique === id ? null : id;
          setTechniqueFocus(state.pinnedTechnique);
        }
      });
    });

    // Raw prompt text
    document.getElementById('engineered-prompt-raw').textContent = task.engineered.prompt;
    setTechniqueFocus(null);

    // Verified output
    renderCode(
      document.getElementById('engineered-output-code'),
      task.engineered.output,
      task.engineered.outputLanguage
    );

    // Strengths list
    const strengthsList = document.getElementById('engineered-strengths-list');
    strengthsList.innerHTML = task.engineered.strengths
      .map(
        (s) => `
        <li class="text-xs leading-relaxed">
          <span class="inline-flex items-center gap-1.5 font-medium px-2 py-0.5 rounded-full border bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 mr-1.5 mb-0.5">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 6L9 17l-5-5"></path>
            </svg>
            ${escapeHtml(s.label)}
          </span>
          <span class="text-zinc-600 dark:text-zinc-400">${escapeHtml(s.detail)}</span>
        </li>
      `
      )
      .join('');

    // Re-trigger subtle transition on cards
    ['card-basic', 'card-engineered'].forEach((id) => {
      const card = document.getElementById(id);
      if (!card) return;
      card.classList.remove('panel-animate');
      void card.offsetWidth;
      card.classList.add('panel-animate');
    });
  }

  function initComparisonControls() {
    // Source context toggle
    const toggleSourceBtn = document.getElementById('toggle-source-btn');
    const sourcePanel = document.getElementById('source-context-panel');
    const sourceLabel = document.getElementById('toggle-source-label');

    toggleSourceBtn?.addEventListener('click', () => {
      state.showSourceContext = !state.showSourceContext;
      sourcePanel.classList.toggle('hidden', !state.showSourceContext);
      toggleSourceBtn.setAttribute('aria-expanded', String(state.showSourceContext));
      sourceLabel.textContent = state.showSourceContext ? 'Hide Source Input' : 'Show Source Input';
    });

    // Annotated / Raw prompt toggle
    const toggleRawBtn = document.getElementById('toggle-raw-prompt');
    const annotatedEl = document.getElementById('engineered-prompt-annotated');
    const rawEl = document.getElementById('engineered-prompt-raw');

    toggleRawBtn?.addEventListener('click', () => {
      state.showRawPrompt = !state.showRawPrompt;
      annotatedEl.classList.toggle('hidden', state.showRawPrompt);
      rawEl.classList.toggle('hidden', !state.showRawPrompt);
      toggleRawBtn.textContent = state.showRawPrompt ? 'View Annotated' : 'View Raw';
    });

    // Mobile tab switcher
    const mBasic = document.getElementById('mobile-tab-basic');
    const mEng = document.getElementById('mobile-tab-engineered');
    const cBasic = document.getElementById('card-basic');
    const cEng = document.getElementById('card-engineered');

    function syncMobileView() {
      const showBasic = state.mobileTab === 'basic';
      mBasic?.setAttribute('aria-selected', String(showBasic));
      mEng?.setAttribute('aria-selected', String(!showBasic));

      if (showBasic) {
        cBasic?.classList.remove('hidden');
        cBasic?.classList.add('flex');
        cEng?.classList.add('hidden');
        cEng?.classList.remove('flex');
      } else {
        cEng?.classList.remove('hidden');
        cEng?.classList.add('flex');
        cBasic?.classList.add('hidden');
        cBasic?.classList.remove('flex');
      }
      // Always keep desktop side-by-side active via lg:flex class
    }

    mBasic?.addEventListener('click', () => {
      state.mobileTab = 'basic';
      syncMobileView();
    });
    mEng?.addEventListener('click', () => {
      state.mobileTab = 'engineered';
      syncMobileView();
    });

    // Copy buttons
    document.getElementById('copy-source-btn')?.addEventListener('click', (e) => {
      copyToClipboard(getActiveTask().sourceCode, 'Source input copied!', e.currentTarget);
    });
    document.getElementById('copy-basic-prompt')?.addEventListener('click', (e) => {
      copyToClipboard(getActiveTask().basic.prompt, 'Basic prompt copied!', e.currentTarget);
    });
    document.getElementById('copy-basic-output')?.addEventListener('click', (e) => {
      copyToClipboard(getActiveTask().basic.output, 'Basic output copied!', e.currentTarget);
    });
    document.getElementById('copy-engineered-prompt')?.addEventListener('click', (e) => {
      copyToClipboard(getActiveTask().engineered.prompt, 'Engineered prompt copied!', e.currentTarget);
    });
    document.getElementById('copy-engineered-output')?.addEventListener('click', (e) => {
      copyToClipboard(getActiveTask().engineered.output, 'Engineered output copied!', e.currentTarget);
    });

    // One-click "Evaluate ->" integration
    document.getElementById('send-basic-eval')?.addEventListener('click', () => {
      const task = getActiveTask();
      loadOutputIntoEvaluator(
        `${task.title} — Basic Output`,
        task.basic.output,
        { accuracy: 2, hallucinations: 1, formatting: 3, clarity: 3, constraints: 1 },
        'Loaded from Basic Prompt card for review.'
      );
    });

    document.getElementById('send-engineered-eval')?.addEventListener('click', () => {
      const task = getActiveTask();
      loadOutputIntoEvaluator(
        `${task.title} — Engineered Output`,
        task.engineered.output,
        { accuracy: 5, hallucinations: 5, formatting: 5, clarity: 5, constraints: 5 },
        'Loaded from Engineered Prompt card for review.'
      );
    });
  }

  /* ------------------------------------------------------------------------
     Section B: Live AI Output Evaluator
     ------------------------------------------------------------------------ */

  const HEDGING_REGEX =
    /\b(maybe|probably|might|possibly|perhaps|i think|i believe|presumably|likely|should have no problem|roughly|approximately|seems like)\b/gi;

  function loadOutputIntoEvaluator(label, text, presetScores, note) {
    const labelEl = document.getElementById('eval-label-input');
    const outputEl = document.getElementById('eval-output-input');
    const notesEl = document.getElementById('eval-notes-input');

    if (labelEl) labelEl.value = label;
    if (outputEl) outputEl.value = text;
    if (notesEl) notesEl.value = note || '';

    if (presetScores) {
      state.scores = { ...presetScores };
      syncRubricUI();
    }

    updateOutputSignals();
    updateEvaluatorScore();
    document.getElementById('evaluator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Output loaded into Evaluator!');
  }

  function renderRubric() {
    const container = document.getElementById('rubric-list');
    if (!container) return;

    container.innerHTML = RUBRIC.map((item) => {
      const val = state.scores[item.id] ?? 4;
      return `
        <div class="surface-subtle rounded-lg p-3.5" data-criterion="${item.id}">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
            <div>
              <div class="text-sm font-medium text-zinc-900 dark:text-zinc-100">${escapeHtml(item.label)}</div>
              <div class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">${escapeHtml(item.description)}</div>
            </div>
            <div class="flex items-center gap-1 shrink-0" role="group" aria-label="Score for ${escapeHtml(item.label)}">
              ${[1, 2, 3, 4, 5]
                .map(
                  (n) => `
                <button
                  type="button"
                  data-score-btn="${item.id}"
                  data-val="${n}"
                  class="score-btn w-7 h-7 rounded-md text-xs font-mono font-semibold"
                  aria-label="${n} out of 5"
                  aria-pressed="${val === n}"
                >${n}</button>
              `
                )
                .join('')}
            </div>
          </div>
          <div class="flex items-center gap-3">
            <input
              type="range"
              min="1"
              max="5"
              step="1"
              value="${val}"
              data-score-slider="${item.id}"
              class="score-slider flex-1"
              aria-label="${escapeHtml(item.label)} slider"
            />
            <span class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0 text-right" data-score-anchor="${item.id}"></span>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-score-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-score-btn');
        const val = Number(btn.getAttribute('data-val'));
        state.scores[id] = val;
        syncRubricUI();
        updateEvaluatorScore();
      });
    });

    container.querySelectorAll('[data-score-slider]').forEach((slider) => {
      slider.addEventListener('input', () => {
        const id = slider.getAttribute('data-score-slider');
        state.scores[id] = Number(slider.value);
        syncRubricUI();
        updateEvaluatorScore();
      });
    });

    syncRubricUI();
  }

  function syncRubricUI() {
    RUBRIC.forEach((item) => {
      const val = state.scores[item.id];
      const slider = document.querySelector(`[data-score-slider="${item.id}"]`);
      if (slider) slider.value = String(val);

      document.querySelectorAll(`[data-score-btn="${item.id}"]`).forEach((btn) => {
        const n = Number(btn.getAttribute('data-val'));
        const active = n === val;
        btn.setAttribute('aria-pressed', String(active));
        btn.classList.remove('active-low', 'active-mid', 'active-high');
        if (active) {
          if (n <= 2) btn.classList.add('active-low');
          else if (n === 3) btn.classList.add('active-mid');
          else btn.classList.add('active-high');
        }
      });

      const anchorEl = document.querySelector(`[data-score-anchor="${item.id}"]`);
      if (anchorEl) {
        if (val <= 2) anchorEl.textContent = item.anchors[1];
        else if (val === 3) anchorEl.textContent = item.anchors[3];
        else anchorEl.textContent = item.anchors[5];
      }
    });
  }

  function getVerdict(percent) {
    if (percent >= 85) {
      return {
        label: 'Production Ready',
        barClass: 'bg-emerald-500',
        badgeClass:
          'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
      };
    }
    if (percent >= 60) {
      return {
        label: 'Needs Refinement',
        barClass: 'bg-amber-500',
        badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/35'
      };
    }
    return {
      label: 'High Risk / Reject',
      barClass: 'bg-rose-500',
      badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35'
    };
  }

  function updateEvaluatorScore() {
    const sum = RUBRIC.reduce((acc, item) => acc + (state.scores[item.id] || 0), 0);
    const max = RUBRIC.length * 5;
    const percent = Math.round((sum / max) * 100);
    const verdict = getVerdict(percent);

    document.getElementById('eval-score-percent').textContent = `${percent}%`;
    document.getElementById('eval-score-raw').textContent = `${sum} / ${max} pts`;

    const badge = document.getElementById('eval-verdict-badge');
    badge.textContent = `${verdict.label} (${percent}%)`;
    badge.className = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border self-start sm:self-center ${verdict.badgeClass}`;

    const bar = document.getElementById('eval-progress-bar');
    bar.style.width = `${percent}%`;
    bar.className = `h-full rounded-full meter-fill ${verdict.barClass}`;

    document.getElementById('eval-progress-track')?.setAttribute('aria-valuenow', String(percent));
  }

  function updateOutputSignals() {
    const text = document.getElementById('eval-output-input')?.value || '';
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const lines = trimmed ? trimmed.split('\n').length : 0;
    const hedgeMatches = trimmed ? (trimmed.match(HEDGING_REGEX) || []).length : 0;

    document.getElementById('eval-output-stats').textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
    document.getElementById('signal-lines').textContent = String(lines);
    document.getElementById('signal-hedging').textContent = String(hedgeMatches);

    const formatEl = document.getElementById('signal-format');
    const jsonStatus = document.getElementById('eval-json-status');

    if (!trimmed) {
      formatEl.textContent = '—';
      jsonStatus.classList.add('hidden');
      return;
    }

    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed);
        formatEl.textContent = 'JSON ✓';
        jsonStatus.textContent = 'Valid JSON';
        jsonStatus.className = 'text-[11px] font-mono text-emerald-600 dark:text-emerald-400';
      } catch (e) {
        formatEl.textContent = 'JSON ✕';
        jsonStatus.textContent = 'Invalid JSON';
        jsonStatus.className = 'text-[11px] font-mono text-rose-600 dark:text-rose-400';
      }
      jsonStatus.classList.remove('hidden');
    } else if (/^def\s+\w+\(|^from\s+\w+\s+import|^import\s+/m.test(trimmed)) {
      formatEl.textContent = 'Python';
      jsonStatus.classList.add('hidden');
    } else if (/^=SUMIFS?|^=XLOOKUP|^=VLOOKUP/m.test(trimmed)) {
      formatEl.textContent = 'Formula';
      jsonStatus.classList.add('hidden');
    } else if (/^\|.+\|$/m.test(trimmed) || /\*\*[^*]+\*\*/.test(trimmed)) {
      formatEl.textContent = 'Markdown';
      jsonStatus.classList.add('hidden');
    } else {
      formatEl.textContent = 'Prose';
      jsonStatus.classList.add('hidden');
    }
  }

  function buildEvaluationMarkdown() {
    const label = document.getElementById('eval-label-input')?.value.trim() || 'Untitled AI Output';
    const notes = document.getElementById('eval-notes-input')?.value.trim();
    const output = document.getElementById('eval-output-input')?.value.trim() || '';
    const sum = RUBRIC.reduce((acc, item) => acc + (state.scores[item.id] || 0), 0);
    const percent = Math.round((sum / (RUBRIC.length * 5)) * 100);
    const verdict = getVerdict(percent);

    const rows = RUBRIC.map((item) => `| ${item.label} | ${state.scores[item.id]} / 5 |`).join('\n');
    const preview = output
      ? output.length > 180
        ? output.slice(0, 180) + '…'
        : output
      : '(No output text pasted)';

    return [
      `## PromptLens Evaluation Summary`,
      `**Item:** ${label}`,
      `**Overall Score:** ${percent}% (${sum}/25 pts)`,
      `**Verdict:** ${verdict.label}`,
      '',
      `| Criterion | Score |`,
      `| --- | --- |`,
      rows,
      '',
      `**Output Excerpt:** ${preview.replace(/\n/g, ' ')}`,
      notes ? `**Notes:** ${notes}` : '',
      '',
      `_Evaluated with PromptLens (client-side rubric)_`
    ]
      .filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '')
      .join('\n');
  }

  function initEvaluator() {
    renderRubric();
    updateEvaluatorScore();
    updateOutputSignals();

    document.getElementById('eval-output-input')?.addEventListener('input', updateOutputSignals);

    // Cycle through realistic weak & strong samples
    const samples = [
      {
        label: 'JSON Extraction — Weak Output',
        text: TASKS[1]?.basic.output || '',
        scores: { accuracy: 2, hallucinations: 1, formatting: 2, clarity: 3, constraints: 1 },
        notes: 'Invented $2,500 budget and April 1 date; wrapped JSON in prose.'
      },
      {
        label: 'Fact-Check RAG — Verified Output',
        text: TASKS[4]?.engineered.output || '',
        scores: { accuracy: 5, hallucinations: 5, formatting: 5, clarity: 5, constraints: 5 },
        notes: 'Quotes exact policy lines and explicitly abstains on phone support.'
      },
      {
        label: 'Excel Formula — Weak Output',
        text: TASKS[3]?.basic.output || '',
        scores: { accuracy: 1, hallucinations: 2, formatting: 3, clarity: 3, constraints: 1 },
        notes: 'SUMIF omits Region criterion and VLOOKUP omits exact match flag.'
      }
    ];

    document.getElementById('load-sample-btn')?.addEventListener('click', () => {
      const sample = samples[state.sampleIndex % samples.length];
      state.sampleIndex += 1;
      loadOutputIntoEvaluator(sample.label, sample.text, sample.scores, sample.notes);
    });

    document.getElementById('eval-reset-btn')?.addEventListener('click', () => {
      document.getElementById('eval-label-input').value = '';
      document.getElementById('eval-output-input').value = '';
      document.getElementById('eval-notes-input').value = '';
      state.scores = {
        accuracy: 3,
        hallucinations: 3,
        formatting: 3,
        clarity: 3,
        constraints: 3
      };
      syncRubricUI();
      updateOutputSignals();
      updateEvaluatorScore();
      showToast('Evaluator reset.');
    });

    document.getElementById('copy-eval-summary-btn')?.addEventListener('click', (e) => {
      copyToClipboard(buildEvaluationMarkdown(), 'Evaluation summary copied!', e.currentTarget);
    });
  }

  /* ------------------------------------------------------------------------
     Section C: Instant "Test Your Own Prompt" Heuristic Analyzer
     ------------------------------------------------------------------------ */

  const ANALYZER_CHECKS = [
    {
      id: 'role',
      label: 'Clear Role / Persona',
      suggestion: 'Start with "You are a [domain expert]..." to anchor tone and reasoning depth.',
      test: (text) =>
        /\b(role:|you are (a|an)|act as (a|an)|as a (senior|principal|lead|policy|data|qa|product|software|python|excel|marketing|b2b))/i.test(
          text
        )
    },
    {
      id: 'task',
      label: 'Specific Task',
      suggestion: 'Use a direct action verb (debug, extract, summarize, compare, generate, audit, draft).',
      test: (text) =>
        /\b(debug|fix|extract|parse|convert|summarize|distill|analyze|audit|evaluate|compare|generate|write|draft|refactor|translate|classify|fact-check|review|build|create)\b/i.test(
          text
        ) && text.trim().split(/\s+/).length >= 6
    },
    {
      id: 'constraints',
      label: 'Explicit Constraints',
      suggestion: 'Add guardrails like "do not invent", "max 150 words", "only use provided context", or edge-case rules.',
      test: (text) =>
        /\b(constraints?:|do not|don't|never|only|must|avoid|limit|under \d+|max(imum)? \d+|strict(ly)?|without|no fabricated|if (missing|unknown|not stated)|abstain|null)\b/i.test(
          text
        )
    },
    {
      id: 'format',
      label: 'Output Format',
      suggestion: 'Specify exact structure: "return valid JSON", "Markdown table", "3 bullets", or key schema.',
      test: (text) =>
        /\b(format:|output format|json|markdown|table|bullet|schema|csv|yaml|code block|numbered list|keys?:|sections?:|subject line|single .*block|return only|tl;dr)\b/i.test(
          text
        )
    },
    {
      id: 'context',
      label: 'Sufficient Detail / Context',
      suggestion: 'Include concrete input data, audience, examples, or delimiters (e.g., <context> tags, 25+ words).',
      test: (text) => {
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const hasDelimiters = /(<[a-z]+>|```|"""|context:|given |below:|input:|audience:|highlights?:)/i.test(text);
        return words >= 28 || (words >= 16 && hasDelimiters);
      }
    }
  ];

  function analyzePrompt(text) {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const estTokens = trimmed ? Math.ceil(words * 1.32) : 0;

    document.getElementById('analyzer-word-count').textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
    document.getElementById('analyzer-token-est').textContent = `~${estTokens} tokens`;

    const results = ANALYZER_CHECKS.map((check) => ({
      ...check,
      passed: trimmed.length > 0 && check.test(trimmed)
    }));

    const passedCount = results.filter((r) => r.passed).length;
    const score = trimmed.length === 0 ? 0 : Math.min(100, passedCount * 20);

    const scoreNum = document.getElementById('analyzer-score-num');
    const passedEl = document.getElementById('analyzer-passed-count');
    const badge = document.getElementById('analyzer-strength-badge');
    const bar = document.getElementById('analyzer-meter-bar');

    scoreNum.textContent = String(score);
    passedEl.textContent = `${passedCount} of 5 checks`;
    bar.style.width = `${score}%`;

    if (!trimmed) {
      badge.textContent = 'Empty';
      badge.className = 'text-xs font-semibold font-mono px-2.5 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300';
      bar.className = 'h-full rounded-full meter-fill bg-zinc-400';
    } else if (score <= 40) {
      badge.textContent = 'Weak';
      badge.className = 'text-xs font-semibold font-mono px-2.5 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30';
      bar.className = 'h-full rounded-full meter-fill bg-rose-500';
    } else if (score < 80) {
      badge.textContent = 'Moderate';
      badge.className = 'text-xs font-semibold font-mono px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30';
      bar.className = 'h-full rounded-full meter-fill bg-amber-500';
    } else {
      badge.textContent = 'Strong';
      badge.className = 'text-xs font-semibold font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
      bar.className = 'h-full rounded-full meter-fill bg-emerald-500';
    }

    const checklist = document.getElementById('analyzer-checklist');
    checklist.innerHTML = results
      .map((r) => {
        const icon = r.passed
          ? `<span class="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"></path></svg>
             </span>`
          : `<span class="w-5 h-5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-500 flex items-center justify-center shrink-0 mt-0.5">
               <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"></path></svg>
             </span>`;

        const rowStyle = r.passed
          ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
          : 'border-zinc-200 dark:border-zinc-800 bg-transparent';

        return `
          <li class="rounded-lg border ${rowStyle} px-3 py-2.5 flex items-start gap-2.5 transition-colors">
            ${icon}
            <div class="min-w-0">
              <div class="text-xs font-semibold ${r.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-800 dark:text-zinc-200'}">
                ${escapeHtml(r.label)}
              </div>
              <p class="text-[11.5px] leading-snug text-zinc-500 dark:text-zinc-400 mt-0.5">
                ${r.passed ? 'Detected — solid signal for model reliability.' : escapeHtml(r.suggestion)}
              </p>
            </div>
          </li>
        `;
      })
      .join('');
  }

  function initAnalyzer() {
    const input = document.getElementById('analyzer-input');
    if (!input) return;

    analyzePrompt('');

    input.addEventListener('input', () => analyzePrompt(input.value));

    document.getElementById('analyzer-try-example')?.addEventListener('click', () => {
      input.value = ANALYZER_EXAMPLES.strong || '';
      analyzePrompt(input.value);
      showToast('Strong example prompt loaded!');
    });

    document.getElementById('analyzer-try-weak')?.addEventListener('click', () => {
      input.value = ANALYZER_EXAMPLES.weak || '';
      analyzePrompt(input.value);
      showToast('Weak draft loaded — notice the missing checks.');
    });

    document.getElementById('analyzer-clear-btn')?.addEventListener('click', () => {
      input.value = '';
      analyzePrompt('');
      input.focus();
    });

    document.getElementById('copy-analyzer-prompt')?.addEventListener('click', (e) => {
      const val = input.value.trim();
      if (!val) {
        showToast('Write a prompt first before copying.');
        return;
      }
      copyToClipboard(val, 'Draft prompt copied!', e.currentTarget);
    });
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initMobileNav();
    renderTaskTabs();
    renderActiveTask();
    initComparisonControls();
    initEvaluator();
    initAnalyzer();
  });
})();
