import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{g as t,r as n,u as r}from"./blocks-CAVQHx5g.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{i as a,r as o}from"./react-DDEdEgBd.js";import{i as s,n as c,t as l}from"./index.story-DbvHuOgT.js";function _createMdxContent(e){let t={code:`code`,h1:`h1`,h2:`h2`,li:`li`,p:`p`,strong:`strong`,ul:`ul`,...a(),...e.components};return(0,u.jsxs)(u.Fragment,{children:[(0,u.jsx)(r,{id:`design-system-components-form-primitives-knob-usage-guidelines`,title:`Components/@wordpress-ui/Form/Primitives/Knob/Usage Guidelines`}),`
`,(0,u.jsx)(t.h1,{id:`knob`,children:`Knob`}),`
`,(0,u.jsxs)(t.p,{children:[(0,u.jsx)(t.code,{children:`Knob`}),` is a small dial that shows and sets a direction around a full circle, such as a gradient angle or a rotation.`]}),`
`,(0,u.jsxs)(t.p,{children:[(0,u.jsx)(t.strong,{children:`Always use it beside an input that edits the same value.`}),` The knob is an auxiliary control. It responds to the pointer only: it is not focusable, it has no keyboard interaction, and it is hidden from assistive technology. The input gives keyboard and screen reader users access to the same value, and lets everyone type an exact number.`]}),`
`,(0,u.jsx)(t.h2,{id:`pair-it-with-an-input`,children:`Pair it with an input`}),`
`,(0,u.jsx)(t.p,{children:`The input owns the value and its label. Pass the same value to the knob, and update it from both controls.`}),`
`,(0,u.jsx)(n,{of:l}),`
`,(0,u.jsxs)(t.ul,{children:[`
`,(0,u.jsx)(t.li,{children:`Label the input. The knob needs no label of its own.`}),`
`,(0,u.jsxs)(t.li,{children:[`Give `,(0,u.jsx)(t.code,{children:`name`}),` to the input only, so that a form submits the number the user sees.`]}),`
`,(0,u.jsxs)(t.li,{children:[`Pass `,(0,u.jsx)(t.code,{children:`disabled`}),` to both controls. The knob does not read the disabled state of a surrounding `,(0,u.jsx)(t.code,{children:`fieldset`}),` or `,(0,u.jsx)(t.code,{children:`Field.Root`}),`.`]}),`
`,(0,u.jsxs)(t.li,{children:[`Use an input of the default size. The knob is as tall as a default-size input, and it has no `,(0,u.jsx)(t.code,{children:`size`}),` prop.`]}),`
`]}),`
`,(0,u.jsx)(t.h2,{id:`value`,children:`Value`}),`
`,(0,u.jsx)(t.p,{children:`The value is an angle in degrees. Zero points up, and the angle increases clockwise.`}),`
`,(0,u.jsxs)(t.ul,{children:[`
`,(0,u.jsxs)(t.li,{children:[`Pass `,(0,u.jsx)(t.code,{children:`value`}),` to control the knob, or `,(0,u.jsx)(t.code,{children:`defaultValue`}),` to leave it uncontrolled.`]}),`
`,(0,u.jsxs)(t.li,{children:[`Pass `,(0,u.jsx)(t.code,{children:`value={ null }`}),` when no angle is set. The knob shows a hollow dot pointing up.`]}),`
`,(0,u.jsxs)(t.li,{children:[(0,u.jsx)(t.code,{children:`onValueChange`}),` reports a whole number of degrees from 0 to 359. The knob shows any other value within one turn, so a field can keep 450 while the dot points where 90 does. Pressing or dragging the knob replaces it with a value from 0 to 359.`]}),`
`,(0,u.jsxs)(t.li,{children:[`The knob does not report `,(0,u.jsx)(t.code,{children:`null`}),` today, but the callback accepts it, so handle it.`]}),`
`]}),`
`,(0,u.jsx)(t.h2,{id:`show-other-units`,children:`Show other units`}),`
`,(0,u.jsxs)(t.p,{children:[`The knob works in degrees only. To show radians, turns, or other units, convert the value between the knob and the input. Give the input a `,(0,u.jsx)(t.code,{children:`step`}),` that suits each unit, such as `,(0,u.jsx)(t.code,{children:`1`}),` for degrees and `,(0,u.jsx)(t.code,{children:`0.01`}),` for turns.`]}),`
`,(0,u.jsx)(n,{of:c}),`
`,(0,u.jsx)(t.h2,{id:`limitations`,children:`Limitations`}),`
`,(0,u.jsx)(t.p,{children:`By design, the knob does not support:`}),`
`,(0,u.jsxs)(t.ul,{children:[`
`,(0,u.jsx)(t.li,{children:`Use on its own, without an input.`}),`
`,(0,u.jsx)(t.li,{children:`Keyboard and screen reader interaction on the knob itself. The input provides both.`}),`
`]}),`
`,(0,u.jsx)(t.p,{children:`The knob does not support the following yet. They may come later, if real controls need them:`}),`
`,(0,u.jsxs)(t.ul,{children:[`
`,(0,u.jsx)(t.li,{children:`A compact size, to pair with a compact input.`}),`
`,(0,u.jsx)(t.li,{children:`A range with a start and an end, such as a volume knob, or counting turns past 360°.`}),`
`]})]})}function MDXContent(e={}){let{wrapper:t}={...a(),...e.components};return t?(0,u.jsx)(t,{...e,children:(0,u.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var u;function init_usage_guidelines(){return(init_usage_guidelines=e((()=>{u=i(),o(),t(),s()})))()}init_usage_guidelines();export{MDXContent as default};