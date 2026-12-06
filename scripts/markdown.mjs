// Markdown for the letters.
//
// The body reads like the letter. The build recognises the set pieces by position:
//   - a short first line with a year in it     -> date ("Christmas, 2026")
//   - the next paragraph, if short             -> salutation ("Dear Family and Friends,")
//   - at the end, "P.S. ..." paragraphs        -> postscript
//   - short lines just before those            -> signature ("Dick & Gee")
//   - a line ending in "," before the signature -> closing ("Love,")
// Every other paragraph is ordinary letter text.
//
// Extra syntax:
//   :::contacts ... :::      the address box; line breaks are kept
//   @@@.verse ... @@@        the greeting-card verse above the letter; kept exactly, spaces and all
//   @@@.class ... @@@        a <div class="class"> around ordinary markdown (overrides
//                            the automatic classes too: @@@.signature ... @@@)
//   @@.class some text@@     an inline <span class="class">
//
// Typography: "--" and "---" become en and em dashes, "..." an ellipsis.
// Straight quotes become curly ones unless smartQuotes is false.

import MarkdownIt from 'markdown-it';
import container from 'markdown-it-container';

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inlineSpans(md) {
  md.inline.ruler.before('emphasis', 'at_span', (state, silent) => {
    const { src, pos } = state;
    if (src.charCodeAt(pos) !== 0x40 || src.slice(pos, pos + 3) !== '@@.') return false;
    const m = /^@@((?:\.[\w-]+)+) /.exec(src.slice(pos));
    if (!m) return false;
    const end = src.indexOf('@@', pos + m[0].length);
    if (end < 0 || end > state.posMax) return false;
    if (!silent) {
      state.push('html_inline', '', 0).content = `<span class="${m[1].slice(1).split('.').join(' ')}">`;
      const max = state.posMax;
      state.pos = pos + m[0].length;
      state.posMax = end;
      state.md.inline.tokenize(state);
      state.posMax = max;
      state.push('html_inline', '', 0).content = '</span>';
    }
    state.pos = end + 2;
    return true;
  });
}

// line breaks inside :::contacts are real breaks
function contactBreaks(md) {
  md.core.ruler.push('contact_breaks', (state) => {
    let depth = 0;
    for (const t of state.tokens) {
      if (t.type === 'container_contacts_open') depth++;
      else if (t.type === 'container_contacts_close') depth--;
      else if (depth && t.type === 'inline') {
        for (const c of t.children) if (c.type === 'softbreak') c.type = 'hardbreak';
      }
    }
  });
}

// classes for the letter's set pieces, on top-level paragraphs only
function setPieces(md) {
  md.core.ruler.push('set_pieces', (state) => {
    if (!state.env.letter) return;
    const tokens = state.tokens;
    const paras = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type === 'paragraph_open' && tokens[i].level === 0) paras.push({ open: tokens[i], text: tokens[i + 1].content.trim() });
    }
    const text = (p) => p.text.replace(/\s+/g, ' ');
    const set = (p, cls) => (p.cls = cls);

    // leading: a short first line with a year is the date; the next short one the salutation
    let first = 0;
    if (paras[0] && text(paras[0]).length <= 40 && /\b(19|20)\d\d\b/.test(paras[0].text)) set(paras[first++], 'date');
    let sal = -1;
    if (paras[first] && text(paras[first]).length <= 80) set(paras[(sal = first)], 'salutation');

    // trailing: postscript, signature, closing
    let i = paras.length - 1;
    while (i > sal && /^P\.\s?S\./.test(paras[i].text)) set(paras[i--], 'postscript');
    const sigEnd = i;
    while (i > sal && text(paras[i]).length <= 40 && !/[,.!?:]$/.test(paras[i].text)) set(paras[i--], 'signature');
    if (i < sigEnd && i > sal && /,$/.test(paras[i].text) && text(paras[i]).length <= 120) set(paras[i--], 'love');

    for (const p of paras) p.open.attrJoin('class', p.cls ?? 'plain');
  });
}

// Only these three: markdown-it's own "replacements" also squeeze "!!!!" to "!!!"
// and turn "(c)" into a copyright sign, which old letters shouldn't get.
function dashes(md) {
  md.core.ruler.after('inline', 'dashes', (state) => {
    for (const t of state.tokens) {
      if (t.type !== 'inline') continue;
      let inLink = 0;
      for (const c of t.children) {
        if (c.type === 'link_open' && c.markup === 'autolink') inLink++;
        else if (c.type === 'link_close' && c.markup === 'autolink') inLink--;
        else if (c.type === 'text' && !inLink) {
          c.content = c.content.replace(/---/g, '—').replace(/--/g, '–').replace(/\.\.\./g, '…');
        }
      }
    }
  });
}

export function createMarkdown({ smartQuotes = true } = {}) {
  const md = new MarkdownIt({ html: true, typographer: true });
  md.disable('replacements');
  if (!smartQuotes) md.disable('smartquotes');
  dashes(md);
  md.use(container, 'contacts', { render: (t, i) => (t[i].nesting === 1 ? '<div class="aside">\n' : '</div>\n') });
  md.use(container, 'atclass', {
    marker: '@',
    validate: (params) => /^(\.[\w-]+)+$/.test(params.trim()),
    render: (t, i) => (t[i].nesting === 1 ? `<div class="${t[i].info.trim().slice(1).split('.').join(' ')}">\n` : '</div>\n'),
  });
  inlineSpans(md);
  contactBreaks(md);
  setPieces(md);

  return {
    md,
    // { verse, html }: the verse (if the body starts with one) and the letter itself
    letter(body) {
      let verse = '';
      // @@@.verse, or @@@.verse.center for centred lines
      body = body.replace(/^\s*@@@\.verse((?:\.[\w-]+)*)[ \t]*\n([\s\S]*?)\n@@@[ \t]*(\n|$)/, (_, more, text) => {
        verse = `<div class="verse${more.split('.').join(' ')}">${escapeHtml(text)}</div>`;
        return '';
      });
      return { verse, html: md.render(body, { letter: true }) };
    },
    // a caption or other short text; newlines become line breaks
    inline(text) {
      // (a "\" break already comes out as <br>; only plain newlines need one)
      return md.renderInline(String(text).trim()).replace(/(?<!<br>)\n/g, '<br>\n');
    },
  };
}
