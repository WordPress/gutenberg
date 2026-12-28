# Converter contract

The converter core (`src/core/`) is plain TypeScript with no WordPress, DOM or Node dependency (only `fflate` for zip), so the same code runs in the editor plugin, in Node tests and on the trial page. Types are in `src/core/types.ts`. Change them there first, and tell whoever consumes them.

## Rule zero

Nothing disappears silently. Every construct in the source file ends up in one of three places: shown in WordPress; not shown but kept in the original package and written back on export (`Loss.severity = 'preserved'`); or really dropped or altered (`Loss.severity = 'lost'`). The last two are listed to the user in plain words. An unknown element is never skipped without a `Loss`.

## Pipeline

1. `readDocx( bytes ) → DocxDocument`: zip, own lossless XML parser, neutral model. `source` keeps the original bytes.
2. `toWordPress( doc ) → WordPressImport`: serialized blocks carrying suggestion markers in the *editor form* described in `docs/explanations/architecture/suggestions.md`, plus `notes[]` (one per suggestion or comment thread, with author, date, payload), footnotes meta, media, and the report. Note ids in the content are temporary positive integers `1..n`; the server swaps them for comment ids with `remapNoteIds( content, map )`.
3. `resolveAll( import, 'accept' | 'reject' ) → content`: the pure model of accepting or rejecting everything. It must equal what the real editor does (checked by browser tests).
4. `fromWordPress( { content, notes, footnotes, source } ) → { bytes, losses }`: patches the ORIGINAL package. A paragraph or table that has not changed since import is written back byte for byte; a changed one is regenerated from the current blocks, reusing the original run properties by diffing text. Original numbering, styles, headers, section properties, custom XML and unknown parts are never touched. With no `source` it builds a new package.
5. `extractOutline( docx | content ) → Outline`: normalised text and structure, the unit of comparison with the referees.

## Linking blocks to the source

Every imported top-level or nested block carries `metadata.docx = { k: '<source key>', h: '<hash of the block as imported>' }`. Keys are structural paths such as `body/12` or `body/4/r1/c0/2`. On export, a block with a known key whose hash still matches is unchanged. Content that has been split, merged, moved or added is placed relative to its neighbours' keys.

## Mapping tracked changes

| Word | WordPress |
| --- | --- |
| `w:ins` run | `add` mark |
| `w:del` run | `del` mark |
| `w:del` in `w:ins` | `del` nested in `add` |
| `w:rPrChange` | `format` mark with `delta`, `beforeHTML`, `afterHTML` |
| whole paragraph and its mark inserted / deleted | `pending-insert` / `pending-remove` |
| paragraph mark inserted mid-text (split), deleted (merge), or a change of block type or list level | the old paragraphs as `pending-remove`, then the new ones as `pending-insert`; one `groupId`. A joined paragraph has the type of the second one. Neighbouring marks that depend on each other are one decision, with the loss `combined-marks`; the changes in the text stay open |
| `w:moveFrom` / `w:moveTo` of whole paragraphs | `pending-remove` and `pending-insert` with one `groupId`; the word "moved" is kept on the note |
| text in a table cell | the same marks as in a paragraph, one suggestion per change; see [tables.md](tables.md) |
| table row or cell inserted / deleted | `add` or `del` marks with `data-suggestion-scope` around the content of the row or cell |
| merged cells or table layout changed, or a changed row that a merged cell crosses | one `pending-attributes` proposal on the table (`after.head`, `after.body`), with a loss that names the authors |
| `w:pPrChange` | `pending-attributes` for alignment and heading level; a change of type is a replacement as above; otherwise a preserved loss |
| tracked text in a footnote | the footnote's anchor is replaced: a `del` mark on the old one, an `add` mark on the new one |
| adjacent revisions by one author with the same date and kind | one suggestion |

Word attributes every change to a named author and date. The note keeps the exact original values (`author`, `initials`, `date`, `wordIds`) in `NoteSpec.word`, and export writes them back unchanged.

`data-author` and `authorId` hold `9000000000000 + n`, one number per author name, until the server puts its own ids there. [mapping.md](mapping.md) gives the reasons for each choice.
