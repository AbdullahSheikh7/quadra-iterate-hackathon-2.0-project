import sanitizeHtml from 'sanitize-html';

export function sanitizeText(input: string, maxLength = 10_000): string {
  const clean = sanitizeHtml(input, {
    allowedTags: [],
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
  })
    .replace(/\r\n/g, '\n')
    .trim();
  return clean.slice(0, maxLength);
}

export function sanitizeSingleLine(input: string, maxLength = 300): string {
  return sanitizeText(input, maxLength).replace(/\s+/g, ' ').trim();
}
