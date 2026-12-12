import{n as e,r as t}from"./rolldown-runtime-DDVpxlJp.js";import{b as n,x as r}from"./iframe-Bq6d5iyU.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{n as a,t as o}from"./react-emoTrG4y.js";import{i as s,o as c}from"./useRenderElement-BaJ4i1TZ.js";import{n as l,t as u}from"./useRender-YphOWkoO.js";import{n as d,t as f}from"./resets.module-C74TGTin.js";import{n as p,t as m}from"./global-css-defense.module-CdvHnbEo.js";import{n as h,t as g}from"./input-layout-DXdcvx14.js";import{n as _,t as v}from"./stack-CDwmEXHN.js";import{n as y,t as b}from"./select-control-Dlfj8AsD.js";import{n as x,t as S}from"./input-control-CCv3FGdu.js";var C,w,T,E;function init_style_module(){return(init_style_module=e((()=>{C=`_root_fept8_4`,w=`_outline_fept8_27`,T=`_indicator_fept8_33`,E={root:C,outline:w,indicator:T}})))()}function wrap(e){return(e%360+360)%360}function getPointerAngle(e){let{left:t,top:n,width:r,height:i}=e.currentTarget.getBoundingClientRect(),a=e.clientX-t-r/2,o=e.clientY-n-i/2;return wrap(Math.round(Math.atan2(a,-o)*180/Math.PI))}var D,O,k,A,j;function init_knob(){return(init_knob=e((()=>{s(),u(),r(),a(),p(),f(),init_style_module(),D=i(),O=40,k=10,A=4,j=(0,o.forwardRef)(function UnforwardedKnob({value:e,defaultValue:t,onValueChange:r,disabled:i=!1,className:a,render:s,...u},f){let[p,h]=(0,o.useState)(t??null),g=e===void 0?p:e,_=g===null,v=_?0:wrap(g);function select(t){let n=getPointerAngle(t);(_||n!==Math.round(v)%360)&&(e===void 0&&h(n),r?.(n))}return l({defaultTagName:`div`,render:s,ref:f,state:{disabled:i,unset:_},props:c(u,{className:n(m.div,d[`box-sizing`],E.root,a),"aria-hidden":!0,onPointerDown(e){!i&&e.isPrimary&&e.button===0&&(e.currentTarget.setPointerCapture(e.pointerId),select(e))},onPointerMove(e){!i&&e.currentTarget.hasPointerCapture(e.pointerId)&&select(e)},children:(0,D.jsxs)(`svg`,{viewBox:`0 0 ${O} ${O}`,children:[(0,D.jsx)(`circle`,{className:E.outline,cx:O/2,cy:O/2,r:O/2-.5}),(0,D.jsx)(`circle`,{className:E.indicator,cx:O/2,cy:O/2-k,r:_?3:A,transform:`rotate(${v} ${O/2} ${O/2})`})]})})})});try{j.__docgenInfo={description:`A dial that shows and sets a direction around a full circle. Use it beside
an input that edits the same value: the dial responds to the pointer only.`,displayName:`Knob`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/form/primitives/knob/knob.tsx`,methods:[],props:{className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS class name to apply to the element.`,name:`className`,required:!1,tags:{},type:{name:`string`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS style to apply to the element.`,name:`style`,required:!1,tags:{},type:{name:`CSSProperties`}},value:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/form/primitives/knob/types.ts`,name:`TypeLiteral`}],description:`The angle the dial points to, in degrees (controlled). Zero points up,
and the angle increases clockwise. The dial shows any value within one
turn, so 450 points where 90 does.

Pass \`null\` when no angle is set. The dial then shows a hollow dot
pointing up.

To render an uncontrolled dial, use the \`defaultValue\` prop instead.`,name:`value`,required:!1,tags:{},type:{name:`number | null`}},defaultValue:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/form/primitives/knob/types.ts`,name:`TypeLiteral`}],description:`The angle the dial initially points to, in degrees (uncontrolled).
Without it, no angle is set.`,name:`defaultValue`,required:!1,tags:{},type:{name:`number`}},onValueChange:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/form/primitives/knob/types.ts`,name:`TypeLiteral`}],description:`Called with the new angle when the user presses or drags the dial. The
angle is a whole number of degrees from 0 to 359. The dial does not
report \`null\` today, but may in the future.`,name:`onValueChange`,required:!1,tags:{},type:{name:`((value: number | null) => void)`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`gutenberg/packages/ui/src/form/primitives/knob/types.ts`,name:`TypeLiteral`}],description:`Whether the dial ignores the pointer.`,name:`disabled`,required:!1,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}})))()}var M=t({Disabled:()=>I,WithNumberInput:()=>F,WithUnits:()=>R,default:()=>P}),N,P,F,I,L,R;function init_index_story(){return(init_index_story=e((()=>{a(),_(),x(),y(),h(),init_knob(),N=i(),P={title:`Components/@wordpress-ui/Form/Primitives/Knob`,id:`design-system-components-form-primitives-knob`,component:j,argTypes:{onValueChange:{action:`onValueChange`},value:{control:!1},defaultValue:{control:!1}},parameters:{componentStatus:{status:`use-with-caution`,whereUsed:`global`,notes:`Pointer-only by design: always pair it with an input that edits the same value (see the usage guidelines). Before it becomes recommended, it needs use in real controls, such as gradient angles and block rotation, and a decision on a compact size and on ranges that count turns.`}}},F={render:function GradientAngle({onValueChange:e,...t}){let[n,r]=(0,o.useState)(135),[i,a]=(0,o.useState)();return(0,N.jsxs)(v,{direction:`row`,gap:`sm`,align:`flex-end`,children:[(0,N.jsx)(S,{label:`Angle`,type:`number`,suffix:(0,N.jsx)(g.Slot,{children:`°`}),disabled:t.disabled,value:i??n??``,onChange:({currentTarget:e})=>{a(e.value),e.validity.valid&&r(e.value===``?null:e.valueAsNumber)},onBlur:()=>a(void 0)}),(0,N.jsx)(j,{...t,value:n,onValueChange:t=>{r(t),e?.(t)}})]})}},I={...F,args:{disabled:!0}},L=[{value:`deg`,label:`deg`,perTurn:360,step:1},{value:`grad`,label:`grad`,perTurn:400,step:1},{value:`rad`,label:`rad`,perTurn:2*Math.PI,step:.01},{value:`turn`,label:`turn`,perTurn:1,step:.01}],R={parameters:{controls:{disable:!0}},render:function AngleWithUnits(){let[e,t]=(0,o.useState)(L[0]),[n,r]=(0,o.useState)(90),[i,a]=(0,o.useState)(),s=Number((n*e.perTurn/360).toFixed(2));return(0,N.jsxs)(v,{direction:`row`,gap:`sm`,align:`flex-end`,children:[(0,N.jsx)(S,{label:`Rotation`,type:`number`,step:e.step,value:i??s,onChange:({currentTarget:t})=>{a(t.value),t.value!==``&&r(t.valueAsNumber*360/e.perTurn)},onBlur:()=>a(void 0)}),(0,N.jsx)(b,{label:`Unit`,items:L,value:e,onValueChange:n=>t(L.find(e=>e.value===n?.value)??e)}),(0,N.jsx)(j,{value:n,onValueChange:e=>{e!==null&&r(e)}})]})}};try{F.__docgenInfo={description:`The labeled number field owns the value and gives keyboard and screen reader
access. The dial sits beside it and is hidden from assistive technology.
Clear the field to see the hollow dot of an unset angle.`,displayName:`WithNumberInput`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/form/primitives/knob/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{R.__docgenInfo={description:`The dial works in degrees. The consumer converts to and from the unit the
field shows, and keeps the angle in degrees so that switching units does
not round it. Each unit has its own \`step\`, so the arrow keys move the
angle by a visible amount.`,displayName:`WithUnits`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/form/primitives/knob/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}F.parameters={...F.parameters,docs:{...F.parameters?.docs,source:{originalSource:`{
  render: function GradientAngle({
    onValueChange,
    ...args
  }) {
    const [angle, setAngle] = useState<number | null>(135);
    // Keep what the user types until the field loses focus.
    const [draft, setDraft] = useState<string>();
    return <Stack direction="row" gap="sm" align="flex-end">
                <InputControl label="Angle" type="number" suffix={<InputLayout.Slot>°</InputLayout.Slot>} disabled={args.disabled} value={draft ?? angle ?? ''} onChange={({
        currentTarget
      }) => {
        setDraft(currentTarget.value);
        if (currentTarget.validity.valid) {
          setAngle(currentTarget.value === '' ? null : currentTarget.valueAsNumber);
        }
      }} onBlur={() => setDraft(undefined)} />
                <Knob {...args} value={angle} onValueChange={next => {
        setAngle(next);
        onValueChange?.(next);
      }} />
            </Stack>;
  }
}`,...F.parameters?.docs?.source},description:{story:`The labeled number field owns the value and gives keyboard and screen reader
access. The dial sits beside it and is hidden from assistive technology.
Clear the field to see the hollow dot of an unset angle.`,...F.parameters?.docs?.description}}},I.parameters={...I.parameters,docs:{...I.parameters?.docs,source:{originalSource:`{
  ...WithNumberInput,
  args: {
    disabled: true
  }
}`,...I.parameters?.docs?.source}}},R.parameters={...R.parameters,docs:{...R.parameters?.docs,source:{originalSource:`{
  parameters: {
    controls: {
      disable: true
    }
  },
  render: function AngleWithUnits() {
    const [unit, setUnit] = useState(UNITS[0]);
    const [degrees, setDegrees] = useState(90);
    const [draft, setDraft] = useState<string>();
    const shown = Number((degrees * unit.perTurn / 360).toFixed(2));
    return <Stack direction="row" gap="sm" align="flex-end">
                <InputControl label="Rotation" type="number" step={unit.step} value={draft ?? shown} onChange={({
        currentTarget
      }) => {
        setDraft(currentTarget.value);
        if (currentTarget.value !== '') {
          setDegrees(currentTarget.valueAsNumber * 360 / unit.perTurn);
        }
      }} onBlur={() => setDraft(undefined)} />
                <SelectControl label="Unit" items={UNITS} value={unit} onValueChange={next => setUnit(UNITS.find(item => item.value === next?.value) ?? unit)} />
                <Knob value={degrees} onValueChange={next => {
        if (next !== null) {
          setDegrees(next);
        }
      }} />
            </Stack>;
  }
}`,...R.parameters?.docs?.source},description:{story:`The dial works in degrees. The consumer converts to and from the unit the
field shows, and keeps the angle in degrees so that switching units does
not round it. Each unit has its own \`step\`, so the arrow keys move the
angle by a visible amount.`,...R.parameters?.docs?.description}}}})))()}export{init_index_story as i,R as n,M as r,F as t};