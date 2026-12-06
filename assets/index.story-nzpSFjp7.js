import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-mMOxmzWc.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-CDawPWGA.js";import{n as o,t as s}from"./use-instance-id-LtmxVQzQ.js";import{n as c,t as l}from"./build-module-CKsR5-74.js";import{gn as ee,n as u}from"./build-module-BeCUqgQy.js";import{n as d}from"./use-enable-wp-compat-overlay-slot-f_vkSBrm.js";import{n as f,t as p}from"./select-control--r7mzKj9.js";import{n as m,t as h}from"./component-DkC8FXmY.js";import{n as g,t as _}from"./component-D04fhAxb.js";import{n as v,t as y}from"./component-DzMhk-eg.js";import{n as b,t as te}from"./component-DbmDcn8R.js";import{n as x,t as S}from"./component-DvbuLMG5.js";import{n as C,t as w}from"./base-control-Cvs8CaN1.js";import{n as T,t as E}from"./button-DLl4m9WL.js";import{i as D,r as O}from"./component-MWI7J2Ti.js";import{n as k,t as A}from"./component-DI9zjIsC.js";import{n as j,t as ne}from"./range-control-CB4D_xDo.js";import{a as re,n as ie,o as ae,t as M}from"./unit-control-CbuMx4ZT.js";var N,P,F;function init_style_module(){return(init_style_module=e((()=>{N=`_container_a3lwk_1`,P=`_header_a3lwk_8`,F={container:N,header:P,"header-toggle":`_header-toggle_a3lwk_12`,"header-label":`_header-label_a3lwk_16`,"selected-hint":`_selected-hint_a3lwk_23`}})))()}function isSimpleCssValue(e){return/^[\d\.]+(px|em|rem|vw|vh|%|svw|lvw|dvw|svh|lvh|dvh|vi|svi|lvi|dvi|vb|svb|lvb|dvb|vmin|svmin|lvmin|dvmin|vmax|svmax|lvmax|dvmax|cqw|cqh|cqi|cqb|cqmin|cqmax)?$/i.test(String(e))}function generateFontSizeHint(e){if(e.hint)return e.hint;if(isSimpleCssValue(e.size))return String(e.size)}var I,L,FontSizePickerSelect;function init_font_size_picker_select(){return(init_font_size_picker_select=e((()=>{l(),s(),f(),m(),init_style_module(),I=r(),L={value:null,label:c(`Default`)},FontSizePickerSelect=e=>{let{fontSizes:t,value:n,valueMode:r=`literal`,onChange:i}=e;d();let a=o(FontSizePickerSelect,`font-size-picker__description`),s=[L,...t.map(e=>({value:e.slug,label:e.name||e.slug,size:e.size,description:generateFontSizeHint(e)}))],l=(()=>{if(n===void 0)return L;if(r===`slug`){let e=s.find(e=>e.value===n);if(e)return e}return s.find(e=>e.size===n)??L})();return(0,I.jsxs)(I.Fragment,{children:[(0,I.jsx)(p,{className:`components-font-size-picker__select`,label:c(`Font size`),hideLabelFromVision:!0,items:s,value:l,popupWidth:`anchor`,trigger:(0,I.jsx)(p.Trigger,{"aria-describedby":a,children:e=>(0,I.jsxs)(I.Fragment,{children:[e.label,e.description&&(0,I.jsx)(`span`,{className:F[`selected-hint`],"aria-hidden":`true`,children:e.description})]})}),onValueChange:e=>{if(e?.value===l.value&&(e?.value!==null||n===void 0))return;let r=t.find(t=>t.slug===e?.value);i(r?.size,r)}}),(0,I.jsx)(h,{id:a,children:l.description})]})};try{FontSizePickerSelect.__docgenInfo={description:``,displayName:`fontsizepickerselect`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/font-size-picker-select.tsx`,methods:[],props:{value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`The current font size value.

Note: For the \`units\` property to work, the current font size value must be specified
as strings with units (e.g., '12px' instead of 12). When the font size is provided
as a number, the component operates in "unitless mode" where the \`units\` property has no effect.`,name:`value`,required:!1,tags:{},type:{name:`string | number`}},valueMode:{defaultValue:{value:`'literal'`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"Determines how the `value` prop should be interpreted.\n- `'literal'`: The `value` prop contains the actual font size value (number or string)\n- `'slug'`: The `value` prop contains the slug of the selected font size",name:`valueMode`,required:!1,tags:{},type:{name:`enum`,raw:`"slug" | "literal"`,value:[{value:`"slug"`},{value:`"literal"`}]}},fontSizes:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:``,name:`fontSizes`,required:!0,tags:{},type:{name:`FontSize[]`}},disableCustomFontSizes:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:``,name:`disableCustomFontSizes`,required:!0,tags:{},type:{name:`NonNullable<boolean | undefined>`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:``,name:`onChange`,required:!0,tags:{},type:{name:`(value: string | number | undefined, selectedItem?: FontSize | undefined) => void`}},onSelectCustom:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:``,name:`onSelectCustom`,required:!0,tags:{},type:{name:`() => void`}}},tags:{}}}catch{}})))()}var R,z;function init_constants(){return(init_constants=e((()=>{l(),R=[c(`S`),c(`M`),c(`L`),c(`XL`),c(`XXL`)],z=[c(`Small`),c(`Medium`),c(`Large`),c(`Extra Large`),c(`Extra Extra Large`)]})))()}var B,FontSizePickerToggleGroup;function init_font_size_picker_toggle_group(){return(init_font_size_picker_toggle_group=e((()=>{l(),D(),k(),init_constants(),B=r(),FontSizePickerToggleGroup=e=>{let{fontSizes:t,value:n,valueMode:r=`literal`,onChange:i}=e,a=(()=>{if(n){if(r===`slug`)return String(n);if(!(t.filter(e=>e.size===n).length>1))return t.find(e=>e.size===n)?.slug}})();return(0,B.jsx)(O,{label:c(`Font size`),hideLabelFromVision:!0,value:a,onChange:e=>{if(e===void 0)i(void 0);else{let n=t.find(t=>t.slug===String(e));n&&i(n.size,n)}},isBlock:!0,children:t.map((e,t)=>(0,B.jsx)(A,{value:e.slug,label:R[t],"aria-label":e.name||z[t],showTooltip:!0},e.slug))})};try{FontSizePickerToggleGroup.__docgenInfo={description:``,displayName:`fontsizepickertogglegroup`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/font-size-picker-toggle-group.tsx`,methods:[],props:{value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`The current font size value.

Note: For the \`units\` property to work, the current font size value must be specified
as strings with units (e.g., '12px' instead of 12). When the font size is provided
as a number, the component operates in "unitless mode" where the \`units\` property has no effect.`,name:`value`,required:!1,tags:{},type:{name:`string | number`}},valueMode:{defaultValue:{value:`'literal'`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"Determines how the `value` prop should be interpreted.\n- `'literal'`: The `value` prop contains the actual font size value (number or string)\n- `'slug'`: The `value` prop contains the slug of the selected font size",name:`valueMode`,required:!1,tags:{},type:{name:`enum`,raw:`"slug" | "literal"`,value:[{value:`"slug"`},{value:`"literal"`}]}},fontSizes:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:``,name:`fontSizes`,required:!0,tags:{},type:{name:`FontSize[]`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:``,name:`onChange`,required:!0,tags:{},type:{name:`(value: string | number | undefined, selectedItem?: FontSize | undefined) => void`}}},tags:{}}}catch{}})))()}var V,H,U,UnforwardedFontSizePicker,W;function init_font_size_picker(){return(init_font_size_picker=e((()=>{n(),l(),u(),i(),s(),T(),j(),g(),v(),ie(),C(),b(),init_style_module(),x(),init_font_size_picker_select(),init_font_size_picker_toggle_group(),V=r(),H=[`px`,`em`,`rem`,`vw`,`vh`],U=5,UnforwardedFontSizePicker=(e,n)=>{let{fallbackFontSize:r,fontSizes:i=[],disableCustomFontSizes:s=!1,onChange:l,units:u=H,value:d,valueMode:f=`literal`,withSlider:p=!1,withReset:m=!0}=e,h=o(UnforwardedFontSizePicker,`font-size-picker-label`),g=ae({availableUnits:u}),v=(()=>{if(d)return f===`slug`?i.find(e=>e.slug===d):i.find(e=>e.size===d)})(),[b,x]=(0,a.useState)(!!d&&!v),C=f===`slug`?v?.size:d,T;if(T=!s&&b?`custom`:i.length>U?`select`:`togglegroup`,i.length===0&&s)return null;let D=typeof C==`string`||typeof i[0]?.size==`string`,[O,k]=re(C,g),A=!!k&&[`em`,`rem`,`vw`,`vh`].includes(k),j=d===void 0;return(0,V.jsxs)(`fieldset`,{ref:n,className:t(`components-font-size-picker`,F.container),"aria-labelledby":h,children:[(0,V.jsx)(S,{children:(0,V.jsxs)(te,{className:t(`components-font-size-picker__header`,F.header),children:[(0,V.jsx)(w.VisualLabel,{id:h,className:F[`header-label`],children:c(`Font size`)}),!s&&(0,V.jsx)(E,{className:F[`header-toggle`],label:c(T===`custom`?`Use size preset`:`Set custom size`),icon:ee,onClick:()=>x(!b),isPressed:T===`custom`,size:`small`})]})}),(0,V.jsxs)(`div`,{children:[T===`select`&&(0,V.jsx)(FontSizePickerSelect,{fontSizes:i,value:d,valueMode:f,disableCustomFontSizes:s,onChange:(e,t)=>{e===void 0?l?.(void 0,t):l?.(D?e:Number(e),t)},onSelectCustom:()=>x(!0)}),T===`togglegroup`&&(0,V.jsx)(FontSizePickerToggleGroup,{fontSizes:i,value:d,valueMode:f,onChange:(e,t)=>{e===void 0?l?.(void 0,t):l?.(D?e:Number(e),t)}}),T===`custom`&&(0,V.jsxs)(_,{className:`components-font-size-picker__custom-size-control`,children:[(0,V.jsx)(y,{isBlock:!0,children:(0,V.jsx)(M,{label:c(`Font size`),labelPosition:`top`,hideLabelFromVision:!0,value:D?`${O??``}${k??``}`:C,onChange:e=>{x(!0),e===void 0||e===``?l?.(void 0):l?.(D?e:parseInt(e,10))},units:D?g:[],min:0,step:D?void 0:1})}),p&&(0,V.jsx)(y,{isBlock:!0,children:(0,V.jsx)(S,{marginX:2,marginBottom:0,children:(0,V.jsx)(ne,{className:`components-font-size-picker__custom-input`,label:c(`Font size`),hideLabelFromVision:!0,value:O,initialPosition:r,withInputField:!1,onChange:e=>{x(!0),e===void 0?l?.(void 0):D?l?.(e+(k??`px`)):l?.(e)},min:0,max:A?10:100,step:A?.1:1})})}),m&&(0,V.jsx)(y,{children:(0,V.jsx)(E,{disabled:j,accessibleWhenDisabled:!0,onClick:()=>{l?.(void 0)},variant:`secondary`,__next40pxDefaultSize:!0,size:`default`,children:c(`Reset`)})})]})]})]})},W=(0,a.forwardRef)(UnforwardedFontSizePicker),W.displayName=`FontSizePicker`;try{W.__docgenInfo={description:``,displayName:`FontSizePicker`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/index.tsx`,methods:[],props:{size:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/toggle-group-control/types.ts`,name:`TypeLiteral`}],description:`The size variant of the control.
@deprecated This prop no longer has any effect.
@ignore`,name:`size`,required:!1,tags:{},type:{name:`enum`,raw:`"default" | "__unstable-large"`,value:[{value:`"default"`},{value:`"__unstable-large"`}]}},__next40pxDefaultSize:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/toggle-group-control/types.ts`,name:`TypeLiteral`}],description:`Start opting into the larger default height that will become the default size in a future version.
@deprecated Default behavior since WordPress 7.1. Prop can be safely removed.
@ignore`,name:`__next40pxDefaultSize`,required:!1,tags:{},type:{name:`boolean`}},disableCustomFontSizes:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"If `true`, it will not be possible to choose a custom fontSize. The user\nwill be forced to pick one of the pre-defined sizes passed in fontSizes.",name:`disableCustomFontSizes`,required:!1,tags:{},type:{name:`boolean`}},fallbackFontSize:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"If no value exists, this prop defines the starting position for the font\nsize picker slider. Only relevant if `withSlider` is `true`.",name:`fallbackFontSize`,required:!1,tags:{},type:{name:`number`}},fontSizes:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`An array of font size objects. The object should contain properties size,
name, and slug.`,name:`fontSizes`,required:!1,tags:{},type:{name:`FontSize[]`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`A function that receives the new font size value.
If onChange is called without any parameter, it should reset the value,
attending to what reset means in that context, e.g., set the font size to
undefined or set the font size a starting value.`,name:`onChange`,required:!1,tags:{},type:{name:`((value: string | number, selectedItem?: FontSize) => void) | undefined`}},units:{defaultValue:{value:`[ 'px', 'em', 'rem', 'vw', 'vh' ]`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`Available units for custom font size selection.`,name:`units`,required:!1,tags:{},type:{name:`string[]`}},value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`The current font size value.

Note: For the \`units\` property to work, the current font size value must be specified
as strings with units (e.g., '12px' instead of 12). When the font size is provided
as a number, the component operates in "unitless mode" where the \`units\` property has no effect.`,name:`value`,required:!1,tags:{},type:{name:`string | number`}},valueMode:{defaultValue:{value:`'literal'`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"Determines how the `value` prop should be interpreted.\n- `'literal'`: The `value` prop contains the actual font size value (number or string)\n- `'slug'`: The `value` prop contains the slug of the selected font size",name:`valueMode`,required:!1,tags:{},type:{name:`enum`,raw:`"slug" | "literal"`,value:[{value:`"slug"`},{value:`"literal"`}]}},withSlider:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"If `true`, a slider will be displayed alongside the input field when a\ncustom font size is active. Has no effect when `disableCustomFontSizes`\nis `true`.",name:`withSlider`,required:!1,tags:{},type:{name:`boolean`}},withReset:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:"If `true`, a reset button will be displayed alongside the input field\nwhen a custom font size is active. Has no effect when\n`disableCustomFontSizes` is `true`.",name:`withReset`,required:!1,tags:{},type:{name:`boolean`}},__nextHasNoMarginBottom:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/font-size-picker/types.ts`,name:`TypeLiteral`}],description:`Start opting into the new margin-free styles that will become the default
in a future version, currently scheduled to be WordPress 6.4. (The prop
can be safely removed once this happens.)
@deprecated Default behavior since WP 6.5. Prop can be safely removed.
@ignore`,name:`__nextHasNoMarginBottom`,required:!1,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}})))()}var G,K,q,FontSizePickerWithState,TwoFontSizePickersWithState,J,Y,X,Z,Q,$;function init_index_story(){return(init_index_story=e((()=>{i(),init_font_size_picker(),G=r(),{fn:K}=__STORYBOOK_MODULE_TEST__,q={id:`components-fontsizepicker`,title:`Components/@wordpress-components/FontSizePicker`,component:W,argTypes:{value:{control:!1},units:{control:`inline-check`,options:[`px`,`em`,`rem`,`vw`,`vh`]}},args:{onChange:K()},parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`shown`}},componentStatus:{status:`recommended`,whereUsed:`editor`}}},FontSizePickerWithState=({value:e,onChange:t,...n})=>{let[r,i]=(0,a.useState)(e);return(0,G.jsx)(W,{...n,value:r,onChange:e=>{i(e),t?.(e)}})},TwoFontSizePickersWithState=({fontSizes:e,...t})=>(0,G.jsxs)(G.Fragment,{children:[(0,G.jsx)(`h2`,{children:`Fewer font sizes`}),(0,G.jsx)(FontSizePickerWithState,{...t,fontSizes:e?.slice(0,4)}),(0,G.jsx)(`h2`,{children:`More font sizes`}),(0,G.jsx)(FontSizePickerWithState,{...t,fontSizes:e})]}),J={render:FontSizePickerWithState,args:{disableCustomFontSizes:!1,fontSizes:[{name:`Small`,slug:`small`,size:12},{name:`Normal`,slug:`normal`,size:16},{name:`Big`,slug:`big`,size:26}],value:16,withSlider:!1}},Y={render:FontSizePickerWithState,args:{...J.args,fallbackFontSize:16,value:void 0,withSlider:!0}},X={render:FontSizePickerWithState,args:{...J.args,disableCustomFontSizes:!0}},Z={render:FontSizePickerWithState,args:{...J.args,fontSizes:[{name:`Tiny`,slug:`tiny`,size:8},{name:`Small`,slug:`small`,size:12},{name:`Normal`,slug:`normal`,size:16},{name:`Big`,slug:`big`,size:26},{name:`Bigger`,slug:`bigger`,size:30},{name:`Huge`,slug:`huge`,size:36}],value:8}},Q={render:TwoFontSizePickersWithState,args:{...Z.args,fontSizes:Z.args?.fontSizes?.map(e=>({...e,size:`${e.size}px`})),value:`8px`}},$={render:TwoFontSizePickersWithState,args:{...J.args,fontSizes:[{name:`Small`,slug:`small`,size:`clamp(1.75rem, 3vw, 2.25rem)`},{name:`Medium`,slug:`medium`,size:`1.125rem`},{name:`Large`,slug:`large`,size:`1.7rem`},{name:`Extra Large`,slug:`extra-large`,size:`1.95rem`},{name:`Extra Extra Large`,slug:`extra-extra-large`,size:`2.5rem`},{name:`Huge`,slug:`huge`,size:`2.8rem`}],value:`1.125rem`}};try{X.__docgenInfo={description:"With custom font sizes disabled via the `disableCustomFontSizes` prop, the user will\nonly be able to pick one of the predefined sizes passed in `fontSizes`.",displayName:`WithCustomSizesDisabled`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{Z.__docgenInfo={description:`When there are more than 5 font size options, the UI is no longer a toggle group.`,displayName:`WithMoreFontSizes`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{Q.__docgenInfo={description:"When units like `px` are specified explicitly, it will be shown as a label hint.",displayName:`WithUnits`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{$.__docgenInfo={description:"The label hint will not be shown if it is a complex CSS value. Some examples of complex CSS values\nin this context are CSS functions like `calc()`, `clamp()`, and `var()`.",displayName:`WithComplexCSSValues`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/font-size-picker/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  render: FontSizePickerWithState,
  args: {
    disableCustomFontSizes: false,
    fontSizes: [{
      name: 'Small',
      slug: 'small',
      size: 12
    }, {
      name: 'Normal',
      slug: 'normal',
      size: 16
    }, {
      name: 'Big',
      slug: 'big',
      size: 26
    }],
    value: 16,
    withSlider: false
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  render: FontSizePickerWithState,
  args: {
    ...Default.args,
    fallbackFontSize: 16,
    value: undefined,
    withSlider: true
  }
}`,...Y.parameters?.docs?.source}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
  render: FontSizePickerWithState,
  args: {
    ...Default.args,
    disableCustomFontSizes: true
  }
}`,...X.parameters?.docs?.source},description:{story:"With custom font sizes disabled via the `disableCustomFontSizes` prop, the user will\nonly be able to pick one of the predefined sizes passed in `fontSizes`.",...X.parameters?.docs?.description}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  render: FontSizePickerWithState,
  args: {
    ...Default.args,
    fontSizes: [{
      name: 'Tiny',
      slug: 'tiny',
      size: 8
    }, {
      name: 'Small',
      slug: 'small',
      size: 12
    }, {
      name: 'Normal',
      slug: 'normal',
      size: 16
    }, {
      name: 'Big',
      slug: 'big',
      size: 26
    }, {
      name: 'Bigger',
      slug: 'bigger',
      size: 30
    }, {
      name: 'Huge',
      slug: 'huge',
      size: 36
    }],
    value: 8
  }
}`,...Z.parameters?.docs?.source},description:{story:`When there are more than 5 font size options, the UI is no longer a toggle group.`,...Z.parameters?.docs?.description}}},Q.parameters={...Q.parameters,docs:{...Q.parameters?.docs,source:{originalSource:`{
  render: TwoFontSizePickersWithState,
  args: {
    ...WithMoreFontSizes.args,
    fontSizes: WithMoreFontSizes.args?.fontSizes?.map(option => ({
      ...option,
      size: \`\${option.size}px\`
    })),
    value: '8px'
  }
}`,...Q.parameters?.docs?.source},description:{story:"When units like `px` are specified explicitly, it will be shown as a label hint.",...Q.parameters?.docs?.description}}},$.parameters={...$.parameters,docs:{...$.parameters?.docs,source:{originalSource:`{
  render: TwoFontSizePickersWithState,
  args: {
    ...Default.args,
    fontSizes: [{
      name: 'Small',
      slug: 'small',
      // Adding just one complex css value is enough
      size: 'clamp(1.75rem, 3vw, 2.25rem)'
    }, {
      name: 'Medium',
      slug: 'medium',
      size: '1.125rem'
    }, {
      name: 'Large',
      slug: 'large',
      size: '1.7rem'
    }, {
      name: 'Extra Large',
      slug: 'extra-large',
      size: '1.95rem'
    }, {
      name: 'Extra Extra Large',
      slug: 'extra-extra-large',
      size: '2.5rem'
    }, {
      name: 'Huge',
      slug: 'huge',
      size: '2.8rem'
    }],
    value: '1.125rem'
  }
}`,...$.parameters?.docs?.source},description:{story:"The label hint will not be shown if it is a complex CSS value. Some examples of complex CSS values\nin this context are CSS functions like `calc()`, `clamp()`, and `var()`.",...$.parameters?.docs?.description}}}})))()}init_index_story();export{J as Default,$ as WithComplexCSSValues,X as WithCustomSizesDisabled,Z as WithMoreFontSizes,Y as WithSlider,Q as WithUnits,q as default};