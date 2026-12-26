import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-Bx_Hmhr4.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-emoTrG4y.js";import{n as o,t as s}from"./use-instance-id-CrSUK-Sh.js";import{n as c,o as l,t as u}from"./build-module-Btz8sLMR.js";import{n as d,t as f}from"./use-merge-refs-DgaWqaJ4.js";import{Ji as p,Xi as m,n as h}from"./build-module-qu6YmTRx.js";import{n as g,o as _,r as v,t as y}from"./use-context-system-_fDFLu4I.js";import{n as b,t as x}from"./component-CMM9oH0L.js";import{n as S,t as C}from"./component-CToNsx19.js";import{n as w,t as T}from"./base-control-DgfTz1Se.js";import{n as E,t as D}from"./button-Dcq83ejU.js";import{n as O,t as k}from"./component-BxHR9eIh.js";import{n as A,t as j}from"./component-B-n5Xs3k.js";var M,N,P,F;function init_style_module(){return(init_style_module=e((()=>{M=`_header_o16s6_60`,N=`_wrapper_o16s6_74`,P=`_visualizer_o16s6_88`,F={"linked-border-control":`_linked-border-control_o16s6_46`,"linked-border-control-full-width":`_linked-border-control-full-width_o16s6_53`,header:M,wrapper:N,"linked-button":`_linked-button_o16s6_78`,visualizer:P,"split-controls":`_split-controls_o16s6_101`,"centered-border-control":`_centered-border-control_o16s6_106`,"right-border-control":`_right-border-control_o16s6_116`}})))()}function useBorderBoxControlLinkedButton(e){let{className:n,...r}=g(e,`BorderBoxControlLinkedButton`);return{...r,className:t(F[`linked-button`],n)}}function init_hook(){return(init_hook=e((()=>{n(),init_style_module(),y()})))()}var I,BorderBoxControlLinkedButton,L;function init_component(){return(init_component=e((()=>{h(),u(),E(),_(),init_hook(),I=r(),BorderBoxControlLinkedButton=(e,t)=>{let{className:n,isLinked:r,...i}=useBorderBoxControlLinkedButton(e),a=c(r?`Unlink sides`:`Link sides`);return(0,I.jsx)(D,{...i,size:`small`,icon:r?p:m,iconSize:24,label:a,ref:t,className:n})},L=v(BorderBoxControlLinkedButton,`BorderBoxControlLinkedButton`)})))()}function useBorderBoxControlVisualizer(e){let{className:n,style:r,value:i,...a}=g(e,`BorderBoxControlVisualizer`);return{...a,className:t(F.visualizer,n),style:{...r,"--wp-components-border-box-visualizer-top":borderBoxStyleWithFallback(i?.top),"--wp-components-border-box-visualizer-bottom":borderBoxStyleWithFallback(i?.bottom),"--wp-components-border-box-visualizer-left":borderBoxStyleWithFallback(i?.left),"--wp-components-border-box-visualizer-right":borderBoxStyleWithFallback(i?.right)},value:i}}var borderBoxStyleWithFallback;function init_hook$1(){return(init_hook$1=e((()=>{n(),init_style_module(),y(),borderBoxStyleWithFallback=e=>{let{color:t=`var(--wpds-color-stroke-surface-neutral, #dbdbdb)`,style:n=`solid`,width:r=`var(--wpds-border-width-xs, 1px)`}=e||{},i=`clamp(1px, ${r}, 10px)`;return`${t} ${r&&r!==`0`||t?n||`solid`:n} ${i}`}})))()}var R,BorderBoxControlVisualizer,z;function init_component$1(){return(init_component$1=e((()=>{S(),_(),init_hook$1(),R=r(),BorderBoxControlVisualizer=(e,t)=>{let{value:n,...r}=useBorderBoxControlVisualizer(e);return(0,R.jsx)(C,{...r,ref:t})},z=v(BorderBoxControlVisualizer,`BorderBoxControlVisualizer`)})))()}function useBorderBoxControlSplitControls(e){let{className:n,colors:r=[],enableAlpha:i=!1,enableStyle:a=!0,__experimentalIsRenderedInSidebar:o=!1,...s}=g(e,`BorderBoxControlSplitControls`);return{...s,centeredClassName:t(F[`centered-border-control`],n),className:t(F[`split-controls`],n),colors:r,enableAlpha:i,enableStyle:a,rightAlignedClassName:t(F[`right-border-control`],n),__experimentalIsRenderedInSidebar:o}}function init_hook$2(){return(init_hook$2=e((()=>{n(),init_style_module(),y()})))()}var B,BorderBoxControlSplitControls,V;function init_component$2(){return(init_component$2=e((()=>{u(),i(),f(),init_component$1(),O(),A(),_(),init_hook$2(),B=r(),BorderBoxControlSplitControls=(e,t)=>{let{centeredClassName:n,colors:r,disableCustomColors:i,enableAlpha:o,enableStyle:s,onChange:u,popoverPlacement:f,popoverOffset:p,rightAlignedClassName:m,value:h,__experimentalIsRenderedInSidebar:g,..._}=useBorderBoxControlSplitControls(e),[v,y]=(0,a.useState)(null),b=(0,a.useMemo)(()=>f?{placement:f,offset:p,anchor:v,shift:!0}:void 0,[f,p,v]),x={colors:r,disableCustomColors:i,enableAlpha:o,enableStyle:s,isCompact:!0,__experimentalIsRenderedInSidebar:g},S=l(),C=(0,B.jsx)(k,{className:S?m:void 0,hideLabelFromVision:!0,label:c(`Left border`),onChange:e=>u(e,`left`),__unstablePopoverProps:b,value:h?.left,...x}),w=(0,B.jsx)(k,{className:S?void 0:m,hideLabelFromVision:!0,label:c(`Right border`),onChange:e=>u(e,`right`),__unstablePopoverProps:b,value:h?.right,...x}),T=d([y,t]);return(0,B.jsxs)(j,{..._,ref:T,gap:3,children:[(0,B.jsx)(z,{value:h}),(0,B.jsx)(k,{className:n,hideLabelFromVision:!0,label:c(`Top border`),onChange:e=>u(e,`top`),__unstablePopoverProps:b,value:h?.top,...x}),S?w:C,S?C:w,(0,B.jsx)(k,{className:n,hideLabelFromVision:!0,label:c(`Bottom border`),onChange:e=>u(e,`bottom`),__unstablePopoverProps:b,value:h?.bottom,...x})]})},V=v(BorderBoxControlSplitControls,`BorderBoxControlSplitControls`)})))()}function parseCSSUnitValue(e){let t=e.trim().match(H);if(!t)return[void 0,void 0];let[,n,r]=t,i=parseFloat(n);return i=Number.isNaN(i)?void 0:i,[i,r]}var H;function init_unit_values(){return(init_unit_values=e((()=>{H=/^([\d.\-+]*)\s*(fr|cm|mm|Q|in|pc|pt|px|em|ex|ch|rem|lh|vw|vh|vmin|vmax|%|cap|ic|rlh|vi|vb|deg|grad|rad|turn|s|ms|Hz|kHz|dpi|dpcm|dppx|svw|lvw|dvw|svh|lvh|dvh|svi|lvi|dvi|svb|lvb|dvb|svmin|lvmin|dvmin|svmax|lvmax|dvmax|cqw|cqh|cqi|cqb|cqmin|cqmax)?$/})))()}function splitBoxShorthand(e){let t=[],n=``,r=0;for(let i of e.trim())i===`(`?(r++,n+=i):i===`)`?(r=Math.max(0,r-1),n+=i):/\s/.test(i)&&r===0?n&&=(t.push(n),``):n+=i;return n&&t.push(n),t}function unpackBoxShorthand(e){if(typeof e!=`string`)return{top:e,right:e,bottom:e,left:e};let t=splitBoxShorthand(e);switch(t.length){case 2:return{top:t[0],right:t[1],bottom:t[0],left:t[1]};case 3:return{top:t[0],right:t[1],bottom:t[2],left:t[1]};case 4:return{top:t[0],right:t[1],bottom:t[2],left:t[3]};default:return{top:e,right:e,bottom:e,left:e}}}function mode(e){if(e.length===0)return;let t={},n=0,r;return e.forEach(e=>{t[e]=t[e]===void 0?1:t[e]+1,t[e]>n&&(r=e,n=t[e])}),r}var U,W,isEmptyBorder,isCompleteBorder,hasSplitBorders,hasMixedBorders,getSplitBorders,getBorderDiff,getCommonBorder,getShorthandBorderStyle,getMostCommonUnit;function init_utils(){return(init_utils=e((()=>{init_unit_values(),U=[`top`,`right`,`bottom`,`left`],W=[`color`,`style`,`width`],isEmptyBorder=e=>!e||!W.some(t=>e[t]!==void 0),isCompleteBorder=e=>e?W.every(t=>e[t]!==void 0):!1,hasSplitBorders=(e={})=>Object.keys(e).some(e=>U.indexOf(e)!==-1),hasMixedBorders=e=>{if(!hasSplitBorders(e))return!1;let t=U.map(t=>getShorthandBorderStyle(e?.[t]));return!t.every(e=>e===t[0])},getSplitBorders=e=>{if(!e||isEmptyBorder(e))return;if(e.width===void 0)return{top:e,right:e,bottom:e,left:e};let t=unpackBoxShorthand(e.width);return{top:{...e,width:t.top},right:{...e,width:t.right},bottom:{...e,width:t.bottom},left:{...e,width:t.left}}},getBorderDiff=(e,t)=>{let n={};return e.color!==t.color&&(n.color=t.color),e.style!==t.style&&(n.style=t.style),e.width!==t.width&&(n.width=t.width),n},getCommonBorder=e=>{if(!e)return;let t=[],n=[],r=[];U.forEach(i=>{t.push(e[i]?.color),n.push(e[i]?.style),r.push(e[i]?.width)});let i=t.every(e=>e===t[0]),a=n.every(e=>e===n[0]),o=r.every(e=>e===r[0]);return{color:i?t[0]:void 0,style:a?n[0]:void 0,width:o?r[0]:getMostCommonUnit(r)}},getShorthandBorderStyle=(e,t)=>{if(isEmptyBorder(e))return t;let{color:n,style:r,width:i}=t||{},{color:a=n,style:o=r,width:s=i}=e;return[s,s&&s!==`0`||a?o||`solid`:o,a].filter(Boolean).join(` `)},getMostCommonUnit=e=>mode(e.map(e=>e===void 0?void 0:parseCSSUnitValue(`${e}`)[1]).filter(e=>e!==void 0))})))()}function useBorderBoxControl(e){let{className:n,colors:r=[],onChange:i,enableAlpha:o=!1,enableStyle:s=!0,hideLabelFromVision:c,label:l,value:u,__experimentalIsRenderedInSidebar:d=!1,size:f,__next40pxDefaultSize:p,...m}=g(e,`BorderBoxControl`),h=!!l&&!c,_=hasMixedBorders(u),v=hasSplitBorders(u),y=v?getCommonBorder(u):u,b=v?u:getSplitBorders(u),x=!isNaN(parseFloat(`${y?.width}`)),[S,C]=(0,a.useState)(!_),toggleLinked=()=>C(!S),onLinkedChange=e=>{if(!e)return i(void 0);if(!_||isCompleteBorder(e))return i(isEmptyBorder(e)?void 0:e);let t=getBorderDiff(y,e),n={top:{...u?.top,...t},right:{...u?.right,...t},bottom:{...u?.bottom,...t},left:{...u?.left,...t}};if(hasMixedBorders(n))return i(n);let r=isEmptyBorder(n.top)?void 0:n.top;i(r)},onSplitChange=(e,t)=>{let n={...b,[t]:e};hasMixedBorders(n)?i(n):i(e)},w=t(F[`linked-border-control`],{[F[`linked-border-control-full-width`]]:h}),T=F.wrapper,E=F.header;return{...m,className:n,colors:r,hasVisibleLabel:h,headerClassName:E,hideLabelFromVision:c,label:l,disableUnits:_&&!x,enableAlpha:o,enableStyle:s,hasMixedBorders:_,isLinked:S,linkedControlClassName:w,onLinkedChange,onSplitChange,toggleLinked,linkedValue:y,splitValue:b,wrapperClassName:T,__experimentalIsRenderedInSidebar:d}}function init_hook$3(){return(init_hook$3=e((()=>{n(),i(),init_style_module(),init_utils(),y()})))()}var G,BorderLabel,UnconnectedBorderBoxControl,K;function init_component$3(){return(init_component$3=e((()=>{u(),i(),s(),f(),init_component(),init_component$2(),O(),w(),A(),S(),b(),_(),init_hook$3(),G=r(),BorderLabel=e=>{let{id:t,label:n,hideLabelFromVision:r}=e;return n?r?(0,G.jsx)(x,{as:`span`,id:t,children:n}):(0,G.jsx)(T.VisualLabel,{id:t,children:n}):null},UnconnectedBorderBoxControl=(e,t)=>{let{className:n,colors:r,disableCustomColors:i,disableUnits:s,enableAlpha:l,enableStyle:u,hasMixedBorders:f,hasVisibleLabel:p,headerClassName:m,hideLabelFromVision:h,isLinked:g,label:_,linkedControlClassName:v,linkedValue:y,onLinkedChange:b,onSplitChange:x,popoverPlacement:S,popoverOffset:w,splitValue:T,toggleLinked:E,wrapperClassName:D,__experimentalIsRenderedInSidebar:O,"aria-label":A,"aria-labelledby":M,...N}=useBorderBoxControl(e),P=o(K,`border-box-control-label`),F=_&&!A&&!M?P:void 0,[I,R]=(0,a.useState)(null),z=(0,a.useMemo)(()=>S?{placement:S,offset:w,anchor:I,shift:!0}:void 0,[S,w,I]),B=d([R,t]);return(0,G.jsxs)(C,{className:n,role:_||A||M?`group`:void 0,"aria-label":A,"aria-labelledby":M??F,...N,ref:B,children:[p?(0,G.jsxs)(j,{className:m,columns:2,templateColumns:`1fr min-content`,alignment:`center`,children:[(0,G.jsx)(BorderLabel,{id:F,label:_,hideLabelFromVision:h}),(0,G.jsx)(L,{onClick:E,isLinked:g})]}):(0,G.jsx)(BorderLabel,{id:F,label:_,hideLabelFromVision:h}),(0,G.jsxs)(C,{className:D,children:[g?(0,G.jsx)(k,{className:v,colors:r,disableUnits:s,disableCustomColors:i,enableAlpha:l,enableStyle:u,onChange:b,placeholder:f?c(`Mixed`):void 0,__unstablePopoverProps:z,shouldSanitizeBorder:!1,value:y,withSlider:!0,width:`116px`,__experimentalIsRenderedInSidebar:O}):(0,G.jsx)(V,{colors:r,disableCustomColors:i,enableAlpha:l,enableStyle:u,onChange:x,popoverPlacement:S,popoverOffset:w,value:T,__experimentalIsRenderedInSidebar:O}),!p&&(0,G.jsx)(L,{onClick:E,isLinked:g})]})]})},K=v(UnconnectedBorderBoxControl,`BorderBoxControl`);try{K.__docgenInfo={description:`An input control for the color, style, and width of the border of a box. The
border can be customized as a whole, or individually for each side of the box.

The controls are exposed as a group named by the \`label\` prop. Passing
\`aria-labelledby\` or \`aria-label\` names the group instead, taking precedence
over \`label\`; with none of the three, the wrapper is not exposed as a group.

\`\`\`jsx
import { BorderBoxControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

const colors = [
	{ name: 'Blue 20', color: '#72aee6' },
	// ...
];

const MyBorderBoxControl = () => {
	const defaultBorder = {
		color: '#72aee6',
		style: 'dashed',
		width: '1px',
	};
	const [ borders, setBorders ] = useState( {
		top: defaultBorder,
		right: defaultBorder,
		bottom: defaultBorder,
		left: defaultBorder,
	} );
	const onChange = ( newBorders ) => setBorders( newBorders );

	return (
		<BorderBoxControl
			colors={ colors }
			label={ __( 'Borders' ) }
			onChange={ onChange }
			value={ borders }
		/>
	);
};
\`\`\``,displayName:`BorderBoxControl`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/border-box-control/border-box-control/component.tsx`,methods:[],props:{colors:{defaultValue:{value:`[]`},declarations:[{fileName:`gutenberg/packages/components/src/color-palette/types.ts`,name:`TypeLiteral`}],description:`Array with the colors to be shown. When displaying multiple color palettes
to choose from, the format of the array changes from an array of colors
objects, to an array of color palettes.`,name:`colors`,required:!1,tags:{},type:{name:`PaletteObject[] | ColorObject[]`}},__experimentalIsRenderedInSidebar:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/color-palette/types.ts`,name:`TypeLiteral`}],description:`Whether this is rendered in the sidebar.`,name:`__experimentalIsRenderedInSidebar`,required:!1,tags:{},type:{name:`boolean`}},disableCustomColors:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`This toggles the ability to choose custom colors.`,name:`disableCustomColors`,required:!1,tags:{},type:{name:`boolean`}},enableAlpha:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`This controls whether the alpha channel will be offered when selecting
custom colors.`,name:`enableAlpha`,required:!1,tags:{},type:{name:`boolean`}},hideLabelFromVision:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`Provides control over whether the label will only be visible to
screen readers.`,name:`hideLabelFromVision`,required:!1,tags:{},type:{name:`boolean`}},label:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`If provided, a label will be generated using this as the content.`,name:`label`,required:!1,tags:{},type:{name:`string`}},size:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`Size of the control.
@deprecated This prop no longer has any effect.
@ignore`,name:`size`,required:!1,tags:{},type:{name:`enum`,raw:`"default" | "__unstable-large"`,value:[{value:`"default"`},{value:`"__unstable-large"`}]}},__next40pxDefaultSize:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`Start opting into the larger default height that will become the default size in a future version.
@deprecated Default behavior since WordPress 7.1. Prop can be safely removed.
@ignore`,name:`__next40pxDefaultSize`,required:!1,tags:{},type:{name:`boolean`}},enableStyle:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/border-control/types.ts`,name:`TypeLiteral`}],description:`This controls whether to support border style selection.`,name:`enableStyle`,required:!1,tags:{},type:{name:`boolean`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-box-control/types.ts`,name:`TypeLiteral`}],description:`A callback function invoked when any border value is changed. The value
received may be a "flat" border object, one that has properties defining
individual side borders, or \`undefined\`.`,name:`onChange`,required:!0,tags:{},type:{name:`(value: AnyBorder) => void`}},popoverPlacement:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-box-control/types.ts`,name:`TypeLiteral`}],description:`The position of the color popovers compared to the control wrapper.`,name:`popoverPlacement`,required:!1,tags:{},type:{name:`enum`,raw:`PopoverPlacement`,value:[{value:`"left"`},{value:`"right"`},{value:`"top"`},{value:`"bottom"`},{value:`"left-end"`},{value:`"left-start"`},{value:`"right-end"`},{value:`"right-start"`},{value:`"top-end"`},{value:`"top-start"`},{value:`"bottom-end"`},{value:`"bottom-start"`},{value:`"overlay"`}]}},popoverOffset:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-box-control/types.ts`,name:`TypeLiteral`}],description:`The space between the popover and the control wrapper. A number
displaces the popover along its main axis; pass an object to also
displace it along its cross axis.`,name:`popoverOffset`,required:!1,tags:{},type:{name:`number | { mainAxis?: number; crossAxis?: number; } | undefined`}},value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/border-box-control/types.ts`,name:`TypeLiteral`}],description:'An object representing the current border configuration.\n\nThis may be a "flat" border where the object has `color`, `style`, and\n`width` properties or a "split" border which defines the previous\nproperties but for each side; `top`, `right`, `bottom`, and `left`.',name:`value`,required:!0,tags:{},type:{name:`AnyBorder`}}},tags:{}}}catch{}})))()}var q,J,Y,Template,X,Z;function init_index_story(){return(init_index_story=e((()=>{i(),E(),init_component$3(),q=r(),J={id:`components-borderboxcontrol`,title:`Components/@wordpress-components/BorderBoxControl`,component:K,argTypes:{onChange:{action:`onChange`},value:{control:!1}},parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`shown`}},componentStatus:{status:`recommended`,whereUsed:`editor`}}},Y=[{name:`Blue 20`,color:`#72aee6`},{name:`Blue 40`,color:`#3582c4`},{name:`Red 40`,color:`#e65054`},{name:`Red 70`,color:`#8a2424`},{name:`Yellow 10`,color:`#f2d675`},{name:`Yellow 40`,color:`#bd8600`}],Template=e=>{let{onChange:t,...n}=e,[r,i]=(0,a.useState)(),onChangeMerged=e=>{i(e),t(e)};return(0,q.jsxs)(q.Fragment,{children:[(0,q.jsx)(K,{...n,onChange:onChangeMerged,value:r}),(0,q.jsx)(`hr`,{style:{marginTop:`100px`,borderColor:`#ddd`,borderStyle:`solid`,borderBottom:`none`}}),(0,q.jsx)(`p`,{style:{color:`#6c6c6c`,fontSize:`0.9em`},children:`The BorderBoxControl is intended to be used within a component that will provide reset controls. The button below is only for convenience.`}),(0,q.jsx)(D,{__next40pxDefaultSize:!0,variant:`primary`,onClick:()=>onChangeMerged(void 0),children:`Reset`})]})},X=Template.bind({}),X.args={colors:Y,label:`Borders`,enableStyle:!0},Z=Template.bind({}),Z.args={...X.args,label:void 0};try{Z.__docgenInfo={description:`With no visible label there is no label row for the linked/unlinked toggle to
join, so it is rendered alongside the border inputs instead.`,displayName:`WithoutLabel`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/border-box-control/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`props => {
  const {
    onChange,
    ...otherProps
  } = props;
  const [borders, setBorders] = useState<(typeof props)['value']>();
  const onChangeMerged: ComponentProps<typeof BorderBoxControl>['onChange'] = newBorders => {
    setBorders(newBorders);
    onChange(newBorders);
  };
  return <>
            <BorderBoxControl {...otherProps} onChange={onChangeMerged} value={borders} />
            <hr style={{
      marginTop: '100px',
      borderColor: '#ddd',
      borderStyle: 'solid',
      borderBottom: 'none'
    }} />
            <p style={{
      color: '#6c6c6c',
      fontSize: '0.9em'
    }}>
                The BorderBoxControl is intended to be used within a component
                that will provide reset controls. The button below is only for
                convenience.
            </p>
            <Button __next40pxDefaultSize variant="primary" onClick={() => onChangeMerged(undefined)}>
                Reset
            </Button>
        </>;
}`,...X.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`props => {
  const {
    onChange,
    ...otherProps
  } = props;
  const [borders, setBorders] = useState<(typeof props)['value']>();
  const onChangeMerged: ComponentProps<typeof BorderBoxControl>['onChange'] = newBorders => {
    setBorders(newBorders);
    onChange(newBorders);
  };
  return <>
            <BorderBoxControl {...otherProps} onChange={onChangeMerged} value={borders} />
            <hr style={{
      marginTop: '100px',
      borderColor: '#ddd',
      borderStyle: 'solid',
      borderBottom: 'none'
    }} />
            <p style={{
      color: '#6c6c6c',
      fontSize: '0.9em'
    }}>
                The BorderBoxControl is intended to be used within a component
                that will provide reset controls. The button below is only for
                convenience.
            </p>
            <Button __next40pxDefaultSize variant="primary" onClick={() => onChangeMerged(undefined)}>
                Reset
            </Button>
        </>;
}`,...Z.parameters?.docs?.source},description:{story:`With no visible label there is no label row for the linked/unlinked toggle to
join, so it is rendered alongside the border inputs instead.`,...Z.parameters?.docs?.description}}}})))()}init_index_story();export{X as Default,Z as WithoutLabel,J as default};