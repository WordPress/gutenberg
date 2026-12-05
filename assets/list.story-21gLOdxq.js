import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-BYOkPkp7.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-CDawPWGA.js";import{n as o,t as s}from"./use-reduced-motion-CUe75o77.js";import{n as c,t as l}from"./proxy-qVcp-Y6I.js";import{n as u,t as d}from"./AnimatePresence-BgS4jw2T.js";import{n as f,t as p}from"./snackbar-BdGOVgQS.js";function SnackbarList({notices:e,className:n,children:r,onRemove:i}){let s=(0,a.useRef)(null),l=o();n=t(`components-snackbar-list`,n);let removeNotice=e=>()=>i?.(e.id);return(0,m.jsxs)(`div`,{className:n,tabIndex:-1,ref:s,"data-testid":`snackbar-list`,children:[r,(0,m.jsx)(d,{children:e.map(e=>{let{content:t,...n}=e;return(0,m.jsx)(c.div,{layout:!l&&`position`,style:{width:`100%`},initial:`init`,animate:`open`,exit:`exit`,variants:l?void 0:h,children:(0,m.jsx)(`div`,{className:`components-snackbar-list__notice-container`,children:(0,m.jsx)(p,{...n,onRemove:removeNotice(e),listRef:s,children:e.content})})},e.id)})})]})}var m,h;function init_list(){return(init_list=e((()=>{n(),s(),i(),f(),l(),u(),m=r(),h={init:{height:0,opacity:0},open:{height:`auto`,opacity:1,transition:{height:{type:`tween`,duration:.3,ease:[0,0,.2,1]},opacity:{type:`tween`,duration:.25,delay:.05,ease:[0,0,.2,1]}}},exit:{opacity:0,transition:{type:`tween`,duration:.1,ease:[0,0,.2,1]}}};try{SnackbarList.__docgenInfo={description:`Renders a list of notices.

\`\`\`jsx
const MySnackbarListNotice = () => (
  <SnackbarList
    notices={ notices }
    onRemove={ removeNotice }
  />
);
\`\`\``,displayName:`SnackbarList`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/snackbar/list.tsx`,methods:[],props:{notices:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/snackbar/types.ts`,name:`TypeLiteral`}],description:``,name:`notices`,required:!0,tags:{},type:{name:`(Omit<SnackbarProps, "children"> & { id: string; content: string; })[]`}},onRemove:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/snackbar/types.ts`,name:`TypeLiteral`}],description:``,name:`onRemove`,required:!0,tags:{},type:{name:`(id: string) => void`}},as:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/context/wordpress-component.ts`,name:`TypeLiteral`}],description:`The HTML element or React component to render the component as.`,name:`as`,required:!1,tags:{},type:{name:`keyof IntrinsicElements | JSXElementConstructor<any>`}}},tags:{}}}catch{}})))()}var g,_,Default;function init_list_story(){return(init_list_story=e((()=>{i(),init_list(),g=r(),_={title:`Components/@wordpress-components/Feedback/SnackbarList`,id:`components-snackbarlist`,component:SnackbarList,argTypes:{as:{control:!1},onRemove:{action:`onRemove`,control:!1}},parameters:{a11y:{test:`todo`},controls:{expanded:!0},docs:{canvas:{sourceState:`shown`}}}},Default=({children:e,notices:t,...n})=>{let[r,i]=(0,a.useState)(t),onRemove=e=>{let t=r.findIndex(t=>t.id===e);t>-1&&i([...r.slice(0,t),...r.slice(t+1)])};return(0,g.jsx)(SnackbarList,{...n,notices:r,onRemove,children:e})},Default.args={children:`Use SnackbarList to communicate multiple low priority, non-interruptive messages to the user.`,notices:[{id:`SAVE_POST_NOTICE_ID_1`,spokenMessage:`Post published.`,actions:[{label:`View Post`,url:`https://example.com/?p=522`}],content:`Post published.`,explicitDismiss:!1},{id:`SAVE_POST_NOTICE_ID_2`,spokenMessage:`Post updated`,actions:[{label:`View Post`,url:`https://example.com/?p=522`}],content:`Post updated.`,explicitDismiss:!1},{id:`global1`,spokenMessage:`All content copied.`,actions:[],content:`All content copied.`,explicitDismiss:!1}]},Default.parameters={...Default.parameters,docs:{...Default.parameters?.docs,source:{originalSource:`({
  children,
  notices: noticesProp,
  ...props
}) => {
  const [notices, setNotices] = useState(noticesProp);
  const onRemove = (id: string) => {
    const matchIndex = notices.findIndex(n => n.id === id);
    if (matchIndex > -1) {
      setNotices([...notices.slice(0, matchIndex), ...notices.slice(matchIndex + 1)]);
    }
  };
  return <SnackbarList {...props} notices={notices} onRemove={onRemove}>
            {children}
        </SnackbarList>;
}`,...Default.parameters?.docs?.source}}}})))()}init_list_story();export{Default,_ as default};