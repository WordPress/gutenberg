import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{t}from"./jsx-runtime-tVL-isdW.js";import{n,zc as r}from"./build-module-CeoGFksf.js";import{i,r as a}from"./menu-group-B-Gr-_iz.js";function MenuItemsChoice({choices:e=[],onHover:t=noop,onSelect:n,value:i}){return(0,o.jsx)(o.Fragment,{children:e.map(e=>{let s=i===e.value;return(0,o.jsx)(a,{role:`menuitemradio`,disabled:e.disabled,icon:s?r:null,info:e.info,isSelected:s,shortcut:e.shortcut,className:`components-menu-items-choice`,onClick:()=>{s||n(e.value)},onMouseEnter:()=>t(e.value),onMouseLeave:()=>t(null),"aria-label":e[`aria-label`],children:e.label},e.value)})})}var o,noop;function init_menu_items_choice(){return(init_menu_items_choice=e((()=>{n(),i(),o=t(),noop=()=>{};try{MenuItemsChoice.__docgenInfo={description:`\`MenuItemsChoice\` functions similarly to a set of \`MenuItem\`s, but allows the user to select one option from a set of multiple choices.


\`\`\`jsx
import { MenuGroup, MenuItemsChoice } from '@wordpress/components';
import { useState } from '@wordpress/element';

const MyMenuItemsChoice = () => {
	const [ mode, setMode ] = useState( 'visual' );
	const choices = [
		{
			value: 'visual',
			label: 'Visual editor',
		},
		{
			value: 'text',
			label: 'Code editor',
		},
	];

	return (
		<MenuGroup label="Editor">
			<MenuItemsChoice
				choices={ choices }
				value={ mode }
				onSelect={ ( newMode ) => setMode( newMode ) }
			/>
		</MenuGroup>
	);
};
\`\`\``,displayName:`MenuItemsChoice`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/menu-items-choice/index.tsx`,methods:[],props:{choices:{defaultValue:{value:`[]`},declarations:[{fileName:`gutenberg/packages/components/src/menu-items-choice/types.ts`,name:`TypeLiteral`}],description:`Array of choices.`,name:`choices`,required:!1,tags:{},type:{name:`readonly MenuItemChoice<T>[]`}},value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu-items-choice/types.ts`,name:`TypeLiteral`}],description:"Value of currently selected choice (should match a `value` property\nfrom a choice in `choices`).",name:`value`,required:!1,tags:{},type:{name:`string | number | null`}},onSelect:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/menu-items-choice/types.ts`,name:`TypeLiteral`}],description:`Callback function to be called with the selected choice when user
selects a new choice.`,name:`onSelect`,required:!0,tags:{},type:{name:`(value: NoInfer<T>) => void`}},onHover:{defaultValue:{value:`() => {}`},declarations:[{fileName:`gutenberg/packages/components/src/menu-items-choice/types.ts`,name:`TypeLiteral`}],description:`Callback function to be called with a choice when user
hovers over a new choice (will be empty on mouse leave).`,name:`onHover`,required:!1,tags:{},type:{name:`((value: NoInfer<T> | null) => void)`}}},tags:{}}}catch{}})))()}export{init_menu_items_choice as n,MenuItemsChoice as t};