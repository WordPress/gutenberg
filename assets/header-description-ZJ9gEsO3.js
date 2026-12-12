import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-Bq6d5iyU.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-emoTrG4y.js";import{n as o,t as s}from"./text-Bxm6w816.js";import{a as c,c as l,o as u,s as d}from"./content-tqTd4nkU.js";var f,p,m;function init_header_description(){return(init_header_description=e((()=>{n(),i(),u(),o(),d(),f=r(),p=(0,f.jsx)(`div`,{}),m=(0,a.forwardRef)(function CollapsibleCardHeaderDescription({children:e,className:n,id:r,render:i=p,...o},u){let d=(0,a.useId)(),m=r??d,h=(0,a.useContext)(c);return(0,a.useEffect)(()=>h?.registerDescriptionId(m),[h,m]),(0,f.jsx)(s,{ref:u,variant:`body-md`,render:i,id:m,"aria-hidden":`true`,className:t(l[`header-description`],n),...o,children:e})});try{m.__docgenInfo={description:`Secondary content placed in the collapsible card header that describes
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
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}}},tags:{}}}catch{}})))()}export{init_header_description as n,m as t};