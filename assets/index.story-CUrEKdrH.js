import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{b as t,x as n}from"./iframe-DQBKU82u.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{n as i,t as a}from"./react-emoTrG4y.js";import{n as o,t as s}from"./build-module-DgJXRuTo.js";import{c,n as l,o as u,t as d}from"./build-module-Dqvu9igq.js";import{a as f,o as p,t as m}from"./svg-DQBm6R53.js";import{n as h,t as g}from"./button-X2P4PXVe.js";import{n as _,t as v}from"./modal-zus8sNGn.js";var y,PageControlIcon;function init_icons(){return(init_icons=e((()=>{p(),y=r(),PageControlIcon=()=>(0,y.jsx)(f,{width:`8`,height:`8`,fill:`none`,xmlns:`http://www.w3.org/2000/svg`,children:(0,y.jsx)(m,{cx:`4`,cy:`4`,r:`4`})})})))()}function PageControl({currentPage:e,numberOfPages:t,setCurrentPage:n}){return(0,b.jsx)(`ul`,{className:`components-guide__page-control`,"aria-label":l(`Guide controls`),children:Array.from({length:t}).map((r,i)=>(0,b.jsx)(`li`,{"aria-current":i===e?`step`:void 0,children:(0,b.jsx)(g,{size:`small`,icon:(0,b.jsx)(PageControlIcon,{}),"aria-label":c(l(`Page %1$d of %2$d`),i+1,t),onClick:()=>n(i)},i)},i))})}var b;function init_page_control(){return(init_page_control=e((()=>{d(),h(),init_icons(),b=r();try{PageControl.__docgenInfo={description:``,displayName:`pagecontrol`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/guide/page-control.tsx`,methods:[],props:{currentPage:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`Current page index.`,name:`currentPage`,required:!0,tags:{},type:{name:`number`}},numberOfPages:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`Total number of pages.`,name:`numberOfPages`,required:!0,tags:{},type:{name:`number`}},setCurrentPage:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:"Called when user clicks on a `PageControlIcon` button.",name:`setCurrentPage`,required:!0,tags:{},type:{name:`(page: number) => void`}}},tags:{}}}catch{}})))()}function Guide({children:e,className:n,contentLabel:r,finishButtonText:i=l(`Finish`),nextButtonText:o=l(`Next`),previousButtonText:c=l(`Previous`),onFinish:d,pages:f=[]}){let p=(0,a.useRef)(null),[m,h]=(0,a.useState)(0);(0,a.useEffect)(()=>{let e=p.current?.querySelector(`.components-guide`);e instanceof HTMLElement&&e.focus()},[m]),(0,a.useEffect)(()=>{a.Children.count(e)&&s(`Passing children to <Guide>`,{since:`5.5`,alternative:"the `pages` prop"})},[e]),a.Children.count(e)&&(f=a.Children.map(e,e=>({content:e}))??[]);let _=m>0,y=m<f.length-1,goBack=()=>{_&&h(m-1)},goForward=()=>{y&&h(m+1)};return f.length===0?null:(0,x.jsx)(v,{className:t(`components-guide`,n),contentLabel:r,isDismissible:f.length>1,onRequestClose:d,onKeyDown:e=>{let[t,n]=u()?[`ArrowRight`,`ArrowLeft`]:[`ArrowLeft`,`ArrowRight`];e.code===t?(goBack(),e.preventDefault()):e.code===n&&(goForward(),e.preventDefault())},ref:p,children:(0,x.jsxs)(`div`,{className:`components-guide__container`,children:[(0,x.jsxs)(`div`,{className:`components-guide__page`,children:[f[m].image,f.length>1&&(0,x.jsx)(PageControl,{currentPage:m,numberOfPages:f.length,setCurrentPage:h}),f[m].content]}),(0,x.jsxs)(`div`,{className:`components-guide__footer`,children:[_&&(0,x.jsx)(g,{className:`components-guide__back-button`,variant:`tertiary`,onClick:goBack,__next40pxDefaultSize:!0,children:c}),y&&(0,x.jsx)(g,{className:`components-guide__forward-button`,variant:`primary`,onClick:goForward,__next40pxDefaultSize:!0,children:o}),!y&&(0,x.jsx)(g,{className:`components-guide__finish-button`,variant:`primary`,onClick:d,__next40pxDefaultSize:!0,children:i})]})]})})}var x;function init_guide(){return(init_guide=e((()=>{n(),i(),o(),d(),_(),h(),init_page_control(),x=r();try{Guide.__docgenInfo={description:`\`Guide\` is a React component that renders a _user guide_ in a modal. The guide consists of several pages which the user can step through one by one. The guide is finished when the modal is closed or when the user clicks _Finish_ on the last page of the guide.

\`\`\`jsx
function MyTutorial() {
	const [ isOpen, setIsOpen ] = useState( true );

	if ( ! isOpen ) {
		return null;
	}

	return (
		<Guide
			onFinish={ () => setIsOpen( false ) }
			pages={ [
				{
					content: <p>Welcome to the ACME Store!</p>,
				},
				{
					image: <img src="https://acmestore.com/add-to-cart.png" />,
					content: (
						<p>
							Click <i>Add to Cart</i> to buy a product.
						</p>
					),
				},
			] }
		/>
	);
}
\`\`\``,displayName:`Guide`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/components/src/guide/index.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:"Deprecated. Use `pages` prop instead.\n@deprecated since 5.5",name:`children`,required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`A custom class to add to the modal.`,name:`className`,required:!1,tags:{},type:{name:`string`}},contentLabel:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`Used as the modal's accessibility label.`,name:`contentLabel`,required:!0,tags:{},type:{name:`string | undefined`}},finishButtonText:{defaultValue:{value:`__( 'Finish' )`},declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`Use this to customize the label of the _Finish_ button shown at the end of the guide.`,name:`finishButtonText`,required:!1,tags:{},type:{name:`string`}},nextButtonText:{defaultValue:{value:`__( 'Next' )`},declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`Use this to customize the label of the _Next_ button shown on each page of the guide.`,name:`nextButtonText`,required:!1,tags:{},type:{name:`string`}},previousButtonText:{defaultValue:{value:`__( 'Previous' )`},declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`Use this to customize the label of the _Previous_ button shown on each page of the guide except the first.`,name:`previousButtonText`,required:!1,tags:{},type:{name:`string`}},onFinish:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:`A function which is called when the guide is finished.`,name:`onFinish`,required:!0,tags:{},type:{name:`(event?: SyntheticEvent<Element, Event> | KeyboardEvent<HTMLDivElement> | undefined) => void`}},pages:{defaultValue:{value:`[]`},declarations:[{fileName:`gutenberg/packages/components/src/guide/types.ts`,name:`TypeLiteral`}],description:"A list of objects describing each page in the guide. Each object **must** contain a `'content'` property and may optionally contain a `'image'` property.",name:`pages`,required:!1,tags:{},type:{name:`Page[]`}}},tags:{}}}catch{}})))()}var S,C,Template,w;function init_index_story(){return(init_index_story=e((()=>{i(),h(),init_guide(),S=r(),C={id:`components-guide`,title:`Components/@wordpress-components/Guide`,component:Guide,argTypes:{contentLabel:{control:`text`},finishButtonText:{control:`text`},nextButtonText:{control:`text`},previousButtonText:{control:`text`},onFinish:{action:`onFinish`}},parameters:{componentStatus:{status:`recommended`,whereUsed:`editor`}}},Template=({onFinish:e,...t})=>{let[n,r]=(0,a.useState)(!1),openGuide=()=>r(!0),closeGuide=()=>r(!1);return(0,S.jsxs)(S.Fragment,{children:[(0,S.jsx)(g,{__next40pxDefaultSize:!0,variant:`secondary`,onClick:openGuide,children:`Open Guide`}),n&&(0,S.jsx)(Guide,{...t,onFinish:(...t)=>{closeGuide(),e?.(...t)}})]})},w=Template.bind({}),w.args={pages:Array.from({length:3}).map((e,t)=>({content:(0,S.jsx)(`p`,{children:`Page ${t+1}`})}))},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`({
  onFinish,
  ...props
}) => {
  const [isOpen, setOpen] = useState(false);
  const openGuide = () => setOpen(true);
  const closeGuide = () => setOpen(false);
  return <>
            <Button __next40pxDefaultSize variant="secondary" onClick={openGuide}>
                Open Guide
            </Button>
            {isOpen && <Guide {...props} onFinish={(...finishArgs) => {
      closeGuide();
      onFinish?.(...finishArgs);
    }} />}
        </>;
}`,...w.parameters?.docs?.source}}}})))()}init_index_story();export{w as Default,C as default};