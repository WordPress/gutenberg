import{n as e,r as t}from"./rolldown-runtime-DDVpxlJp.js";import{b as n,x as r}from"./iframe-BYOkPkp7.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{n as a,t as o}from"./react-CDawPWGA.js";import{o as s,t as c}from"./build-module-CGxYdRNh.js";import{a as l,o as u,t as d}from"./svg-J22mzPgb.js";import{Dc as f,Ds as p,Fc as ee,Go as te,n as m,zl as h}from"./build-module-ChMEDQms.js";import{_ as ne,m as re}from"./i7CR2yZT-svDTa2Zc.js";import{_ as ie,a as ae,b as oe,c as se,d as ce,f as le,g as ue,h as de,i as fe,l as pe,m as me,n as he,o as ge,p as _e,r as ve,s as ye,t as be,u as xe,v as Se,y as Ce}from"./menu-separator-BgmiXNsL.js";import{c as we,i as Te,n as Ee,o as De,s as Oe,t as ke}from"./use-context-system-C1D1g0hu.js";import{n as Ae,t as g}from"./component-7YN9Z-Nu.js";import{n as je,t as Me}from"./component-D-H0KBKH.js";import{n as _,t as v}from"./icon-CneOL3DV.js";import{n as Ne,t as y}from"./button-Dyn-D9uf.js";import{i as Pe,r as Fe,t as Ie}from"./slot-fill-BI85qPY0.js";import{n as Le,t as b}from"./modal-BkKwvdQB.js";var x;function init_context(){return(init_context=e((()=>{a(),x=(0,o.createContext)(void 0),x.displayName=`MenuContext`;try{x.__docgenInfo={description:``,displayName:`MenuContext`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/context.tsx`,methods:[],props:{},tags:{}}}catch{}})))()}var S,C,w,Re,T;function init_style_module(){return(init_style_module=e((()=>{S=`_menu_mgqbm_96`,C=`_item_mgqbm_159`,w=`_group_mgqbm_293`,Re=`_separator_mgqbm_306`,T={menu:S,"menu-surface":`_menu-surface_mgqbm_103`,"is-toolbar":`_is-toolbar_mgqbm_118`,"menu-motion-root":`_menu-motion-root_mgqbm_123`,item:C,"item-prefix-wrapper":`_item-prefix-wrapper_mgqbm_232`,"checkbox-item":`_checkbox-item_mgqbm_240`,"radio-item":`_radio-item_mgqbm_240`,"item-content-wrapper":`_item-content-wrapper_mgqbm_258`,"item-children-wrapper":`_item-children-wrapper_mgqbm_271`,"item-suffix-wrapper":`_item-suffix-wrapper_mgqbm_278`,group:w,"group-label":`_group-label_mgqbm_298`,separator:Re,"submenu-chevron-icon":`_submenu-chevron-icon_mgqbm_322`,"is-rtl":`_is-rtl_mgqbm_326`,"item-label":`_item-label_mgqbm_330`,"item-help-text":`_item-help-text_mgqbm_336`}})))()}function focusDisclosureElement(e){if(e.focus(),e.ownerDocument.activeElement===e)return;let t=e.closest(`[inert]`);t&&(t.inert=!1),e.ownerDocument.defaultView?.HTMLElement.prototype.focus.call(e)}function useMenuItemHideOnClick(e,t){return(0,o.useCallback)(n=>{if(!(typeof t==`function`?t(n):t))return!1;if(!e||!(`hideAll`in e))return!0;let r=e.getState().contentElement,i=r?.ownerDocument.activeElement;if(r?.contains(i??null)){let t=e;for(;t.parent;)t=t.parent;let n=t.getState().disclosureElement;n&&focusDisclosureElement(n)}return!0},[t,e])}function init_use_menu_item_hide_on_click(){return(init_use_menu_item_hide_on_click=e((()=>{a()})))()}var E,D;function init_item(){return(init_item=e((()=>{r(),le(),a(),init_style_module(),init_context(),init_use_menu_item_hide_on_click(),E=i(),D=(0,o.forwardRef)(function UnforwardedItem({className:e,prefix:t,suffix:r,children:i,disabled:a=!1,hideOnClick:s=!0,store:c,...l},u){let d=(0,o.useContext)(x),f=c??d?.store,p=useMenuItemHideOnClick(f,s);if(!d?.store||!f)throw Error(`Menu.Item can only be rendered inside a Menu component`);return(0,E.jsxs)(ce,{ref:u,...l,className:n(T.item,e),accessibleWhenDisabled:!0,disabled:a,store:f,hideOnClick:p,children:[(0,E.jsx)(`span`,{className:T[`item-prefix-wrapper`],children:t}),(0,E.jsxs)(`div`,{className:T[`item-content-wrapper`],children:[(0,E.jsx)(`div`,{className:T[`item-children-wrapper`],children:i}),r&&(0,E.jsx)(`span`,{className:T[`item-suffix-wrapper`],children:r})]})]})});try{D.__docgenInfo={description:``,displayName:`Item`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/item.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:"The contents of the menu item, which could include one instance of the\n`Menu.ItemLabel` component and/or one instance of the `Menu.ItemHelpText`\ncomponent.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!0,tags:{},type:{name:`ReactNode`}},prefix:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`The contents of the menu item's prefix, such as an icon.`,name:`prefix`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`ReactNode`}},suffix:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`The contents of the menu item's suffix, such as a keyboard shortcut.`,name:`suffix`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`ReactNode`}},hideOnClick:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`Determines if the menu should hide when this item is clicked.

**Note**: This behavior isn't triggered if this menu item is rendered as a
link and modifier keys are used to either open the link in a new tab or
download it.`,name:`hideOnClick`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`BooleanOrCallback<MouseEvent<HTMLElement, MouseEvent>>`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:"Determines if the element is disabled. This sets the `aria-disabled`\nattribute accordingly, enabling support for all elements, including those\nthat don't support the native `disabled` attribute.",name:`disabled`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`boolean`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`Allows the component to be rendered as a different HTML element or React
component. The value can be a React element or a function that takes in the
original component props and gives back a React element with the props
merged.`,name:`render`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`ReactElement<unknown, string | JSXElementConstructor<any>> | RenderProp<HTMLAttributes<any> & { ref?: Ref<any>; }>`}},store:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`The ariakit menu store. This prop is only meant for internal use.
@ignore`,name:`store`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`MenubarStore | MenuStore<MenuStoreValues>`}}},tags:{}}}catch{}})))()}var O,k;function init_checkbox_item(){return(init_checkbox_item=e((()=>{r(),se(),xe(),a(),m(),init_context(),init_style_module(),init_use_menu_item_hide_on_click(),O=i(),k=(0,o.forwardRef)(function UnforwardedCheckboxItem({className:e,suffix:t,children:r,disabled:i=!1,hideOnClick:a=!1,...s},c){let l=(0,o.useContext)(x)?.store,u=useMenuItemHideOnClick(l,a);if(!l)throw Error(`Menu.CheckboxItem can only be rendered inside a Menu component`);return(0,O.jsxs)(ye,{ref:c,...s,className:n(T.item,T[`checkbox-item`],e),accessibleWhenDisabled:!0,disabled:i,store:l,hideOnClick:u,children:[(0,O.jsx)(pe,{store:l,render:(0,O.jsx)(`span`,{className:T[`item-prefix-wrapper`]}),style:{width:`auto`,height:`auto`},children:(0,O.jsx)(h,{icon:ee,size:24})}),(0,O.jsxs)(`div`,{className:T[`item-content-wrapper`],children:[(0,O.jsx)(`div`,{className:T[`item-children-wrapper`],children:r}),t&&(0,O.jsx)(`span`,{className:T[`item-suffix-wrapper`],children:t})]})]})});try{k.__docgenInfo={description:``,displayName:`CheckboxItem`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/checkbox-item.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:"The contents of the menu item, which could include one instance of the\n`Menu.ItemLabel` component and/or one instance of the `Menu.ItemHelpText`\ncomponent.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!0,tags:{},type:{name:`ReactNode`}},suffix:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`The contents of the menu item's suffix, such as a keyboard shortcut.`,name:`suffix`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`ReactNode`}},hideOnClick:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`Determines if the menu should hide when this item is clicked.

**Note**: This behavior isn't triggered if this menu item is rendered as a
link and modifier keys are used to either open the link in a new tab or
download it.`,name:`hideOnClick`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`BooleanOrCallback<MouseEvent<HTMLElement, MouseEvent>>`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:"Determines if the element is disabled. This sets the `aria-disabled`\nattribute accordingly, enabling support for all elements, including those\nthat don't support the native `disabled` attribute.",name:`disabled`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`boolean`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`Allows the component to be rendered as a different HTML element or React
component. The value can be a React element or a function that takes in the
original component props and gives back a React element with the props
merged.`,name:`render`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`ReactElement<unknown, string | JSXElementConstructor<any>> | RenderProp<HTMLAttributes<any> & { ref?: Ref<any>; }>`}},name:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`The checkbox menu item's name.`,name:`name`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!0,tags:{},type:{name:`string`}},value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:"The checkbox item's value, useful when using multiple checkbox menu items\nassociated to the same `name`.",name:`value`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`string | number | readonly string[]`}},checked:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`The controlled checked state of the checkbox menu item.

Note: this prop will override the \`defaultChecked\` prop.`,name:`checked`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`boolean`}},defaultChecked:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`The checked state of the checkbox menu item when it is initially rendered.
Use when not wanting to control its checked state.

Note: this prop will be overridden by the \`checked\` prop, if it is defined.`,name:`defaultChecked`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`boolean`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`}],description:`A function that is called when the checkbox's checked state changes.`,name:`onChange`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`CheckboxItemProps`},required:!1,tags:{},type:{name:`ChangeEventHandler<HTMLInputElement, HTMLInputElement>`}}},tags:{}}}catch{}})))()}var A,ze,j;function init_radio_item(){return(init_radio_item=e((()=>{r(),ge(),xe(),a(),m(),u(),init_context(),init_style_module(),init_use_menu_item_hide_on_click(),A=i(),ze=(0,A.jsx)(l,{xmlns:`http://www.w3.org/2000/svg`,viewBox:`0 0 24 24`,children:(0,A.jsx)(d,{cx:12,cy:12,r:3})}),j=(0,o.forwardRef)(function UnforwardedRadioItem({className:e,suffix:t,children:r,disabled:i=!1,hideOnClick:a=!1,...s},c){let l=(0,o.useContext)(x)?.store,u=useMenuItemHideOnClick(l,a);if(!l)throw Error(`Menu.RadioItem can only be rendered inside a Menu component`);return(0,A.jsxs)(ae,{ref:c,...s,className:n(T.item,T[`radio-item`],e),accessibleWhenDisabled:!0,disabled:i,store:l,hideOnClick:u,children:[(0,A.jsx)(pe,{store:l,render:(0,A.jsx)(`span`,{className:T[`item-prefix-wrapper`]}),style:{width:`auto`,height:`auto`},children:(0,A.jsx)(h,{icon:ze,size:24})}),(0,A.jsxs)(`div`,{className:T[`item-content-wrapper`],children:[(0,A.jsx)(`div`,{className:T[`item-children-wrapper`],children:r}),t&&(0,A.jsx)(`span`,{className:T[`item-suffix-wrapper`],children:t})]})]})});try{j.__docgenInfo={description:``,displayName:`RadioItem`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/radio-item.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:"The contents of the menu item, which could include one instance of the\n`Menu.ItemLabel` component and/or one instance of the `Menu.ItemHelpText`\ncomponent.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!0,tags:{},type:{name:`ReactNode`}},suffix:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`The contents of the menu item's suffix, such as a keyboard shortcut.`,name:`suffix`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`ReactNode`}},hideOnClick:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`Determines if the menu should hide when this item is clicked.

**Note**: This behavior isn't triggered if this menu item is rendered as a
link and modifier keys are used to either open the link in a new tab or
download it.`,name:`hideOnClick`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`BooleanOrCallback<MouseEvent<HTMLElement, MouseEvent>>`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:"Determines if the element is disabled. This sets the `aria-disabled`\nattribute accordingly, enabling support for all elements, including those\nthat don't support the native `disabled` attribute.",name:`disabled`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`boolean`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`Allows the component to be rendered as a different HTML element or React
component. The value can be a React element or a function that takes in the
original component props and gives back a React element with the props
merged.`,name:`render`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`ReactElement<unknown, string | JSXElementConstructor<any>> | RenderProp<HTMLAttributes<any> & { ref?: Ref<any>; }>`}},name:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`The radio item's name.`,name:`name`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!0,tags:{},type:{name:`string`}},value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`The radio item's value.`,name:`value`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!0,tags:{},type:{name:`string | number`}},checked:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`The controlled checked state of the radio menu item.

Note: this prop will override the \`defaultChecked\` prop.`,name:`checked`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`boolean`}},defaultChecked:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`The checked state of the radio menu item when it is initially rendered.
Use when not wanting to control its checked state.

Note: this prop will be overridden by the \`checked\` prop, if it is defined.`,name:`defaultChecked`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`boolean`}},onChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`}],description:`A function that is called when the checkbox's checked state changes.`,name:`onChange`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`RadioItemProps`},required:!1,tags:{},type:{name:`BivariantCallback<(event: ChangeEvent<HTMLInputElement, Element>) => void>`}}},tags:{}}}catch{}})))()}var Be,M;function init_group(){return(init_group=e((()=>{r(),ue(),a(),init_context(),init_style_module(),Be=i(),M=(0,o.forwardRef)(function UnforwardedGroup({className:e,...t},r){let i=(0,o.useContext)(x);if(!i?.store)throw Error(`Menu.Group can only be rendered inside a Menu component`);return(0,Be.jsx)(de,{ref:r,...t,className:n(T.group,e),store:i.store})});try{M.__docgenInfo={description:``,displayName:`Group`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/group.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`GroupProps`}],description:"The contents of the menu group, which should include one instance of the\n`Menu.GroupLabel` component and one or more instances of `Menu.Item`,\n`Menu.CheckboxItem`, and `Menu.RadioItem`.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`GroupProps`},required:!0,tags:{},type:{name:`ReactNode`}}},tags:{}}}catch{}})))()}var N,P;function init_group_label(){return(init_group_label=e((()=>{r(),me(),a(),init_context(),je(),init_style_module(),N=i(),P=(0,o.forwardRef)(function Group({className:e,...t},r){let i=(0,o.useContext)(x);if(!i?.store)throw Error(`Menu.GroupLabel can only be rendered inside a Menu component`);return(0,N.jsx)(_e,{ref:r,render:(0,N.jsx)(Me,{upperCase:!0,variant:`muted`,size:`11px`,weight:`var(--wpds-typography-font-weight-emphasis, 600)`,lineHeight:`16px`}),...t,className:n(T[`group-label`],e),store:i.store})});try{P.__docgenInfo={description:``,displayName:`GroupLabel`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/group-label.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`GroupLabelProps`}],description:`The contents of the menu group label, which should provide an accessible
label for the menu group.`,name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`GroupLabelProps`},required:!0,tags:{},type:{name:`ReactNode`}}},tags:{}}}catch{}})))()}var Ve,F;function init_separator(){return(init_separator=e((()=>{r(),he(),a(),init_context(),init_style_module(),Ve=i(),F=(0,o.forwardRef)(function UnforwardedSeparator({className:e,...t},r){let i=(0,o.useContext)(x);if(!i?.store)throw Error(`Menu.Separator can only be rendered inside a Menu component`);return(0,Ve.jsx)(be,{ref:r,...t,className:n(T.separator,e,{[T[`is-toolbar`]]:i.variant===`toolbar`}),store:i.store})});try{F.__docgenInfo={description:``,displayName:`Separator`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/separator.tsx`,methods:[],props:{},tags:{}}}catch{}})))()}var He,I;function init_item_label(){return(init_item_label=e((()=>{r(),a(),init_context(),Ae(),init_style_module(),He=i(),I=(0,o.forwardRef)(function UnforwardedItemLabel({className:e,...t},r){if(!(0,o.useContext)(x)?.store)throw Error(`Menu.ItemLabel can only be rendered inside a Menu component`);return(0,He.jsx)(g,{numberOfLines:1,ref:r,...t,className:n(T[`item-label`],e)})});try{I.__docgenInfo={description:``,displayName:`ItemLabel`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/item-label.tsx`,methods:[],props:{as:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/context/wordpress-component.ts`,name:`TypeLiteral`}],description:`The HTML element or React component to render the component as.`,name:`as`,required:!1,tags:{},type:{name:`keyof IntrinsicElements | JSXElementConstructor<any>`}}},tags:{}}}catch{}})))()}var Ue,L;function init_item_help_text(){return(init_item_help_text=e((()=>{r(),a(),init_context(),Ae(),init_style_module(),Ue=i(),L=(0,o.forwardRef)(function UnforwardedItemHelpText({className:e,...t},r){if(!(0,o.useContext)(x)?.store)throw Error(`Menu.ItemHelpText can only be rendered inside a Menu component`);return(0,Ue.jsx)(g,{numberOfLines:2,ref:r,...t,className:n(T[`item-help-text`],e)})});try{L.__docgenInfo={description:``,displayName:`ItemHelpText`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/item-help-text.tsx`,methods:[],props:{as:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/context/wordpress-component.ts`,name:`TypeLiteral`}],description:`The HTML element or React component to render the component as.`,name:`as`,required:!1,tags:{},type:{name:`keyof IntrinsicElements | JSXElementConstructor<any>`}}},tags:{}}}catch{}})))()}var We,R;function init_trigger_button(){return(init_trigger_button=e((()=>{Se(),a(),init_context(),We=i(),R=(0,o.forwardRef)(function UnforwardedTriggerButton({children:e,disabled:t=!1,...n},r){let i=(0,o.useContext)(x);if(!i?.store)throw Error(`Menu.TriggerButton can only be rendered inside a Menu component`);if(i.store.parent)throw Error(`Menu.TriggerButton should not be rendered inside a nested Menu component. Use Menu.SubmenuTriggerItem instead.`);return(0,We.jsx)(ie,{ref:r,...n,disabled:t,store:i.store,children:e})});try{R.__docgenInfo={description:``,displayName:`TriggerButton`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/trigger-button.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`}],description:`The contents of the menu trigger button.`,name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`},required:!1,tags:{},type:{name:`ReactNode`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`}],description:`Allows the component to be rendered as a different HTML element or React
component. The value can be a React element or a function that takes in the
original component props and gives back a React element with the props
merged.`,name:`render`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`},required:!1,tags:{},type:{name:`ReactElement<unknown, string | JSXElementConstructor<any>> | RenderProp<HTMLAttributes<any> & { ref?: Ref<any>; }>`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`}],description:"Determines if the element is disabled. This sets the `aria-disabled`\nattribute accordingly, enabling support for all elements, including those\nthat don't support the native `disabled` attribute.\n\nThis feature can be combined with the `accessibleWhenDisabled` prop to\nmake disabled elements still accessible via keyboard.",name:`disabled`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`},required:!1,tags:{},type:{name:`boolean`}},accessibleWhenDisabled:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`}],description:`Indicates whether the element should be focusable even when it is
\`disabled\`.

This is important when discoverability is a concern. For example:

> A toolbar in an editor contains a set of special smart paste functions
that are disabled when the clipboard is empty or when the function is not
applicable to the current content of the clipboard. It could be helpful to
keep the disabled buttons focusable if the ability to discover their
functionality is primarily via their presence on the toolbar.

Learn more on [Focusability of disabled
controls](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#focusabilityofdisabledcontrols).`,name:`accessibleWhenDisabled`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`TriggerButtonProps`},required:!1,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}})))()}var z,B;function init_submenu_trigger_item(){return(init_submenu_trigger_item=e((()=>{r(),Se(),a(),m(),c(),init_context(),init_item(),_(),init_style_module(),z=i(),B=(0,o.forwardRef)(function UnforwardedSubmenuTriggerItem({suffix:e,...t},r){let i=(0,o.useContext)(x);if(!i?.store.parent)throw Error(`Menu.SubmenuTriggerItem can only be rendered inside a nested Menu component`);return(0,z.jsx)(ie,{ref:r,accessibleWhenDisabled:!0,store:i.store,render:(0,z.jsx)(D,{...t,store:i.store.parent,suffix:(0,z.jsxs)(z.Fragment,{children:[e,(0,z.jsx)(v,{className:n(T[`submenu-chevron-icon`],{[T[`is-rtl`]]:s()}),"aria-hidden":`true`,icon:f,size:24,preserveAspectRatio:`xMidYMid slice`})]})})})});try{B.__docgenInfo={description:``,displayName:`SubmenuTriggerItem`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/submenu-trigger-item.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:"The contents of the menu item, which could include one instance of the\n`Menu.ItemLabel` component and/or one instance of the `Menu.ItemHelpText`\ncomponent.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!0,tags:{},type:{name:`ReactNode`}},prefix:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`The contents of the menu item's prefix, such as an icon.`,name:`prefix`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`ReactNode`}},suffix:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`The contents of the menu item's suffix, such as a keyboard shortcut.`,name:`suffix`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`ReactNode`}},hideOnClick:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`Determines if the menu should hide when this item is clicked.

**Note**: This behavior isn't triggered if this menu item is rendered as a
link and modifier keys are used to either open the link in a new tab or
download it.`,name:`hideOnClick`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`BooleanOrCallback<MouseEvent<HTMLElement, MouseEvent>>`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:"Determines if the element is disabled. This sets the `aria-disabled`\nattribute accordingly, enabling support for all elements, including those\nthat don't support the native `disabled` attribute.",name:`disabled`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`boolean`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`Allows the component to be rendered as a different HTML element or React
component. The value can be a React element or a function that takes in the
original component props and gives back a React element with the props
merged.`,name:`render`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`ReactElement<unknown, string | JSXElementConstructor<any>> | RenderProp<HTMLAttributes<any> & { ref?: Ref<any>; }>`}},store:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`}],description:`The ariakit menu store. This prop is only meant for internal use.
@ignore`,name:`store`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`ItemProps`},required:!1,tags:{},type:{name:`MenubarStore | MenuStore<MenuStoreValues>`}}},tags:{}}}catch{}})))()}var V,H;function init_popover(){return(init_popover=e((()=>{r(),re(),oe(),a(),init_style_module(),init_context(),V=i(),H=(0,o.forwardRef)(function UnforwardedPopover({gutter:e,shift:t,modal:r=!0,...i},a){let s=(0,o.useContext)(x),c=ne(s?.store,`currentPlacement`)?.split(`-`)[0],l=(0,o.useCallback)(e=>(e.preventDefault(),!0),[]),u=ne(s?.store,`rtl`)?`rtl`:`ltr`,d=(0,o.useMemo)(()=>({dir:u,style:{direction:u}}),[u]);if(!s?.store)throw Error(`Menu.Popover can only be rendered inside a Menu component`);let f=(0,o.useCallback)(e=>(0,V.jsx)(`div`,{className:T[`menu-motion-root`],children:(0,V.jsx)(`div`,{...e,className:n(T[`menu-surface`],e.className,{[T[`is-toolbar`]]:s.variant===`toolbar`})})}),[s.variant]);return(0,V.jsx)(Ce,{...i,className:n(T.menu,i.className),ref:a,modal:r,store:s.store,gutter:e??(s.store.parent?0:8),shift:t??(s.store.parent?-4:0),hideOnHoverOutside:!1,"data-side":c,"data-submenu":!!s.store.parent||void 0,wrapperProps:d,hideOnEscape:l,unmountOnHide:!0,render:f})});try{H.__docgenInfo={description:``,displayName:`Popover`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/popover.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`}],description:"The contents of the menu popover, which should include instances of the\n`Menu.Item`, `Menu.CheckboxItem`, `Menu.RadioItem`, `Menu.Group`, and\n`Menu.Separator` components.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`},required:!1,tags:{},type:{name:`ReactNode`}},modal:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`}],description:`The modality of the menu popover. When set to true, interaction with
outside elements will be disabled and only menu content will be visible to
screen readers.

Determines whether the menu popover is modal. Modal dialogs have distinct
states and behaviors:
- The \`portal\` and \`preventBodyScroll\` props are set to \`true\`. They can
  still be manually set to \`false\`.
- When the dialog is open, element tree outside it will be inert.`,name:`modal`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`},required:!1,tags:{},type:{name:`boolean`}},gutter:{defaultValue:{value:`8 for root-level menus, 16 for nested menus`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`}],description:`The distance between the popover and the anchor element.`,name:`gutter`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`},required:!1,tags:{},type:{name:`number`}},shift:{defaultValue:{value:`0 for root-level menus, -8 for nested menus`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`}],description:`The skidding of the popover along the anchor element. Can be set to
negative values to make the popover shift to the opposite side.`,name:`shift`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`},required:!1,tags:{},type:{name:`number`}},hideOnEscape:{defaultValue:{value:"`( event ) => { event.preventDefault(); return true; }`"},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`}],description:`Determines if the menu popover will hide when the user presses the
Escape key.

This prop can be either a boolean or a function that accepts an event as an
argument and returns a boolean. The event object represents the keydown
event that initiated the hide action, which could be either a native
keyboard event or a React synthetic event.`,name:`hideOnEscape`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`PopoverProps`},required:!1,tags:{},type:{name:`BooleanOrCallback<KeyboardEvent | React.KeyboardEvent<Element>>`}}},tags:{}}}catch{}})))()}var Ge,UnconnectedMenu,U;function init_menu(){return(init_menu=e((()=>{ve(),a(),c(),ke(),De(),init_context(),init_item(),init_checkbox_item(),init_radio_item(),init_group(),init_group_label(),init_separator(),init_item_label(),init_item_help_text(),init_trigger_button(),init_submenu_trigger_item(),init_popover(),Ge=i(),UnconnectedMenu=e=>{let{children:t,defaultOpen:n=!1,open:r,onOpenChange:i,placement:a,variant:c}=Ee(e,`Menu`),l=(0,o.useContext)(x),u=s(),d=a??(l?.store?`right-start`:`bottom-start`);u&&(/right/.test(d)?d=d.replace(`right`,`left`):/left/.test(d)&&(d=d.replace(`left`,`right`)));let f=fe({parent:l?.store,open:r,defaultOpen:n,placement:d,focusLoop:!0,setOpen(e){i?.(e)},rtl:u}),p=(0,o.useMemo)(()=>({store:f,variant:c}),[f,c]);return(0,Ge.jsx)(x.Provider,{value:p,children:t})},U=Object.assign(Te(UnconnectedMenu,`Menu`),{Context:Object.assign(x,{displayName:`Menu.Context`}),Item:Object.assign(D,{displayName:`Menu.Item`}),RadioItem:Object.assign(j,{displayName:`Menu.RadioItem`}),CheckboxItem:Object.assign(k,{displayName:`Menu.CheckboxItem`}),Group:Object.assign(M,{displayName:`Menu.Group`}),GroupLabel:Object.assign(P,{displayName:`Menu.GroupLabel`}),Separator:Object.assign(F,{displayName:`Menu.Separator`}),ItemLabel:Object.assign(I,{displayName:`Menu.ItemLabel`}),ItemHelpText:Object.assign(L,{displayName:`Menu.ItemHelpText`}),Popover:Object.assign(H,{displayName:`Menu.Popover`}),TriggerButton:Object.assign(R,{displayName:`Menu.TriggerButton`}),SubmenuTriggerItem:Object.assign(B,{displayName:`Menu.SubmenuTriggerItem`})});try{U.__docgenInfo={description:"Menu is a collection of React components that combine to render\nARIA-compliant [menu](https://www.w3.org/WAI/ARIA/apg/patterns/menu/) and\n[menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menubutton/) patterns.\n\n`Menu` itself is a wrapper component and context provider.\nIt is responsible for managing the state of the menu and its items, and for\nrendering the `Menu.TriggerButton` (or the `Menu.SubmenuTriggerItem`)\ncomponent, and the `Menu.Popover` component.\n\nThis component is deprecated. When building for the Gutenberg repo, use `Menu` from `@wordpress/ui` instead. Otherwise, continue using `DropdownMenu` for now.",displayName:`Menu`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/index.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:"The elements, which should include one instance of the `Menu.TriggerButton`\ncomponent and one instance of the `Menu.Popover` component.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`ReactNode`}},defaultOpen:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:`Whether the menu popover and its contents should be visible by default.

Note: this prop will be overridden by the \`open\` prop if it is
provided (meaning the component will be used in "controlled" mode).`,name:`defaultOpen`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`boolean`}},open:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:`Whether the menu popover and its contents should be visible.
Should be used in conjunction with \`onOpenChange\` in order to control
the open state of the menu popover.

Note: this prop will set the component in "controlled" mode, and it will
override the \`defaultOpen\` prop.`,name:`open`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`boolean`}},onOpenChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:"A callback that gets called when the `open` state changes.",name:`onOpenChange`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`((open: boolean) => void)`}},placement:{defaultValue:{value:`'bottom-start' for root-level menus, 'right-start' for submenus`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:`The placement of the menu popover.`,name:`placement`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`enum`,raw:`Placement`,value:[{value:`"left"`},{value:`"right"`},{value:`"top"`},{value:`"bottom"`},{value:`"left-end"`},{value:`"left-start"`},{value:`"right-end"`},{value:`"right-start"`},{value:`"top-end"`},{value:`"top-start"`},{value:`"bottom-end"`},{value:`"bottom-start"`}]}}},tags:{deprecated:``}}}catch{}try{U.__docgenInfo={description:"Menu is a collection of React components that combine to render\nARIA-compliant [menu](https://www.w3.org/WAI/ARIA/apg/patterns/menu/) and\n[menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menubutton/) patterns.\n\n`Menu` itself is a wrapper component and context provider.\nIt is responsible for managing the state of the menu and its items, and for\nrendering the `Menu.TriggerButton` (or the `Menu.SubmenuTriggerItem`)\ncomponent, and the `Menu.Popover` component.\n\nThis component is deprecated. When building for the Gutenberg repo, use `Menu` from `@wordpress/ui` instead. Otherwise, continue using `DropdownMenu` for now.",displayName:`menu`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu/index.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:"The elements, which should include one instance of the `Menu.TriggerButton`\ncomponent and one instance of the `Menu.Popover` component.",name:`children`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`ReactNode`}},defaultOpen:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:`Whether the menu popover and its contents should be visible by default.

Note: this prop will be overridden by the \`open\` prop if it is
provided (meaning the component will be used in "controlled" mode).`,name:`defaultOpen`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`boolean`}},open:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:`Whether the menu popover and its contents should be visible.
Should be used in conjunction with \`onOpenChange\` in order to control
the open state of the menu popover.

Note: this prop will set the component in "controlled" mode, and it will
override the \`defaultOpen\` prop.`,name:`open`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`boolean`}},onOpenChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:"A callback that gets called when the `open` state changes.",name:`onOpenChange`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`((open: boolean) => void)`}},placement:{defaultValue:{value:`'bottom-start' for root-level menus, 'right-start' for submenus`},declarations:[{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`}],description:`The placement of the menu popover.`,name:`placement`,parent:{fileName:`gutenberg/packages/components/src/menu/types.ts`,name:`Props`},required:!1,tags:{},type:{name:`enum`,raw:`Placement`,value:[{value:`"left"`},{value:`"right"`},{value:`"top"`},{value:`"bottom"`},{value:`"left-end"`},{value:`"left-start"`},{value:`"right-end"`},{value:`"right-start"`},{value:`"top-end"`},{value:`"top-start"`},{value:`"bottom-end"`},{value:`"bottom-start"`}]}}},tags:{deprecated:``}}}catch{}})))()}var Ke=t({Default:()=>G,InsideModal:()=>$,ToolbarVariant:()=>Q,WithCheckboxes:()=>q,WithModal:()=>Y,WithRadios:()=>J,WithSlotFill:()=>Z,WithSubmenu:()=>K,default:()=>Je}),W,qe,Je,G,K,q,J,Y,X,Slot,Fill,Z,Ye,Q,$;function init_index_story(){return(init_index_story=e((()=>{m(),a(),init_menu(),_(),Ne(),Le(),Pe(),we(),W=i(),{fn:qe}=__STORYBOOK_MODULE_TEST__,Je={id:`components-menu`,title:`Components/@wordpress-components/Deprecated/Menu`,component:U,subcomponents:{Item:U.Item,CheckboxItem:U.CheckboxItem,Group:U.Group,GroupLabel:U.GroupLabel,Separator:U.Separator,Context:U.Context,RadioItem:U.RadioItem,ItemLabel:U.ItemLabel,ItemHelpText:U.ItemHelpText,TriggerButton:U.TriggerButton,SubmenuTriggerItem:U.SubmenuTriggerItem,Popover:U.Popover},args:{onOpenChange:qe()},argTypes:{children:{control:!1}},tags:[`status-private`],parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`shown`},source:{excludeDecorators:!0}},componentStatus:{status:`not-recommended`,whereUsed:`global`,notes:"Deprecated. When building for the Gutenberg repo, use [`Menu`](?path=/docs/design-system-components-menu--docs) from `@wordpress/ui` instead. Otherwise, continue using `DropdownMenu` for now."}}},G={args:{children:(0,W.jsxs)(W.Fragment,{children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Label`})}),(0,W.jsxs)(U.Item,{children:[(0,W.jsx)(U.ItemLabel,{children:`Label`}),(0,W.jsx)(U.ItemHelpText,{children:`Help text`})]}),(0,W.jsxs)(U.Item,{children:[(0,W.jsx)(U.ItemLabel,{children:`Label`}),(0,W.jsx)(U.ItemHelpText,{children:`The menu item help text is automatically truncated when there are more than two lines of text`})]}),(0,W.jsxs)(U.Item,{hideOnClick:!1,children:[(0,W.jsx)(U.ItemLabel,{children:`Label`}),(0,W.jsx)(U.ItemHelpText,{children:`This item doesn't close the menu on click`})]}),(0,W.jsx)(U.Item,{disabled:!0,children:`Disabled item`}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Group label`}),(0,W.jsx)(U.Item,{prefix:(0,W.jsx)(v,{icon:p,size:24}),children:(0,W.jsx)(U.ItemLabel,{children:`With prefix`})}),(0,W.jsx)(U.Item,{suffix:`⌘S`,children:`With suffix`}),(0,W.jsxs)(U.Item,{disabled:!0,prefix:(0,W.jsx)(v,{icon:te,size:24}),suffix:`⌥⌘T`,children:[(0,W.jsx)(U.ItemLabel,{children:`Disabled with prefix and suffix`}),(0,W.jsx)(U.ItemHelpText,{children:`And help text`})]})]})]})]})}},K={args:{...G.args,children:(0,W.jsxs)(W.Fragment,{children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:`Level 1 item`}),(0,W.jsxs)(U,{children:[(0,W.jsx)(U.SubmenuTriggerItem,{suffix:`Suffix`,children:(0,W.jsx)(U.ItemLabel,{children:`Submenu trigger item with a long label`})}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 2 item`})}),(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 2 item`})}),(0,W.jsxs)(U,{children:[(0,W.jsx)(U.SubmenuTriggerItem,{children:(0,W.jsx)(U.ItemLabel,{children:`Submenu trigger`})}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 3 item`})}),(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 3 item`})})]})]})]})]})]})]})}},q={render:function WithCheckboxesRender(e){let[t,n]=(0,o.useState)(!1),[r,i]=(0,o.useState)(!0),[a,s]=(0,o.useState)([`b`]),onMultipleCheckboxesCheckedChange=e=>{s(t=>t.includes(e.target.value)?t.filter(t=>t!==e.target.value):[...t,e.target.value])};return(0,W.jsxs)(U,{...e,children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Single selection, uncontrolled`}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-individual-uncontrolled-a`,value:`a`,suffix:`⌥⌘T`,children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item A`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially unchecked`})]}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-individual-uncontrolled-b`,value:`b`,defaultChecked:!0,children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item B`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially checked`})]})]}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Single selection, controlled`}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-individual-controlled-a`,value:`a`,checked:t,onChange:e=>{n(e.target.checked)},children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item A`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially unchecked`})]}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-individual-controlled-b`,value:`b`,checked:r,onChange:e=>i(e.target.checked),children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item B`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially checked`})]})]}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Multiple selection, uncontrolled`}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-multiple-uncontrolled`,value:`a`,children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item A`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially unchecked`})]}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-multiple-uncontrolled`,value:`b`,defaultChecked:!0,children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item B`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially checked`})]})]}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Multiple selection, controlled`}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-multiple-controlled`,value:`a`,checked:a.includes(`a`),onChange:onMultipleCheckboxesCheckedChange,children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item A`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially unchecked`})]}),(0,W.jsxs)(U.CheckboxItem,{name:`checkbox-multiple-controlled`,value:`b`,checked:a.includes(`b`),onChange:onMultipleCheckboxesCheckedChange,children:[(0,W.jsx)(U.ItemLabel,{children:`Checkbox item B`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially checked`})]})]})]})]})},args:{...G.args}},J={render:function WithRadiosRender(e){let[t,n]=(0,o.useState)(`two`),onRadioChange=e=>n(e.target.value);return(0,W.jsxs)(U,{...e,children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Uncontrolled`}),(0,W.jsxs)(U.RadioItem,{name:`radio-uncontrolled`,value:`one`,children:[(0,W.jsx)(U.ItemLabel,{children:`Radio item 1`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially unchecked`})]}),(0,W.jsxs)(U.RadioItem,{name:`radio-uncontrolled`,value:`two`,defaultChecked:!0,children:[(0,W.jsx)(U.ItemLabel,{children:`Radio item 2`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially checked`})]})]}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U.Group,{children:[(0,W.jsx)(U.GroupLabel,{children:`Controlled`}),(0,W.jsxs)(U.RadioItem,{name:`radio-controlled`,value:`one`,checked:t===`one`,onChange:onRadioChange,children:[(0,W.jsx)(U.ItemLabel,{children:`Radio item 1`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially unchecked`})]}),(0,W.jsxs)(U.RadioItem,{name:`radio-controlled`,value:`two`,checked:t===`two`,onChange:onRadioChange,children:[(0,W.jsx)(U.ItemLabel,{children:`Radio item 2`}),(0,W.jsx)(U.ItemHelpText,{children:`Initially checked`})]})]})]})]})},args:{...G.args}},Y={render:function WithModalRender(e){let[t,n]=(0,o.useState)(!1);return(0,W.jsxs)(W.Fragment,{children:[(0,W.jsxs)(U,{...e,children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsx)(U.Popover,{children:(0,W.jsx)(U.Item,{onClick:()=>n(!0),children:(0,W.jsx)(U.ItemLabel,{children:`Open modal`})})})]}),t&&(0,W.jsxs)(b,{onRequestClose:()=>n(!1),children:[`Modal's contents`,(0,W.jsx)(`button`,{onClick:()=>n(!1),children:`Close`})]})]})},args:{...G.args}},X=Fe(`Example`),Slot=()=>{let e=(0,o.useContext)(U.Context),t=(0,o.useMemo)(()=>({forwardedContext:[[U.Context.Provider,{value:e}]]}),[e]);return(0,W.jsx)(X.Slot,{fillProps:t,bubblesVirtually:!0,style:{display:`contents`}})},Fill=({children:e})=>{let t=(0,W.jsx)(W.Fragment,{children:e});return(0,W.jsx)(X.Fill,{children:e=>{let{forwardedContext:n=[]}=e;return n.reduce((e,[t,n])=>(0,W.jsx)(t,{...n,children:e}),t)}})},Z={render:e=>(0,W.jsxs)(Ie,{children:[(0,W.jsxs)(U,{...e,children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Item`})}),(0,W.jsx)(Slot,{})]})]}),(0,W.jsxs)(Fill,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Item from fill`})}),(0,W.jsxs)(U,{children:[(0,W.jsx)(U.SubmenuTriggerItem,{children:(0,W.jsx)(U.ItemLabel,{children:`Submenu from fill`})}),(0,W.jsx)(U.Popover,{children:(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Submenu item from fill`})})})]})]})]}),args:{...G.args}},Ye={Menu:{variant:`toolbar`}},Q={render:e=>(0,W.jsx)(Oe,{value:Ye,children:(0,W.jsxs)(U,{...e,children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 1 item`})}),(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 1 item`})}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U,{children:[(0,W.jsx)(U.SubmenuTriggerItem,{children:(0,W.jsx)(U.ItemLabel,{children:`Submenu trigger`})}),(0,W.jsx)(U.Popover,{children:(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 2 item`})})})]})]})]})}),args:{...G.args}},$={render:function InsideModalRender(e){let[t,n]=(0,o.useState)(!1);return(0,W.jsxs)(W.Fragment,{children:[(0,W.jsx)(y,{onClick:()=>n(!0),__next40pxDefaultSize:!0,variant:`secondary`,children:`Open modal`}),t&&(0,W.jsxs)(b,{onRequestClose:()=>n(!1),title:`Menu inside modal`,children:[(0,W.jsxs)(U,{...e,children:[(0,W.jsx)(U.TriggerButton,{render:(0,W.jsx)(y,{__next40pxDefaultSize:!0,variant:`secondary`}),children:`Open menu`}),(0,W.jsxs)(U.Popover,{children:[(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 1 item`})}),(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 1 item`})}),(0,W.jsx)(U.Separator,{}),(0,W.jsxs)(U,{children:[(0,W.jsx)(U.SubmenuTriggerItem,{children:(0,W.jsx)(U.ItemLabel,{children:`Submenu trigger`})}),(0,W.jsx)(U.Popover,{children:(0,W.jsx)(U.Item,{children:(0,W.jsx)(U.ItemLabel,{children:`Level 2 item`})})})]})]})]}),(0,W.jsx)(y,{__next40pxDefaultSize:!0,onClick:()=>n(!1),children:`Close modal`})]})]})},args:{...G.args},parameters:{docs:{source:{type:`code`}}}},G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
  args: {
    children: <>
                <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                    Open menu
                </Menu.TriggerButton>
                <Menu.Popover>
                    <Menu.Item>
                        <Menu.ItemLabel>Label</Menu.ItemLabel>
                    </Menu.Item>
                    <Menu.Item>
                        <Menu.ItemLabel>Label</Menu.ItemLabel>
                        <Menu.ItemHelpText>Help text</Menu.ItemHelpText>
                    </Menu.Item>
                    <Menu.Item>
                        <Menu.ItemLabel>Label</Menu.ItemLabel>
                        <Menu.ItemHelpText>
                            The menu item help text is automatically truncated
                            when there are more than two lines of text
                        </Menu.ItemHelpText>
                    </Menu.Item>
                    <Menu.Item hideOnClick={false}>
                        <Menu.ItemLabel>Label</Menu.ItemLabel>
                        <Menu.ItemHelpText>
                            This item doesn&apos;t close the menu on click
                        </Menu.ItemHelpText>
                    </Menu.Item>
                    <Menu.Item disabled>Disabled item</Menu.Item>
                    <Menu.Separator />
                    <Menu.Group>
                        <Menu.GroupLabel>Group label</Menu.GroupLabel>
                        <Menu.Item prefix={<Icon icon={customLink} size={24} />}>
                            <Menu.ItemLabel>With prefix</Menu.ItemLabel>
                        </Menu.Item>
                        <Menu.Item suffix="⌘S">With suffix</Menu.Item>
                        <Menu.Item disabled prefix={<Icon icon={formatCapitalize} size={24} />} suffix="⌥⌘T">
                            <Menu.ItemLabel>
                                Disabled with prefix and suffix
                            </Menu.ItemLabel>
                            <Menu.ItemHelpText>And help text</Menu.ItemHelpText>
                        </Menu.Item>
                    </Menu.Group>
                </Menu.Popover>
            </>
  }
}`,...G.parameters?.docs?.source}}},K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    children: <>
                <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                    Open menu
                </Menu.TriggerButton>
                <Menu.Popover>
                    <Menu.Item>Level 1 item</Menu.Item>
                    <Menu>
                        <Menu.SubmenuTriggerItem suffix="Suffix">
                            <Menu.ItemLabel>
                                Submenu trigger item with a long label
                            </Menu.ItemLabel>
                        </Menu.SubmenuTriggerItem>
                        <Menu.Popover>
                            <Menu.Item>
                                <Menu.ItemLabel>Level 2 item</Menu.ItemLabel>
                            </Menu.Item>
                            <Menu.Item>
                                <Menu.ItemLabel>Level 2 item</Menu.ItemLabel>
                            </Menu.Item>
                            <Menu>
                                <Menu.SubmenuTriggerItem>
                                    <Menu.ItemLabel>
                                        Submenu trigger
                                    </Menu.ItemLabel>
                                </Menu.SubmenuTriggerItem>
                                <Menu.Popover>
                                    <Menu.Item>
                                        <Menu.ItemLabel>
                                            Level 3 item
                                        </Menu.ItemLabel>
                                    </Menu.Item>
                                    <Menu.Item>
                                        <Menu.ItemLabel>
                                            Level 3 item
                                        </Menu.ItemLabel>
                                    </Menu.Item>
                                </Menu.Popover>
                            </Menu>
                        </Menu.Popover>
                    </Menu>
                </Menu.Popover>
            </>
  }
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  render: function WithCheckboxesRender(props: Props) {
    const [isAChecked, setAChecked] = useState(false);
    const [isBChecked, setBChecked] = useState(true);
    const [multipleCheckboxesValue, setMultipleCheckboxesValue] = useState<string[]>(['b']);
    const onMultipleCheckboxesCheckedChange: React.ComponentProps<typeof Menu.CheckboxItem>['onChange'] = e => {
      setMultipleCheckboxesValue(prevValues => {
        if (prevValues.includes(e.target.value)) {
          return prevValues.filter(val => val !== e.target.value);
        }
        return [...prevValues, e.target.value];
      });
    };
    return <Menu {...props}>
                <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                    Open menu
                </Menu.TriggerButton>
                <Menu.Popover>
                    <Menu.Group>
                        <Menu.GroupLabel>
                            Single selection, uncontrolled
                        </Menu.GroupLabel>
                        <Menu.CheckboxItem name="checkbox-individual-uncontrolled-a" value="a" suffix="⌥⌘T">
                            <Menu.ItemLabel>Checkbox item A</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially unchecked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                        <Menu.CheckboxItem name="checkbox-individual-uncontrolled-b" value="b" defaultChecked>
                            <Menu.ItemLabel>Checkbox item B</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially checked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                    </Menu.Group>
                    <Menu.Separator />
                    <Menu.Group>
                        <Menu.GroupLabel>
                            Single selection, controlled
                        </Menu.GroupLabel>
                        <Menu.CheckboxItem name="checkbox-individual-controlled-a" value="a" checked={isAChecked} onChange={e => {
            setAChecked(e.target.checked);
          }}>
                            <Menu.ItemLabel>Checkbox item A</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially unchecked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                        <Menu.CheckboxItem name="checkbox-individual-controlled-b" value="b" checked={isBChecked} onChange={e => setBChecked(e.target.checked)}>
                            <Menu.ItemLabel>Checkbox item B</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially checked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                    </Menu.Group>
                    <Menu.Separator />
                    <Menu.Group>
                        <Menu.GroupLabel>
                            Multiple selection, uncontrolled
                        </Menu.GroupLabel>
                        <Menu.CheckboxItem name="checkbox-multiple-uncontrolled" value="a">
                            <Menu.ItemLabel>Checkbox item A</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially unchecked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                        <Menu.CheckboxItem name="checkbox-multiple-uncontrolled" value="b" defaultChecked>
                            <Menu.ItemLabel>Checkbox item B</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially checked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                    </Menu.Group>
                    <Menu.Separator />
                    <Menu.Group>
                        <Menu.GroupLabel>
                            Multiple selection, controlled
                        </Menu.GroupLabel>
                        <Menu.CheckboxItem name="checkbox-multiple-controlled" value="a" checked={multipleCheckboxesValue.includes('a')} onChange={onMultipleCheckboxesCheckedChange}>
                            <Menu.ItemLabel>Checkbox item A</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially unchecked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                        <Menu.CheckboxItem name="checkbox-multiple-controlled" value="b" checked={multipleCheckboxesValue.includes('b')} onChange={onMultipleCheckboxesCheckedChange}>
                            <Menu.ItemLabel>Checkbox item B</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially checked
                            </Menu.ItemHelpText>
                        </Menu.CheckboxItem>
                    </Menu.Group>
                </Menu.Popover>
            </Menu>;
  },
  args: {
    ...Default.args
  }
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  render: function WithRadiosRender(props: Props) {
    const [radioValue, setRadioValue] = useState('two');
    const onRadioChange: React.ComponentProps<typeof Menu.RadioItem>['onChange'] = e => setRadioValue(e.target.value);
    return <Menu {...props}>
                <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                    Open menu
                </Menu.TriggerButton>
                <Menu.Popover>
                    <Menu.Group>
                        <Menu.GroupLabel>Uncontrolled</Menu.GroupLabel>
                        <Menu.RadioItem name="radio-uncontrolled" value="one">
                            <Menu.ItemLabel>Radio item 1</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially unchecked
                            </Menu.ItemHelpText>
                        </Menu.RadioItem>
                        <Menu.RadioItem name="radio-uncontrolled" value="two" defaultChecked>
                            <Menu.ItemLabel>Radio item 2</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially checked
                            </Menu.ItemHelpText>
                        </Menu.RadioItem>
                    </Menu.Group>
                    <Menu.Separator />
                    <Menu.Group>
                        <Menu.GroupLabel>Controlled</Menu.GroupLabel>
                        <Menu.RadioItem name="radio-controlled" value="one" checked={radioValue === 'one'} onChange={onRadioChange}>
                            <Menu.ItemLabel>Radio item 1</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially unchecked
                            </Menu.ItemHelpText>
                        </Menu.RadioItem>
                        <Menu.RadioItem name="radio-controlled" value="two" checked={radioValue === 'two'} onChange={onRadioChange}>
                            <Menu.ItemLabel>Radio item 2</Menu.ItemLabel>
                            <Menu.ItemHelpText>
                                Initially checked
                            </Menu.ItemHelpText>
                        </Menu.RadioItem>
                    </Menu.Group>
                </Menu.Popover>
            </Menu>;
  },
  args: {
    ...Default.args
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  render: function WithModalRender(props: Props) {
    const [isModalOpen, setModalOpen] = useState(false);
    return <>
                <Menu {...props}>
                    <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                        Open menu
                    </Menu.TriggerButton>
                    <Menu.Popover>
                        <Menu.Item onClick={() => setModalOpen(true)}>
                            <Menu.ItemLabel>Open modal</Menu.ItemLabel>
                        </Menu.Item>
                    </Menu.Popover>
                </Menu>
                {isModalOpen && <Modal onRequestClose={() => setModalOpen(false)}>
                        Modal&apos;s contents
                        <button onClick={() => setModalOpen(false)}>
                            Close
                        </button>
                    </Modal>}
            </>;
  },
  args: {
    ...Default.args
  }
}`,...Y.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  render: (props: Props) => {
    return <SlotFillProvider>
                <Menu {...props}>
                    <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                        Open menu
                    </Menu.TriggerButton>
                    <Menu.Popover>
                        <Menu.Item>
                            <Menu.ItemLabel>Item</Menu.ItemLabel>
                        </Menu.Item>
                        <Slot />
                    </Menu.Popover>
                </Menu>

                <Fill>
                    <Menu.Item>
                        <Menu.ItemLabel>Item from fill</Menu.ItemLabel>
                    </Menu.Item>
                    <Menu>
                        <Menu.SubmenuTriggerItem>
                            <Menu.ItemLabel>Submenu from fill</Menu.ItemLabel>
                        </Menu.SubmenuTriggerItem>
                        <Menu.Popover>
                            <Menu.Item>
                                <Menu.ItemLabel>
                                    Submenu item from fill
                                </Menu.ItemLabel>
                            </Menu.Item>
                        </Menu.Popover>
                    </Menu>
                </Fill>
            </SlotFillProvider>;
  },
  args: {
    ...Default.args
  }
}`,...Z.parameters?.docs?.source}}},Q.parameters={...Q.parameters,docs:{...Q.parameters?.docs,source:{originalSource:`{
  render: (props: Props) =>
  // TODO: add toolbar
  <ContextSystemProvider value={toolbarVariantContextValue}>
            <Menu {...props}>
                <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                    Open menu
                </Menu.TriggerButton>
                <Menu.Popover>
                    <Menu.Item>
                        <Menu.ItemLabel>Level 1 item</Menu.ItemLabel>
                    </Menu.Item>
                    <Menu.Item>
                        <Menu.ItemLabel>Level 1 item</Menu.ItemLabel>
                    </Menu.Item>
                    <Menu.Separator />
                    <Menu>
                        <Menu.SubmenuTriggerItem>
                            <Menu.ItemLabel>Submenu trigger</Menu.ItemLabel>
                        </Menu.SubmenuTriggerItem>
                        <Menu.Popover>
                            <Menu.Item>
                                <Menu.ItemLabel>Level 2 item</Menu.ItemLabel>
                            </Menu.Item>
                        </Menu.Popover>
                    </Menu>
                </Menu.Popover>
            </Menu>
        </ContextSystemProvider>,
  args: {
    ...Default.args
  }
}`,...Q.parameters?.docs?.source}}},$.parameters={...$.parameters,docs:{...$.parameters?.docs,source:{originalSource:`{
  render: function InsideModalRender(props: Props) {
    const [isModalOpen, setModalOpen] = useState(false);
    return <>
                <Button onClick={() => setModalOpen(true)} __next40pxDefaultSize variant="secondary">
                    Open modal
                </Button>
                {isModalOpen && <Modal onRequestClose={() => setModalOpen(false)} title="Menu inside modal">
                        <Menu {...props}>
                            <Menu.TriggerButton render={<Button __next40pxDefaultSize variant="secondary" />}>
                                Open menu
                            </Menu.TriggerButton>
                            <Menu.Popover>
                                <Menu.Item>
                                    <Menu.ItemLabel>
                                        Level 1 item
                                    </Menu.ItemLabel>
                                </Menu.Item>
                                <Menu.Item>
                                    <Menu.ItemLabel>
                                        Level 1 item
                                    </Menu.ItemLabel>
                                </Menu.Item>
                                <Menu.Separator />
                                <Menu>
                                    <Menu.SubmenuTriggerItem>
                                        <Menu.ItemLabel>
                                            Submenu trigger
                                        </Menu.ItemLabel>
                                    </Menu.SubmenuTriggerItem>
                                    <Menu.Popover>
                                        <Menu.Item>
                                            <Menu.ItemLabel>
                                                Level 2 item
                                            </Menu.ItemLabel>
                                        </Menu.Item>
                                    </Menu.Popover>
                                </Menu>
                            </Menu.Popover>
                        </Menu>
                        <Button __next40pxDefaultSize onClick={() => setModalOpen(false)}>
                            Close modal
                        </Button>
                    </Modal>}
            </>;
  },
  args: {
    ...Default.args
  },
  parameters: {
    docs: {
      source: {
        type: 'code'
      }
    }
  }
}`,...$.parameters?.docs?.source}}}})))()}export{init_index_story as n,Ke as t};