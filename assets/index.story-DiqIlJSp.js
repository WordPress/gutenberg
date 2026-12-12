import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{t}from"./jsx-runtime-tVL-isdW.js";import{n,t as r}from"./react-emoTrG4y.js";import{n as i,t as a}from"./visually-hidden-xrFA5F1_.js";import{n as o,t as s}from"./text-Bxm6w816.js";var c,l,u,d,f;function init_index_story(){return(init_index_story=e((()=>{n(),i(),o(),c=t(),l={tags:[`manifest`],title:`Components/@wordpress-ui/VisuallyHidden`,id:`design-system-components-visuallyhidden`,component:a,parameters:{componentStatus:{status:`recommended`,whereUsed:`global`}}},u={render:()=>(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)(a,{children:`This should not show.`}),(0,c.jsxs)(`div`,{children:[`This text will `,(0,c.jsx)(a,{children:`but not inline `}),`always show.`]})]})},d={render:function WithCustomElementStory(){let e=(0,r.useId)();return(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)(a,{render:(0,c.jsx)(`label`,{htmlFor:e}),children:`Accessible label`}),(0,c.jsx)(`input`,{id:e,placeholder:`This input has a visually hidden label`})]})}},f={render:()=>(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)(a,{render:(0,c.jsx)(s,{render:(0,c.jsx)(`h2`,{})}),children:`Section heading`}),(0,c.jsx)(s,{render:(0,c.jsx)(`p`,{}),children:`A screen reader announces the heading before this paragraph.`})]})};try{d.__docgenInfo={description:"Use the `render` prop to change the underlying HTML element.\nBy default, `VisuallyHidden` renders a `<div>`. Here it renders\na `<label>` instead, keeping the native label–input association\nwhile hiding the label text visually.",displayName:`WithCustomElement`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/visually-hidden/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{f.__docgenInfo={description:"To hide another component that supports the `render` prop, keep\n`VisuallyHidden` as the host and pass the other component to `render`.\nHere, `Text` keeps its `<h2>` element, and `VisuallyHidden` only adds its\nhiding styles.",displayName:`WithComponent`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/visually-hidden/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  render: () => <>
            <VisuallyHidden>This should not show.</VisuallyHidden>
            <div>
                This text will <VisuallyHidden>but not inline </VisuallyHidden>
                always show.
            </div>
        </>
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  render: function WithCustomElementStory() {
    const inputId = useId();
    return <>
                {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
                <VisuallyHidden render={<label htmlFor={inputId} />}>
                    Accessible label
                </VisuallyHidden>
                <input id={inputId} placeholder="This input has a visually hidden label" />
            </>;
  }
}`,...d.parameters?.docs?.source},description:{story:"Use the `render` prop to change the underlying HTML element.\nBy default, `VisuallyHidden` renders a `<div>`. Here it renders\na `<label>` instead, keeping the native label–input association\nwhile hiding the label text visually.",...d.parameters?.docs?.description}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  render: () => <>
            <VisuallyHidden render={<Text render={<h2 />} />}>
                Section heading
            </VisuallyHidden>
            <Text render={<p />}>
                A screen reader announces the heading before this paragraph.
            </Text>
        </>
}`,...f.parameters?.docs?.source},description:{story:"To hide another component that supports the `render` prop, keep\n`VisuallyHidden` as the host and pass the other component to `render`.\nHere, `Text` keeps its `<h2>` element, and `VisuallyHidden` only adds its\nhiding styles.",...f.parameters?.docs?.description}}}})))()}init_index_story();export{u as Default,f as WithComponent,d as WithCustomElement,l as default};