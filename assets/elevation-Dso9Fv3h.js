import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{g as t,u as n}from"./blocks-BFAAnl_8.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{i,r as a}from"./react-DDEdEgBd.js";var o;function init_elevation(){return(init_elevation=e((()=>{o=new URL(`elevation-Bg6fAdWL.svg`,import.meta.url).href})))()}var s;function init_elevation_examples(){return(init_elevation_examples=e((()=>{s=new URL(`elevation-examples-DSd6d5u5.svg`,import.meta.url).href})))()}function _createMdxContent(e){let t={a:`a`,code:`code`,h1:`h1`,h2:`h2`,li:`li`,ol:`ol`,p:`p`,ul:`ul`,...i(),...e.components};return(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)(n,{id:`foundations-design-language-elevation`,title:`Design System/Foundations/Design Language/Elevation`,name:`page`}),`
`,(0,c.jsx)(t.h1,{id:`elevation`,children:`Elevation`}),`
`,`
`,(0,c.jsx)(`img`,{src:o,alt:``,width:`100%`}),`
`,(0,c.jsx)(t.p,{children:`Elevation, through the use of shadows, visually indicates the layers where overlapping UI elements reside. Shadows create the illusion of depth, showing how one UI element is positioned above another on the z-axis. Elevation should be used to organize elements, establish a clear hierarchy, and draw focus to key components.`}),`
`,(0,c.jsx)(t.p,{children:`In the WordPress Design System there are four levels of elevation correlating to specific uses:`}),`
`,(0,c.jsxs)(`table`,{children:[(0,c.jsx)(`thead`,{children:(0,c.jsxs)(`tr`,{children:[(0,c.jsx)(`th`,{children:`Elevation`}),(0,c.jsx)(`th`,{children:`Usage`}),(0,c.jsx)(`th`,{children:`Examples`})]})}),(0,c.jsxs)(`tbody`,{children:[(0,c.jsxs)(`tr`,{children:[(0,c.jsx)(`td`,{children:`Extra small`}),(0,c.jsx)(`td`,{children:(0,c.jsx)(t.p,{children:`Applied to large sections and containers that group related content
and controls. These containers may shift or overlap other content
without causing too much visual disruption`})}),(0,c.jsx)(`td`,{children:`Preview Frame, Content Frame`})]}),(0,c.jsxs)(`tr`,{children:[(0,c.jsx)(`td`,{children:`Small`}),(0,c.jsx)(`td`,{children:(0,c.jsx)(t.p,{children:`Used for components that provide contextual feedback without being
overly intrusive. Small elevation is ideal for non-interruptive elements
that subtly surface additional information or actions.`})}),(0,c.jsx)(`td`,{children:`Tooltips, Snackbars`})]}),(0,c.jsxs)(`tr`,{children:[(0,c.jsx)(`td`,{children:`Medium`}),(0,c.jsx)(`td`,{children:(0,c.jsx)(t.p,{children:`Applied to components that offer additional actions to the user. This
elevation level helps differentiate actionable elements that appear in
context without requiring major focus shifts.`})}),(0,c.jsx)(`td`,{children:`Menus, Command Palette`})]}),(0,c.jsxs)(`tr`,{children:[(0,c.jsx)(`td`,{children:`Large`}),(0,c.jsx)(`td`,{children:(0,c.jsx)(t.p,{children:`Reserved for components that confirm actions or require decisions, large
elevation is used for more interruptive elements that demand user attention
to complete important tasks.`})}),(0,c.jsx)(`td`,{children:`Modals`})]})]})]}),`
`,(0,c.jsx)(t.h2,{id:`accessibility-considerations`,children:`Accessibility considerations`}),`
`,(0,c.jsxs)(t.ul,{children:[`
`,(0,c.jsx)(t.li,{children:`Interactive Elements: Elevation can be an important visual cue to indicate which elements are interactive,
particularly for folks with monochromatic color blindness. Elevating buttons, handles, and other interactive
elements makes them stand out, helping users quickly identify where they can take action.`}),`
`,(0,c.jsx)(t.li,{children:`Focus: Higher levels of elevation can be used to draw attention to components that require user interaction
or confirmation, such as modals, guides, and decision-based tasks, enhancing accessibility by reducing
cognitive load.`}),`
`]}),`
`,(0,c.jsx)(t.h2,{id:`examples`,children:`Examples`}),`
`,(0,c.jsx)(t.p,{children:`The diagram below visually demonstrates the examples outlined in the table above.`}),`
`,(0,c.jsx)(`img`,{src:s,alt:`Diagram illustrating elevation levels`,width:`100%`}),`
`,(0,c.jsxs)(t.ol,{children:[`
`,(0,c.jsx)(t.li,{children:`Content frame and Preview frame`}),`
`,(0,c.jsx)(t.li,{children:`Snackbar`}),`
`,(0,c.jsx)(t.li,{children:`Menu`}),`
`,(0,c.jsx)(t.li,{children:`Modal`}),`
`]}),`
`,(0,c.jsx)(t.h2,{id:`tokens`,children:`Tokens`}),`
`,(0,c.jsxs)(t.p,{children:[`Use tokens to apply elevation in your work. Each level has a shadow token in `,(0,c.jsx)(t.code,{children:`@wordpress/theme`}),`: `,(0,c.jsx)(t.code,{children:`--wpds-shadow-outer-xs`}),`, `,(0,c.jsx)(t.code,{children:`--wpds-shadow-outer-sm`}),`, `,(0,c.jsx)(t.code,{children:`--wpds-shadow-outer-md`}),`, and `,(0,c.jsx)(t.code,{children:`--wpds-shadow-outer-lg`}),`. `,(0,c.jsx)(t.code,{children:`ThemeProvider`}),` strengthens them as its background seed gets darker, up to a cap. Near black, a shadow has little left to darken, so it shows less.`]}),`
`,(0,c.jsxs)(t.p,{children:[`The `,(0,c.jsx)(t.a,{href:`https://github.com/WordPress/gutenberg/blob/trunk/packages/theme/docs/tokens.md#raising-a-surface`,rel:`nofollow`,children:`token reference`}),` shows which shadow to use for each kind of surface.`]}),`
`,(0,c.jsxs)(t.p,{children:[`The matching SCSS variables are listed in the `,(0,c.jsxs)(t.a,{href:`https://github.com/WordPress/gutenberg/blob/trunk/packages/base-styles/README.md#elevation-tokens`,rel:`nofollow`,children:[(0,c.jsx)(t.code,{children:`@wordpress/base-styles`}),` README`]}),`. With the default background seed, they have the same soft layers as the tokens, but they don't draw the edge of the surface and don't adapt to darker seeds.`]})]})}function MDXContent(e={}){let{wrapper:t}={...i(),...e.components};return t?(0,c.jsx)(t,{...e,children:(0,c.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var c;function init_elevation$1(){return(init_elevation$1=e((()=>{c=r(),a(),t(),init_elevation(),init_elevation_examples()})))()}init_elevation$1();export{MDXContent as default};