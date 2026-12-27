# Data notes

Checked 2026-12-28 against https://appmedia.jp/fategrandorder/78082742.

- **465 デメテル**: Sky at ascension 1-2, Star at ascension 3, so CE 2437 (Evil or Star) matches at ascension 3 only. Confirmed by her appmedia page (79731707).
- **シリウス** on appmedia is ascension 3 of **416 ひびき＆千鍵** (page 77961113): Neutral and Star, so CEs 2437 and 2583 match there.
- Atlas stores the attribute of a form in `ascensionAdd.attribute`. The trait list of that form still shows the base attribute. `transform.mjs` applies the override, so no entry in `scripts/overrides.json` is needed for these.
