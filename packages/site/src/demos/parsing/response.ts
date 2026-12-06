// A model’s answer to “Describe the chair as JSON”, as it arrives: prose,
// then the JSON in a code block, then more prose. TOKENS splits it the way
// a model’s tokenizer roughly would, into words with their leading space,
// runs of up to three digits and single marks.

export const RESPONSE = `Sure! Here’s the chair as JSON:

\`\`\`json
{
  "name": "Cantilever chair",
  "material": "tubular steel",
  "price": 189.5,
  "inStock": true,
  "colours": ["black", "chrome", "signal yellow"],
  "dimensions": { "width": "46cm", "depth": "60cm", "height": "82cm" },
  "summary": "A frame bent from one steel tube, with no back legs."
}
\`\`\`

Let me know if you want more fields.`;

const TOKEN = /\s*(?:[\p{L}’]+|\d{1,3}|[^\s\p{L}\d])|\s+$/gu;

export const TOKENS: ReadonlyArray<string> = RESPONSE.match(TOKEN) ?? [];

const FENCE = '```json\n';

/**
 * What a hand-rolled reader passes to JSON.parse: the text after the
 * opening fence, up to the closing one (or the end, while it streams)
 */
export function getFencedText(text: string) {
    const start = text.indexOf(FENCE);
    if (start === -1) return '';
    const body = text.slice(start + FENCE.length);
    const end = body.indexOf('\n```');
    return end === -1 ? body : body.slice(0, end);
}
