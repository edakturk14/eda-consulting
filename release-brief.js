(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const html = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const ghBase = 'https://github.com/anomalyco/opencode';
  const exampleLink = ghBase + '/releases/tag/v2.5.0';
  const mcpDocs = 'https://opencode.ai/docs/mcp-servers/';
  const providerDocs = 'https://opencode.ai/docs/providers/';
  const allowedSourceHosts = new Set(['github.com', 'opencode.ai']);
  const linksOk = (value) => {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' && allowedSourceHosts.has(u.hostname) && !u.username && !u.password
        ? u.href
        : '#';
    } catch {
      return '#';
    }
  };
  const out = (url, label, cls = '') =>
    `<a class="${cls}" href="${html(linksOk(url))}" target="_blank" rel="noopener noreferrer">${html(label)}</a>`;
  const src = (ids, model = current) =>
    [...new Set(ids || [])]
      .map((i) => (model.sources[i - 1] ? out(model.sources[i - 1].url, '[' + i + ']', 'src') : ''))
      .join(' ');
  const rawSample = {
    id: 'opencode-2.5.0',
    name: 'OpenCode 2.5.0',
    repo: 'anomalyco/opencode',
    url: ghBase,
    date: '2026-12-09',
    mode: 'Example',
    kind: 'Release',
    badge: 'Released',
    angle: 'OpenCode can share one MCP connection across projects.',
    why: 'When several open projects use the same remote MCP server, OpenCode 2.5.0 can share the connection instead of opening one for each directory. Show the difference with two public repos using the same web search tool.',
    refs: [1, 2],
    signals: [
      {
        title: 'Remote MCP connections are shared',
        body: 'The release pools remote server connections across open directories. The MCP guide explains when connections are shared and when to opt out.',
        refs: [1, 2],
      },
      {
        title: 'Desktop can find older sessions by title',
        body: 'The Home search now looks across the connected server, not just recent sessions. Give this its own short desktop walkthrough.',
        refs: [1],
      },
      {
        title: 'Copilot Auto gets three choices',
        body: 'Copilot Auto adds Efficiency, Balance, and Intelligence variants. Mention that separately for existing Copilot users, not as a change to every provider.',
        refs: [1, 3],
      },
    ],
    audience:
      'Start with developers who keep several OpenCode projects open and use the same remote MCP tools. Give desktop and Copilot users a separate note.',
    channel:
      'Lead with a short two-repo demo. Put setup and upgrade details in the docs, and share a copyable example with AI coding educators.',
    caution:
      'One shared connection is not a promise of lower model bills or faster coding. Don’t imply every remote configuration shares a connection. Model choice and provider charges are separate.',
    actions: [
      {
        tag: 'Docs',
        title: 'Update the remote MCP guide and example config',
        body: 'Show two public repos using the same remote server. Explain when connections are shared and when to disable pooling.',
        refs: [1, 2],
      },
      {
        tag: 'Demo',
        title: 'Record the two-repo workflow',
        body: 'Use a read-only tool like web search. Compare observed connection counts on the old and new versions. If you don’t have server logs, don’t claim a measured reduction.',
        refs: [1, 2],
      },
      {
        tag: 'Upgrade',
        title: 'Flag the plugin policy change separately',
        body: 'Ask teams with plugin allowlists to review their Git and URL plugin rules before upgrading. Link directly to the upgrade note.',
        refs: [1],
      },
      {
        tag: 'Outreach',
        title: 'Give each creator a different angle',
        body: 'Offer the workflow demo to a video educator, a reproducible comparison to a writer, and the reasons for the design change to a podcast.',
        refs: [1, 2, 3],
      },
    ],
    sources: [
      {
        label: 'OpenCode v2.5.0 on GitHub',
        kind: 'GitHub release',
        url: exampleLink,
        detail:
          'Published Dec 9, 2026. Covers shared MCP connections, desktop session search, Copilot Auto options, and upgrade notes.',
      },
      {
        label: 'OpenCode MCP server guide',
        kind: 'Official docs',
        url: mcpDocs,
        detail: 'Documents remote servers, connection sharing, and when to opt out.',
      },
      {
        label: 'OpenCode provider guide',
        kind: 'Official docs',
        url: providerDocs,
        detail:
          'Explains how to connect model providers and distinguishes model access from the open-source coding agent.',
      },
    ],
    note: 'Editorial example based on a published release. Not an official OpenCode announcement.',
  };
  let current = rawSample,
    activeTab = 'brief',
    runID = 0;
  const recent = new Map();
  const area = {
    sdk: {
      who: 'SDK integrators and developers who pin package versions',
      channel: 'SDK changelog and upgrade guide',
      doc: 'SDK quickstart and migration guide',
      question: 'Confirm the minimum compatible SDK version and which existing integrations need edits.',
    },
    cli: {
      who: 'Developers and operators who run the CLI locally or in CI',
      channel: 'CLI changelog and a command walkthrough',
      doc: 'CLI reference and copy-paste examples',
      question:
        'Confirm the first released CLI version and run the before-and-after command in a clean environment.',
    },
    api: {
      who: 'Developers integrating the public API and owners of matching SDKs',
      channel: 'API changelog and integration guide',
      doc: 'API reference and request or response examples',
      question: 'Verify the affected endpoints and check whether the behavior is backward compatible.',
    },
    docs: {
      who: 'Developers following the affected tutorials',
      channel: 'Docs update and a short Discord or community note if it changes the onboarding path',
      doc: 'Quickstart, affected guide, and example repos',
      question: 'Run the updated example from scratch before sharing it.',
    },
    feature: {
      who: 'Existing users of the affected feature, plus maintainers of its integrations',
      channel: 'Product changelog and a focused developer walkthrough',
      doc: 'Quickstart, related guide, and sample app',
      question: 'Confirm availability, supported versions and any migration steps with the release owner.',
    },
    ops: {
      who: 'Maintainers and operators of the affected component',
      channel: 'Changelog or operator update, not a broad launch',
      doc: 'Operator runbook and deployment guide',
      question: 'Check whether a user can observe the change before promoting it as a feature.',
    },
  };
  const internal =
    /^(ci|chore|build|test|style|refactor|deps)(?:\(|:|\s)|dependabot|bump .{1,70} from |update(d)? dependencies|merge branch|release (npm )?packages/i;
  const sec = /\b(?:vulnerabilit\w*|exploits?|GHSA|CVE-\d|security advisories|denylist|blacklist)\b/i;
  function safeText(s) {
    return String(s ?? '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]*>/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[`*_]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function bounded(s, n = 210) {
    const str = safeText(s);
    return str.length > n ? str.slice(0, n - 1).trim() + '…' : str;
  }
  function sentence(str) {
    const t = String(str ?? '')
      .replace(/[:;,]\s*$/, '')
      .trim();
    return t && !/[.?!…]$/.test(t) ? t + '.' : t;
  }
  function cleanTitle(s) {
    return bounded(
      String(s ?? '')
        .replace(/\s+by\s+@\S+\s+in\s+#\d+.*$/i, '')
        .replace(/^(feat(?:ure)?|fix|docs?|perf|chore|refactor|build|ci|tests?)(?:\([^)]*\))?!?:\s*/i, ''),
      185,
    );
  }
  function upFirst(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }
  function classify(s) {
    if (/\bcli\b|command.line|terminal/i.test(s)) return area.cli;
    if (/\bsdk\b|client library|npm package/i.test(s)) return area.sdk;
    if (/\bapi\b|webhook|endpoint/i.test(s)) return area.api;
    if (/\bdocs?\b|documentation|readme|quickstart/i.test(s)) return area.docs;
    if (/\bfix\b|operator|infra|build system|performance/i.test(s)) return area.ops;
    return area.feature;
  }
  function rating(str) {
    if (internal.test(str) || sec.test(str)) return -50;
    if (/\bbreaking\b|deprecated|migration/i.test(str)) return 12;
    if (/^(feat|feature)|\b(add|support|introduc|new|enable)\w*/i.test(str)) return 8;
    if (/\bsdk\b|\bcli\b|\bapi\b|\bdocs?\b/i.test(str)) return 6;
    if (/^fix|\bfixed?\b/i.test(str)) return 3;
    return 2;
  }
  function releaseNotes(body) {
    const records = [];
    let section = '';
    for (const line of String(body ?? '')
      .slice(0, 22000)
      .split(/\r?\n/)) {
      if (/^\s*#{1,6}\s+/.test(line)) {
        section = safeText(line.replace(/^\s*#+\s*/, ''));
        continue;
      }
      if (/contributors|dependencies/i.test(section)) continue;
      const m = line.match(/^ {0,3}[-*+]\s+(.*)/);
      if (!m) continue;
      const s = bounded(
        m[1].replace(/^`?[a-f0-9]{7,40}`?:\s*/i, '').replace(/\s+by\s+@[^\s]+\s+in\s+https?:.*$/i, ''),
        230,
      );
      if (s.length >= 12 && rating(s) > 0)
        records.push({ text: s, score: rating(s) + (/major|breaking/i.test(section) ? 2 : 0) });
    }
    if (records.length === 0) {
      const s = bounded(
        String(body ?? '')
          .split(/\n+/)
          .find((l) => l.trim().length > 30 && !/^\s*[#<]/.test(l) && rating(l) > 0),
        230,
      );
      if (s) records.push({ text: s, score: rating(s) });
    }
    return records
      .sort((a, b) => b.score - a.score)
      .map((o) => o.text)
      .slice(0, 4);
  }
  function parseInput(value) {
    let str = value.trim();
    if (!str) throw new Error('Paste a public GitHub link first.');
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(str)) str = 'https://github.com/' + str;
    if (/^github\.com\//i.test(str)) str = 'https://' + str;
    let u;
    try {
      u = new URL(str);
    } catch {
      throw new Error('Use a GitHub repo, release, or pull request URL.');
    }
    if (
      u.protocol !== 'https:' ||
      !['github.com', 'www.github.com'].includes(u.hostname) ||
      u.username ||
      u.password ||
      u.port
    )
      throw new Error('Use a public github.com link.');
    const parts = u.pathname.split('/').filter(Boolean),
      [owner, repoRaw, section, sub] = parts;
    const repo = repoRaw?.replace(/\.git$/i, '');
    if (
      !owner ||
      !repo ||
      !/^[-\w.]+$/.test(owner) ||
      !/^[-\w.]+$/.test(repo) ||
      ['.', '..'].includes(owner) ||
      ['.', '..'].includes(repo)
    )
      throw new Error('Include the owner and repository, for example github.com/org/repo.');
    const base = { owner, repo, full: owner + '/' + repo, url: 'https://github.com/' + owner + '/' + repo };
    if (section === 'pull' && /^\d+$/.test(sub || '') && sub !== '0')
      return { ...base, type: 'pr', number: sub };
    if (section === 'releases' && sub === 'tag' && parts.length > 4) {
      let tag;
      try {
        tag = decodeURIComponent(parts.slice(4).join('/'));
      } catch {
        throw new Error('This release tag is not a valid URL.');
      }
      return { ...base, type: 'release', tag };
    }
    if (!section || (section === 'releases' && (!sub || sub === 'latest'))) return { ...base, type: 'repo' };
    throw new Error(
      'This link points to a different GitHub page. Use the repository, a release, or an individual pull request.',
    );
  }
  async function gh(path) {
    const res = await fetch('https://api.github.com' + path, {
      credentials: 'omit',
      signal: AbortSignal.timeout(16000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      const error = new Error(
        res.status === 404
          ? 'GitHub couldn’t find this public link. Check the URL and repository visibility.'
          : res.status === 403 || res.status === 429
            ? 'GitHub limited anonymous requests. Try again later, or open the OpenCode example.'
            : 'GitHub returned an error (' + res.status + ').',
      );
      error.status = res.status;
      throw error;
    }
    return res.json();
  }
  const day = (stamp) => {
    if (!stamp) return '';
    const d = new Date(stamp);
    return isNaN(d)
      ? ''
      : new Intl.DateTimeFormat('en-US', {
          timeZone: 'UTC',
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }).format(d);
  };
  async function liveBrief(req) {
    const path = '/repos/' + encodeURIComponent(req.owner) + '/' + encodeURIComponent(req.repo);
    let release = null,
      pulls = [],
      pr = null,
      files = [],
      lines = [],
      warnings = [],
      date = '',
      kind = '',
      badge = '';
    if (req.type === 'pr') {
      const [p, f] = await Promise.allSettled([
        gh(path + '/pulls/' + req.number),
        gh(path + '/pulls/' + req.number + '/files?per_page=50'),
      ]);
      if (p.status !== 'fulfilled') throw p.reason;
      pr = p.value;
      files = f.status === 'fulfilled' ? f.value : [];
      if (f.status === 'rejected') warnings.push('Changed files could not be read.');
      if (pr.changed_files > 50) warnings.push('Only the first 50 changed file paths were checked.');
      kind = 'Pull request';
      badge = pr.merged_at
        ? 'Merged, release not checked'
        : pr.state === 'open'
          ? 'Open, not shipped'
          : 'Closed without merge';
      date = pr.merged_at || pr.updated_at;
    } else if (req.type === 'release') {
      release = await gh(path + '/releases/tags/' + encodeURIComponent(req.tag));
      kind = 'Release';
      badge = release.prerelease ? 'Pre-release' : release.draft ? 'Draft' : 'Released';
      date = release.published_at;
    } else {
      const q = encodeURIComponent('repo:' + req.full + ' is:pr is:merged');
      const [r, p] = await Promise.allSettled([
        gh(path + '/releases/latest'),
        gh('/search/issues?q=' + q + '&sort=updated&order=desc&per_page=18'),
      ]);
      release = r.status === 'fulfilled' ? r.value : null;
      pulls = p.status === 'fulfilled' && Array.isArray(p.value.items) ? p.value.items : [];
      if (!release && p.status === 'rejected')
        throw r.status === 'rejected' && r.reason.status !== 404 ? r.reason : p.reason;
      if (!release && !pulls.length) await gh(path);
      if (!release)
        warnings.push(
          r.status === 'rejected' && r.reason.status === 404
            ? 'No stable published GitHub release returned.'
            : 'GitHub release data was unavailable.',
        );
      if (p.status === 'rejected') warnings.push('Recent merged PRs could not be read.');
      if (p.status === 'fulfilled' && p.value.incomplete_results)
        warnings.push('GitHub returned an incomplete PR search.');
      kind = 'Repository';
      badge = release ? 'Release + repository activity' : 'No stable release found';
      date = release?.published_at || '';
    }
    const sources = [],
      signals = [];
    const add = (label, type, url, detail) => {
      sources.push({ label, kind: type, url, detail });
      return sources.length;
    };
    if (release) {
      lines = releaseNotes(release.body);
      const ref = add(
        bounded(release.name || release.tag_name, 150),
        release.prerelease ? 'Pre-release notes' : 'Release notes',
        release.html_url,
        'Published ' + (day(release.published_at) || 'date not available') + '.',
      );
      for (const line of lines.slice(0, req.type === 'repo' ? 2 : 4))
        signals.push({
          title: upFirst(cleanTitle(line)),
          body: 'Reported in the selected ' + (release.prerelease ? 'pre-release.' : 'release notes.'),
          refs: [ref],
          input: line,
          context: line,
          stage: release.prerelease ? 'pre-release' : release.draft ? 'draft' : 'released',
        });
    }
    if (pr) {
      const ref = add(
        'PR #' + pr.number + ' · ' + bounded(pr.title, 145),
        badge,
        pr.html_url,
        'Status comes from GitHub. A merge does not confirm that a package or feature is released.',
      );
      const good = rating(pr.title) > 0;
      const snippet = good
        ? releaseNotes(pr.body)
            .filter((v) => !/(?:summary|ticket|test plan|checkbox)/i.test(v))
            .slice(0, 2)
            .join(' ')
        : '';
      signals.push({
        title: good ? upFirst(cleanTitle(pr.title)) : 'Keep this PR in the changelog',
        body: good
          ? snippet ||
            'The PR title is the available product signal. Verify the behavior and release status before drafting public copy.'
          : 'The title suggests internal work or a change that should be reviewed before external communications.',
        refs: [ref],
        input: good ? pr.title : 'Internal change',
        context: snippet,
        stage: pr.merged_at ? 'merged' : 'unshipped',
      });
    } else {
      for (const p of pulls
        .filter((x) => rating(x.title) > 0)
        .sort((a, b) => rating(b.title) - rating(a.title))
        .slice(0, release ? 2 : 4)) {
        const title = upFirst(cleanTitle(p.title));
        if (signals.some((s) => s.title.toLowerCase() === title.toLowerCase())) continue;
        const ref = add(
          'PR #' + p.number + ' · ' + bounded(p.title, 145),
          'Merged PR',
          p.html_url,
          'Recently updated merged pull request. It was not verified in the selected release.',
        );
        signals.push({
          title,
          body: 'Merged on GitHub. Verify the version and user availability separately before including it in a launch.',
          refs: [ref],
          input: p.title,
          context: '',
          stage: 'merged',
        });
      }
    }
    if (!sources.length)
      add(req.full, 'Repository', req.url, 'No stable release or relevant merged pull request was returned.');
    const docsPaths = files
      .filter((f) => /(^|\/)(docs?|examples?)\/|readme|\.(mdx?)$/i.test(f.filename))
      .slice(0, 4)
      .map((f) => bounded(f.filename, 130));
    const fileRef = files.length
      ? add(
          'Changed files' + (pr ? ' in PR #' + pr.number : ''),
          'File paths',
          pr.html_url + '/files',
          docsPaths.length
            ? docsPaths.join(', ')
            : 'No docs or example paths in the checked file list. File content was not audited.',
        )
      : null;
    const top = signals[0],
      a = classify((top?.input || '') + ' ' + req.repo + ' ' + (release?.tag_name || ''));
    const hasRelease = top?.stage === 'released';
    const refs = top?.refs || [1];
    const title = pr
      ? 'PR #' + pr.number + ' · ' + bounded(pr.title, 125)
      : release
        ? bounded(release.name || release.tag_name, 125)
        : req.repo + ' · GitHub activity';
    const lead = top
      ? sentence(
          hasRelease && /^Add .+ support (to|for) /i.test(top.title)
            ? title + ' adds ' + top.title.slice(4)
            : top.title,
        )
      : 'There isn’t enough release evidence to pitch yet.';
    const caution = hasRelease
      ? 'The sources confirm the change in a release. Confirm rollout, support coverage, and upgrade requirements before making broader claims.'
      : 'Don’t say this shipped. Verify the release tag, timing, and who can use it first.';
    const model = {
      id: req.full + '/' + (pr?.number || release?.tag_name || 'repo'),
      name: title,
      repo: req.full,
      url: req.url,
      date,
      mode: 'Live GitHub',
      kind,
      badge,
      angle: lead,
      why: top
        ? hasRelease && a === area.cli
          ? 'Record the same command before and after upgrading. Show the output and link to a working example in the CLI reference.'
          : hasRelease
            ? 'Lead with this change in your developer changelog. Show one before-and-after example so users can tell whether it affects them.'
            : 'This is a candidate story, not a launch announcement. Confirm availability before using it as public copy.'
        : 'Use a release or a more specific PR with a description of the user-facing change.',
      refs,
      signals,
      audience: top ? sentence(a.who) : 'Ask the maintainers which developer workflows changed.',
      channel: top
        ? 'Start with the ' + a.channel.replace(/^Product/, 'product') + '.'
        : 'Hold broad distribution until you can verify a developer-facing change.',
      caution,
      actions: [
        {
          tag: 'Verify',
          title: hasRelease
            ? 'Confirm the rollout and upgrade path'
            : 'Confirm whether the change has shipped',
          body: a.question,
          refs,
        },
        {
          tag: 'Docs',
          title: docsPaths.length ? 'Review the docs and examples changed in this PR' : 'Review the ' + a.doc,
          body: docsPaths.length
            ? 'Check these changed paths: ' +
              docsPaths.join(', ') +
              '. A changed file is not proof the docs are complete.'
            : 'Find an example developers copy today. Check whether it needs an update and test the revised path.',
          refs: fileRef ? [fileRef] : refs,
        },
        {
          tag: 'Copy',
          title: 'Write one announcement for the affected developers',
          body:
            'Explain what they can do differently, link to the source, and give one next step. ' +
            (hasRelease
              ? 'Separate independent changes into their own notes.'
              : 'Keep the announcement in draft until availability is confirmed.'),
          refs,
        },
        {
          tag: 'Measure',
          title: 'Pick one useful success signal',
          body: 'Track clicks to the updated docs, attempts at the example, or repeat questions from the affected users.',
          refs: [],
        },
      ],
      sources,
      note: [
        'Rule-based draft from public GitHub metadata and release notes, not a full code or docs audit.',
        ...warnings,
      ].join(' '),
    };
    return model;
  }
  const readChecks = (id) => {
    try {
      return JSON.parse(localStorage.getItem('releaseBrief.actions.' + id) || '[]');
    } catch {
      return [];
    }
  };
  function evidenceChart(sources) {
    const counts = new Map();
    for (const s of sources) {
      const group = /file paths/i.test(s.kind)
        ? 'Changed file lists'
        : /\/releases\//i.test(s.url)
          ? 'Release notes'
          : /\/pull\/\d+/i.test(s.url)
            ? 'Pull requests'
            : /docs/i.test(s.kind)
              ? 'Official docs'
              : 'Repository overview';
      counts.set(group, (counts.get(group) || 0) + 1);
    }
    const all = sources.length;
    if (!all) return '';
    return `<figure class="evidence-chart"><figcaption>Evidence used in this brief</figcaption><ul class="evidence-bars">${[...counts].map(([name, count]) => `<li class="evidence-bar"><span>${html(name)}</span><span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${(count / all) * 100}%"></span></span><span class="count">${count}</span></li>`).join('')}</ul></figure>`;
  }
  function updatePlanProgress() {
    const pane = $('pane-plan'),
      progress = $('action-progress');
    if (!progress) return;
    const checked = pane.querySelectorAll('input:checked').length;
    progress.value = checked;
    $('action-progress-number').textContent = checked + ' of ' + progress.max + ' done';
  }
  function render(model, { focus = false } = {}) {
    current = model;
    const isExample = model.mode === 'Example';
    $('results').hidden = false;
    $('report-label').textContent = isExample ? 'Example brief' : 'Your release brief';
    $('report-note').textContent = isExample
      ? 'Based on public GitHub sources'
      : 'Based on public GitHub activity';
    $('report-title').textContent = model.name;
    $('report-meta').innerHTML =
      out(model.url, model.repo) +
      ' <span class="tag ' +
      (model.badge === 'Released'
        ? 'green'
        : model.badge === 'Pre-release' || model.badge.includes('not')
          ? 'warn'
          : '') +
      '">' +
      html(model.badge) +
      '</span>' +
      (day(model.date) ? '<span>' + html(day(model.date)) + '</span>' : '');
    $('pane-brief').innerHTML =
      `<div class="report-grid"><div><div class="feature"><p class="cap">What to announce</p><h3>${html(model.angle)}</h3><p>${html(model.why)} ${src(model.refs)}</p></div>
 ${model.signals.length ? `<div><p class="subcap">${model.kind === 'Pull request' && model.badge === 'Open, not shipped' ? 'What the PR proposes' : 'What changed'}</p>${model.signals.map((s) => `<div class="signal"><h3>${html(s.title)} ${src(s.refs)}</h3><p>${html(s.body)}</p></div>`).join('')}</div>` : ''}</div>
 <aside aria-label="Launch recommendation"><div class="rbcard"><p class="subcap">Who to tell</p><p>${html(model.audience)}</p></div><div class="rbcard"><p class="subcap">Where to start</p><p>${html(model.channel)}</p></div><div class="rbcard caution"><p class="subcap">What not to claim</p><p>${html(model.caution)}</p></div></aside></div>`;
    const checked = readChecks(model.id);
    $('pane-plan').innerHTML =
      `<div class="plan-progress"><p class="panel-intro">Launch checklist</p><p class="progress-number" id="action-progress-number" aria-live="polite"></p><progress id="action-progress" aria-label="Launch checklist progress" value="0" max="${model.actions.length}"></progress></div><ul class="plan-list">${model.actions.map((a, i) => `<li class="plan-row"><input type="checkbox" id="action-${i}" data-action="${i}" ${Array.isArray(checked) && checked.includes(i) ? 'checked' : ''}><label for="action-${i}"><strong>${html(a.title)}</strong><p>${html(a.body)}</p></label><div><span class="tag">${html(a.tag)}</span> ${src(a.refs)}</div></li>`).join('')}</ul>`;
    $('pane-sources').innerHTML =
      `${evidenceChart(model.sources)}<p class="panel-intro">Check the sources behind the recommendations.</p><ul class="sources">${model.sources.map((s, i) => `<li class="source-row">${out(s.url, '[' + (i + 1) + ']', 'src')}<div><strong>${html(s.label)}</strong><p>${html(s.kind)} · ${html(s.detail)}</p></div>${out(s.url, 'View source', 'btn light smallbtn')}</li>`).join('')}</ul><p class="callout">${html(model.note)}</p>`;
    updatePlanProgress();

    selectTab('brief');
    if (focus) {
      $('report-title').focus({ preventScroll: true });
      $('results').scrollIntoView({ block: 'start' });
    }
  }
  const tabs = ['brief', 'plan', 'sources'];
  function selectTab(t, focus = false) {
    activeTab = t;
    for (const k of tabs) {
      const active = k === t,
        b = $('tab-' + k);
      b.setAttribute('aria-selected', String(active));
      b.tabIndex = active ? 0 : -1;
      $('pane-' + k).hidden = !active;
    }
    if (focus) $('tab-' + t).focus();
  }
  document.querySelector('.tabbar').addEventListener('click', (e) => {
    const t = e.target.closest('[role=tab]');
    if (t) selectTab(t.id.slice(4));
  });
  document.querySelector('.tabbar').addEventListener('keydown', (e) => {
    let index = tabs.indexOf(activeTab);
    if (e.key === 'ArrowLeft') index = (index + tabs.length - 1) % tabs.length;
    else if (e.key === 'ArrowRight') index = (index + 1) % tabs.length;
    else if (e.key === 'Home') index = 0;
    else if (e.key === 'End') index = tabs.length - 1;
    else return;
    e.preventDefault();
    selectTab(tabs[index], true);
  });
  $('pane-plan').addEventListener('change', (e) => {
    if (!e.target.matches('[data-action]')) return;
    updatePlanProgress();
    try {
      localStorage.setItem(
        'releaseBrief.actions.' + current.id,
        JSON.stringify(
          [...$('pane-plan').querySelectorAll('input:checked')].map((n) => Number(n.dataset.action)),
        ),
      );
    } catch {}
  });
  function state(id, text, kind = '') {
    const n = $(id);
    n.textContent = text;
    n.dataset.kind = kind;
  }
  function setBusy(value) {
    $('analyze').disabled = value;
    $('analyze').textContent = value ? 'Reading GitHub…' : 'Generate brief';
    $('report').setAttribute('aria-busy', String(value));
  }
  async function analyze({ focus = true } = {}) {
    $('results').hidden = true;
    const id = ++runID;
    let req;
    try {
      req = parseInput($('github-url').value);
    } catch (e) {
      $('github-url').setAttribute('aria-invalid', 'true');
      setBusy(false);
      state('status', e.message, 'error');
      $('github-url').focus();
      return;
    }
    $('github-url').removeAttribute('aria-invalid');
    setBusy(true);
    state('status', 'Reading public GitHub activity…');
    try {
      const cacheKey = [req.full, req.type, req.number || req.tag || 'latest'].join('|');
      const saved = recent.get(cacheKey);
      const result = saved && Date.now() - saved.t < 120000 ? saved.value : await liveBrief(req);
      if (id !== runID) return;
      recent.set(cacheKey, { t: Date.now(), value: result });
      render(result, { focus });
      state('status', 'Brief ready. Check the sources before publishing.', 'good');
    } catch (e) {
      if (id !== runID) return;
      state(
        'status',
        e.name === 'TypeError' || e.name === 'TimeoutError'
          ? 'Couldn’t reach GitHub from this browser. Try again or load the OpenCode example.'
          : e.message,
        'error',
      );
    } finally {
      if (id === runID) setBusy(false);
    }
  }
  $('github-form').addEventListener('submit', (e) => {
    e.preventDefault();
    analyze();
  });
  $('github-url').addEventListener('input', () => {
    runID++;
    setBusy(false);
    $('results').hidden = true;
    $('github-url').removeAttribute('aria-invalid');
    if (!$('analyze').disabled) state('status', '');
  });
  function loadExample(focus = true) {
    runID++;
    setBusy(false);
    $('github-url').value = exampleLink;
    $('github-url').removeAttribute('aria-invalid');
    render(rawSample, { focus });

    state('status', 'Loaded the example. Choose Generate brief to read the release from GitHub.', 'good');
  }
  $('example').addEventListener('click', () => loadExample());

  function exportBrief(m) {
    return [
      '# ' + m.name,
      m.repo + ' · ' + m.badge + (day(m.date) ? ' · ' + day(m.date) : ''),
      '',
      '## What to announce',
      m.angle,
      m.why,
      '',
      '## What changed',
      ...m.signals.map(
        (s) => '- ' + s.title + ' ' + s.body + ' ' + s.refs.map((i) => '[' + i + ']').join(' '),
      ),
      '',
      '## Who to tell',
      m.audience,
      '',
      '## Where to start',
      m.channel,
      '',
      '## What not to claim',
      m.caution,
      '',
      '## Action plan',
      ...m.actions.map((a) => '- [ ] ' + a.title + ' — ' + a.body),
      '',
      '## Sources',
      ...m.sources.map((s, i) => '[' + (i + 1) + '] ' + s.label + ' — ' + s.url),
      '',
      m.note,
    ].join('\n');
  }
  async function copyText(text, button) {
    const before = button.innerHTML;
    try {
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          if (!fallbackCopy(text)) throw new Error();
        }
      } else if (!fallbackCopy(text)) throw new Error();
      button.textContent = 'Copied';
      state('copy-live', 'Copied to clipboard.');
    } catch {
      button.textContent = 'Copy unavailable';
      state('copy-live', 'Clipboard unavailable in this browser.');
    }
    setTimeout(() => {
      button.innerHTML = before;
    }, 1250);
  }
  function fallbackCopy(text) {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(el);
    el.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } finally {
      el.remove();
    }
    return ok;
  }
  $('copy').addEventListener('click', (e) => copyText(exportBrief(current), e.currentTarget));
})();
