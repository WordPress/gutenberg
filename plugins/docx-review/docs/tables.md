# Tracked changes in tables

How each tracked change of a Word table becomes its own suggestion, with its own author, date and Accept and Reject. The editor part is in Gutenberg (`inline-markers/attribute-path.ts`, `inline-suggestions/block-fields.ts`, `gutenberg_pair_inline_suggestion_markers()`).

## Text in a cell

A marker in a cell is the same `<mark>` as in a paragraph. A field is named by its attribute path, which is also the identifier the Table block gives the cell: `body.0.cells.1.content` (`head`, `body` or `foot`, row, `cells`, cell, `content`). The path in a note's payload is only a hint: the marker is found by its id, so it stays decidable when rows above it come and go.

One id may mark several cells. A decision then acts on all of them.

## Rows and cells: options

The Table block reads and writes only `cells` on a row, and `content`, `tag`, `scope`, `align`, `colspan` and `rowspan` on a cell. Any other key on a row or cell is lost at the first save and reload.

| Option | For | Against |
| --- | --- | --- |
| A. Derive it: a row whose every cell is wholly in one suggestion's marks | no new markup | an empty cell or row has nothing to mark, and a blank row that someone filled in looks the same as a row someone added |
| B. Record it in the block's `metadata.suggestion`, by row number | no marks needed | row numbers go stale when another row is decided; needs its own merge, undo, extraction and front-end code |
| C. Teach the Table block a row attribute | explicit | changes a core block's saved markup and its validation, for a feature that is still an experiment |
| D. Say it on the marker: `data-suggestion-scope="row"` | travels with the text; ids, authors, nesting, undo, extraction, garbage collection and the front-end strip all work as they do for text | an empty row needs one invisible character to hold the marker |

Choice: **D**. The same attribute with the value `cell` covers inserted and deleted cells and columns, for no extra code.

## The rules

- A decision removes text for a rejected `add` and an accepted `del`. If nothing is left in the row (or cell) after that, the row (or cell) goes too. Text or an image outside the suggestion's marks is nobody's proposal, so it stays, and the row stays with it. White space alone does not count.
- The other decision only unwraps the marker.
- A suggestion by someone else that was wholly inside the removed text is outdated, as one nested in a rejected addition is.
- A row left without cells goes.
- A decision that takes a table's last body row moves the rows left in the head or foot to the body. A table that had no body rows before keeps its head and foot as they are. If only a caption is left, one emptied row stays. If nothing is left, the block goes.
- Suggestions can be decided in any order. When a decision takes all the text of a cell whose row (or cell) someone else still proposes to add or remove, the cell keeps that person's marker on a U+200B, so the row can still be decided.
- Readers never see a proposed row or cell. The front end applies the first rule to every pending `add`.

### U+200B

An empty cell has no character for a marker to sit on, so it holds one U+200B. The importer writes it for a cell that is empty in the file, and the editor adds it when a decision empties a cell whose row or cell is still proposed. A U+200B is that placeholder if, and only if, it is the first character of the cell and a marker with `data-suggestion-scope` covers it. It is dropped when the last scoped marker on it goes, on the front end, in the sidebar's quote and on copy. Every other U+200B is text of the document. When the real text of a scoped cell starts with U+200B, write one extra in front of it.

## Format to write

```html
<tr>
<td><mark data-suggestion-id="7" data-suggestion-type="add" data-author="2" data-suggestion-scope="row" class="wp-suggestion-add">Fee</mark></td>
<td><mark data-suggestion-id="7" data-suggestion-type="add" data-author="2" data-suggestion-scope="row" class="wp-suggestion-add">10%</mark></td>
</tr>
```

```json
{ "type": "inline-suggestion", "attribute": "body.2.cells.0.content", "suggestionType": "add", "scope": "row" }
```

- Put all of each cell's content in the mark, runs that carry other suggestions included. Anything outside keeps the row alive.
- A row with no text at all: put the marker in its first cell around one U+200B. With the scope `cell`, do that in every empty cell.
- `scope` in the payload is for the summary in the sidebar ("Insert row:"). The markers decide.
- Inserted by one author and deleted by another: `del` nested in `add`, both with the scope, two notes.
- Adjacent rows inserted by one author at one time may share one id.
- A `format` suggestion marks one cell. Its `delta` offsets count from the start of that cell, so give each cell its own note.
- Every note id must also be in the table block's `metadata.noteId` list.

## Not covered

- A changed row that a vertically merged cell (`rowspan`) crosses. Removing it does not re-count the span, so the importer keeps such a change as one whole-table suggestion.
- Typing in a cell, or adding a row or column from the table toolbar, while suggesting is still one attribute suggestion on the table. It is refused on a table that carries inline markers, because the proposal would hide them.
- Text typed in front of a placeholder leaves that U+200B in the text, since it is no longer the first character.
