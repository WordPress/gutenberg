import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,c as n,l as r,x as i}from"./iframe-BYOkPkp7.js";import{t as a}from"./jsx-runtime-tVL-isdW.js";import{n as o,t as s}from"./react-CDawPWGA.js";import{i as c,o as l}from"./useRenderElement-DnBcXoGB.js";import{n as u,t as d}from"./useRender-CtcEztG4.js";import{Nc as f,n as p}from"./build-module-ChMEDQms.js";import{n as m,t as h}from"./global-css-defense.module-B0iPPYik.js";import{n as g,t as _}from"./icon-CaXx7OHg.js";import{n as v,t as y}from"./text-DGTZ7N4V.js";import{a as b,c as x,i as S,o as C,r as w,s as T}from"./title-Bf_mn3j4.js";import{a as E,i as D,n as O,o as k,r as A,t as j}from"./trigger-CQKzYaDa.js";var M,N;function init_root(){return(init_root=e((()=>{o(),x(),D(),M=a(),N=(0,s.forwardRef)(function CollapsibleCardRoot({render:e,...t},n){return(0,M.jsx)(A,{ref:n,render:(0,M.jsx)(T,{render:e}),...t})});try{N.__docgenInfo={description:`A card that can be expanded and collapsed. When collapsed, only the
header is visible.

\`\`\`jsx
import { CollapsibleCard, Card } from '@wordpress/ui';

function MyComponent() {
	return (
		<CollapsibleCard.Root defaultOpen>
			<CollapsibleCard.Header>
				<Card.Title>Heading</Card.Title>
			</CollapsibleCard.Header>
			<CollapsibleCard.Content>
				<p>Collapsible content here.</p>
			</CollapsibleCard.Content>
		</CollapsibleCard.Root>
	);
}
\`\`\``,displayName:`Root`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/collapsible-card/root.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`}],description:"The content to be rendered inside the collapsible card.\nShould include `CollapsibleCard.Header` and `CollapsibleCard.Content`.",name:`children`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`},required:!1,tags:{},type:{name:`ReactNode`}},open:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`}],description:`Whether the collapsible panel is currently open (controlled).

To render an uncontrolled collapsible card, use \`defaultOpen\` instead.`,name:`open`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`},required:!1,tags:{},type:{name:`boolean`}},defaultOpen:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`}],description:`Whether the collapsible panel is initially open (uncontrolled).`,name:`defaultOpen`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`},required:!1,tags:{},type:{name:`boolean`}},onOpenChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`}],description:`Event handler called when the panel is opened or closed.`,name:`onOpenChange`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`},required:!1,tags:{},type:{name:`((open: boolean) => void)`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`}],description:`Whether the component should ignore user interaction.`,name:`disabled`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`RootProps`},required:!1,tags:{},type:{name:`boolean`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS class name to apply to the element.`,name:`className`,required:!1,tags:{},type:{name:`string`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS style to apply to the element.`,name:`style`,required:!1,tags:{},type:{name:`CSSProperties`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}}},tags:{}}}catch{}})))()}var P,F,I;function init_style_module(){return(init_style_module=e((()=>{P=`_header_ulnhb_118`,F=`_content_ulnhb_162`,I={"heading-wrapper":`_heading-wrapper_ulnhb_109`,"header-content":`_header-content_ulnhb_118`,"header-description":`_header-description_ulnhb_122`,"header-trigger-positioner":`_header-trigger-positioner_ulnhb_125`,"header-trigger-wrapper":`_header-trigger-wrapper_ulnhb_134`,header:P,"header-trigger":`_header-trigger_ulnhb_125`,content:F,"overflow-visible":`_overflow-visible_ulnhb_171`,"content-inner":`_content-inner_ulnhb_187`}})))()}var L;function init_context(){return(init_context=e((()=>{o(),L=(0,s.createContext)(null)})))()}var R,z;function init_header(){return(init_header=e((()=>{c(),d(),i(),n(),o(),p(),C(),O(),g(),init_style_module(),m(),init_context(),R=a(),z=(0,s.forwardRef)(function CollapsibleCardHeader({children:e,className:n,render:i,"aria-describedby":a,...o},c){let[d,p]=(0,s.useState)([]),[m,g]=(0,s.useState)([]),v=(0,s.useRef)(null),y=(0,s.useCallback)(e=>(p(t=>t.includes(e)?t:[...t,e]),()=>{p(t=>t.filter(t=>t!==e))}),[]),x=(0,s.useMemo)(()=>({registerDescriptionId:y}),[y]);r(()=>{let e=new Set(d),t=Array.from(v.current?.querySelectorAll(`[id]`)??[]).map(e=>e.id).filter(t=>e.has(t));g(e=>e.length===t.length&&e.every((e,n)=>e===t[n])?e:t)});let S=Array.from(new Set([...a?.split(/\s+/).filter(Boolean)??[],...m])).join(` `)||void 0;return u({defaultTagName:`div`,render:i,ref:c,props:l(o,{className:t(h.heading,I[`heading-wrapper`],n),children:(0,R.jsx)(L.Provider,{value:x,children:(0,R.jsxs)(j,{className:I.header,render:(0,R.jsx)(b,{}),nativeButton:!1,"aria-describedby":S,children:[(0,R.jsx)(`div`,{ref:v,className:I[`header-content`],children:e}),(0,R.jsx)(`div`,{className:t(I[`header-trigger-positioner`]),children:(0,R.jsx)(`div`,{className:t(I[`header-trigger-wrapper`],h.div),children:(0,R.jsx)(_,{icon:f,className:I[`header-trigger`]})})})]})})})})});try{z.__docgenInfo={description:`The header of a collapsible card. Always visible, and acts as the
toggle trigger — clicking anywhere on it expands or collapses the
card's content.

Defaults to a \`<div>\` wrapper around the trigger. Since the right heading
level depends on the surrounding document outline, the consumer is
expected to opt in to heading semantics. Pass \`role="heading"\` and
\`aria-level\` (e.g. \`role="heading" aria-level={ 2 }\`) to expose the
wrapper as a heading around the trigger, following the W3C APG accordion
pattern (heading wraps button). Avoid rendering the wrapper as a native
\`<h1>\`–\`<h6>\` element: the trigger is a \`<div>\`, which a native heading
can't contain.

The trigger is a button. Its text content is the button's accessible
name, and any \`CollapsibleCard.HeaderDescription\` is its accessible
description. As a result:

- Don't place interactive elements (links, buttons, inputs) in the header.
  A button can't contain them, and stopping event propagation doesn't
  change that.
- Don't place rich content (headings, lists, paragraphs) in the header.
  A button's children are presentational, so assistive technologies may
  not convey their structure.
- Keep it short. When the header receives focus, a screen reader may
  announce both its name and its description.

Use the header to say what the section is, and optionally what state it is
in or what it is for.
Place everything else, including links and full-bleed media, in
\`CollapsibleCard.Content\`.`,displayName:`Header`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/collapsible-card/header.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`HeaderProps`}],description:`The content to be rendered inside the header, usually a \`Card.Title\`
and an optional \`CollapsibleCard.HeaderDescription\`.

The header is a button. Don't place interactive elements or rich
content in it.`,name:`children`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`HeaderProps`},required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS class name to apply to the element.`,name:`className`,required:!1,tags:{},type:{name:`string`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS style to apply to the element.`,name:`style`,required:!1,tags:{},type:{name:`CSSProperties`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}}},tags:{}}}catch{}})))()}var B,V,H;function init_header_description(){return(init_header_description=e((()=>{i(),o(),init_context(),v(),init_style_module(),B=a(),V=(0,B.jsx)(`div`,{}),H=(0,s.forwardRef)(function CollapsibleCardHeaderDescription({children:e,className:n,id:r,render:i=V,...a},o){let c=(0,s.useId)(),l=r??c,u=(0,s.useContext)(L);return(0,s.useEffect)(()=>u?.registerDescriptionId(l),[u,l]),(0,B.jsx)(y,{ref:o,variant:`body-md`,render:i,id:l,"aria-hidden":`true`,className:t(I[`header-description`],n),...a,children:e})});try{H.__docgenInfo={description:`Secondary content placed in the collapsible card header that describes
the trigger button via \`aria-describedby\`. Use it for a short status or
summary value, such as a badge or "3 items configured", or for one line
that says what the section is for.

Must be rendered inside \`CollapsibleCard.Header\`.

The content is visually rendered but marked \`aria-hidden\` so that
assistive technologies consume it only through the \`aria-describedby\`
relationship on the trigger, avoiding double announcements.

Don't place interactive elements (links, buttons, inputs) or rich content
in the description, since it is part of the header's button. Place
longer explanations and links at the start of \`CollapsibleCard.Content\`.`,displayName:`HeaderDescription`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/collapsible-card/header-description.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`HeaderDescriptionProps`}],description:`Secondary content that describes the header trigger via
\`aria-describedby\`. Rendered visually but marked \`aria-hidden\`
so assistive technologies consume it only through the description
relationship, avoiding double announcements.

Keep it to a short status, a value, or one line that says what the
section is for. Don't place interactive elements or rich content in
it, since the entire header is a button.`,name:`children`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`HeaderDescriptionProps`},required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS class name to apply to the element.`,name:`className`,required:!1,tags:{},type:{name:`string`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS style to apply to the element.`,name:`style`,required:!1,tags:{},type:{name:`CSSProperties`}},render:{defaultValue:{value:`<div />`},declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}}},tags:{}}}catch{}})))()}var U,W;function init_content(){return(init_content=e((()=>{o(),i(),S(),k(),init_style_module(),U=a(),W=(0,s.forwardRef)(function CollapsibleCardContent({className:e,render:n,children:r,hiddenUntilFound:i=!0,...a},o){return(0,U.jsx)(E,{ref:o,className:n=>t(I.content,n.open&&n.transitionStatus===`idle`&&I[`overflow-visible`],e),hiddenUntilFound:i,...a,children:(0,U.jsx)(w,{className:I[`content-inner`],render:n,children:r})})});try{W.__docgenInfo={description:`The collapsible content area of the card. Hidden when collapsed,
visible when expanded.`,displayName:`Content`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/collapsible-card/content.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`ContentProps`}],description:`The content to be rendered inside the collapsible content area.`,name:`children`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`ContentProps`},required:!1,tags:{},type:{name:`ReactNode`}},hiddenUntilFound:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`ContentProps`}],description:'Allows the browser’s built-in page search to find and expand the panel contents.\n\nOverrides the `keepMounted` prop and uses `hidden="until-found"`\nto hide the element without removing it from the DOM.',name:`hiddenUntilFound`,parent:{fileName:`gutenberg/packages/ui/src/collapsible-card/types.ts`,name:`ContentProps`},required:!1,tags:{},type:{name:`boolean`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS class name to apply to the element.`,name:`className`,required:!1,tags:{},type:{name:`string`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS style to apply to the element.`,name:`style`,required:!1,tags:{},type:{name:`CSSProperties`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}}},tags:{}}}catch{}})))()}export{z as a,init_root as c,init_header_description as i,init_content as n,init_header as o,H as r,N as s,W as t};