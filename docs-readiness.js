(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  const safeHref = (value) => {
    try {
      const u = new URL(String(value || ''));
      return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : '#';
    } catch {
      return '#';
    }
  };

  const formatBytes = (bytes) => {
    const n = Number(bytes || 0);
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  };

  const sampleReport = {
    ok: true,
    isExample: true,
    url: 'https://docs.acme-cloud.example/quickstart',
    finalUrl: 'https://docs.acme-cloud.example/quickstart',
    host: 'docs.acme-cloud.example',
    title: 'Quickstart — Acme Cloud Docs',
    checkedAt: '2026-12-10T18:00:00.000Z',
    score: 54,
    grade: 'Needs work',
    verdict: 'Agents can read the quickstart, but missing /llms.txt, no Markdown route, and heavy HTML bloat waste tokens and cause guesswork.',
    blocked: false,
    metrics: {
      rawBytes: 184320,
      textBytes: 12900,
      signalRatio: 7,
      rawTokens: 46080,
      cleanTokens: 3225,
      checksPassed: 8,
      checksWarned: 3,
      checksFailed: 4,
      codeBlockCount: 4,
      headingCount: 8,
      llmsLinkCount: 0,
    },
    categories: [
      {
        id: 'discovery',
        title: 'Discovery & agent index',
        score: 6,
        maxScore: 25,
        checks: [
          {
            id: 'llms-txt',
            title: 'llms.txt index',
            status: 'fail',
            points: 0,
            maxPoints: 14,
            evidence: '/llms.txt returned HTTP 200 with HTML instead of plain text (soft 404).',
            why: 'Soft-404 HTML traps agents into stuffing an error page or app shell into context.',
          },
          {
            id: 'llms-full',
            title: 'llms-full.txt bundle',
            status: 'warn',
            points: 0,
            maxPoints: 5,
            evidence: 'No /llms-full.txt found.',
            why: 'Optional if per-page Markdown exists, but valuable for small-to-medium doc sets.',
          },
          {
            id: 'robots-crawlers',
            title: 'Crawler access (robots.txt)',
            status: 'pass',
            points: 6,
            maxPoints: 6,
            evidence: 'robots.txt allows doc crawlers and lists 1 sitemap(s).',
            why: 'Explicitly open robots.txt lets search and agent indexers fetch docs cleanly.',
          },
        ],
      },
      {
        id: 'markdown',
        title: 'Clean Markdown & HTML noise',
        score: 10,
        maxScore: 25,
        checks: [
          {
            id: 'markdown-version',
            title: 'Clean Markdown per page',
            status: 'fail',
            points: 0,
            maxPoints: 12,
            evidence: 'No Markdown via Accept: text/markdown, <link rel="alternate" type="text/markdown">, or .md URL.',
            why: 'Coding agents waste thousands of tokens scraping raw HTML when Markdown is missing.',
          },
          {
            id: 'ssr-content',
            title: 'Server-rendered content (no JS/WAF wall)',
            status: 'pass',
            points: 7,
            maxPoints: 7,
            evidence: 'Readable without JavaScript (13 KB of main text, ~3,225 tokens).',
            why: 'Most agent fetchers do not execute client-side JavaScript.',
          },
          {
            id: 'signal-noise',
            title: 'Low-noise markup & token efficiency',
            status: 'warn',
            points: 3,
            maxPoints: 6,
            evidence: 'Only 7% readable text (180 KB raw HTML, 48% scripts); ~46,080 raw tokens for ~3,225 text tokens.',
            why: 'Heavy JS bundles and hydration blobs burn context window on every page fetch.',
          },
        ],
      },
      {
        id: 'quickstart',
        title: 'Copy-paste quickstart & code',
        score: 20,
        maxScore: 20,
        checks: [
          {
            id: 'code-examples',
            title: 'Copy-paste code blocks',
            status: 'pass',
            points: 8,
            maxPoints: 8,
            evidence: 'Found 4 code blocks directly on the page.',
            why: 'Agents produce far fewer hallucinations when concrete code snippets are in front of them.',
          },
          {
            id: 'copy-paste-commands',
            title: 'Install & runnable call path',
            status: 'pass',
            points: 7,
            maxPoints: 7,
            evidence: 'Detected both setup/install commands (1) and usage/API calls (2).',
            why: 'An end-to-end install + first call lets agents bootstrap a working integration on the first try.',
          },
          {
            id: 'language-tags',
            title: 'Code block language hints',
            status: 'pass',
            points: 5,
            maxPoints: 5,
            evidence: '4 of 4 code blocks declare a language.',
            why: 'Explicit language tags stop agents from mixing up shell commands, JSON, and SDK code.',
          },
        ],
      },
      {
        id: 'structure',
        title: 'Page structure & stable URLs',
        score: 15,
        maxScore: 15,
        checks: [
          {
            id: 'semantic-landmarks',
            title: 'Semantic structure & heading hierarchy',
            status: 'pass',
            points: 5,
            maxPoints: 5,
            evidence: 'Uses <main>, 1 H1, and 7 H2/H3 sections.',
            why: 'Semantic landmarks let HTML-to-Markdown converters isolate docs from nav chrome.',
          },
          {
            id: 'section-anchors',
            title: 'Deep-linkable section anchors',
            status: 'pass',
            points: 5,
            maxPoints: 5,
            evidence: '7 of 7 H2/H3 headings have stable #id anchors.',
            why: 'Stable heading IDs let agents cite and return to exact sections.',
          },
          {
            id: 'stable-urls',
            title: 'Stable URLs, canonical & sitemap',
            status: 'pass',
            points: 5,
            maxPoints: 5,
            evidence: 'Clean path URL, canonical tag, page metadata, and valid /sitemap.xml.',
            why: 'Stable URLs and sitemaps prevent broken citations and duplicate-page confusion.',
          },
        ],
      },
      {
        id: 'extras',
        title: 'Agent extras (MCP, OpenAPI, rules)',
        score: 3,
        maxScore: 15,
        checks: [
          {
            id: 'openapi-spec',
            title: 'OpenAPI / machine-readable spec',
            status: 'fail',
            points: 0,
            maxPoints: 5,
            evidence: 'No /openapi.json, /openapi.yaml, or OpenAPI spec link found.',
            why: 'If you offer an API, a machine-readable spec eliminates parameter and auth guesswork.',
          },
          {
            id: 'mcp-support',
            title: 'MCP server or docs endpoint',
            status: 'fail',
            points: 0,
            maxPoints: 5,
            evidence: 'No /.well-known/mcp.json or MCP server documentation found.',
            why: 'Publishing a read-only docs MCP server gives coding agents direct search without scraping.',
          },
          {
            id: 'agent-files-repo',
            title: 'AGENTS.md / agent rules & public repo',
            status: 'warn',
            points: 3,
            maxPoints: 5,
            evidence: 'Links to a public GitHub repo (github.com/acme-cloud/sdk), but no AGENTS.md or agent rules found.',
            why: 'Pairing a public repo with an AGENTS.md or skill file helps coding agents avoid common pitfalls.',
          },
        ],
      },
    ],
    fixes: [
      {
        id: 'llms-txt',
        impact: 'high',
        category: 'Discovery & agent index',
        title: 'Publish a real /llms.txt index at the docs root',
        detail: 'Return plain text/markdown (never a 200 HTML soft-404) with an H1 name, a one-line summary, and grouped markdown links to your quickstart, core guides, and API reference.',
        evidence: '/llms.txt returned HTTP 200 with HTML instead of plain text (soft 404).',
        snippet: '# Acme Cloud Docs\n\n> One-sentence summary of what the product does.\n\n## Start here\n- [Quickstart](https://docs.acme-cloud.example/quickstart.md): Install and make your first call\n- [Authentication](https://docs.acme-cloud.example/auth.md): API keys and headers',
      },
      {
        id: 'markdown-version',
        impact: 'high',
        category: 'Clean Markdown & HTML noise',
        title: 'Serve clean Markdown for every docs page',
        detail: 'Support Accept: text/markdown content negotiation or a .md sibling URL for each page, and advertise it with <link rel="alternate" type="text/markdown" href="..."> so agents skip HTML chrome.',
        evidence: 'No Markdown via Accept: text/markdown, <link rel="alternate" type="text/markdown">, or .md URL.',
      },
      {
        id: 'signal-noise',
        impact: 'medium',
        category: 'Clean Markdown & HTML noise',
        title: 'Trim HTML and hydration payload bloat',
        detail: 'Keep inline script/hydration JSON out of docs pages or serve a Markdown route so agents do not burn thousands of tokens on layout chrome.',
        evidence: 'Only 7% readable text (180 KB raw HTML, 48% scripts); ~46,080 raw tokens for ~3,225 text tokens.',
      },
      {
        id: 'openapi-spec',
        impact: 'low',
        category: 'Agent extras (MCP, OpenAPI, rules)',
        title: 'Expose an OpenAPI spec at /openapi.json or /openapi.yaml',
        detail: 'Publish your OpenAPI schema at a stable URL and link it from /llms.txt so agents generate exact API payloads.',
        evidence: 'No /openapi.json, /openapi.yaml, or OpenAPI spec link found.',
      },
      {
        id: 'mcp-support',
        impact: 'low',
        category: 'Agent extras (MCP, OpenAPI, rules)',
        title: 'Add a read-only docs MCP server (or document it clearly)',
        detail: 'A hosted docs MCP endpoint lets Cursor and Claude Code search your docs directly inside the editor.',
        evidence: 'No /.well-known/mcp.json or MCP server documentation found.',
      },
    ],
    probed: [
      {label: 'Submitted page', url: 'https://docs.acme-cloud.example/quickstart', status: 200, contentType: 'text/html', bytes: 184320, outcome: 'ok'},
      {label: 'llms.txt', url: 'https://docs.acme-cloud.example/llms.txt', status: 200, contentType: 'text/html', bytes: 42100, outcome: 'ok'},
      {label: 'llms-full.txt', url: 'https://docs.acme-cloud.example/llms-full.txt', status: 404, contentType: 'text/html', bytes: 1200, outcome: 'HTTP 404'},
      {label: 'robots.txt', url: 'https://docs.acme-cloud.example/robots.txt', status: 200, contentType: 'text/plain', bytes: 210, outcome: 'ok'},
      {label: 'sitemap.xml', url: 'https://docs.acme-cloud.example/sitemap.xml', status: 200, contentType: 'application/xml', bytes: 14200, outcome: 'ok'},
      {label: 'Markdown URL (.md)', url: 'https://docs.acme-cloud.example/quickstart.md', status: 404, contentType: 'text/html', bytes: 1200, outcome: 'HTTP 404'},
    ],
  };

  let current = null;
  let activeTab = 'scorecard';
  let runID = 0;
  let checkedFixes = new Set();

  function setStatus(message, kind = '') {
    const el = $('status');
    if (!el) return;
    el.textContent = message;
    if (kind) el.dataset.kind = kind;
    else delete el.dataset.kind;
  }

  function validateClientUrl(raw) {
    let value = String(raw || '').trim();
    if (!value) return {error: 'Paste a public documentation URL first.'};
    if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
    try {
      const parsed = new URL(value);
      if (!['http:', 'https:'].includes(parsed.protocol)) return {error: 'Only http and https URLs are supported.'};
      if (parsed.username || parsed.password) return {error: 'URLs with embedded credentials are not supported.'};
      const host = parsed.hostname.toLowerCase();
      if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || !host.includes('.')) {
        return {error: 'Enter a public documentation domain (for example, docs.stripe.com).'};
      }
      return {url: parsed.href};
    } catch {
      return {error: 'Enter a valid URL (for example, https://docs.stripe.com).'};
    }
  }

  function scoreTone(score, blocked) {
    if (blocked || score < 40) return 'bad';
    if (score >= 80) return 'good';
    return 'warn';
  }

  function renderScorecard(report) {
    const bars = report.categories
      .map((cat) => {
        const pct = cat.maxScore ? Math.round((cat.score / cat.maxScore) * 100) : 0;
        return `<li class="cat-bar-row"><span>${esc(cat.title)}</span><span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${pct}%"></span></span><span>${cat.score}/${cat.maxScore}</span></li>`;
      })
      .join('');

    const blocks = report.categories
      .map((cat) => {
        const rows = cat.checks
          .map(
            (check) => `<li class="check-row">
              <span class="pill pill-${esc(check.status)}">${esc(check.status)}</span>
              <div>
                <div class="check-title">${esc(check.title)}</div>
                <p class="check-evidence">${esc(check.evidence)}</p>
                <p class="check-why">${esc(check.why)}</p>
              </div>
              <span class="check-pts">${check.points}/${check.maxPoints}</span>
            </li>`,
          )
          .join('');
        return `<section class="category-block">
          <div class="category-head">
            <h3>${esc(cat.title)}</h3>
            <span class="category-score">${cat.score} / ${cat.maxScore} pts</span>
          </div>
          <ul class="check-list">${rows}</ul>
        </section>`;
      })
      .join('');

    return `<div class="cat-bars"><ul class="cat-bars-list">${bars}</ul></div>${blocks}`;
  }

  function updateFixProgress() {
    if (!current) return;
    const total = current.fixes.length;
    const done = checkedFixes.size;
    const progress = $('fix-progress');
    const label = $('fix-progress-label');
    if (progress) {
      progress.max = Math.max(total, 1);
      progress.value = done;
    }
    if (label) {
      label.textContent = total ? `${done} of ${total} fixes checked off` : 'No fixes required';
    }
  }

  function renderFixes(report) {
    if (!report.fixes.length) {
      return '<p class="check-evidence">All checks passed. No fixes needed right now.</p>';
    }
    const items = report.fixes
      .map((fix, idx) => {
        const boxId = `fix-item-${idx}`;
        const checked = checkedFixes.has(fix.id) ? ' checked' : '';
        const tone = fix.impact === 'high' ? 'fail' : fix.impact === 'medium' ? 'warn' : 'pass';
        const snippet = fix.snippet ? `<pre class="fix-snippet"><code>${esc(fix.snippet)}</code></pre>` : '';
        return `<li class="fix-row">
          <input type="checkbox" id="${boxId}" data-fix-id="${esc(fix.id)}"${checked} />
          <div>
            <label for="${boxId}">${esc(fix.title)}</label>
            <p>${esc(fix.detail)}</p>
            <p class="check-why">Observed: ${esc(fix.evidence)}</p>
            ${snippet}
          </div>
          <span class="pill pill-${tone}">${esc(fix.impact)}</span>
        </li>`;
      })
      .join('');

    return `<div class="plan-progress">
      <p class="progress-number" id="fix-progress-label">0 of ${report.fixes.length} fixes checked off</p>
      <progress id="fix-progress" value="0" max="${report.fixes.length}"></progress>
    </div>
    <ul class="fix-list">${items}</ul>`;
  }

  function renderProbed(report) {
    const rows = (report.probed || [])
      .map((item) => {
        const href = safeHref(item.url);
        const link = href === '#'
          ? esc(item.url)
          : `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(item.url)}</a>`;
        const meta = [item.outcome, item.contentType, item.bytes ? formatBytes(item.bytes) : ''].filter(Boolean).join(' · ');
        return `<li class="probe-row">
          <span class="probe-label">${esc(item.label)}</span>
          <span>${link}</span>
          <span class="probe-meta">${esc(meta)}</span>
        </li>`;
      })
      .join('');
    return `<ul class="probe-list">${rows}</ul>`;
  }

  function selectTab(name, focusTab = false) {
    activeTab = name;
    for (const tab of ['scorecard', 'fixes', 'probed']) {
      const btn = $(`tab-${tab}`);
      const pane = $(`pane-${tab}`);
      const selected = tab === name;
      if (btn) {
        btn.setAttribute('aria-selected', String(selected));
        btn.tabIndex = selected ? 0 : -1;
        if (selected && focusTab) btn.focus();
      }
      if (pane) pane.hidden = !selected;
    }
  }

  function renderReport(report) {
    current = report;
    checkedFixes = new Set();

    const label = $('report-label');
    if (label) label.textContent = report.isExample ? 'Example audit' : 'Live audit';
    const note = $('report-note');
    if (note) {
      note.textContent = report.isExample
        ? 'Sample output · no network calls made'
        : `Checked ${report.probed?.length || 0} URLs · no AI calls`;
    }

    const titleEl = $('report-title');
    if (titleEl) titleEl.textContent = report.title || report.host;

    const metaEl = $('report-meta');
    if (metaEl) {
      const href = safeHref(report.finalUrl || report.url);
      const urlLink = href === '#'
        ? esc(report.finalUrl || report.url)
        : `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(report.finalUrl || report.url)}</a>`;
      metaEl.innerHTML = `${urlLink}`;
    }

    const verdictEl = $('report-verdict');
    if (verdictEl) verdictEl.textContent = report.verdict;

    const badge = $('score-badge');
    if (badge) {
      badge.dataset.tone = scoreTone(report.score, report.blocked);
      badge.innerHTML = `<span class="score-num">${Number(report.score)}</span><span class="score-denom">/ 100</span><span class="score-grade">${esc(report.grade)}</span>`;
    }

    const strip = $('metrics-strip');
    if (strip && report.metrics) {
      const m = report.metrics;
      strip.innerHTML = `
        <div class="metric-box"><span class="metric-label">Checks</span><span class="metric-value">${m.checksPassed} pass · ${m.checksWarned} warn · ${m.checksFailed} fail</span></div>
        <div class="metric-box"><span class="metric-label">HTML signal</span><span class="metric-value">${m.signalRatio}% text (${formatBytes(m.textBytes)})</span></div>
        <div class="metric-box"><span class="metric-label">Est. tokens</span><span class="metric-value">~${Number(m.cleanTokens).toLocaleString()} clean / ~${Number(m.rawTokens).toLocaleString()} raw</span></div>
        <div class="metric-box"><span class="metric-label">Code &amp; index</span><span class="metric-value">${m.codeBlockCount} snippets · ${m.llmsLinkCount} llms links</span></div>
      `;
    }

    const scorecardPane = $('pane-scorecard');
    if (scorecardPane) scorecardPane.innerHTML = renderScorecard(report);

    const fixesPane = $('pane-fixes');
    if (fixesPane) {
      fixesPane.innerHTML = renderFixes(report);
      for (const box of fixesPane.querySelectorAll('input[type="checkbox"]')) {
        box.addEventListener('change', () => {
          const id = box.dataset.fixId;
          if (box.checked) checkedFixes.add(id);
          else checkedFixes.delete(id);
          updateFixProgress();
        });
      }
      updateFixProgress();
    }

    const probedPane = $('pane-probed');
    if (probedPane) probedPane.innerHTML = renderProbed(report);

    const fixesTab = $('tab-fixes');
    if (fixesTab) fixesTab.textContent = `Fix list (${report.fixes.length})`;

    const results = $('results');
    if (results) {
      results.hidden = false;
      selectTab('scorecard');
      results.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  }

  function toMarkdown(report) {
    const lines = [
      `# Docs Readiness Check: ${report.title || report.host}`,
      '',
      `- URL: ${report.finalUrl || report.url}`,
      `- Score: ${report.score}/100 (${report.grade})`,
      `- Verdict: ${report.verdict}`,
      '',
      '## Scorecard',
    ];
    for (const cat of report.categories) {
      lines.push(`### ${cat.title} (${cat.score}/${cat.maxScore})`);
      for (const c of cat.checks) {
        lines.push(`- [${c.status.toUpperCase()}] ${c.title} (${c.points}/${c.maxPoints}): ${c.evidence}`);
      }
      lines.push('');
    }
    if (report.fixes.length) {
      lines.push('## Prioritized Fix List');
      for (const fix of report.fixes) {
        lines.push(`- [ ] [${fix.impact.toUpperCase()}] ${fix.title} — ${fix.detail}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  const form = $('docs-form');
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = $('docs-url');
      const checkBtn = $('check-btn');
      const validated = validateClientUrl(input?.value);
      if (validated.error) {
        setStatus(validated.error, 'error');
        input?.focus();
        return;
      }

      const ticket = ++runID;
      setStatus('Checking llms.txt, Markdown routes, quickstart code, and agent specs…');
      if (checkBtn) checkBtn.disabled = true;

      try {
        const res = await fetch('/api/docs-check', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({url: validated.url}),
        });
        const data = await res.json().catch(() => null);
        if (ticket !== runID) return;
        if (!res.ok || !data || !data.ok) {
          setStatus(data?.error || 'Could not audit that URL right now. Try again.', 'error');
          return;
        }
        setStatus('');
        renderReport(data);
      } catch {
        if (ticket !== runID) return;
        setStatus('Could not reach the audit endpoint. Check your connection and try again.', 'error');
      } finally {
        if (ticket === runID && checkBtn) checkBtn.disabled = false;
      }
    });
  }

  const exampleBtn = $('example');
  if (exampleBtn) {
    exampleBtn.addEventListener('click', () => {
      ++runID;
      const checkBtn = $('check-btn');
      if (checkBtn) checkBtn.disabled = false;
      setStatus('');
      renderReport(sampleReport);
    });
  }

  const tabNames = ['scorecard', 'fixes', 'probed'];
  for (const name of tabNames) {
    const btn = $(`tab-${name}`);
    if (!btn) continue;
    btn.addEventListener('click', () => selectTab(name));
    btn.addEventListener('keydown', (event) => {
      const idx = tabNames.indexOf(name);
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        selectTab(tabNames[(idx + 1) % tabNames.length], true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        selectTab(tabNames[(idx - 1 + tabNames.length) % tabNames.length], true);
      } else if (event.key === 'Home') {
        event.preventDefault();
        selectTab(tabNames[0], true);
      } else if (event.key === 'End') {
        event.preventDefault();
        selectTab(tabNames[tabNames.length - 1], true);
      }
    });
  }

  const copyBtn = $('copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      if (!current) return;
      const md = toMarkdown(current);
      const live = $('copy-live');
      try {
        await navigator.clipboard.writeText(md);
        if (live) live.textContent = 'Report copied to clipboard.';
        copyBtn.textContent = 'Copied';
        setTimeout(() => {
          copyBtn.textContent = 'Copy report';
        }, 1800);
      } catch {
        if (live) live.textContent = 'Could not copy automatically.';
      }
    });
  }
})();
