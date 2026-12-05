import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-BYOkPkp7.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-CDawPWGA.js";import{n as o,t as s}from"./build-module-fhLTZza2.js";import{n as c,t as l}from"./component-B0qEYvME.js";import{n as u,t as d}from"./select-control-Cri_7M6W.js";import{n as f,t as p}from"./text-control-DVzYOS-w.js";import{n as m,t as h}from"./textarea-control-B7ZVSuyB.js";var g;function init_context(){return(init_context=e((()=>{i(),g=(0,a.createContext)(!1),g.displayName=`DisabledContext`})))()}var _,v;function init_style_module(){return(init_style_module=e((()=>{_=`_disabled_1kaze_1`,v={disabled:_}})))()}function Disabled({className:e,children:n,isDisabled:r=!0,...i}){return(0,y.jsx)(x,{value:r,children:(0,y.jsx)(`div`,{inert:s(r),className:t(e,r&&[v.disabled,`components-disabled`])||void 0,...i,children:n})})}var y,b,x;function init_disabled(){return(init_disabled=e((()=>{n(),o(),init_context(),init_style_module(),y=r(),{Consumer:b,Provider:x}=g,Disabled.Context=g,Disabled.Consumer=b;try{Disabled.__docgenInfo={description:`\`Disabled\` is a component which disables descendant tabbable elements and
prevents pointer interaction.

_Note: this component may not behave as expected in browsers that don't
support the \`inert\` HTML attribute. We recommend adding the official WICG
polyfill when using this component in your project._`,displayName:`Disabled`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/disabled/index.tsx`,methods:[],props:{isDisabled:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/disabled/types.ts`,name:`DisabledProps`}],description:`Whether to disable all the descendant fields.`,name:`isDisabled`,parent:{fileName:`gutenberg/packages/components/src/disabled/types.ts`,name:`DisabledProps`},required:!1,tags:{},type:{name:`boolean`}},children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/disabled/types.ts`,name:`DisabledProps`}],description:`The children elements.`,name:`children`,parent:{fileName:`gutenberg/packages/components/src/disabled/types.ts`,name:`DisabledProps`},required:!0,tags:{},type:{name:`ReactNode`}},as:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/context/wordpress-component.ts`,name:`TypeLiteral`}],description:`The HTML element or React component to render the component as.`,name:`as`,required:!1,tags:{},type:{name:`keyof IntrinsicElements | JSXElementConstructor<any>`}}},tags:{see:`https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/inert

\`\`\`jsx
import { Button, Disabled, TextControl } from '@wordpress/components';
import { useState } from '@wordpress/element';

const MyDisabled = () => {
const [ isDisabled, setIsDisabled ] = useState( true );

let input = (
<TextControl
label="Input"
onChange={ () => {} }
/>
);
if ( isDisabled ) {
input = <Disabled>{ input }</Disabled>;
}

const toggleDisabled = () => {
setIsDisabled( ( state ) => ! state );
};

return (
<div>
{ input }
<Button variant="primary" onClick={ toggleDisabled }>
Toggle Disabled
</Button>
</div>
);
};
\`\`\``}}}catch{}})))()}var S,C,Form,Default,ContentEditable;function init_index_story(){return(init_index_story=e((()=>{i(),init_disabled(),u(),f(),m(),c(),S=r(),C={tags:[`manifest`],title:`Components/@wordpress-components/Utilities/Disabled`,id:`components-disabled`,component:Disabled,argTypes:{as:{control:!1},children:{control:!1}},parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`shown`}},componentStatus:{status:`recommended`,whereUsed:`global`}}},Form=()=>{let[e,t]=(0,a.useState)(``),[n,r]=(0,a.useState)(``);return(0,S.jsxs)(l,{children:[(0,S.jsx)(p,{label:`Text Control`,value:e,onChange:t}),(0,S.jsx)(h,{label:`TextArea Control`,value:n,onChange:r}),(0,S.jsx)(d,{label:`Select Control`,onChange:()=>{},options:[{value:``,label:`Select an option`,disabled:!0},{value:`a`,label:`Option A`},{value:`b`,label:`Option B`},{value:`c`,label:`Option C`}]})]})},Default=e=>(0,S.jsx)(Disabled,{...e,children:(0,S.jsx)(Form,{})}),Default.args={isDisabled:!0},ContentEditable=e=>(0,S.jsx)(Disabled,{...e,children:(0,S.jsx)(`div`,{contentEditable:!0,tabIndex:0,suppressContentEditableWarning:!0,children:`contentEditable`})}),ContentEditable.args={isDisabled:!0},Default.parameters={...Default.parameters,docs:{...Default.parameters?.docs,source:{originalSource:`args => {
  return <Disabled {...args}>
            <Form />
        </Disabled>;
}`,...Default.parameters?.docs?.source}}},ContentEditable.parameters={...ContentEditable.parameters,docs:{...ContentEditable.parameters?.docs,source:{originalSource:`args => {
  return <Disabled {...args}>
            <div contentEditable tabIndex={0} suppressContentEditableWarning>
                contentEditable
            </div>
        </Disabled>;
}`,...ContentEditable.parameters?.docs?.source}}}})))()}init_index_story();export{ContentEditable,Default,C as default};