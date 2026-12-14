# Frekuensi Senja

A fast top-10 word frequency counter for the
[make.fun](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
bounty "Fastest Top-10 Word Frequency Sprint in Node".

![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Wanxt27/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636-entry/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Wanxt27/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636-entry/reward.svg)

Method: one pass over the input bytes. Words of up to 12 letters are
packed exactly into two base-32 integers (six letters each), so counting
them in an open-addressing hash table needs only two integer compares per
probe — no string is ever allocated for them. Longer words go to a second
table keyed by a 32-bit hash plus length, and a count is merged only after
an exact native byte comparison, so hash collisions can never merge
different words. Selection first finds the 10th-highest count, then runs
the bounded top-10 (count descending, word ascending in byte order) only
on entries at or above that threshold. Pure Node.js 22 standard library,
deterministic, no network.

Run: `node main.ts` — reads the only file in `/input` and writes the ten
most frequent words with their counts to `/output/<id>.out`.
