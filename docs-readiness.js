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
    aiUsed: false,
    isExample: true,
    url: 'https://docs.devin.ai/',
    finalUrl: 'https://docs.devin.ai/get-started/devin-intro',
    host: 'docs.devin.ai',
    title: 'Introducing Devin - Devin Docs',
    platform: 'Mintlify',
    checkedAt: '2026-12-11T19:10:53.102Z',
    score: 49,
    rawScore: 68,
    scoreCap: {
      limit: 49,
      checkId: 'task-action',
      title: 'No product action score cap (max 49)',
      applied: true,
    },
    grade: 'Needs work',
    verdict: 'Capped at 49/100: Score capped at 49/100 (down from 68) because /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started shows no concrete API request, SDK call, or CLI command.',
    blocked: false,
    deductions: [
      {
        id: 'task-action',
        title: 'No product action score cap (max 49)',
        category: 'First real task',
        lostPoints: 19,
        points: 49,
        maxPoints: 68,
        status: 'fail',
        capped: true,
        capLimit: 49,
        evidence: 'Score capped at 49/100 (down from 68) because /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started shows no concrete API request, SDK call, or CLI command.',
      },
      {
        id: 'task-action',
        title: 'Real product action',
        category: 'First real task',
        lostPoints: 14,
        points: 0,
        maxPoints: 14,
        status: 'fail',
        evidence: 'Found setup steps on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started, but no concrete API request, SDK call, or CLI command (caps score at 49).',
      },
      {
        id: 'task-result',
        title: 'Observable success result',
        category: 'First real task',
        lostPoints: 10,
        points: 0,
        maxPoints: 10,
        status: 'fail',
        evidence: 'No observable success output found on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started.',
      },
      {
        id: 'task-recovery',
        title: 'Specific error recovery',
        category: 'First real task',
        lostPoints: 8,
        points: 0,
        maxPoints: 8,
        status: 'fail',
        evidence: 'No concrete error + specific fix found on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started (generic advice like "check your configuration" earns 0).',
      },
    ],
    agentLinkHeaders: [
      {rel: 'llms-txt', url: 'https://docs.devin.ai/llms.txt'},
      {rel: 'llms-full-txt', url: 'https://docs.devin.ai/llms-full.txt'},
      {rel: 'api-catalog', url: 'https://docs.devin.ai/.well-known/api-catalog'},
      {rel: 'mcp-server-card', url: 'https://docs.devin.ai/.well-known/mcp/server-card.json'},
      {rel: 'agent-card', url: 'https://docs.devin.ai/.well-known/agent-card.json'},
      {rel: 'agent-skills', url: 'https://docs.devin.ai/.well-known/agent-skills/index.json'},
      {rel: 'alternate', url: 'https://docs.devin.ai/get-started/devin-intro.md'},
    ],
    metrics: {
      rawBytes: 554184,
      textBytes: 4777,
      signalRatio: 1,
      rawTokens: 138546,
      cleanTokens: 1194,
      markdownBytes: 7025,
      markdownTokens: 1756,
      tokenSavingsPct: 99,
      checksPassed: 13,
      checksWarned: 0,
      checksFailed: 3,
      codeBlockCount: 1,
      headingCount: 22,
      llmsLinkCount: 161,
    },
    categories: [
      {
        id: 'first-task',
        title: 'First real task',
        score: 8,
        maxScore: 40,
        checks: [
          {
            id: 'task-setup',
            title: 'Setup & credential prerequisites',
            status: 'pass',
            points: 8,
            maxPoints: 8,
            evidence: 'Explains setup prerequisites on /get-started/devin-intro: "curl -fsSL https://cli.devin.ai/install.sh | bash".',
            why: 'Developers and agents need exact prerequisites and where to obtain any required key before running code.',
            intel: [
              {label: 'Pages inspected', value: '/get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started'},
              {label: 'Install / prerequisite', value: '/get-started/devin-intro: curl -fsSL https://cli.devin.ai/install.sh | bash', kind: 'code'},
              {label: 'Required credential', value: 'None detected'},
            ],
          },
          {
            id: 'task-action',
            title: 'Real product action',
            status: 'fail',
            points: 0,
            maxPoints: 14,
            evidence: 'Found setup steps on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started, but no concrete API request, SDK call, or CLI command (caps score at 49).',
            why: 'Install, import, and env-var lines earn zero action points — docs must show one real task end to end.',
            intel: [
              {label: 'Pages inspected', value: '/get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started'},
              {label: 'Detected product action', value: 'None (install, import, and env-var lines earn 0)'},
              {label: 'Code blocks found', value: '1 (bash (1))'},
            ],
          },
          {
            id: 'task-result',
            title: 'Observable success result',
            status: 'fail',
            points: 0,
            maxPoints: 10,
            evidence: 'No observable success output found on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started.',
            why: 'Without an expected response or output, neither a developer nor an agent can tell whether the task succeeded.',
            intel: [
              {label: 'Pages inspected', value: '/get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started'},
              {label: 'Expected outcome', value: 'None found — caps score at 79'},
            ],
          },
          {
            id: 'task-recovery',
            title: 'Specific error recovery',
            status: 'fail',
            points: 0,
            maxPoints: 8,
            evidence: 'No concrete error + specific fix found on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started (generic advice like "check your configuration" earns 0).',
            why: 'Name at least one likely failure (e.g. 401/403/429) and the exact permission, header, or command that resolves it.',
            intel: [
              {label: 'Pages inspected', value: '/get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started'},
              {label: 'Error + specific fix', value: 'None found (vague advice earns 0)'},
            ],
          },
        ],
      },
      {
        id: 'markdown',
        title: 'Readable content & low-noise HTML',
        score: 25,
        maxScore: 25,
        checks: [
          {
            id: 'ssr-content',
            title: 'Server-rendered content (no JS/WAF wall)',
            status: 'pass',
            points: 11,
            maxPoints: 11,
            evidence: 'Readable without JavaScript (5 KB of main text, ~1,194 tokens).',
            why: 'Most agent fetchers do not execute client-side JavaScript.',
            intel: [
              {label: 'HTTP status', value: '200 (text/html)'},
              {label: 'Detected platform', value: 'Mintlify'},
              {label: 'Initial readable text', value: '5 KB (~1,194 tokens)'},
              {label: 'JS / SPA wall signals', value: 'None'},
            ],
          },
          {
            id: 'signal-noise',
            title: 'Low-noise markup & token efficiency',
            status: 'pass',
            points: 10,
            maxPoints: 10,
            evidence: 'Clean Markdown cuts agent context by 99% (~1,756 vs ~138,546 raw HTML tokens).',
            why: 'Agents requesting Markdown get a compact payload without HTML or hydration overhead.',
            intel: [
              {label: 'Raw response size', value: '541 KB (~138,546 tokens)'},
              {label: 'Readable text', value: '5 KB (1% of HTML)'},
              {label: 'Inline <script> bytes', value: '21 KB (4%)'},
              {label: 'Markdown alternative', value: '7 KB (~1,756 tokens · 99% saved)'},
            ],
          },
          {
            id: 'markdown-version',
            title: 'Clean Markdown per page',
            status: 'pass',
            points: 4,
            maxPoints: 4,
            evidence: 'Served clean Markdown via alternate link (7 KB, ~1,756 tokens).',
            why: 'Clean Markdown cuts token waste and eliminates sidebar/nav hallucinations.',
            intel: [
              {label: 'Accept: text/markdown', value: 'Supported (7 KB)'},
              {label: '<link rel="alternate">', value: 'https://docs.devin.ai/get-started/devin-intro.md (valid)'},
              {label: '.md / index.md route', value: 'Supported (/get-started/devin-intro.md)'},
              {label: 'Agent token savings', value: '99% smaller than raw HTML (~1,756 vs ~138,546 tokens)'},
            ],
          },
        ],
      },
      {
        id: 'structure',
        title: 'Page structure & stable URLs',
        score: 20,
        maxScore: 20,
        checks: [
          {
            id: 'semantic-landmarks',
            title: 'Semantic structure & heading hierarchy',
            status: 'pass',
            points: 7,
            maxPoints: 7,
            evidence: 'Uses <main>, 1 H1, and 21 H2/H3 sections.',
            why: 'Semantic landmarks let HTML-to-Markdown converters isolate docs from nav chrome.',
            intel: [
              {label: 'Landmarks', value: '<main>'},
              {label: 'H1 heading', value: 'Introducing Devin'},
              {label: 'Section outline', value: '21 H2/H3 (Documentation Index · Get Started · Essential Guidelines · Onboarding Devin)'},
            ],
          },
          {
            id: 'section-anchors',
            title: 'Deep-linkable section anchors',
            status: 'pass',
            points: 7,
            maxPoints: 7,
            evidence: 'Clean Markdown exposes 9 structured H2/H3 section headings (HTML has 12 of 21 #id anchors).',
            why: 'Structured Markdown headings let agents navigate and cite exact sections without relying on HTML IDs.',
            intel: [
              {label: 'Anchored H2/H3', value: '12 of 21'},
              {label: 'Headings missing #id', value: 'Documentation Index · Get Started · Essential Guidelines · Onboarding Devin · Working with Devin'},
            ],
          },
          {
            id: 'stable-urls',
            title: 'Stable URLs, canonical & sitemap',
            status: 'pass',
            points: 6,
            maxPoints: 6,
            evidence: 'Clean path URL, canonical tag, page metadata, and valid /sitemap.xml.',
            why: 'Stable URLs and sitemaps prevent broken citations and duplicate-page confusion.',
            intel: [
              {label: 'Canonical URL', value: 'https://docs.devin.ai/get-started/devin-intro'},
              {label: 'Sitemap', value: '/sitemap.xml (197 <loc> URLs)'},
            ],
          },
        ],
      },
      {
        id: 'discovery',
        title: 'Discovery & agent index',
        score: 10,
        maxScore: 10,
        checks: [
          {
            id: 'robots-crawlers',
            title: 'Crawler access (robots.txt)',
            status: 'pass',
            points: 5,
            maxPoints: 5,
            evidence: 'robots.txt allows doc crawlers and lists 1 sitemap(s).',
            why: 'Explicitly open robots.txt lets search and agent indexers fetch docs cleanly.',
            intel: [
              {label: 'Target path checked', value: '/get-started/devin-intro'},
              {label: 'AI crawlers allowed', value: 'GPTBot, ClaudeBot, Anthropic-ai, OAI-SearchBot, PerplexityBot, CCBot'},
            ],
          },
          {
            id: 'llms-txt',
            title: 'llms.txt index',
            status: 'pass',
            points: 4,
            maxPoints: 4,
            evidence: 'Valid /llms.txt (30 KB, 161 linked pages).',
            why: 'Gives coding agents a fast map of your docs without crawling navigation chrome.',
            intel: [
              {label: 'File size', value: '30 KB (~7,794 tokens)'},
              {label: 'H1 title', value: 'Devin Docs'},
              {label: 'Linked pages', value: '161'},
              {label: 'HTTP Link header', value: 'rel="llms-txt" advertised'},
            ],
          },
          {
            id: 'llms-full',
            title: 'llms-full.txt bundle',
            status: 'pass',
            points: 1,
            maxPoints: 1,
            evidence: 'Found /llms-full.txt (512 KB, ~131,072 tokens).',
            why: 'Lets agents load the entire docs corpus in one fetch when context allows.',
            intel: [
              {label: 'Checked path', value: 'https://docs.devin.ai/llms-full.txt'},
              {label: 'Payload size', value: '512 KB+ (capped at 512 KB probe limit)'},
            ],
          },
        ],
      },
      {
        id: 'extras',
        title: 'Agent extras (MCP, OpenAPI, rules)',
        score: 5,
        maxScore: 5,
        checks: [
          {
            id: 'openapi-spec',
            title: 'OpenAPI / machine-readable spec',
            status: 'pass',
            points: 2,
            maxPoints: 2,
            evidence: 'Verified machine-readable spec at /openapi.yaml (60 KB).',
            why: 'Agents can generate exact typed requests and schemas straight from OpenAPI.',
            intel: [
              {label: 'Detected spec', value: '/openapi.yaml (OpenAPI 3.1.0)'},
              {label: 'HTTP Link header', value: 'rel="api-catalog" advertised'},
            ],
          },
          {
            id: 'mcp-support',
            title: 'MCP server or docs endpoint',
            status: 'pass',
            points: 2,
            maxPoints: 2,
            evidence: 'Found /.well-known/mcp.json metadata.',
            why: 'An MCP server lets Cursor and Claude Code search and query your docs live.',
            intel: [
              {label: '.well-known/mcp.json', value: 'Found (HTTP 200)'},
              {label: 'MCP endpoint', value: 'https://docs.devin.ai/mcp'},
              {label: 'Transport / Auth', value: 'http · auth: none'},
            ],
          },
          {
            id: 'agent-files-repo',
            title: 'AGENTS.md / agent rules & public repo',
            status: 'pass',
            points: 1,
            maxPoints: 1,
            evidence: 'Found /AGENTS.md (5 KB).',
            why: 'Agent rule files and public example repos help coding agents avoid common pitfalls.',
            intel: [
              {label: '/AGENTS.md', value: 'Found (5 KB, 10 headings)'},
              {label: 'Agent HTTP Link headers', value: 'llms-txt, llms-full-txt, api-catalog, mcp-server-card, agent-card, agent-skills, alternate'},
            ],
          },
        ],
      },
    ],
    fixes: [
      {
        id: 'task-action',
        impact: 'high',
        potentialPoints: 14,
        capped: true,
        capLimit: 49,
        category: 'First real task',
        title: 'Show one concrete API request, SDK call, or CLI command',
        detail: 'Add a runnable product action (curl/HTTP request, SDK method call, or CLI command). Installing a package, importing it, or setting an environment variable earns zero action points and caps the score at 49.',
        evidence: 'Found setup steps on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started, but no concrete API request, SDK call, or CLI command (caps score at 49).',
      },
      {
        id: 'task-result',
        impact: 'high',
        potentialPoints: 10,
        category: 'First real task',
        title: 'Show the exact expected result for the first task',
        detail: 'Include the JSON response body, terminal output, or created file path produced by that action so a developer or agent can tell whether it worked (missing output caps the score at 79).',
        evidence: 'No observable success output found on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started.',
      },
      {
        id: 'task-recovery',
        impact: 'medium',
        potentialPoints: 8,
        category: 'First real task',
        title: 'Add a concrete error and specific fix for the first task',
        detail: 'Name a likely failure (for example HTTP 401, 403, or 429) and the exact permission, header, or command that fixes it — generic advice like "check your configuration" earns zero points.',
        evidence: 'No concrete error + specific fix found on /get-started/devin-intro and linked quickstart /enterprise/getting-started/get-started (generic advice like "check your configuration" earns 0).',
      },
    ],
    probed: [
      {label: 'Submitted page', url: 'https://docs.devin.ai/get-started/devin-intro', status: 200, contentType: 'text/html', bytes: 554184, outcome: 'ok'},
      {label: 'Markdown URL (.md)', url: 'https://docs.devin.ai/get-started/devin-intro.md', status: 200, contentType: 'text/markdown', bytes: 7025, outcome: 'ok'},
      {label: 'llms.txt', url: 'https://docs.devin.ai/llms.txt', status: 200, contentType: 'text/plain', bytes: 31174, outcome: 'ok'},
      {label: 'llms-full.txt', url: 'https://docs.devin.ai/llms-full.txt', status: 200, contentType: 'text/plain', bytes: 524288, outcome: 'ok'},
      {label: 'openapi.yaml', url: 'https://docs.devin.ai/openapi.yaml', status: 200, contentType: 'text/yaml', bytes: 61905, outcome: 'ok'},
      {label: '.well-known/mcp.json', url: 'https://docs.devin.ai/.well-known/mcp.json', status: 200, contentType: 'application/json', bytes: 179, outcome: 'ok'},
      {label: 'AGENTS.md', url: 'https://docs.devin.ai/AGENTS.md', status: 200, contentType: 'text/markdown', bytes: 5229, outcome: 'ok'},
      {label: 'robots.txt', url: 'https://docs.devin.ai/robots.txt', status: 200, contentType: 'text/plain', bytes: 169, outcome: 'ok'},
      {label: 'sitemap.xml', url: 'https://docs.devin.ai/sitemap.xml', status: 200, contentType: 'text/xml', bytes: 262144, outcome: 'ok'},
      {label: 'Quickstart (Enterprise)', url: 'https://docs.devin.ai/enterprise/getting-started/get-started', status: 200, contentType: 'text/markdown', bytes: 8125, outcome: 'ok'},
    ],
  };

  let current = null;
  let activeTab = 'scorecard';
  let activeFilter = 'all';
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
    if (score >= 85) return 'good';
    return 'warn';
  }

  function getDeductions(report) {
    if (Array.isArray(report.deductions) && report.deductions.length) return report.deductions;
    const out = [];
    for (const cat of report.categories || []) {
      for (const check of cat.checks || []) {
        const lostPoints = Math.max(0, Number(check.maxPoints || 0) - Number(check.points || 0));
        if (lostPoints <= 0) continue;
        out.push({
          id: check.id,
          title: check.title,
          category: cat.title,
          lostPoints,
          points: check.points,
          maxPoints: check.maxPoints,
          status: check.status,
          evidence: check.evidence,
        });
      }
    }
    return out.sort((a, b) => b.lostPoints - a.lostPoints);
  }

  function renderDeductions(report) {
    const deductions = getDeductions(report);
    if (!deductions.length) {
      return `<div class="deductions-head"><h3>Why ${Number(report.score)}/100</h3><span class="meta-chip">0 points lost</span></div>
        <p class="check-evidence">All 15 checks passed with no deductions.</p>`;
    }
    const totalLost = deductions.reduce((sum, d) => sum + d.lostPoints, 0);
    const rows = deductions
      .map(
        (d) => `<li class="deduction-item" data-status="${esc(d.status)}">
          <span class="deduction-pts">-${d.lostPoints} pts</span>
          <button type="button" class="deduction-jump" data-jump-check="${esc(d.id)}">
            <span class="deduction-title">${esc(d.title)}</span>
            <span class="deduction-ev"> — ${esc(d.evidence)}</span>
          </button>
        </li>`,
      )
      .join('');
    return `<div class="deductions-head">
        <h3>Why ${Number(report.score)}/100 — where ${totalLost} pts were lost</h3>
        <span class="deductions-hint">Click any item to inspect data</span>
      </div>
      <ul class="deductions-list">${rows}</ul>`;
  }

  function renderIntel(check) {
    const items = Array.isArray(check.intel) ? check.intel.filter((item) => item && item.label && item.value) : [];
    if (!items.length) return '';
    const rows = items
      .map((item) => {
        const val = item.kind === 'code' ? `<code>${esc(item.value)}</code>` : esc(item.value);
        return `<dt>${esc(item.label)}</dt><dd>${val}</dd>`;
      })
      .join('');
    return `<details class="check-intel">
      <summary>Inspect data (${items.length})</summary>
      <dl class="intel-grid">${rows}</dl>
    </details>`;
  }

  function renderScorecard(report, filter = activeFilter) {
    const allChecks = (report.categories || []).flatMap((cat) => cat.checks || []);
    const attentionCount = allChecks.filter((c) => c.status !== 'pass').length;
    const passedCount = allChecks.filter((c) => c.status === 'pass').length;

    const bars = report.categories
      .map((cat) => {
        const pct = cat.maxScore ? Math.round((cat.score / cat.maxScore) * 100) : 0;
        return `<li class="cat-bar-row"><span>${esc(cat.title)}</span><span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${pct}%"></span></span><span>${cat.score}/${cat.maxScore}</span></li>`;
      })
      .join('');

    const filters = `<div class="filter-row" role="group" aria-label="Filter checks">
      <button type="button" class="filter-btn" data-filter="all" aria-pressed="${filter === 'all'}">All checks (${allChecks.length})</button>
      <button type="button" class="filter-btn" data-filter="attention" aria-pressed="${filter === 'attention'}">Needs attention (${attentionCount})</button>
      <button type="button" class="filter-btn" data-filter="pass" aria-pressed="${filter === 'pass'}">Passed (${passedCount})</button>
    </div>`;

    const blocks = report.categories
      .map((cat) => {
        const visibleChecks = cat.checks.filter((check) => {
          if (filter === 'attention') return check.status !== 'pass';
          if (filter === 'pass') return check.status === 'pass';
          return true;
        });
        if (!visibleChecks.length) return '';
        const rows = visibleChecks
          .map((check) => {
            const lost = Math.max(0, Number(check.maxPoints || 0) - Number(check.points || 0));
            return `<li class="check-row" id="check-${esc(check.id)}" data-status="${esc(check.status)}">
              <span class="pill pill-${esc(check.status)}">${esc(check.status)}</span>
              <div>
                <div class="check-title">${esc(check.title)}</div>
                <p class="check-evidence">${esc(check.evidence)}</p>
                <p class="check-why">${esc(check.why)}</p>
                ${renderIntel(check)}
              </div>
              <div class="check-pts-wrap">
                <span class="check-pts">${check.points}/${check.maxPoints}</span>
                ${lost > 0 ? `<span class="check-lost">-${lost} pts</span>` : ''}
              </div>
            </li>`;
          })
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

    return `<div class="cat-bars"><ul class="cat-bars-list">${bars}</ul></div>${filters}${blocks || '<p class="check-evidence">No checks match this filter.</p>'}`;
  }

  function wireScorecardFilters() {
    const scorecardPane = $('pane-scorecard');
    if (!scorecardPane || !current) return;
    for (const btn of scorecardPane.querySelectorAll('.filter-btn')) {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter || 'all';
        scorecardPane.innerHTML = renderScorecard(current, activeFilter);
        wireScorecardFilters();
      });
    }
  }

  function updateFixProgress() {
    if (!current) return;
    const total = current.fixes.length;
    const done = checkedFixes.size;
    const totalPts = current.fixes.reduce((sum, f) => sum + Number(f.potentialPoints || 0), 0);
    const donePts = current.fixes
      .filter((f) => checkedFixes.has(f.id))
      .reduce((sum, f) => sum + Number(f.potentialPoints || 0), 0);
    const progress = $('fix-progress');
    const label = $('fix-progress-label');
    if (progress) {
      progress.max = Math.max(total, 1);
      progress.value = done;
    }
    if (label) {
      if (!total) label.textContent = 'No fixes required';
      else if (totalPts > 0) label.textContent = `${done} of ${total} fixes checked off (+${donePts} of +${totalPts} pts)`;
      else label.textContent = `${done} of ${total} fixes checked off`;
    }
  }

  function renderFixes(report) {
    if (!report.fixes.length) {
      return '<p class="check-evidence">All checks passed. No fixes needed right now.</p>';
    }
    const items = report.fixes
      .map((fix, idx) => {
        const boxId = `fix-item-${idx}`;
        const isDone = checkedFixes.has(fix.id);
        const checked = isDone ? ' checked' : '';
        const capBadge = fix.capped ? `<span class="pill fail">Caps at ${Number(fix.capLimit)}</span>` : '';
        const ptsBadge = fix.potentialPoints ? `<span class="pts-gain">+${fix.potentialPoints} pts</span>` : '';
        const snippet = fix.snippet ? `<pre class="fix-snippet"><code>${esc(fix.snippet)}</code></pre>` : '';
        return `<li class="fix-row${isDone ? ' is-done' : ''}">
          <input type="checkbox" id="${boxId}" data-fix-id="${esc(fix.id)}"${checked} />
          <div>
            <label for="${boxId}">${esc(fix.title)}</label>
            <p>${esc(fix.detail)}</p>
            <p class="check-why">Observed: ${esc(fix.evidence)}</p>
            ${snippet}
          </div>
          <div class="fix-badges">${capBadge}${ptsBadge}</div>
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
    activeFilter = 'all';
    checkedFixes = new Set();

    const label = $('report-label');
    if (label) label.textContent = report.isExample ? 'Example audit' : 'Live audit';
    const note = $('report-note');
    if (note) {
      note.textContent = report.isExample
        ? 'Sample output · 0 AI tokens used · no network calls'
        : `0 AI tokens used · Checked ${report.probed?.length || 0} URLs via deterministic HTTP`;
    }

    const titleEl = $('report-title');
    if (titleEl) titleEl.textContent = report.title || report.host;

    const metaEl = $('report-meta');
    if (metaEl) {
      const href = safeHref(report.finalUrl || report.url);
      const urlLink = href === '#'
        ? esc(report.finalUrl || report.url)
        : `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(report.finalUrl || report.url)}</a>`;
      const chips = [];
      if (report.platform) chips.push(`<span class="meta-chip">${esc(report.platform)}</span>`);
      if (Array.isArray(report.agentLinkHeaders) && report.agentLinkHeaders.length) {
        chips.push(`<span class="meta-chip">${report.agentLinkHeaders.length} agent Link headers</span>`);
      }
      metaEl.innerHTML = `${urlLink}${chips.join('')}`;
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
      const contextMain = m.markdownTokens
        ? `~${Number(m.markdownTokens).toLocaleString()} md vs ~${Number(m.rawTokens).toLocaleString()} HTML`
        : `~${Number(m.cleanTokens).toLocaleString()} text / ~${Number(m.rawTokens).toLocaleString()} HTML`;
      const contextSub = m.markdownTokens && m.tokenSavingsPct
        ? `Est. agent read cost · Markdown saves ${m.tokenSavingsPct}%`
        : 'Est. tokens an agent reads (this check uses 0 AI tokens)';
      const totalChecks = Number(m.checksPassed || 0) + Number(m.checksWarned || 0) + Number(m.checksFailed || 0);
      strip.innerHTML = `
        <div class="metric-box"><span class="metric-label">Checks</span><span class="metric-value">${m.checksPassed} pass · ${m.checksWarned} warn · ${m.checksFailed} fail</span><span class="metric-sub">${totalChecks} deterministic checks</span></div>
        <div class="metric-box"><span class="metric-label">HTML signal</span><span class="metric-value">${m.signalRatio}% text (${formatBytes(m.textBytes)})</span><span class="metric-sub">of ${formatBytes(m.rawBytes)} raw response</span></div>
        <div class="metric-box"><span class="metric-label">Agent context cost</span><span class="metric-value">${contextMain}</span><span class="metric-sub">${contextSub}</span></div>
        <div class="metric-box"><span class="metric-label">Code &amp; index</span><span class="metric-value">${m.codeBlockCount} snippets · ${m.llmsLinkCount} llms links</span><span class="metric-sub">${m.headingCount || 0} headings parsed</span></div>
      `;
    }

    const breakdownEl = $('score-breakdown');
    if (breakdownEl) {
      breakdownEl.innerHTML = renderDeductions(report);
      breakdownEl.hidden = false;
      for (const btn of breakdownEl.querySelectorAll('[data-jump-check]')) {
        btn.addEventListener('click', () => {
          const checkId = btn.dataset.jumpCheck;
          selectTab('scorecard');
          if (activeFilter === 'pass') {
            activeFilter = 'all';
            const pane = $('pane-scorecard');
            if (pane) {
              pane.innerHTML = renderScorecard(current, activeFilter);
              wireScorecardFilters();
            }
          }
          const target = $(`check-${checkId}`);
          if (target) {
            const details = target.querySelector('details');
            if (details) details.open = true;
            target.scrollIntoView({behavior: 'smooth', block: 'center'});
          }
        });
      }
    }

    const scorecardPane = $('pane-scorecard');
    if (scorecardPane) {
      scorecardPane.innerHTML = renderScorecard(report, activeFilter);
      wireScorecardFilters();
    }

    const fixesPane = $('pane-fixes');
    if (fixesPane) {
      fixesPane.innerHTML = renderFixes(report);
      for (const box of fixesPane.querySelectorAll('input[type="checkbox"]')) {
        box.addEventListener('change', () => {
          const id = box.dataset.fixId;
          if (box.checked) checkedFixes.add(id);
          else checkedFixes.delete(id);
          const row = box.closest('.fix-row');
          if (row) row.classList.toggle('is-done', box.checked);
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
    const deductions = getDeductions(report);
    const lines = [
      `# Docs Readiness Check: ${report.title || report.host}`,
      '',
      `- URL: ${report.finalUrl || report.url}`,
      ...(report.platform ? [`- Platform: ${report.platform}`] : []),
      `- Score: ${report.score}/100 (${report.grade})`,
      `- AI tokens used by audit: 0 (deterministic HTTP + HTML/Markdown analysis)`,
      `- Verdict: ${report.verdict}`,
      '',
    ];
    if (deductions.length) {
      lines.push('## Where points were lost');
      for (const d of deductions) {
        lines.push(`- -${d.lostPoints} pts: ${d.title} (${d.points}/${d.maxPoints}) — ${d.evidence}`);
      }
      lines.push('');
    }
    lines.push('## Scorecard');
    for (const cat of report.categories) {
      lines.push(`### ${cat.title} (${cat.score}/${cat.maxScore})`);
      for (const c of cat.checks) {
        lines.push(`- [${c.status.toUpperCase()}] ${c.title} (${c.points}/${c.maxPoints}): ${c.evidence}`);
        if (Array.isArray(c.intel)) {
          for (const item of c.intel) {
            let val = String(item.value ?? '');
            if (item.kind === 'code') {
              const maxRun = Math.max(0, ...[...val.matchAll(/`+/g)].map((m) => m[0].length));
              const ticks = '`'.repeat(maxRun + 1);
              const pad = val.startsWith('`') || val.endsWith('`') ? ' ' : '';
              val = `${ticks}${pad}${val}${pad}${ticks}`;
            }
            lines.push(`  - ${item.label}: ${val}`);
          }
        }
      }
      lines.push('');
    }
    if (report.fixes.length) {
      lines.push('## Fix List');
      for (const fix of report.fixes) {
        const pts = fix.potentialPoints ? ` (+${fix.potentialPoints} pts)` : '';
        lines.push(`- [ ] [${fix.impact.toUpperCase()}]${pts} ${fix.title} — ${fix.detail}`);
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
      const labelEl = copyBtn.querySelector('.copy-label') || copyBtn;
      try {
        await navigator.clipboard.writeText(md);
        if (live) live.textContent = 'Report copied to clipboard.';
        labelEl.textContent = 'Copied';
        setTimeout(() => {
          labelEl.textContent = 'Copy report';
        }, 1800);
      } catch {
        if (live) live.textContent = 'Could not copy automatically.';
      }
    });
  }
})();
