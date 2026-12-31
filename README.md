# PromptLens — AI Prompt & Output Evaluator

An interactive, 100% client-side workbench for comparing weak vs. engineered prompts, inspecting hallucination risks, scoring AI-generated outputs against a structured rubric, and analyzing draft prompts in real time.

Built by **[Zoha Ahmed](https://github.com/Zohaa-Ahmed)** to demonstrate practical frontend engineering, Python debugging judgment, structured prompt engineering, and AI output evaluation workflows.

## Live Demo

- **Live Site:** https://zohaa-ahmed.github.io/promptlens-ai-evaluator/
- **Repository:** https://github.com/Zohaa-Ahmed/promptlens-ai-evaluator

## Features

- **Side-by-Side Prompt Comparison (5 Real-World Tasks)**
  1. **Debug Python Code** — Fixes mutable default argument leakage (`tags=[]`) and unguarded chained lookups (`NoneType` `AttributeError`).
  2. **Extract Structured JSON** — Parses messy client inquiries into strict, parser-ready JSON with explicit `null` handling for unstated details.
  3. **Summarize Client Email** — Turns a rambling stakeholder email into a concise TL;DR, owned action-item table, and parking lot.
  4. **Generate Excel Formula** — Produces dynamic `SUMIFS` + `XLOOKUP` (and legacy `INDEX/MATCH`) formulas with exact matching and missing-value fallbacks.
  5. **Fact-Check & Prevent Hallucinations** — Grounds answers strictly in provided policy context with verbatim quotes and explicit abstention rules.
- **Interactive Technique Annotations** — Hover or click color-coded badges (*Role*, *Context*, *Constraints*, *Output Format*, *Grounding / Abstention*) to highlight corresponding prompt sections and inspect why each technique improves reliability.
- **Live AI Output Evaluator (5-Point Rubric)** — Paste any AI output (or load a sample / send directly from comparison cards), score across five quality dimensions, inspect live structural signals (JSON validation, hedge-term count, format detection), get an automated verdict (*Production Ready* / *Needs Refinement* / *High Risk / Reject*), and copy a Markdown QA report.
- **Instant Prompt Strength Analyzer** — Client-side heuristic sandbox with a live strength meter, 5-point dynamic checklist, token estimate, and 1-line improvement suggestions.
- **Modern Dark / Light Mode** — Developer-focused dark theme (`#09090b` / `#18181b`) with full light mode toggle persisted in `localStorage`.
- **Zero Backend, Zero API Keys** — Loads instantaneously and runs completely in the browser.

## Tech Stack

- **HTML5** — Semantic, accessible markup
- **CSS3 (`styles.css`)** — Self-contained dark/light design system, responsive utility grid, technique badges, syntax highlighting tokens, and micro-interactions (zero runtime CDN dependency — loads instantly even offline)
- **Vanilla JavaScript (`data.js`, `app.js`)** — Modular state management, single-pass safe syntax highlighter, clipboard/toast feedback, live rubric & heuristic engines
- **Typography** — `Inter` & `JetBrains Mono` via Google Fonts (with crisp system font fallbacks)

## Project Structure

```text
promptlens-ai-evaluator/
├── index.html      # Main layout, navigation, comparison, evaluator & analyzer sections
├── styles.css      # Dark/light CSS variables, technique colors, syntax tokens, animations
├── data.js         # 5 curated tasks, technique definitions, 5-point rubric & examples
├── app.js          # Client-side rendering, syntax highlighter, scorecard & analyzer logic
├── .nojekyll       # Ensures clean static serving on GitHub Pages
└── README.md       # Project documentation
```

## Running Locally

No build step or package installation is required. Open `index.html` directly in a browser, or run a lightweight local server:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## License

MIT © [Zoha Ahmed](https://github.com/Zohaa-Ahmed)
