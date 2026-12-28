"""Writes sample.docx: a made-up contract that holds the hard cases of tracked changes."""
import sys, zipfile
W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"'
n = [100]
D = {'Dana Whitfield': '2026-11-03T09:14:00Z', 'Marcus Oyelaran': '2026-11-04T16:40:00Z', 'Priya Raman': '2026-11-05T11:02:00Z'}
DW, MO, PR = D
def rev(tag, who, body='', close=True):
    n[0] += 1
    a = f'<w:{tag} w:id="{n[0]}" w:author="{who}" w:date="{D[who]}"'
    return a + (f'>{body}</w:{tag}>' if body else '/>')
def t(s, pr=''): return f'<w:r>{"<w:rPr>"+pr+"</w:rPr>" if pr else ""}<w:t xml:space="preserve">{s}</w:t></w:r>'
def dt(s): return f'<w:r><w:delText xml:space="preserve">{s}</w:delText></w:r>'
def ins(who, s, pr=''): return rev('ins', who, t(s, pr))
def dele(who, s): return rev('del', who, dt(s))
def p(body, style='', mark='', ppr=''):
    s = f'<w:pStyle w:val="{style}"/>' if style else ''
    m = f'<w:rPr>{mark}</w:rPr>' if mark else ''
    return f'<w:p><w:pPr>{s}{ppr}{m}</w:pPr>{body}</w:p>'
def cs(i): return f'<w:commentRangeStart w:id="{i}"/>'
def ce(i): return f'<w:commentRangeEnd w:id="{i}"/><w:r><w:commentReference w:id="{i}"/></w:r>'
num = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'
def cell(b): return f'<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>{p(b)}</w:tc>'
def row(cells, pr=''): return f'<w:tr>{"<w:trPr>"+pr+"</w:trPr>" if pr else ""}{"".join(cell(c) for c in cells)}</w:tr>'
body = ''.join([
 p(t('Freelance Photography Agreement'), 'Title'),
 p(t('This agreement is between Harbor Street Press (the “Publisher”) and the photographer named below. It starts on ') + dele(DW, '1 December 2026') + ins(DW, '15 January 2027') + t(' and runs for twelve months.')),
 p(t('1. Fees'), 'Heading2'),
 p(cs(0) + t('The Publisher pays ') + dele(DW, '$500') + ins(DW, '$700') + t(' for each assignment') + ce(0) + ins(MO, ', plus reasonable travel ' ) + rev('ins', MO, rev('del', PR, dt('and accommodation '))) + ins(MO, 'costs agreed in writing') + t('. Payment is due ') + f'<w:r><w:rPr><w:b/>{rev("rPrChange", PR, "<w:rPr/>")}</w:rPr><w:t>within 30 days</w:t></w:r>' + t(' of the invoice.') + '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="2"/></w:r>'),
 '<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>',
 row([t('Assignment'), t('Fee'), t('Delivery')], '<w:tblHeader/>'),
 row([t('Half day'), dele(DW, '$500') + ins(DW, '$700'), t('3 days')]),
 row([dele(MO, 'Rush'), dele(MO, '$900'), dele(MO, '24 hours')], rev('del', MO)),
 row([ins(PR, 'Full day'), ins(PR, '$1,250'), ins(PR, '5 days')], rev('ins', PR)),
 '</w:tbl>',
 p(t('2. Rights'), 'Heading2'),
 p(t('The photographer keeps the copyright. '), '', rev('ins', PR)),
 p(t('The Publisher may use each picture ') + cs(1) + t('in print and online') + ce(1) + t(' for two years.')),
 p(dele(MO, 'The Publisher may also license pictures to partners without further payment.'), '', rev('del', MO)),
 p(ins(DW, 'Any other use needs the photographer’s written consent.'), '', rev('ins', DW)),
 p(t('3. What the photographer delivers'), 'Heading2'),
 p(t('Edited files at full resolution'), 'ListParagraph', '', num),
 p(t('Captions with names, ') + ins(PR, 'pronouns, ') + t('places and dates'), 'ListParagraph', '', num),
 p(ins(MO, 'Signed releases for anyone under 18'), 'ListParagraph', rev('ins', MO), num),
 p(t('4. Ending the agreement'), 'Heading2'),
 p(t('Either side may end this agreement with thirty days’ notice.'), '', rev('del', DW)),
 p(t(' Work already delivered is still paid for.')),
 '<w:sectPr><w:headerReference w:type="default" r:id="rId6"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>'])
def comment(i, who, ini, s, pid): return f'<w:comment w:id="{i}" w:author="{who}" w:date="{D[who]}" w:initials="{ini}"><w:p w14:paraId="{pid}"><w:r><w:t>{s}</w:t></w:r></w:p></w:comment>'
body = body.replace('<w:commentReference w:id="0"/></w:r>', '<w:commentReference w:id="0"/></w:r><w:r><w:commentReference w:id="2"/></w:r>', 1)
X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
O = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
def style(i, name, extra='', ppr='', rpr=''): return f'<w:style w:type="paragraph" w:styleId="{i}"{extra}><w:name w:val="{name}"/><w:pPr>{ppr}</w:pPr><w:rPr>{rpr}</w:rPr></w:style>'
parts = {
 '[Content_Types].xml': f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="{O}document.main+xml"/>' + ''.join(f'<Override PartName="/word/{a}.xml" ContentType="{O}{b}+xml"/>' for a, b in [('styles','styles'),('numbering','numbering'),('footnotes','footnotes'),('comments','comments'),('commentsExtended','commentsExtended'),('header1','header')]) + '</Types>',
 '_rels/.rels': f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{R}officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml': f'<w:document {W}><w:body>{body}</w:body></w:document>',
 'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i}" Type="{ty}" Target="{ta}"/>' for i, ty, ta in [(1,R+'styles','styles.xml'),(2,R+'numbering','numbering.xml'),(3,R+'footnotes','footnotes.xml'),(4,R+'comments','comments.xml'),(5,'http://schemas.microsoft.com/office/2011/relationships/commentsExtended','commentsExtended.xml'),(6,R+'header','header1.xml')]) + '</Relationships>',
 'word/styles.xml': f'<w:styles {W}>' + style('Normal','Normal',' w:default="1"','<w:spacing w:after="160"/>','<w:sz w:val="22"/>') + style('Title','Title','','<w:spacing w:after="240"/>','<w:b/><w:sz w:val="44"/>') + style('Heading2','heading 2','','<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>','<w:b/><w:sz w:val="28"/>') + style('ListParagraph','List Paragraph','','<w:ind w:left="720"/>') + '</w:styles>',
 'word/numbering.xml': f'<w:numbering {W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>',
 'word/footnotes.xml': f'<w:footnotes {W}><w:footnote w:type="separator" w:id="0"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="1"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote><w:footnote w:id="2"><w:p><w:r><w:footnoteRef/></w:r>{t(" Late payment adds ")}{dele(DW, "2%")}{ins(DW, "1.5%")}{t(" a month.")}</w:p></w:footnote></w:footnotes>',
 'word/comments.xml': f'<w:comments {W}>' + comment(0, MO, 'MO', 'Finance approved the higher rate on Tuesday.', '1A000001') + comment(1, PR, 'PR', 'Does this cover the newsletter?', '1A000002') + comment(2, PR, 'PR', 'Good, then this can go.', '1A000003') + '</w:comments>',
 'word/commentsExtended.xml': f'<w15:commentsEx {W}><w15:commentEx w15:paraId="1A000001" w15:done="0"/><w15:commentEx w15:paraId="1A000002" w15:done="0"/><w15:commentEx w15:paraId="1A000003" w15:paraIdParent="1A000001" w15:done="0"/></w15:commentsEx>',
 'word/header1.xml': f'<w:hdr {W}><w:p><w:r><w:t>Harbor Street Press — draft for review</w:t></w:r></w:p></w:hdr>',
}
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:
    for k, v in parts.items(): z.writestr(zipfile.ZipInfo(k, (2026, 11, 5, 12, 0, 0)), X + v)
