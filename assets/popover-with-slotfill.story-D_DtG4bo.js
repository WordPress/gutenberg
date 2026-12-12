import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{t}from"./jsx-runtime-tVL-isdW.js";import{n,t as r}from"./react-emoTrG4y.js";import{r as i,t as a}from"./react-platform-BacPjnq4.js";import{a as o,c as s,d as c,f as l,i as u,l as d,n as f,o as p,r as m,s as h,t as g,u as _}from"./trigger-aybmSEHW.js";import{i as v,n as y,r as b,t as x}from"./description-DOSdibU-.js";import{i as S,n as C,t as w}from"./slot-fill-Cqg2TBiQ.js";function IframePortal({children:e,iframeRef:t,...n}){let[i,o]=(0,r.useState)(null);return(0,T.jsx)(`iframe`,{title:`Iframe`,...n,ref:t,srcDoc:`<!doctype html><html><body></body></html>`,onLoad:e=>{o(e.currentTarget.contentDocument?.body??null)},children:i&&a(e,i)})}var T,E,D;function init_popover_with_slotfill_story(){return(init_popover_with_slotfill_story=e((()=>{i(),n(),S(),p(),f(),s(),l(),_(),v(),u(),y(),T=t(),E={title:`Playground/Debug fixtures/Popover with SlotFill`,component:o},D={args:{defaultOpen:!0},argTypes:{defaultOpen:{control:!1}},render:function Render({children:e,...t}){let[n,i]=(0,r.useState)(null),[a,s]=(0,r.useState)(null);return(0,T.jsxs)(w,{children:[(0,T.jsx)(C,{name:`popover-container`,bubblesVirtually:!0,ref:i}),(0,T.jsx)(IframePortal,{iframeRef:s,style:{width:`100%`,height:400,border:0,outline:`1px solid purple`},children:(0,T.jsx)(`div`,{style:{height:`200vh`,paddingTop:`10vh`},children:(0,T.jsx)(`div`,{style:{maxWidth:200,marginTop:100,marginInline:`auto`},children:(0,T.jsxs)(o,{...t,children:[(0,T.jsx)(g,{style:{padding:8,background:`salmon`},children:`Popover's anchor (inside iframe)`}),(0,T.jsxs)(h,{portal:(0,T.jsx)(c,{container:n??void 0}),positioner:(0,T.jsx)(d,{collisionBoundary:a??void 0}),children:[(0,T.jsx)(b,{}),(0,T.jsx)(m,{style:{marginBottom:`var(--wpds-dimension-gap-xs, 4px)`},children:`Cross-Iframe (SlotFill)`}),(0,T.jsx)(x,{children:"This popup renders in the parent document via a `Slot` from `@wordpress/components`."})]})]})})})})]})}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    defaultOpen: true
  },
  argTypes: {
    defaultOpen: {
      control: false
    }
  },
  render: function Render({
    children: _children,
    ...args
  }) {
    const [slotNode, setSlotNode] = useState(null);
    const [iframeBoundary, setIframeBoundary] = useState<HTMLIFrameElement | null>(null);
    return <SlotFillProvider>
                <Slot name="popover-container" bubblesVirtually ref={setSlotNode} />
                <IframePortal iframeRef={setIframeBoundary} style={{
        width: '100%',
        height: 400,
        border: 0,
        outline: '1px solid purple'
      }}>
                    <div style={{
          height: '200vh',
          paddingTop: '10vh'
        }}>
                        <div style={{
            maxWidth: 200,
            marginTop: 100,
            marginInline: 'auto'
          }}>
                            <Popover.Root {...args}>
                                <Popover.Trigger style={{
                padding: 8,
                background: 'salmon'
              }}>
                                    Popover&apos;s anchor (inside iframe)
                                </Popover.Trigger>
                                <Popover.Popup portal={<Popover.Portal container={slotNode ?? undefined} />} positioner={<Popover.Positioner collisionBoundary={iframeBoundary ?? undefined} />}>
                                    <Popover.Arrow />
                                    <Popover.Title style={{
                  marginBottom: 'var(--wpds-dimension-gap-xs)'
                }}>
                                        Cross-Iframe (SlotFill)
                                    </Popover.Title>
                                    <Popover.Description>
                                        This popup renders in the parent
                                        document via a \`Slot\` from
                                        \`@wordpress/components\`.
                                    </Popover.Description>
                                </Popover.Popup>
                            </Popover.Root>
                        </div>
                    </div>
                </IframePortal>
            </SlotFillProvider>;
  }
}`,...D.parameters?.docs?.source}}}})))()}init_popover_with_slotfill_story();export{D as CrossIframeWithSlotFill,E as default};