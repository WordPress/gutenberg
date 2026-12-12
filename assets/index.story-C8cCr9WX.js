import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-Bq6d5iyU.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-emoTrG4y.js";import{n as o}from"./build-module-D8iqsAzz.js";import{t as s}from"./data-transfer-5Qvk9imK.js";import{n as c,t as l}from"./build-module-Csocv6Su.js";import{n as u,t as d}from"./use-drop-zone-CmeR2WLQ.js";import{Gl as f,Oi as p,f as m,n as h}from"./build-module-BCoAT52S.js";function DropZoneComponent({className:e,icon:n=m,label:r,onFilesDrop:i,onHTMLDrop:o,onDrop:l,isEligible:d=()=>!0,...p}){let[h,_]=(0,a.useState)(),[v,y]=(0,a.useState)(),[b,x]=(0,a.useState)(),S=u({onDrop(e){if(!e.dataTransfer)return;let t=s(e.dataTransfer),n=e.dataTransfer.getData(`text/html`);n&&o?o(n):t.length&&i?i(t):l&&l(e)},onDragStart(e){if(_(!0),!e.dataTransfer)return;let t=e.dataTransfer.types.includes(`text/html`),n=e.dataTransfer.types.includes(`Files`)||s(e.dataTransfer).length>0;x(t&&o?!0:n?!!i:!t&&!!l&&d(e.dataTransfer))},onDragEnd(){y(!1),_(!1),x(void 0)},onDragEnter(){y(!0)},onDragLeave(){y(!1)}}),C=t(`components-drop-zone`,e,{"is-active":b,"is-dragging-over-document":h,"is-dragging-over-element":v});return(0,g.jsx)(`div`,{...p,ref:S,className:C,children:(0,g.jsx)(`div`,{className:`components-drop-zone__content`,children:(0,g.jsxs)(`div`,{className:`components-drop-zone__content-inner`,children:[(0,g.jsx)(f,{icon:n,className:`components-drop-zone__content-icon`}),(0,g.jsx)(`span`,{className:`components-drop-zone__content-text`,children:r||c(`Drop files to upload`)})]})})})}var g;function init_drop_zone(){return(init_drop_zone=e((()=>{n(),l(),i(),h(),o(),d(),g=r();try{DropZoneComponent.__docgenInfo={description:`\`DropZone\` is a component creating a drop zone area taking the full size of its parent element. It supports dropping files, HTML content or any other HTML drop event.

\`\`\`jsx
import { DropZone } from '@wordpress/components';
import { useState } from '@wordpress/element';

const MyDropZone = () => {
  const [ hasDropped, setHasDropped ] = useState( false );

  return (
    <div>
      { hasDropped ? 'Dropped!' : 'Drop something here' }
      <DropZone
        onFilesDrop={ () => setHasDropped( true ) }
        onHTMLDrop={ () => setHasDropped( true ) }
        onDrop={ () => setHasDropped( true ) }
      />
    </div>
  );
}
\`\`\``,displayName:`DropZoneComponent`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/drop-zone/index.tsx`,methods:[],props:{className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:"A CSS `class` to give to the wrapper element.",name:`className`,required:!1,tags:{},type:{name:`string`}},icon:{defaultValue:{value:`"upload"`},declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:`An icon to be shown within the drop zone area.`,name:`icon`,required:!1,tags:{},type:{name:`Element`}},label:{defaultValue:{value:"`__( 'Drop files to upload' )`"},declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:`A string to be shown within the drop zone area.`,name:`label`,required:!1,tags:{},type:{name:`string`}},onDrop:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:"The function is generic drop handler called if the `onFilesDrop` or `onHTMLDrop` are not called.\nIt receives the drop `event` object as an argument.",name:`onDrop`,required:!1,tags:{},type:{name:`((event: DragEvent) => void)`}},onFilesDrop:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:"The function is called when dropping a file into the `DropZone`.\nIt receives an array of dropped files as an argument.",name:`onFilesDrop`,required:!1,tags:{},type:{name:`((files: File[]) => void)`}},onHTMLDrop:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:"The function is called when dropping HTML into the `DropZone`.\nIt receives the HTML being dropped as an argument.",name:`onHTMLDrop`,required:!1,tags:{},type:{name:`((html: string) => void)`}},isEligible:{defaultValue:{value:`() => true`},declarations:[{fileName:`gutenberg/packages/components/src/drop-zone/types.ts`,name:`TypeLiteral`}],description:`A function to determine if the drop zone is eligible to handle the drop
data transfer items.`,name:`isEligible`,required:!1,tags:{},type:{name:`((dataTransfer: DataTransfer) => boolean)`}}},tags:{}}}catch{}})))()}var _,v,y,b,Template,x;function init_index_story(){return(init_index_story=e((()=>{h(),init_drop_zone(),_=r(),{fn:v}=__STORYBOOK_MODULE_TEST__,y={upload:m,media:p},b={tags:[`manifest`],component:DropZoneComponent,id:`components-dropzone`,title:`Components/@wordpress-components/Selection & Input/File Upload/DropZone`,argTypes:{icon:{control:{type:`select`},options:Object.keys(y),mapping:y}},args:{onFilesDrop:v(),onHTMLDrop:v(),onDrop:v()},parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`shown`}},componentStatus:{status:`recommended`,whereUsed:`global`}}},Template=e=>(0,_.jsxs)(`div`,{style:{background:`lightgray`,padding:32,position:`relative`},children:[`Drop something here`,(0,_.jsx)(DropZoneComponent,{...e})]}),x=Template.bind({}),x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`props => {
  return <div style={{
    background: 'lightgray',
    padding: 32,
    position: 'relative'
  }}>
            Drop something here
            <DropZone {...props} />
        </div>;
}`,...x.parameters?.docs?.source}}}})))()}init_index_story();export{x as Default,b as default};