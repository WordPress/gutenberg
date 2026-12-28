# Audit of the referee exceptions

An independent check of `referee-exceptions.md`. For each entry we read the XML of the file, decided what Word would show, and only then compared that with the reason given. It covers every Google Docs entry, and every distinct reason for LibreOffice with two files each (one where only one file has that reason). The auditor had seen the first words of some reasons while finding the entries, so the check was not fully blind.

**Verdicts.** "Referee wrong": the referee does not give what the file means in Word. "We are wrong": our result differs from Word. "Both defensible": the file or Word allows either result. "Settled" means that a copy which Word itself saved after accepting or rejecting decides it. Everything else is a reading of the XML, not a test in Word.

| Source | Entries | Referee wrong | We are wrong | Both defensible |
| --- | --- | --- | --- | --- |
| Google Docs | 14 | 12 | 1 | 1 |
| LibreOffice, distinct reasons | 23 | 18 | 2 | 3 |

The two-tables case is counted in both rows, so there are two different faults here, plus a third one (Turkish capitals) that the entries do not mention.

## Where we are wrong

This is the state at the time of the audit. The reader was changed for all three afterwards.

1. **Two tables that follow each other. Settled.** In `docx4j-cr043-base-13db06.docx` two `w:tbl` elements touch, with no paragraph between them. `docx4j-cr043-tracked-d09ba0.docx`, the same document after Word opened, changed and saved it, has one table: the row "C08 r1c2" is followed directly by the row "C09". Word's reject-all copy, `docx4j-cr043-reject-all-2056fd.docx`, has one table too. The two tables have different columns and Word still joined them, with a `gridSpan`. Google Docs and LibreOffice both join them. We are the only one that keeps two. No other development file has touching tables, and no file saved by Word does.
2. **Webdings symbols.** `powertools-TestDocument-c16ad6.docx` has four `w:sym` elements. LibreOffice keeps all four. We show three and leave out the fourth (Webdings F021), and the notice says that it has no standard character. Unicode has one, U+1F577. The exception says that LibreOffice drops the symbols; it does not. Google Docs also shows nothing for Webdings in the synthetic test, so this does not change the match with Google Docs.
3. **Capitals in Turkish. Probable.** In the `docx4j-broken-part-*` files, "istanbul_lang" is in capitals and marked `w:lang w:val="tr-TR"`. We show "ISTANBUL_LANG". In Turkish the capital of "i" is "İ", so Word should show "İSTANBUL_LANG". No copy from Word confirms this. A synthetic test in Google Docs shows Turkish capitals when the language is set on the run itself, and plain capitals when it is set only in a style. The line "theme language caps" is right as it is, because its text language is English.

## Google Docs entries

| Entry | Verdict | Evidence |
| --- | --- | --- |
| `powertools-RA001` accept | Referee wrong | "Order of injectio" is inside `w:moveFrom`, and the "1" after "Sample preparation-2" is inside `w:del`. Both go on accept. LibreOffice gives exactly our result. |
| `powertools-RA001` reject (same entry) | Referee wrong | The moved text is inside `w:moveTo`, so it must go. Google Docs keeps it in both places. The reason given is not right: Google Docs does not drop the table, and we do not show the rows once. We leave an empty table of five rows where the moved copy was, as LibreOffice does. The rows are marked `w:del` only, so the file supports that, but nobody has seen it in Word. |
| `powertools-RP035-Inserted-Cells` reject | Referee wrong | Two cells are marked `w:cellIns`. Google Docs removes one and keeps the other with its inserted "3". |
| Text hidden by a style | Referee wrong | `w:vanish` in a style hides text as it does on a run. |
| The letter ß in capitals | Both defensible | Google Docs uses the Unicode rule (SS). We could not confirm what Word shows. |
| Tab to a fixed position | Referee wrong | Without the tab, two words join. |
| Result of SET and ASK fields | Referee wrong | These fields print nothing. |
| Ruby text | Referee wrong | The base text is the text of the document. |
| Text deleted inside a move, on accept | Referee wrong | Confirmed by `powertools-RA001`. |
| Deleted text in the last paragraph of a cell, on accept | Referee wrong | True only if the mark of that last paragraph is deleted too. If the mark is kept, Google Docs removes the text (T03 in the synthetic test). |
| Inserted text in a cell where every paragraph is inserted, on reject | Referee wrong | The runs are marked `w:ins`. |
| Field with a marked start and end and an unmarked result | Referee wrong. Settled for reject of an insertion | `docx4j-cr043-tracked` has an inserted HYPERLINK field with an unmarked result. Word's reject-all copy has no "C16 inserted link". Accept of a deletion is by analogy. |
| Inserted link to a place in the same document | Referee wrong | The text is inserted, so accept must keep it. |
| Two tables that follow each other | **We are wrong. Settled** | See above. |
| Table of contents in the middle of a paragraph | Referee wrong | The file has one paragraph there. |
| Rule for tracked cells | Not counted | Agrees with the file format. No copy from Word tests it. |

One difference is missing from that list. In the second synthetic test, two styles are named "heading 2", and Google Docs shows the paragraphs of one of them as normal text. That comes from the test file, not from normal documents.

## LibreOffice reasons

| Reason, files read | Verdict | Evidence |
| --- | --- | --- |
| A joined paragraph gets the style of the first: `docx4j-54-writes-word365`, `docx4j-cr043-tracked` | Referee wrong. Settled | Word's reject-all copy of `cr043` gives "C10" the properties of the second paragraph and matches our outline in full. The accepted and rejected copies of `54-writes` agree on the style, and the rejected copy has "BODY19A". |
| List level 0 on reject: `docx4j-25a-bullets` | Referee wrong | The earlier properties say `w:ilvl` 2. |
| Content control: `docx4j-34b-tracked` | Referee wrong | "quick brown" is `w:del` and "Ann" is `w:ins`. LibreOffice keeps "Ann" on reject. |
| Shows hidden text: `docx4j-broken-part-custom`, `openxmlsdk-complex0` | Referee wrong | `w:vanish`, and a TC field that prints nothing. The entries also differ in capitals and in a TITLE field, which the reason does not say. See the Turkish case above. |
| Merges two tables: `docx4j-cr043-base` | **We are wrong. Settled** | See above. |
| A note without a reference: `docx4j-cr043-reject-all` | Referee wrong, reason wrong | Both notes have a reference. LibreOffice puts the text of the second note in the first and leaves the second empty, so the text is not the same. |
| A space inserted and then deleted: `docx4j-manual-redline-2-phase2` | Referee wrong. Settled | Word's accepted copy has "two years." without the space. |
| Tracked cells: `docx4j-revision-mark-table`, `powertools-RP034` | Referee wrong, reason wrong for `RP034` and `RP035` | In the first file LibreOffice leaves the marked cell. In `RP034` and `RP035` it removes whole columns, with cells that nobody changed (5, 6, 8, 9, B, C). |
| Heading 1 as normal text: `libreoffice-StyleRef-DE`, `libreoffice-090716` | Referee tool wrong | In `StyleRef-DE` LibreOffice itself has a heading of level 1. Our outline tool does not know the German style name. LibreOffice agrees with us. In `090716` the style is named "heading 1" and has outline level 1. |
| Custom styles: `libreoffice-fdo78904_fileHang` | Referee tool wrong, reason wrong | The 16 missing paragraphs ("Note", "Important") have `w:framePr`. LibreOffice has all 16, in frames, which our outline tool skips. |
| Small letters for capitals: `libreoffice-fdo79940`, `libreoffice-margins_from_style` | Both defensible | `w:caps` changes how text looks, not the letters in the file. We and Google Docs show the look, LibreOffice gives the letters. |
| Nested floating table: `libreoffice-floattable-nested` | Referee tool wrong | The table is in the cell in the file and in LibreOffice. The outline tool lists it in the cell and once more after it. |
| Notes empty: `libreoffice-ofz20801`, `libreoffice-tdf66496` | Referee tool wrong | The notes hold tables. LibreOffice has the text. The stored outlines are older than a fix in the outline tool; a new run gives the text. |
| Symbols dropped: `powertools-TestDocument`, `libreoffice-tdf129912` | **We are wrong** for the first, both defensible for the second | See Webdings above. In `tdf129912` the symbols are custom note marks. LibreOffice keeps them as the mark of the note, and we show them as text next to the note. |
| Order of notes: `libreoffice-tdf143399` | Both defensible | The outline tool lists footnotes first and then endnotes. We use the order of the references. LibreOffice has no opinion here. |
| Positioned frame left out: `libreoffice-tdf164500`, `openxmlsdk-Comment015` | Referee tool wrong | LibreOffice has "Initiating Coverage" and "Frame story", in frames that the outline tool skips. |
| Page number: `libreoffice-tdf170003` | Referee wrong | The field has `\* ArabicDash`, so "- 2 -" is right. LibreOffice loses the dashes. |
| Table in a field: `libreoffice-tdf171299` | Referee wrong | The cells hold their text in the file. |
| Date worked out again: `openxmlsdk-Document-20cc6b`, `powertools-RP019` | Both defensible | Word also updates a DATE field when it opens a file. The saved date is the better choice for a post, and Google Docs shows it too (E01 in the synthetic test). |
| Checkboxes: `poi-checkboxes` | Referee tool wrong | LibreOffice has the checkboxes and the framed paragraph. The outline tool skips both. |
| Moved table: `powertools-RA001` reject | Referee wrong | LibreOffice keeps a row marked `w:ins` with the text "21" and loses a vertical merge. |
| Tracked merge: `powertools-RP036` | Referee wrong | `w:cellMerge` joins the three cells on accept. |
| Deleted and inserted text both kept: `powertools-RP051-Arabic` | Referee wrong | The runs are in `w:del` and `w:ins`. LibreOffice gives the same text for accept and for reject. |

"Referee tool wrong" counts as "referee wrong". Six of the 18 are faults of the script that turns LibreOffice's result into an outline, not of LibreOffice. The strict LibreOffice number is therefore too low.

**Update after the audit.** The outline script is fixed and all LibreOffice outlines were built again. Each fix was checked in LibreOffice's own document. With the same version of our reader, the strict number went from 552 to 564 of 652: 6 files now match in full and none got worse. The outlines of 12 files changed. These differences stay, and they are LibreOffice's own:

-   `libreoffice-fdo78904_fileHang`: LibreOffice puts a frame that stands before a table inside the first cell of that table (4 places).
-   `libreoffice-tdf164500_framePrBeforeTable2`: LibreOffice puts the frame and a floating table in another order.
-   `libreoffice-090716`: only the capitals differ now.
-   `openxmlsdk-Comment015` and `openxmlsdk-Comment048`: only the order of the notes differs now.

## Our result against Word itself

The development files have nine pairs where Word saved the result of accepting or rejecting everything. Our outline matches Word's in eight. In the ninth, accept on `docx4j-54-writes-word365`, all three programs differ from Word in two places:

-   A heading whose mark is deleted stands before a deleted table (case 6). Word joins "HEAD6A" with the paragraph after the table, as normal text. We, Google Docs and LibreOffice keep a separate heading.
-   A heading whose mark is deleted stands before a content control (case 19). Word does not join them. It keeps two paragraphs and gives the first one the properties of the second. We, Google Docs and LibreOffice join them.

The accepted copy was saved a few hours before the tracked file that we compare it with, so the two may come from slightly different versions. We match Google Docs in both places and Google Docs decides, so these need no change. But "we follow Word" is not true there.
