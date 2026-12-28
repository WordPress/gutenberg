# Referee exceptions

We compare the outline of each development file, once with all changes accepted and once with all changes rejected, with the outline from Google Docs and from LibreOffice. This page lists every outline that differs where we keep our own result, and why. Nothing is hidden from the comparison: `tools/compare.ts` has no tolerance for these cases, so always report both numbers.

Where the two referees disagree, Google Docs decides. Real text is never dropped to match a referee.

| Referee | Files | Strict match | Strict match plus the exceptions below |
| --- | --- | --- | --- |
| Google Docs | 14 | 23 of 26 | 26 of 26 |
| LibreOffice | 326 | 564 of 652 | 652 of 652 |

The reasons come from reading the source of each file. An independent check is in `referee-audit.md`. Few of them were confirmed in Word. The strict match is the number to trust.

LibreOffice gave no result for 3 files, so they are not in its numbers.

## Google Docs

| File | Decision | What the referee does |
| --- | --- | --- |
| `powertools-RA001-Tracked-Revisions-02-d98b39.docx` | accept, reject | On accept it keeps text that was deleted or moved away. On reject it keeps the moved text in both places. We leave an empty table of five rows in the new place, because the file marks its rows as deleted only. |
| `powertools-RP035-Inserted-Cells-4c03e2.docx` | reject | Does not remove the inserted cells correctly on reject. Google Docs cannot judge tracked cells, so we use the meaning in Word. |

## LibreOffice

| File | Decision | What the referee does |
| --- | --- | --- |
| `docx4j-17-text-left-58080f.docx` | accept | Gives a joined paragraph the style of the first paragraph. Google Docs uses the second, and so do we. |
| `docx4j-25a-bullets-851fc3.docx` | reject | Sets the list level to 0 on reject. The earlier properties in the file say level 2. |
| `docx4j-34b-tracked-7848b2.docx` | reject | Rejects the content of a content control wrongly. |
| `docx4j-54-writes-word365-4e9b07.docx` | accept, reject | Gives a joined paragraph the style of the first paragraph. Google Docs uses the second, and so do we. On reject it also loses the text "BODY19A", which the copy rejected by Word has. |
| `docx4j-broken-part-custom-word365-56dc9a.docx` | accept, reject | Shows hidden text. Word hides it. |
| `docx4j-broken-part-document-rels-word365-55ec1c.docx` | accept, reject | Shows hidden text. Word hides it. |
| `docx4j-broken-part-numbering-order-absent-5a61f2.docx` | accept, reject | Shows hidden text. Word hides it. |
| `docx4j-broken-part-numbering-order-word365-a7988b.docx` | accept, reject | Shows hidden text. Word hides it. |
| `docx4j-broken-part-numbering-unneeded-word365-722e8c.docx` | accept, reject | Shows hidden text. Word hides it. |
| `docx4j-broken-part-package-rels-word365-6e7822.docx` | accept, reject | Shows hidden text. Word hides it. |
| `docx4j-broken-part-styles-absent-fa3e30.docx` | accept, reject | Shows hidden text. Word hides it. It also leaves out the saved result of a TITLE field. |
| `docx4j-cr043-base-13db06.docx` | accept, reject | Gives a joined paragraph the style of the first paragraph. Google Docs uses the second, and so do we. It also puts the text of the second endnote in the first and leaves the second empty. |
| `docx4j-cr043-reject-all-2056fd.docx` | accept, reject | Puts the text of the second endnote in the first and leaves the second empty. |
| `docx4j-cr043-tracked-d09ba0.docx` | accept, reject | Gives a joined paragraph the style of the first paragraph. Google Docs uses the second, and so do we. On reject it also keeps an inserted link. |
| `docx4j-manual-redline-2-phase2-0b1533.docx` | accept | Keeps a space that was inserted and then deleted. |
| `docx4j-measure-word15-baec4a.docx` | reject | Gives a joined paragraph the style of the first paragraph. Google Docs uses the second, and so do we. |
| `docx4j-measure-word2010-03aaff.docx` | reject | Gives a joined paragraph the style of the first paragraph. Google Docs uses the second, and so do we. |
| `docx4j-revision-mark-table-9034a9.docx` | accept, reject | Does not add or remove the tracked cells. We use the meaning in Word. |
| `libreoffice-090716_Studentische_Arbeit_VWS-085e8d.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `libreoffice-fdo78904_fileHang-a197b7.docx` | accept, reject | Puts a positioned frame that stands before a table inside the first cell of the table (4 places). |
| `libreoffice-fdo79940-977e69.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `libreoffice-margins_from_style-eb04d5.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `libreoffice-tdf129912-1709e2.docx` | accept, reject | Keeps symbols that are custom note marks as the mark of the note. We show them as text next to the note. |
| `libreoffice-tdf143399-9e5276.docx` | accept, reject | Lists footnotes and endnotes in another order. The text is the same. |
| `libreoffice-tdf164500_framePrBeforeTable2-88b299.docx` | accept, reject | Lists a positioned frame and the floating table next to it in another order. |
| `libreoffice-tdf170003_bottomSpacing-88d4ed.docx` | accept, reject | Works out a page number field again. We show the result saved in the file. |
| `libreoffice-tdf171299_tableInField-9026e8.docx` | accept, reject | Moves the text out of a table that is inside a field and leaves its cells empty. |
| `openxmlsdk-Comment015-9ffe40.docx` | accept, reject | Lists footnotes and endnotes in another order. The text is the same. |
| `openxmlsdk-Comment048-caa583.docx` | accept, reject | Lists footnotes and endnotes in another order. The text is the same. |
| `openxmlsdk-Document-20cc6b.docx` | accept, reject | Works out a date field again and shows the day of the test run. We show the result saved in the file. |
| `openxmlsdk-Strict01-60697d.docx` | accept, reject | Works out a date field again and shows the day of the test run. We show the result saved in the file. |
| `openxmlsdk-comment-a4fa38.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `openxmlsdk-complex0-9e330b.docx` | accept, reject | Shows hidden text. Word hides it. |
| `openxmlsdk-complex2010-752e6a.docx` | accept, reject | Shows hidden text. Word hides it. |
| `openxmlsdk-endnote-156def.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `openxmlsdk-endnote-f11c63.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `openxmlsdk-endnote_at_end_of_section_and_restart_for_each_section-3c551a.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `openxmlsdk-footnote-26dc62.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `openxmlsdk-footnote-ae76e8.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `poi-52288-8ab0f0.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |
| `powertools-008-InsertedFieldCode-83da7f.docx` | accept, reject | Works out a date field again and shows the day of the test run. We show the result saved in the file. |
| `powertools-HC031-Complicated-Document-a8a260.docx` | accept, reject | Works out a date field again and shows the day of the test run. We show the result saved in the file. Lists footnotes and endnotes in another order. The text is the same. |
| `powertools-RA001-Tracked-Revisions-02-d98b39.docx` | reject | Keeps a row marked as inserted, with the text "21", and loses a vertical merge. |
| `powertools-RP019-Deleted-Field-Code-834c28.docx` | reject | Works out a date field again and shows the day of the test run. We show the result saved in the file. |
| `powertools-RP020-Inserted-Field-Code-167af0.docx` | accept | Works out a date field again and shows the day of the test run. We show the result saved in the file. |
| `powertools-RP034-Deleted-Cells-9368b3.docx` | accept | Removes whole columns, with cells that nobody changed. |
| `powertools-RP035-Inserted-Cells-4c03e2.docx` | reject | Removes whole columns, with cells that nobody changed. |
| `powertools-RP036-Vert-Merged-Cells-0fa869.docx` | accept | Does not apply a tracked merge of cells. We use the meaning in Word. |
| `powertools-RP051-Arabic-c03271.docx` | accept, reject | Keeps deleted text after accept and inserted text after reject. |
| `powertools-RP052-Deleted-Para-Mark-1c676e.docx` | accept, reject | Keeps the small letters of text that Word shows in capitals. |

## Differences with Google Docs in general

These come from synthetic test files, which are not part of any pass rate.

| Case | Google Docs | Here |
| --- | --- | --- |
| Text hidden by a character or paragraph style | Shows it | Hidden, as in Word, and reported |
| The letter ß in text shown in capitals | Writes SS | Keeps ß, so that positions in the text stay the same |
| Tab to a fixed position (`w:ptab`) | Drops it | A tab |
| Result of SET and ASK fields | Shows it | Hidden, as in Word |
| Ruby text | Drops the base text | Keeps the base text |
| Text deleted inside a move, on accept | Keeps it | Removed |
| Deleted text in the last paragraph of a cell whose mark is deleted too, on accept | Keeps it | Removed |
| Inserted text in a cell where every paragraph is inserted, on reject | Keeps it | Removed |
| Field whose start and end are inserted or deleted, but whose result is not marked | Keeps the result | The result follows the field |
| Inserted link to a place in the same document, on accept | Drops the text | Keeps the text |
| Symbols in the font Webdings | Shows nothing | The matching Unicode symbol |
| Text in capitals whose Turkish or Azerbaijani language comes from a style | Ignores the language | The same as Google Docs. Word probably uses the language; this was not tested |
| Table row in the middle of a table whose whole content was moved, with one move around the row | Keeps the text in both places after either decision | The empty row goes, as in LibreOffice: the old place on accept, the new place on reject. A strict mismatch |
| The same, with one move in each cell | Removes the whole table, with rows nobody changed | Only the row goes, as in LibreOffice. A strict mismatch |
| Table row with moved text and other text that stays | Keeps the moved text in both places | The moved text goes and the row stays, as in LibreOffice. A strict mismatch |
| Table text marked as moved without a named range, or whose other half is missing | Ignores the move and keeps the text in both decisions | Applies the move, as LibreOffice does. A row without a named range stays, empty |
| Table of contents that starts in the middle of a paragraph | Starts a new paragraph | Keeps the paragraph |

## Tracked cells

Google Docs cannot judge inserted, deleted and merged cells: it damages them on reject and its API returns an error on accept. We use the meaning in Word. Accept keeps inserted cells, removes deleted cells and applies merges. Reject does the opposite. Tracked changes to spans, merges and row gaps are undone on reject, unless the file records them for some cells only and undoing them would leave a ragged table.
