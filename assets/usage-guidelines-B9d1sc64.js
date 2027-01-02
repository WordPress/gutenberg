import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{g as t,u as n}from"./blocks-BFAAnl_8.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{i,r as a}from"./react-DDEdEgBd.js";import{n as o,t as s}from"./index.story-CmgbFW-4.js";function _createMdxContent(e){let t={a:`a`,code:`code`,h1:`h1`,h2:`h2`,li:`li`,p:`p`,strong:`strong`,ul:`ul`,...i(),...e.components};return(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)(n,{of:s,name:`Usage guidelines`}),`
`,(0,c.jsx)(t.h1,{id:`autocomplete-usage-guidelines`,children:`Autocomplete usage guidelines`}),`
`,(0,c.jsx)(t.h2,{id:`avoid-adding-a-clear-button`,children:`Avoid adding a clear button`}),`
`,(0,c.jsxs)(t.p,{children:[`Leave out `,(0,c.jsx)(t.code,{children:`Autocomplete.Clear`}),` unless the field meets one of the `,(0,c.jsx)(t.a,{href:`#when-a-clear-button-is-reasonable`,children:`exceptions`}),` below. A clear button has these problems in an autocomplete:`]}),`
`,(0,c.jsxs)(t.ul,{children:[`
`,(0,c.jsxs)(t.li,{children:[(0,c.jsx)(t.strong,{children:`It easily becomes a pointer-only feature.`}),` The button is not a Tab stop, because focus has to stay on the input for item navigation. Anything the button does must also happen when the user deletes the text, and that is easy to miss.`]}),`
`,(0,c.jsxs)(t.li,{children:[(0,c.jsx)(t.strong,{children:`It is redundant.`}),` Deleting the text does the same thing. The text is also usually short-lived, because picking an item finishes the task.`]}),`
`,(0,c.jsxs)(t.li,{children:[(0,c.jsx)(t.strong,{children:`It can be mistaken for a Close button.`}),` When the field is in a popover or dialog, an X icon can look like it closes the popover or dialog.`]}),`
`]}),`
`,(0,c.jsx)(t.h2,{id:`when-a-clear-button-is-reasonable`,children:`When a clear button is reasonable`}),`
`,(0,c.jsx)(t.p,{children:`Consider a clear button when the text is:`}),`
`,(0,c.jsxs)(t.ul,{children:[`
`,(0,c.jsx)(t.li,{children:`A saved, optional value that users may want to remove.`}),`
`,(0,c.jsx)(t.li,{children:`Long and awkward to delete on a touch screen, such as a URL.`}),`
`]}),`
`,(0,c.jsxs)(t.p,{children:[`Deleting the text must have the same result as pressing the button. To handle both, check for an empty value in `,(0,c.jsx)(t.code,{children:`onValueChange`}),` on `,(0,c.jsx)(t.code,{children:`Autocomplete.Root`}),`. Do not rely on `,(0,c.jsx)(t.code,{children:`onClick`}),` on the button, or on the `,(0,c.jsx)(t.code,{children:`clear-press`}),` reason in `,(0,c.jsx)(t.code,{children:`onValueChange`}),`, because neither covers deleting the text.`]}),`
`,(0,c.jsx)(t.h2,{id:`clear-buttons-in-other-components`,children:`Clear buttons in other components`}),`
`,(0,c.jsxs)(t.p,{children:[`This guidance is specific to `,(0,c.jsx)(t.code,{children:`Autocomplete`}),`:`]}),`
`,(0,c.jsxs)(t.ul,{children:[`
`,(0,c.jsxs)(t.li,{children:[(0,c.jsx)(t.a,{href:`?path=/docs/design-system-components-form-primitives-searchinput--docs`,children:`SearchInput`}),` has a clear button because its query usually stays applied to a page or list, so returning to the unfiltered view is a common step.`]}),`
`,(0,c.jsxs)(t.li,{children:[(0,c.jsx)(t.code,{children:`Combobox.Clear`}),` clears the selection, not only the typed text. The "Clear all" button in `,(0,c.jsx)(t.a,{href:`?path=/docs/design-system-components-form-primitives-searchablechipselect--docs`,children:`SearchableChipSelect`}),` is a reasonable use.`]}),`
`]})]})}function MDXContent(e={}){let{wrapper:t}={...i(),...e.components};return t?(0,c.jsx)(t,{...e,children:(0,c.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var c;function init_usage_guidelines(){return(init_usage_guidelines=e((()=>{c=r(),a(),t(),o()})))()}init_usage_guidelines();export{MDXContent as default};