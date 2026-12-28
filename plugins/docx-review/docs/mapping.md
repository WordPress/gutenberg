# How tracked changes map to suggestions

What `src/core/to-wordpress.ts` makes of each tracked change, and why. The table in [contract.md](contract.md) is the short form. `src/core/resolve.ts` models what the editor does with the result when a suggestion is accepted or rejected.

## The method

The importer works out the paragraphs of the document twice: with everything rejected and with everything accepted. Paragraphs joined by a tracked paragraph mark are looked at together, in the shortest stretches that do not depend on each other. When one old paragraph becomes one new paragraph of the same type, it is one block with marks in its text. When a paragraph is only in one of the two versions, it is a proposed or a removed block. Everything else is a replacement.

This gives the right result for accept all and reject all by construction. Mapping each Word element on its own does not, because a tracked paragraph mark changes the meaning of the paragraphs around it.

## Text

An insertion is an `add` mark, a deletion a `del` mark, and a formatting change a `format` mark. Marks nest in the editor's own order: additions, formatting, deletions, and within each the lowest id outermost. Any other order would be rewritten at the first edit.

- A format that a change adds is written inside the formats that were there, because that is where the editor puts it on accept.
- A text colour without a highlight is written with `background-color:transparent`. The editor's colour picker writes `rgba(0, 0, 0, 0)`, but WordPress removes that value from a stored suggestion, which then matches no text.
- A change whose text shows nothing in WordPress, such as a deleted column break, gets no mark. It is reported as a loss.

## Splits, merges and changes of type

The old paragraphs are shown as removed and the new ones as added. All of them share a `groupId`, so the editor decides them together. A joined paragraph has the type and format of the second paragraph, as in Google Docs.

An earlier plan was to keep the first block and show the moved text as an addition in it. It was dropped because the editor cannot change a block's type, a list level or its children with a mark, so the plan would have needed a second method for those cases.

A chain of neighbouring paragraphs with tracked marks is cut into stretches:

- A paragraph whose text all goes with its own mark stands alone: added, removed, or both. Its neighbours can be decided without it.
- Any other stretch runs to the next paragraph whose mark is not tracked. The changes to its marks, and changes of the kind of block in it, are one decision, because each of them alone would give other paragraphs than the post can show. The loss `combined-marks` says so when they are not by one author at one time, and `combined-authors` when they are by several people.
- All other changes in the stretch stay open, whoever made them and whatever is decided about the marks. The text another person typed in an added paragraph stays when that paragraph is rejected, and joins the next paragraph, as in Word. Without a next paragraph it stays in one of its own, which is left blank if that text is rejected too. LibreOffice leaves the same blank paragraph.
- A mark or text that was added and removed again is in neither version. A paragraph that is all of it is a block with both proposals. In a stretch its text is not shown, with the loss `added-and-removed`. Changes to marks that cancel out for every decision that can be shown have no suggestion, with the loss `hidden-change`.
- What one author did to a paragraph and, at another time, to all of its text has notes of its own, with their dates, linked by `copyOf`: deciding one decides them all.
- A group can have many blocks. One note in each version, old and new, names all of its changes in `word.changeIds`; the others name their own. So the notes grow in line with the changes, and whatever is decided, one of the two is left to tell.

Only one of the versions survives, so each shows every other change to its text, still to decide, with its author and date. The split alone does not decide them.

- Each version has its own note for such a change, linked to the same Word change (`word.changeIds`). One note marked in two blocks is not safe: the editor decides the first block only, and the mark in the second can then never be decided.
- The notes for one change have the same `copyOf` token in their payload, `c<import>-<number>`, and the editor decides them together. A version that is no longer in the post blocks nothing. The split stays a decision of its own. A change that goes on in the next paragraph has a note there too, but that is other text, so the two are not linked.
- A shared `groupId` would not do. The editor finds the rest of a group by the marker on the block itself, which here is the split's, so a click on one would not decide the other. "Accept all" does group by the payload, and skips a whole group when one member is gone: with one copy deleted, the change in the other would stay open.
- When the split is decided, the notes of the version that went have no mark left. The change is still open while another note for it has one. `resolve()` removes such notes.
- A tracked change to the paragraph's format by another author or of another date is decided on its own: each copy shows it with a note, linked by `copyOf`, also in a paragraph that is itself added or removed. With the same author and date, or where it changes the kind of block or the list level, it is decided with the split, and the loss `combined-paragraph` says so.

An added paragraph is one suggestion with the text its author typed. A suggestion settles other changes in its own note only when they have the same author and the same date, or both have no date.

Heading level and alignment are exceptions: the editor can propose them as attributes, so the block stays one block.

## Moves

A moved paragraph is a removed block and an added block with one `groupId`. The editor's `pending-move` marker needs both places to have the same parent and no other change, which moved text in Word often breaks. Text moved inside a paragraph is an addition and a deletion that are decided separately.

## Lists

- An item nested below its parent is a child block. When the parent is removed and the children stay, they are written as a replacement, or they would go with it. Only the changes to the paragraphs of that part are decided together; changes in the text stay open.
- A list goes with its items only when all of them are the same decision. Neighbouring items that are decided apart are in a list each, so none is left empty. An item holds one inner list only, so the items of an inner list that could all go are decided together.
- WordPress has no list level without a parent, so a spacer fills each level a document skips: an empty `core/list-item` with `metadata.docx = { spacer: true }`, alone in a `core/list` with `ordered: true` and `type: "none"`. The list block saves `list-style-type:none` itself, so a post shows no marker and no blank line for it, also without this plugin. The editor shows an empty line for it unless the plugin's styles hide it.
- A spacer's list has no markers, so it cannot hold an item that needs one. In A (level 0), B (level 2), C (level 1), D (level 0), C starts another list at the top with a spacer of its own, and D a third one with the right `start`. The margins between these lists are 0, so they look like one. Where a tracked change to an earlier numbered item decides that `start`, the list proposes it, as below. The source level is kept for export.
- A list copy that stands for the rejected state has the numbers of that state (`list-numbers.ts`). The reader gives one number per item, which also counts items in removed table rows, so the numbers of both states are counted from it. Where the first number of a list differs between the two states because of a suggestion further up, the list has the rejected number as its `start` and proposes the accepted one, in an `attribute-set` note that is decided together with that suggestion (by `groupId` where it adds or removes blocks, else by `copyOf`). So the number is right with everything accepted, with everything rejected, and after that one decision. The loss `open-list-number` is left for two cases, where some decisions can give a number that the post does not know: the first number depends on more than one decision, or the list is itself added or removed and also depends on another one. `start` is an absolute number, so two proposals for it cannot be added up. Numbered items in tables count too, and so do numbered headings and paragraphs whose numbered part has a hidden mark: they are no list items here, so the reader gives their list in `format.hiddenList`.
- The body, the notes (footnotes and endnotes together) and the text boxes each count on their own, so a tracked item in a note or a text box does not change a number in the body. This is what LibreOffice does with a synthetic file. It is unconfirmed in Word, and no development file shows it: to check in the final test with Word.
- `outlineOfContent()` leaves a spacer out only while it is empty, alone and without a marker (`isSpacer()` in `resolve.ts`). With text or a second item it counts as an item.
- An item holds one inner list. Two inner lists of different kinds side by side add white space to the item's text at every save, so they become one, with the loss `mixed-list`.

## Tables

[tables.md](tables.md) defines the marks. Each change is its own suggestion, with its author and date.

- Text that was added in an added row by the same person belongs to the row's suggestion.
- A cell holds one line of rich text, so its paragraphs are separated by line breaks. A line break that only one version has gets a mark of its own. Next to a paragraph that stays in both versions, each one that is added or removed as a whole has its own break (after it when it is above the last that stays, before it when it is below), so any mix of decisions leaves one line per paragraph. In a cell where no paragraph stays and more than two come and go, accepting all and rejecting all are right, but a mix can leave an empty line or join two lines. The same goes for a cell where a merged or split paragraph depends on more than one suggestion. The importer tries the mixes of up to 8 changes there, and the loss `cell-lines` names each cell where one of them would put text on the wrong line, or that has more changes.
- A table is one added or removed block only when one person added or removed all its rows. Otherwise its rows are decided one by one, and the table goes with the last of them.
- An empty row or cell holds one U+200B for its mark. A row also gets one when all its text belongs to another person's suggestion. Otherwise the row's mark would disappear with that text.
- The whole table is one proposal when its layout changed, when a merged cell crosses rows that do not change together, when a table inside a cell has changes, or when no single change explains a line break. The loss `combined-table` names the authors.
- A proposal has a size limit on the server. A table above it, or one with a footnote that is only in the new version, is replaced by a second table in the same group.

## Footnotes

WordPress has no suggestions inside footnotes. A footnote with tracked text gets two versions, and its anchor in the text is replaced: the old one is deleted, the new one added. After the decision the editor removes the version without an anchor and numbers the rest again. Until then the later footnotes have higher numbers than in the document, which the loss `footnote-numbers` says. The import counts the footnotes of the document, not the versions.

Endnotes are shown as footnotes.

## Comments

A comment marks all the text it covers, in every paragraph and cell. Replies to replies join the thread, because notes have one level. A comment without text of its own is linked to its block, or to the first block when it has none.

## What stands in for other content

- An object WordPress cannot show leaves its label in `<small class="docx-placeholder">`. The label is not part of the document's text and is not exported as text.
- Nothing from the file may make a browser contact another host by itself; a link that a person clicks is fine. A picture the file only links to is a placeholder with its alternative text and the second class `docx-linked-picture`, and the reader's notice `external-content` names the host. The link stays in the Word file. A picture on a local drive is `image-missing`.
- WordPress makes an embed of a paragraph that is only an address, and runs shortcodes such as `[video src="…"]`. `disarm()` in `html.ts` puts `<span class="docx-literal">` around the slashes or the bracket, also where such text can come out of a decision. It looks the same, survives a save in the editor, and is not written to the Word file.
- Marks inside more than 100 elements are not kept, only their text, so that hostile HTML cannot slow the import or export down.
- A checkbox is a normal character.
- A tab is U+2003, because HTML would collapse it.

## Decisions

- A note stays linked to its block after a decision, because the editor keeps it as the record.
- After the last footnote is gone, the editor leaves an empty footnotes block. `resolve()` removes it. Readers see no difference.

## How this is checked

`test/map/chains.test.ts` makes random chains of split and merged paragraphs (`chains.ts`), decides some of the changes in the Word document itself, each on its own, and compares the paragraphs with the post after the same decisions, with the rest accepted and rejected. The real editor decides such chains one press at a time in `editor.jsdom.test.js`; `DOCX_CHAINS` sets how many. `test/map/to-wordpress.test.ts` compares both decisions with the outline of the document. `test/map/editor.jsdom.test.js` loads the content into the real block library, checks that every block is valid and is saved unchanged, runs the editor's own accept all and reject all, and compares the content and footnotes with `resolve()`. Both read a folder of files when `DOCX_CORPUS` is set.
