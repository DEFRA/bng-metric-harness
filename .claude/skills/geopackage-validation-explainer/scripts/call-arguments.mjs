/**
 * Just enough of a JavaScript reader to split a call's arguments, and an
 * object literal's keys, as the backend writes them: brackets are matched,
 * and strings, template literals and comments are skipped, so a comma or a
 * bracket inside one does not count. It reads no regular expression
 * literal, whose quotes it would take for a string's, so it gives up, with
 * null, at any `/` that does not open a comment: a division too.
 */

const CLOSER = Object.freeze({ '(': ')', '[': ']', '{': '}' })
const QUOTES = new Set(["'", '"', '`'])
const NOT_FOUND = -1
const LINE_COMMENT = '//'
const BLOCK_COMMENT = '/*'
const BLOCK_COMMENT_END = '*/'
const TEMPLATE_HOLE = '${'
// A backslash escapes the character after it, so both are skipped.
const ESCAPE_LENGTH = 2

/** The index just past the comment at `index`, or `index` when there is none. */
function pastComment(text, index) {
  if (text.startsWith(LINE_COMMENT, index)) {
    const end = text.indexOf('\n', index)
    return end === NOT_FOUND ? text.length : end
  }
  if (text.startsWith(BLOCK_COMMENT, index)) {
    const end = text.indexOf(BLOCK_COMMENT_END, index)
    return end === NOT_FOUND ? text.length : end + BLOCK_COMMENT_END.length
  }
  return index
}

/** The index just past the string or template literal that opens at `open`. */
function pastQuoted(text, open) {
  const quote = text[open]
  let index = open + 1
  while (index < text.length && text[index] !== quote) {
    if (text[index] === '\\') {
      index += ESCAPE_LENGTH
    } else if (quote === '`' && text.startsWith(TEMPLATE_HOLE, index)) {
      const hole = bracketSpan(text, index + 1)
      index = hole ? hole.end : text.length
    } else {
      index += 1
    }
  }
  return index + 1
}

/**
 * The bracket at `open` (`(`, `[` or `{`): the index just past the one that
 * closes it, and the indexes of the commas directly inside it. Null when it
 * never closes, or holds a `/` outside a comment.
 *
 * @param {string} text
 * @param {number} open
 * @returns {{ end: number, commas: number[] } | null}
 */
export function bracketSpan(text, open) {
  const closers = []
  const commas = []
  let index = open
  while (index < text.length) {
    const skipped = pastComment(text, index)
    if (skipped !== index) {
      index = skipped
      continue
    }
    const char = text[index]
    if (char === '/') {
      return null
    }
    if (QUOTES.has(char)) {
      index = pastQuoted(text, index)
      continue
    }
    if (CLOSER[char]) {
      closers.push(CLOSER[char])
    } else if (char === closers.at(-1)) {
      closers.pop()
      if (closers.length === 0) {
        return { end: index + 1, commas }
      }
    } else if (char === ',' && closers.length === 1) {
      commas.push(index)
    }
    index += 1
  }
  return null
}

/**
 * The parts of the bracketed list at `open`, each trimmed, without the empty
 * part a trailing comma leaves. Null when bracketSpan gives null.
 *
 * @param {string} text
 * @param {number} open the index of the opening bracket
 * @returns {string[] | null}
 */
export function bracketedParts(text, open) {
  const span = bracketSpan(text, open)
  if (!span) {
    return null
  }
  const bounds = [open, ...span.commas, span.end - 1]
  return bounds
    .slice(1)
    .map((end, i) => text.slice(bounds[i] + 1, end).trim())
    .filter((part, i, parts) => part !== '' || i < parts.length - 1)
}

const KEY = /^(?:(\w+)|'(\w+)'|"(\w+)")\s*(?::|$|\()/

/**
 * The keys an object literal names, or null when it is not one, or when a
 * spread or a computed key means its keys cannot be read from the text.
 *
 * @param {string} literal
 * @returns {string[] | null}
 */
export function objectKeys(literal) {
  if (!literal.startsWith('{')) {
    return null
  }
  const parts = bracketedParts(literal, 0)
  if (!parts) {
    return null
  }
  const keys = []
  for (const part of parts) {
    const match = KEY.exec(part)
    if (!match) {
      return null
    }
    keys.push(match[1] ?? match[2] ?? match[3])
  }
  return keys
}

// Where a `/` opens a regular expression rather than divides: after one of
// these, or at the start of the text.
const REGEX_FOLLOWS = new Set([...'(,=:[!&|?{};+-*%<>~^'])

function opensRegex(text, slash) {
  const before = text.slice(0, slash).trimEnd()
  return before === '' || REGEX_FOLLOWS.has(before.at(-1))
}

/** The index just past the regular expression literal that opens at `open`. */
function pastRegex(text, open) {
  let index = open + 1
  let inClass = false
  while (index < text.length && text[index] !== '\n') {
    const char = text[index]
    if (char === '\\') {
      index += ESCAPE_LENGTH
      continue
    }
    if (char === '/' && !inClass) {
      return index + 1
    }
    if (char === '[') {
      inClass = true
    } else if (char === ']') {
      inClass = false
    }
    index += 1
  }
  return index
}

/** The index just past the `${…}` hole whose `{` is at `open`. */
function pastHole(text, open) {
  let depth = 0
  let index = open
  while (index < text.length) {
    const skipped = pastNonCode(text, index)
    if (skipped !== index) {
      index = skipped
      continue
    }
    if (text[index] === '{') {
      depth += 1
    } else if (text[index] === '}') {
      depth -= 1
      if (depth === 0) {
        return index + 1
      }
    }
    index += 1
  }
  return text.length
}

/** The index just past a string, template or regular expression literal. */
function pastLiteral(text, open) {
  const quote = text[open]
  let index = open + 1
  while (index < text.length && text[index] !== quote) {
    if (text[index] === '\\') {
      index += ESCAPE_LENGTH
    } else if (quote === '`' && text.startsWith(TEMPLATE_HOLE, index)) {
      index = pastHole(text, index + 1)
    } else {
      index += 1
    }
  }
  return index + 1
}

/** The index just past the comment or literal at `index`, or `index`. */
function pastNonCode(text, index) {
  const skipped = pastComment(text, index)
  if (skipped !== index) {
    return skipped
  }
  if (QUOTES.has(text[index])) {
    return pastLiteral(text, index)
  }
  return text[index] === '/' && opensRegex(text, index)
    ? pastRegex(text, index)
    : index
}

/**
 * `text` with every comment, string, template and regular expression literal
 * blanked out, line breaks kept, so each index still points where it did:
 * a search of it finds only code. A regular expression is told from a
 * division by what comes before it, as a JavaScript reader would guess.
 *
 * @param {string} text
 * @returns {string}
 */
export function codeOnly(text) {
  const chars = [...text]
  let index = 0
  while (index < text.length) {
    const end = Math.min(pastNonCode(text, index), text.length)
    if (end === index) {
      index += 1
      continue
    }
    for (let blank = index; blank < end; blank += 1) {
      chars[blank] = chars[blank] === '\n' ? '\n' : ' '
    }
    index = end
  }
  return chars.join('')
}
