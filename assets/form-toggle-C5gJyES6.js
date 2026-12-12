import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-Bq6d5iyU.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-emoTrG4y.js";import{a as o,o as s,r as c,t as l}from"./svg-DrugFrd6.js";function UnforwardedFormToggle(e,n){let{className:r,checked:i,id:a,disabled:o,onChange:s=noop,onClick:c,...l}=e,p=t(`components-form-toggle`,r,{"is-checked":i,"is-disabled":o});return(0,u.jsxs)(`span`,{className:p,children:[(0,u.jsx)(`input`,{className:`components-form-toggle__input`,id:a,type:`checkbox`,checked:i,onChange:s,disabled:o,onClick:e=>{e.currentTarget.focus(),c?.(e)},...l,ref:n}),(0,u.jsx)(`span`,{className:`components-form-toggle__track`}),(0,u.jsxs)(`span`,{className:`components-form-toggle__labels`,children:[d,f]}),(0,u.jsx)(`span`,{className:`components-form-toggle__thumb`})]})}var u,noop,d,f,p;function init_form_toggle(){return(init_form_toggle=e((()=>{n(),i(),s(),u=r(),noop=()=>{},d=(0,u.jsx)(o,{className:`components-form-toggle__label components-form-toggle__on-label`,xmlns:`http://www.w3.org/2000/svg`,viewBox:`0 0 8 8`,children:(0,u.jsx)(c,{d:`M4 1.5v5`,fill:`none`,stroke:`currentColor`,strokeLinecap:`round`})}),f=(0,u.jsx)(o,{className:`components-form-toggle__label components-form-toggle__off-label`,xmlns:`http://www.w3.org/2000/svg`,viewBox:`0 0 8 8`,children:(0,u.jsx)(l,{cx:4,cy:4,r:2.5,fill:`none`,stroke:`currentColor`})}),p=(0,a.forwardRef)(UnforwardedFormToggle),p.displayName=`FormToggle`;try{p.__docgenInfo={description:`FormToggle switches a single setting on or off.

\`\`\`jsx
import { FormToggle } from '@wordpress/components';
import { useState } from '@wordpress/element';

const MyFormToggle = () => {
  const [ isChecked, setChecked ] = useState( true );

  return (
    <FormToggle
      checked={ isChecked }
      onChange={ () => setChecked( ( state ) => ! state ) }
    />
  );
};
\`\`\``,displayName:`FormToggle`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/form-toggle/index.tsx`,methods:[],props:{checked:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/form-toggle/types.ts`,name:`TypeLiteral`}],description:`If checked is true the toggle will be checked. If checked is false the
toggle will be unchecked. If no value is passed the toggle will be
unchecked.`,name:`checked`,required:!1,tags:{},type:{name:`boolean`}},disabled:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/form-toggle/types.ts`,name:`TypeLiteral`}],description:`If disabled is true the toggle will be disabled and apply the appropriate
styles.`,name:`disabled`,required:!1,tags:{},type:{name:`boolean`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/form-toggle/types.ts`,name:`TypeLiteral`}],description:`A callback function invoked when the toggle is clicked.`,name:`onChange`,required:!0,tags:{},type:{name:`(event: ChangeEvent<HTMLInputElement, Element>) => void`}}},tags:{}}}catch{}})))()}export{init_form_toggle as n,p as t};