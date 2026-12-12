import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{g as t,u as n}from"./blocks-CAVQHx5g.js";import{t as r}from"./jsx-runtime-tVL-isdW.js";import{i,r as a}from"./react-DDEdEgBd.js";function _createMdxContent(e){let t={a:`a`,blockquote:`blockquote`,code:`code`,em:`em`,h1:`h1`,h2:`h2`,h3:`h3`,li:`li`,ol:`ol`,p:`p`,strong:`strong`,ul:`ul`,...i(),...e.components};return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsx)(n,{title:`Design System/Patterns/Error Messages`,tags:[`manifest`]}),`
`,(0,o.jsx)(t.h1,{id:`error-messages`,children:`Error Messages`}),`
`,(0,o.jsx)(t.p,{children:`An error message can be the only conversation a user has with the software when something breaks. A good one turns a dead end into a next step or an action item. These guidelines describe how to write error messages that explain what happened, why, and what the user can do about it.`}),`
`,(0,o.jsxs)(t.p,{children:[`See also: `,(0,o.jsx)(t.a,{href:`https://developer.wordpress.org/block-editor/contributors/documentation/copy-guide/`,rel:`nofollow`,children:`Copy guide`}),`.`]}),`
`,(0,o.jsx)(t.h2,{id:`anatomy-of-a-good-error-message`,children:`Anatomy of a good error message`}),`
`,(0,o.jsx)(t.p,{children:`A strong message answers three questions in order:`}),`
`,(0,o.jsxs)(t.ol,{children:[`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`What happened?`}),` The outcome, stated plainly.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`Why?`}),` The specific cause.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`What now?`}),` One or more next steps to try.`]}),`
`]}),`
`,(0,o.jsxs)(t.blockquote,{children:[`
`,(0,o.jsx)(t.p,{children:(0,o.jsx)(t.em,{children:`{Browser} can't read {format} photos, so we couldn't convert this one. Try {supported option}, or {fallback} instead.`})}),`
`]}),`
`,(0,o.jsx)(t.p,{children:`Keep it to a sentence or two. If a message needs a paragraph, the underlying flow probably needs rethinking more than the copy does.`}),`
`,(0,o.jsx)(t.h2,{id:`principles`,children:`Principles`}),`
`,(0,o.jsxs)(t.h3,{id:`explain-the-why`,children:[`Explain the `,(0,o.jsx)(t.em,{children:`why`})]}),`
`,(0,o.jsx)(t.p,{children:`Don't report only that something failed. Explain the reason, because the reason is usually what points to the fix.`}),`
`,(0,o.jsx)(t.p,{children:`If the cause genuinely isn't known, don't invent a plausible-sounding one. Say that something went wrong and still offer a next step, but a guessed reason that turns out wrong sends the user down the wrong path.`}),`
`,(0,o.jsx)(t.h3,{id:`write-it-like-youd-describe-it-to-a-friend`,children:`Write it like you'd describe it to a friend`}),`
`,(0,o.jsx)(t.p,{children:`Use plain, natural language. Skip error codes, internal component names, and jargon. If you wouldn't say it out loud to a colleague looking over your shoulder, don't put it in the message. A little warmth (and even a little fun) is welcome: an error is a frustrating moment, and the tone can soften it.`}),`
`,(0,o.jsx)(t.h3,{id:`dont-blame-the-user`,children:`Don't blame the user`}),`
`,(0,o.jsxs)(t.p,{children:[`Keep the tone nonjudgmental and describe the situation, not a fault. Avoid words that pin the problem on the reader, such as `,(0,o.jsx)(t.em,{children:`invalid`}),`, `,(0,o.jsx)(t.em,{children:`illegal`}),`, `,(0,o.jsx)(t.em,{children:`incorrect`}),`, or phrasing it like "you failed to" or "you didn't." Say what needs to happen next instead: "Enter a date in the future," not "You entered an invalid date."`]}),`
`,(0,o.jsx)(t.h3,{id:`be-specific`,children:`Be specific`}),`
`,(0,o.jsx)(t.p,{children:`Vague subjects ("this browser", "the server", "something") force the user to guess. Name the thing that didn't work: the specific browser, platform, file type, or field. Specificity also makes the message searchable and easier for the user to reason about.`}),`
`,(0,o.jsx)(t.h3,{id:`offer-a-way-forward`,children:`Offer a way forward`}),`
`,(0,o.jsx)(t.p,{children:`Every error should leave the user with at least one thing to try next: a supported alternative, a format that will work, a setting to change. When you name a constraint, name the way to resolve it too.`}),`
`,(0,o.jsx)(t.h3,{id:`fail-gracefully`,children:`Fail gracefully`}),`
`,(0,o.jsx)(t.p,{children:`When something goes wrong, minimize harm or exposure. Preserve the user's work, avoid destructive side effects, and never leak sensitive or internal details in the message.`}),`
`,(0,o.jsx)(t.h3,{id:`make-errors-easy-to-act-on`,children:`Make errors easy to act on`}),`
`,(0,o.jsx)(t.p,{children:`A message the user can't read or copy isn't actionable:`}),`
`,(0,o.jsxs)(t.ul,{children:[`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`Persist it.`}),` Don't dismiss errors automatically. Give the user time to read, understand, and act.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`Place it near the problem.`}),` If possible, show the message where the failure happened. See `,(0,o.jsx)(t.a,{href:`#displaying-error-messages`,children:`Displaying error messages`}),`.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`Let people copy it.`}),` Optionally offer a copy-to-clipboard affordance so users can paste messages into search, documentation, or an AI assistant.`]}),`
`]}),`
`,(0,o.jsxs)(t.p,{children:[`See `,(0,o.jsx)(t.a,{href:`?path=/docs/design-system-components-notice-disclosure--docs`,children:`Notice with disclosed details`}),` for an example using native details to reveal supplementary text, with a text button to copy the message and details.`]}),`
`,(0,o.jsx)(t.h2,{id:`displaying-error-messages`,children:`Displaying error messages`}),`
`,(0,o.jsxs)(t.p,{children:[`Don't use a `,(0,o.jsx)(t.code,{children:`Snackbar`}),` for errors. A snackbar dismisses itself on a timer and appears away from the cause, so it can disappear before the user reads it, or fall outside a magnified view. See `,(0,o.jsx)(t.a,{href:`https://www.w3.org/WAI/WCAG22/Understanding/enough-time.html`,rel:`nofollow`,children:`WCAG Guideline 2.2 Enough Time`}),`.`]}),`
`,(0,o.jsx)(t.p,{children:`Choose how to show an error by how much of the task it affects:`}),`
`,(0,o.jsxs)(t.ul,{children:[`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`A field.`}),` For fields that fail validation on save or submit, follow `,(0,o.jsx)(t.a,{href:`?path=/docs/design-system-patterns-save-submit--docs`,children:`Save & Submit`}),`, which shows each message below its field and moves focus to the first invalid one.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`One part of the screen.`}),` Show a `,(0,o.jsx)(t.a,{href:`?path=/docs/design-system-components-notice--docs`,children:(0,o.jsx)(t.code,{children:`Notice`})}),` with `,(0,o.jsx)(t.code,{children:`intent="error"`}),` next to the part that failed, so the connection is clear without explanation.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`The whole screen.`}),` Show the `,(0,o.jsx)(t.code,{children:`Notice`}),` where the screen shows its other screen-level messages, so errors appear in a consistent place.`]}),`
`,(0,o.jsxs)(t.li,{children:[(0,o.jsx)(t.strong,{children:`The whole task.`}),` If the user can't continue until they deal with the error, interrupt with a `,(0,o.jsx)(t.a,{href:`?path=/docs/components-modal--docs`,children:(0,o.jsx)(t.code,{children:`Modal`})}),` instead. Keep this for errors that block the task entirely, such as an expired session that needs the user to log in again.`]}),`
`]}),`
`,(0,o.jsxs)(t.p,{children:[`Keep a `,(0,o.jsx)(t.code,{children:`Notice`}),` on screen until the problem is resolved or the user dismisses it. When a notice appears in response to something the user did, such as clicking Save, render it in a `,(0,o.jsx)(t.code,{children:`Notice.List`}),` so that screen readers announce it. See `,(0,o.jsx)(t.a,{href:`?path=/docs/design-system-components-notice-announcements--docs`,children:`Notice announcements`}),`.`]})]})}function MDXContent(e={}){let{wrapper:t}={...i(),...e.components};return t?(0,o.jsx)(t,{...e,children:(0,o.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var o;function init_error_messages(){return(init_error_messages=e((()=>{o=r(),a(),t()})))()}init_error_messages();export{MDXContent as default};