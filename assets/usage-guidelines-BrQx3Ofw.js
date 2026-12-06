import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{g as t,r as n,u as r}from"./blocks-BbTB9PPE.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{i as a,r as o}from"./react-Ed_aC19P.js";import{i as s,n as c,r as l,t as u}from"./usage-guidelines.story-CbhrFhcQ.js";function _createMdxContent(e){let t={a:`a`,code:`code`,h1:`h1`,h2:`h2`,h3:`h3`,li:`li`,p:`p`,strong:`strong`,ul:`ul`,...a(),...e.components};return(0,d.jsxs)(d.Fragment,{children:[(0,d.jsx)(r,{of:s}),`
`,(0,d.jsx)(t.h1,{id:`collapsiblecard-usage-guidelines`,children:`CollapsibleCard usage guidelines`}),`
`,(0,d.jsx)(t.h2,{id:`the-header-is-a-button`,children:`The header is a button`}),`
`,(0,d.jsxs)(t.p,{children:[(0,d.jsx)(t.code,{children:`CollapsibleCard.Header`}),` renders one large button that expands or collapses the card. The header's text is the button's accessible name, and `,(0,d.jsx)(t.code,{children:`CollapsibleCard.HeaderDescription`}),` is its accessible description (`,(0,d.jsx)(t.code,{children:`aria-describedby`}),`). The description is marked `,(0,d.jsx)(t.code,{children:`aria-hidden`}),`, so it is not part of the name.`]}),`
`,(0,d.jsxs)(t.p,{children:[`The header says what the section is, and optionally what state it is in or what it is for. Everything else goes in `,(0,d.jsx)(t.code,{children:`CollapsibleCard.Content`}),`.`]}),`
`,(0,d.jsx)(t.h3,{id:`-dont`,children:`❌ Don't`}),`
`,(0,d.jsxs)(t.ul,{children:[`
`,(0,d.jsxs)(t.li,{children:[(0,d.jsx)(t.strong,{children:`Put interactive elements in the header.`}),` A button can't contain links, buttons, or inputs. This applies to `,(0,d.jsx)(t.code,{children:`HeaderDescription`}),` too. Calling `,(0,d.jsx)(t.code,{children:`stopPropagation()`}),` on a nested link stops the card from toggling, but it still leaves one control inside another.`]}),`
`,(0,d.jsxs)(t.li,{children:[(0,d.jsx)(t.strong,{children:`Put rich content in the header.`}),` The children of a button are `,(0,d.jsx)(t.a,{href:`https://www.w3.org/TR/wai-aria-1.2/#button`,rel:`nofollow`,children:`presentational`}),`, so screen readers may not convey the structure of headings and lists in the header.`]}),`
`,(0,d.jsxs)(t.li,{children:[(0,d.jsx)(t.strong,{children:`Write long headers.`}),` When focus moves to a header, a screen reader may announce both its name and its description. A paragraph on every card in a list is a lot to listen to, so keep the description to one line.`]}),`
`]}),`
`,(0,d.jsx)(t.h3,{id:`-do`,children:`✅ Do`}),`
`,(0,d.jsxs)(t.ul,{children:[`
`,(0,d.jsxs)(t.li,{children:[(0,d.jsx)(t.strong,{children:`Keep the title short.`}),` Use a few words that identify the section.`]}),`
`,(0,d.jsxs)(t.li,{children:[(0,d.jsxs)(t.strong,{children:[`Use `,(0,d.jsx)(t.code,{children:`HeaderDescription`}),` for a short status, value, or purpose.`]}),` For example, an "On" badge, a count, the current value of the main setting, or one line that says what the section is for, which helps people find the right card in a list without opening each one. Keep it static text.`]}),`
`]}),`
`,(0,d.jsx)(n,{of:u}),`
`,(0,d.jsx)(t.h2,{id:`put-explanations-and-links-in-the-content`,children:`Put explanations and links in the content`}),`
`,(0,d.jsxs)(t.p,{children:[`The header can say in one line what the section is for. Anything longer, and any "Learn more" link, goes at the start of `,(0,d.jsx)(t.code,{children:`CollapsibleCard.Content`}),`, where people read it once they open the card.`]}),`
`,(0,d.jsx)(n,{of:c}),`
`,(0,d.jsx)(t.h2,{id:`choose-a-heading-level`,children:`Choose a heading level`}),`
`,(0,d.jsxs)(t.p,{children:[`The header is not a heading by default. In a page with a document outline, pass `,(0,d.jsx)(t.code,{children:`role="heading"`}),` and an `,(0,d.jsx)(t.code,{children:`aria-level`}),` that fits the outline. See the `,(0,d.jsx)(t.a,{href:`?path=/story/design-system-components-collapsiblecard--with-heading`,children:`With heading story`}),`.`]}),`
`,(0,d.jsx)(t.h2,{id:`references`,children:`References`}),`
`,(0,d.jsxs)(t.ul,{children:[`
`,(0,d.jsx)(t.li,{children:(0,d.jsx)(t.a,{href:`https://www.w3.org/WAI/ARIA/apg/patterns/accordion/`,rel:`nofollow`,children:`WAI-ARIA APG: Accordion pattern`})}),`
`,(0,d.jsxs)(t.li,{children:[(0,d.jsxs)(t.a,{href:`https://www.w3.org/TR/wai-aria-1.2/#button`,rel:`nofollow`,children:[`WAI-ARIA 1.2: `,(0,d.jsx)(t.code,{children:`button`}),` role`]}),`, including "Children Presentational: True"`]}),`
`]})]})}function MDXContent(e={}){let{wrapper:t}={...a(),...e.components};return t?(0,d.jsx)(t,{...e,children:(0,d.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var d;function init_usage_guidelines(){return(init_usage_guidelines=e((()=>{d=i(),o(),t(),l()})))()}init_usage_guidelines();export{MDXContent as default};