/**
 * Splits tajweed-tagged word text from the source script into coloured runs.
 * Input looks like: "مِ<rule class=ghunnah>نّ</rule>"
 * The letters themselves are never changed; only the tags are read.
 */
export type TajweedRun = { text: string; rule: string | null };

const TAG = /<rule class=["']?([a-z_]+)["']?>(.*?)<\/rule>/g;

export function parseTajweed(tagged: string): TajweedRun[] {
  const runs: TajweedRun[] = [];
  let last = 0;
  for (const m of tagged.matchAll(TAG)) {
    const start = m.index ?? 0;
    if (start > last) runs.push({ text: tagged.slice(last, start), rule: null });
    runs.push({ text: m[2], rule: m[1] });
    last = start + m[0].length;
  }
  if (last < tagged.length) runs.push({ text: tagged.slice(last), rule: null });
  return runs.filter((r) => r.text.length > 0);
}

/** Plain text with every tag removed, used to check the tagged text matches the plain text. */
export function stripTajweed(tagged: string): string {
  return tagged.replace(/<\/?rule[^>]*>/g, '');
}
