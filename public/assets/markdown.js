/* Small, safe Markdown subset. All text goes through textContent. */
(function () {
  'use strict';

  function node(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function safeUrl(raw) {
    try {
      const url = new URL(raw, window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:') return url.href;
    } catch (_) { /* fall through */ }
    return null;
  }

  const TOKEN = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\)|\$[^$\n]+\$)/g;

  function inline(source, parent) {
    const text = String(source == null ? '' : source);
    let cursor = 0;
    TOKEN.lastIndex = 0;
    let match;
    while ((match = TOKEN.exec(text)) !== null) {
      if (match.index > cursor) parent.appendChild(document.createTextNode(text.slice(cursor, match.index)));
      const token = match[0];
      if (token.startsWith('**') || token.startsWith('__')) {
        const strong = node('strong');
        inline(token.slice(2, -2), strong);
        parent.appendChild(strong);
      } else if (token.startsWith('*') || token.startsWith('_')) {
        const em = node('em');
        inline(token.slice(1, -1), em);
        parent.appendChild(em);
      } else if (token.startsWith('`')) {
        parent.appendChild(node('code', 'md-inline-code', token.slice(1, -1)));
      } else if (token.startsWith('$')) {
        parent.appendChild(node('code', 'md-inline-math', token.slice(1, -1)));
      } else if (token.startsWith('[')) {
        const split = token.indexOf('](');
        const label = token.slice(1, split);
        const url = safeUrl(token.slice(split + 2, -1).trim());
        if (url) {
          const a = node('a', '', label);
          a.href = url;
          a.rel = 'noopener noreferrer';
          a.target = '_blank';
          parent.appendChild(a);
        } else {
          parent.appendChild(document.createTextNode(label));
        }
      }
      cursor = match.index + token.length;
    }
    if (cursor < text.length) parent.appendChild(document.createTextNode(text.slice(cursor)));
  }

  function copyText(text, button) {
    const done = () => {
      const old = button.textContent;
      button.textContent = 'Copied';
      window.setTimeout(() => { button.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => { button.textContent = 'Copy failed'; });
    } else {
      const helper = node('textarea');
      helper.value = text;
      document.body.appendChild(helper);
      helper.select();
      try { document.execCommand('copy'); done(); } catch (_) { button.textContent = 'Copy failed'; }
      helper.remove();
    }
  }

  function codeBlock(lines, language) {
    const wrap = node('div', 'code-block');
    const head = node('div', 'code-block__head');
    head.appendChild(node('span', '', language || 'code'));
    const copy = node('button', 'action-btn', 'Copy');
    copy.type = 'button';
    const code = lines.join('\n');
    copy.addEventListener('click', () => copyText(code, copy));
    head.appendChild(copy);
    wrap.appendChild(head);
    wrap.appendChild(node('pre', '', code));
    return wrap;
  }

  function splitRow(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  }

  function table(start, lines) {
    const header = splitRow(lines[start]);
    const align = splitRow(lines[start + 1]).map((cell) => {
      if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
      if (cell.endsWith(':')) return 'right';
      return 'left';
    });
    const wrap = node('div', 'md-table-wrap');
    const tableNode = node('table');
    const thead = node('thead');
    const headRow = node('tr');
    header.forEach((cell, i) => {
      const th = node('th', '', cell);
      if (align[i]) th.style.textAlign = align[i];
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    tableNode.appendChild(thead);
    const tbody = node('tbody');
    let i = start + 2;
    while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
      const cells = splitRow(lines[i]);
      const tr = node('tr');
      for (let c = 0; c < header.length; c += 1) {
        const td = node('td');
        inline(cells[c] || '', td);
        if (align[c]) td.style.textAlign = align[c];
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
      i += 1;
    }
    tableNode.appendChild(tbody);
    wrap.appendChild(tableNode);
    return { element: wrap, next: i };
  }

  function blockStart(line) {
    return /^\s*(`{3,}|~{3,})/.test(line) || /^\s*\$\$/.test(line) ||
      /^#{1,6}\s/.test(line) || /^\s*(?:[-*+]|\d+[.)])\s/.test(line) ||
      /^\s*>\s?/.test(line) || /^\s*(?:---|\*\*\*|___)\s*$/.test(line);
  }

  function render(source) {
    const lines = String(source == null ? '' : source).replace(/\r\n?/g, '\n').split('\n');
    const fragment = document.createDocumentFragment();
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }

      const fence = line.match(/^\s*(`{3,}|~{3,})\s*([A-Za-z0-9+#-]*)\s*$/);
      if (fence) {
        const marker = fence[1][0];
        const length = fence[1].length;
        const collected = [];
        i += 1;
        while (i < lines.length) {
          const closing = lines[i].match(new RegExp('^\\s*' + marker + '{' + length + ',}\\s*$'));
          if (closing) { i += 1; break; }
          collected.push(lines[i]);
          i += 1;
        }
        fragment.appendChild(codeBlock(collected, fence[2]));
        continue;
      }

      if (/^\s*\$\$\s*$/.test(line)) {
        const collected = [];
        i += 1;
        while (i < lines.length && !/^\s*\$\$\s*$/.test(lines[i])) { collected.push(lines[i]); i += 1; }
        if (i < lines.length) i += 1;
        fragment.appendChild(node('pre', 'md-math', collected.join('\n')));
        continue;
      }
      if (/^\s*\$\$[^\n]*\$\$\s*$/.test(line)) {
        fragment.appendChild(node('pre', 'md-math', line.trim().slice(2, -2)));
        i += 1;
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        fragment.appendChild(node('h' + heading[1].length, '', heading[2].replace(/\s+#+\s*$/, '')));
        i += 1;
        continue;
      }
      if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) { fragment.appendChild(node('hr')); i += 1; continue; }

      if (/^\s*>\s?/.test(line)) {
        const quote = node('blockquote');
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          const p = node('p');
          inline(lines[i].replace(/^\s*>\s?/, ''), p);
          quote.appendChild(p);
          i += 1;
        }
        fragment.appendChild(quote);
        continue;
      }

      if (line.includes('|') && i + 1 < lines.length &&
          /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes('-') && lines[i + 1].includes('|')) {
        const result = table(i, lines);
        fragment.appendChild(result.element);
        i = result.next;
        continue;
      }

      const unordered = line.match(/^\s*[-*+]\s+(.*)$/);
      const ordered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
      if (unordered || ordered) {
        const list = node(unordered ? 'ul' : 'ol');
        if (ordered) list.start = Number(ordered[1]) || 1;
        const pattern = unordered ? /^\s*[-*+]\s+(.*)$/ : /^\s*\d+[.)]\s+(.*)$/;
        while (i < lines.length) {
          const itemMatch = lines[i].match(pattern);
          if (!itemMatch) break;
          const li = node('li');
          inline(itemMatch[itemMatch.length - 1], li);
          list.appendChild(li);
          i += 1;
        }
        fragment.appendChild(list);
        continue;
      }

      const paragraph = node('p');
      while (i < lines.length && lines[i].trim() && !blockStart(lines[i])) {
        if (paragraph.childNodes.length) paragraph.appendChild(document.createTextNode(' '));
        inline(lines[i].trim(), paragraph);
        i += 1;
      }
      if (!paragraph.childNodes.length) { i += 1; continue; }
      fragment.appendChild(paragraph);
    }
    return fragment;
  }

  function renderInto(container, source) {
    container.replaceChildren(render(source));
    container.classList.add('md');
  }

  window.NeptuneMarkdown = { render: render, renderInto: renderInto };
})();
