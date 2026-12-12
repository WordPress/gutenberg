import{n as e,r as t}from"./rolldown-runtime-DDVpxlJp.js";import{b as n,x as r}from"./iframe-Bq6d5iyU.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{n as a,t as o}from"./react-emoTrG4y.js";import{i as s,o as c}from"./useRenderElement-BaJ4i1TZ.js";import{n as ee,t as te}from"./useRender-YphOWkoO.js";import{Bi as ne,Cs as l,In as re,La as ie,Si as ae,Vc as oe,Xr as se,Zs as u,_s as ce,ei as le,hc as ue,n as de,pc as fe,ur as pe}from"./build-module-BCoAT52S.js";import{n as me,t as he}from"./global-css-defense.module-CdvHnbEo.js";import{n as d,t as f}from"./button-BRUTw9d4.js";import{n as ge,t as p}from"./icon-BziKlbSf.js";import{n as _e,t as m}from"./icon-button-B-REcQEc.js";import{n as ve,t as h}from"./text-Bxm6w816.js";import{n as ye,t as be}from"./stack-CDwmEXHN.js";import{n as xe,t as g}from"./badge-DowH4NG1.js";import{a as Se,d as Ce,g as we,h as _,i as Te,n as Ee,o as v,p as y,r as b,t as x}from"./trigger-Buww8uba.js";import{n as S,t as C}from"./link-item-DK5LmdJH.js";import{n as w,t as T}from"./link-D_aZkt1_.js";import{a as E,c as D,i as De,n as Oe,o as ke,r as Ae,s as je,t as O}from"./title-DAYSpJWy.js";import{n as Me,t as k}from"./full-bleed-C1aWLr3z.js";import{i as Ne,l as Pe,n as Fe,r as Ie,t as Le,u as Re}from"./content-tqTd4nkU.js";import{_ as ze,a as A,c as Be,d as j,f as Ve,g as He,h as M,i as Ue,l as N,m as We,n as Ge,o as P,p as F,r as I,s as L,t as R,u as Ke,v as z}from"./link-row-BT6KXGXb.js";var B,V;function init_button_row(){return(init_button_row=e((()=>{r(),a(),d(),me(),ze(),A(),B=i(),V=(0,o.forwardRef)(function ItemButtonRow({children:e,className:t,density:r,style:i,"aria-pressed":a,...o},s){let c=P({isActivatable:!0,density:r,aria:o});return c.wrap((0,B.jsxs)(`div`,{className:n(c.className,t),style:i,children:[(0,B.jsx)(f,{ref:s,variant:`unstyled`,...o,...c.labelling,className:n(he.div,z.surface,z[`is-button`])}),c.layout(e)]}))}),V.displayName=`Item.ButtonRow`;try{V.__docgenInfo={description:"A row that runs a command, opens a popup, or opens a view in place. The\nwhole row is the button. Controls in `Item.Actions` sit beside the\nbutton, not inside it.\n\n`className` and `style` go to the row. Everything else, including `ref`\nand `render`, goes to the button.",displayName:`Item.ButtonRow`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/button-row.tsx`,methods:[],props:{"aria-pressed":{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`}],description:"Not supported: a row has no pressed style. For an on and off setting,\nuse an `Item.ContentRow` with a `Switch` in `Item.Actions`.",name:`aria-pressed`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`},required:!1,tags:{},type:{name:`undefined`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`}],description:"Classes for the row. The `ref`, `render` and other props go to the\nbutton that covers the row.",name:`className`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`},required:!1,tags:{},type:{name:`string`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`}],description:`Styles for the row.`,name:`style`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`},required:!1,tags:{},type:{name:`CSSProperties`}},children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`}],description:"The parts of the row, as direct children or inside fragments. Include\nan `Item.Label`, which names the button, unless you pass `aria-label`\nor `aria-labelledby`.",name:`children`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ButtonRowProps`},required:!1,tags:{},type:{name:`ReactNode`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}},disabled:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/button/types.ts`,name:`ButtonProps`}],description:`Whether the button is disabled.`,name:`disabled`,parent:{fileName:`gutenberg/packages/ui/src/button/types.ts`,name:`ButtonProps`},required:!1,tags:{},type:{name:`boolean`}},nativeButton:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/node_modules/.store/@base-ui/react@1.9.0-_uE95PoFH9cb9dS8BL7S4g/node_modules/@base-ui/react/internals/types.d.mts`,name:`NativeButtonProps`}],description:"Whether the component renders a native `<button>` element when replacing it\nvia the `render` prop.\nSet to `false` if the rendered element is not a button (for example, `<div>`).",name:`nativeButton`,parent:{fileName:`gutenberg/node_modules/.store/@base-ui/react@1.9.0-_uE95PoFH9cb9dS8BL7S4g/node_modules/@base-ui/react/internals/types.d.mts`,name:`NativeButtonProps`},required:!1,tags:{},type:{name:`boolean`}},focusableWhenDisabled:{defaultValue:{value:`true`},declarations:[{fileName:`gutenberg/packages/ui/src/button/types.ts`,name:`ButtonProps`}],description:`Whether the element should be focusable even when it is disabled.`,name:`focusableWhenDisabled`,parent:{fileName:`gutenberg/packages/ui/src/button/types.ts`,name:`ButtonProps`},required:!1,tags:{},type:{name:`boolean`}},density:{defaultValue:{value:`"default"`},declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`StandaloneRowProps`}],description:"How much space the row takes. Inside an `Item.Group`, the group sets\nit instead.",name:`density`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`StandaloneRowProps`},required:!1,tags:{},type:{name:`enum`,raw:`Density`,value:[{value:`"default"`},{value:`"compact"`}]}}},tags:{}}}catch{}})))()}var H;function init_content_row(){return(init_content_row=e((()=>{s(),te(),a(),A(),H=(0,o.forwardRef)(function ItemContentRow({children:e,density:t,render:n,...r},i){let a=P({isActivatable:!1,density:t}),o=ee({defaultTagName:`div`,render:n,ref:i,props:c({className:a.className},r,{children:a.layout(e)})});return a.wrap(o)}),H.displayName=`Item.ContentRow`;try{H.__docgenInfo={description:"A row that is not a target. Only the controls in its `Item.Actions` are\ninteractive.",displayName:`Item.ContentRow`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/content-row.tsx`,methods:[],props:{children:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ContentRowProps`}],description:"The parts of the row, as direct children or inside fragments. Only the\ncontrols in `Item.Actions` are interactive.",name:`children`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`ContentRowProps`},required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS class name to apply to the element.`,name:`className`,required:!1,tags:{},type:{name:`string`}},style:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`CSS style to apply to the element.`,name:`style`,required:!1,tags:{},type:{name:`CSSProperties`}},render:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/ui/src/utils/types.ts`,name:`TypeLiteral`}],description:`Replaces the component's default HTML element using a given React
element, or a function that returns a React element.`,name:`render`,required:!1,tags:{},type:{name:`ComponentRenderFn<HTMLAttributesWithRef<any>> | ReactElement<Record<string, unknown>, string | JSXElementConstructor<any>>`}},density:{defaultValue:{value:`"default"`},declarations:[{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`StandaloneRowProps`}],description:"How much space the row takes. Inside an `Item.Group`, the group sets\nit instead.",name:`density`,parent:{fileName:`gutenberg/packages/ui/src/item/types.ts`,name:`StandaloneRowProps`},required:!1,tags:{},type:{name:`enum`,raw:`Density`,value:[{value:`"default"`},{value:`"compact"`}]}}},tags:{}}}catch{}})))()}var qe=t({ButtonRowWithActions:()=>q,Default:()=>G,Detached:()=>J,InsideACard:()=>Y,InsideACollapsibleCard:()=>Q,NarrowRows:()=>Z,RowTypes:()=>K,Standalone:()=>$,WithOverflowMenu:()=>X,default:()=>W}),U,W,G,K,q,J,Y,X,Z,Q,$;function init_index_story(){return(init_index_story=e((()=>{de(),xe(),d(),D(),ke(),Oe(),De(),Me(),Re(),Ne(),Fe(),ge(),_e(),w(),Te(),Ee(),v(),S(),we(),y(),ye(),ve(),Ue(),Ge(),init_button_row(),init_content_row(),Be(),Ve(),We(),Ke(),He(),U=i(),W={title:`Components/@wordpress-ui/Item`,id:`design-system-components-item`,component:I,subcomponents:{"Item.LinkRow":R,"Item.ButtonRow":V,"Item.ContentRow":H,"Item.Visual":L,"Item.Label":j,"Item.Description":F,"Item.Meta":N,"Item.Actions":M},parameters:{componentStatus:{status:`use-with-caution`,whereUsed:`global`,notes:`API and design may change.`}}},G={args:{"aria-label":`Settings`,children:[(0,U.jsxs)(R,{href:`#users`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:se})}),(0,U.jsx)(j,{children:`Users`}),(0,U.jsx)(F,{children:`Choose who can access your site, and what they can do.`}),(0,U.jsx)(N,{children:(0,U.jsx)(g,{intent:`informational`,children:`4 users`})})]},`users`),(0,U.jsxs)(R,{href:`#general`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:ue})}),(0,U.jsx)(j,{children:`General`}),(0,U.jsx)(F,{children:`Site title, tagline, language, and time zone.`})]},`general`)]}},K={args:{"aria-label":`Row types`,children:[(0,U.jsxs)(R,{href:`#styles`,children:[(0,U.jsx)(j,{children:`Global Styles`}),(0,U.jsx)(F,{children:`Open typography and colors.`})]},`link`),(0,U.jsxs)(V,{onClick:()=>{},children:[(0,U.jsx)(j,{children:`Export presets`}),(0,U.jsx)(F,{children:`Download the current presets as JSON.`})]},`button`),(0,U.jsxs)(H,{children:[(0,U.jsx)(j,{children:`Soft shadow`}),(0,U.jsxs)(M,{children:[(0,U.jsx)(f,{variant:`outline`,size:`compact`,"aria-label":`Edit soft shadow`,children:`Edit`}),(0,U.jsx)(f,{variant:`minimal`,tone:`neutral`,size:`compact`,"aria-label":`Remove soft shadow`,children:`Remove`})]})]},`content`)]}},q={args:{"aria-label":`Background`,density:`compact`,children:[(0,U.jsxs)(V,{onClick:()=>{},children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:fe})}),(0,U.jsx)(j,{children:`Color`}),(0,U.jsx)(N,{children:`#3858e9`}),(0,U.jsx)(M,{children:(0,U.jsx)(m,{label:`Reset background color`,icon:re,variant:`minimal`,tone:`neutral`,size:`small`})})]},`color`)]}},J={args:{"aria-label":`Connectors`,variant:`detached`,children:[(0,U.jsxs)(H,{children:[(0,U.jsx)(j,{children:`Akismet Anti-spam`}),(0,U.jsx)(F,{children:`Protect your site from spam.`}),(0,U.jsx)(M,{children:(0,U.jsx)(f,{variant:`outline`,size:`compact`,"aria-label":`Set up Akismet Anti-spam`,children:`Set up`})})]},`akismet`),(0,U.jsxs)(H,{children:[(0,U.jsx)(j,{children:`Anthropic`}),(0,U.jsx)(F,{children:`Text generation with Claude.`}),(0,U.jsx)(M,{children:(0,U.jsx)(f,{variant:`outline`,size:`compact`,"aria-label":`Install Anthropic`,children:`Install`})})]},`anthropic`)]}},Y={render:e=>(0,U.jsxs)(je,{children:[(0,U.jsxs)(E,{children:[(0,U.jsx)(O,{render:(0,U.jsx)(`h2`,{}),id:`item-story-notifications`,children:`Notifications`}),(0,U.jsx)(h,{variant:`body-sm`,children:`Choose how you hear about activity on your site.`})]}),(0,U.jsx)(Ae,{children:(0,U.jsx)(k,{children:(0,U.jsx)(I,{...e})})})]}),args:{"aria-labelledby":`item-story-notifications`,children:[(0,U.jsxs)(R,{href:`#email`,children:[(0,U.jsx)(j,{children:`Email`}),(0,U.jsx)(N,{children:(0,U.jsx)(g,{intent:`stable`,children:`On`})})]},`email`),(0,U.jsxs)(R,{href:`#push`,children:[(0,U.jsx)(j,{children:`Push notifications`}),(0,U.jsx)(N,{children:(0,U.jsx)(g,{children:`Off`})})]},`push`)]}},X={args:{"aria-label":`Connected services`,children:[{key:`payments`,name:`Payments`,connected:!0,description:`Take card payments on your site.`,icon:le},{key:`analytics`,name:`Analytics`,connected:!1,description:`See how visitors find and use your site.`,icon:oe},{key:`email`,name:`Email delivery`,connected:!0,description:`Send site emails through a dedicated service.`,icon:ce}].map(e=>(0,U.jsxs)(R,{href:`#${e.key}`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:e.icon})}),(0,U.jsx)(j,{children:e.name}),(0,U.jsx)(F,{children:e.description}),(0,U.jsx)(N,{children:e.connected?(0,U.jsx)(g,{intent:`stable`,children:`Connected`}):(0,U.jsx)(g,{children:`Not connected`})}),(0,U.jsx)(M,{children:(0,U.jsxs)(b,{children:[(0,U.jsx)(x,{render:(0,U.jsx)(m,{label:`More actions for ${e.name}`,icon:ae,variant:`minimal`,tone:`neutral`,size:`compact`})}),(0,U.jsxs)(Se,{children:[(0,U.jsx)(C,{href:`#${e.key}-docs`,children:(0,U.jsx)(_,{children:`View documentation`})}),(0,U.jsx)(Ce,{children:(0,U.jsx)(_,{children:e.connected?`Disconnect`:`Connect`})})]})]})})]},e.key))}},Z={decorators:[e=>(0,U.jsx)(`div`,{style:{maxWidth:280},children:(0,U.jsx)(e,{})})],args:{"aria-label":`Store`,children:[(0,U.jsxs)(H,{children:[(0,U.jsx)(j,{children:`Payment methods`}),(0,U.jsx)(F,{children:`Cards and wallets.`}),(0,U.jsx)(N,{children:(0,U.jsx)(g,{intent:`stable`,children:`3 active`})}),(0,U.jsxs)(M,{children:[(0,U.jsx)(f,{variant:`outline`,size:`compact`,"aria-label":`Edit payment methods`,children:`Edit`}),(0,U.jsx)(f,{variant:`minimal`,tone:`neutral`,size:`compact`,"aria-label":`Remove payment methods`,children:`Remove`})]})]},`payments`),(0,U.jsxs)(R,{href:`#docs`,openInNewTab:!0,children:[(0,U.jsx)(j,{children:`Documentation`}),(0,U.jsx)(M,{children:(0,U.jsx)(m,{label:`Download documentation`,icon:l,variant:`minimal`,tone:`neutral`,size:`compact`})})]},`docs`)]}},Q={render:()=>(0,U.jsxs)(Pe,{defaultOpen:!0,children:[(0,U.jsx)(Ie,{role:`heading`,"aria-level":2,children:(0,U.jsx)(O,{children:`More settings`})}),(0,U.jsxs)(Le,{render:(0,U.jsx)(be,{direction:`column`,gap:`md`}),children:[(0,U.jsx)(h,{variant:`heading-sm`,render:(0,U.jsx)(`h3`,{}),id:`item-story-site`,children:`Site`}),(0,U.jsx)(k,{children:(0,U.jsxs)(I,{"aria-labelledby":`item-story-site`,children:[(0,U.jsxs)(R,{href:`#privacy`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:ne})}),(0,U.jsx)(j,{children:`Privacy`}),(0,U.jsx)(F,{children:`Choose who can see your site.`})]}),(0,U.jsxs)(R,{href:`#discussion`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:u})}),(0,U.jsx)(j,{children:`Discussion`}),(0,U.jsx)(F,{children:`Comments, pingbacks and moderation.`})]})]})}),(0,U.jsx)(h,{variant:`heading-sm`,render:(0,U.jsx)(`h3`,{}),id:`item-story-content`,children:`Content`}),(0,U.jsx)(k,{children:(0,U.jsxs)(I,{"aria-labelledby":`item-story-content`,children:[(0,U.jsxs)(R,{href:`#writing`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:pe})}),(0,U.jsx)(j,{children:`Writing`}),(0,U.jsx)(F,{children:`Default category and post format.`})]}),(0,U.jsxs)(R,{href:`#media`,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:ie})}),(0,U.jsx)(j,{children:`Media`}),(0,U.jsx)(F,{children:`Image sizes and upload folders.`})]})]})}),(0,U.jsx)(T,{href:`#all-settings`,children:`All settings`})]})]})},$={render:e=>(0,U.jsxs)(R,{...e,children:[(0,U.jsx)(L,{children:(0,U.jsx)(p,{icon:l})}),(0,U.jsx)(j,{children:`Export`}),(0,U.jsx)(F,{children:`Download your posts, pages, and media.`})]}),args:{href:`#export`}};try{G.__docgenInfo={description:`Rows that take you somewhere. The whole row is the link.`,displayName:`Default`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{K.__docgenInfo={description:`The three rows: a link, a button, and static content with its own
controls.`,displayName:`RowTypes`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{q.__docgenInfo={description:`A button row with a control of its own. The control sits beside the
row's button, not inside it, and its name includes the row.`,displayName:`ButtonRowWithActions`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{J.__docgenInfo={description:`Each row has its own frame, and the rows are still one list. For rows
that each stand alone, such as connectors.`,displayName:`Detached`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{Y.__docgenInfo={description:"In a `Card.FullBleed`, the rows run edge to edge and the card is the\nframe.",displayName:`InsideACard`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{X.__docgenInfo={description:`Controls that do not fit go in a menu. The whole row opens the service,
and the menu holds its other actions. The trigger's name includes the
row.`,displayName:`WithOverflowMenu`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{Z.__docgenInfo={description:`When the meta and the actions do not fit beside the label, they move under
it together, on one line. A small action, such as an icon button, stays
beside the label. A link row keeps its chevron, or its new-tab arrow, at
the end.`,displayName:`NarrowRows`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{Q.__docgenInfo={description:"Several groups in one card, each named by its heading and in its own\n`Card.FullBleed`. The content renders as a `Stack` to space them, so each\n`Card.FullBleed` stays a direct child.",displayName:`InsideACollapsibleCard`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{$.__docgenInfo={description:`A row on its own, for something that is always one item. It draws its own
frame and is not a list.`,displayName:`Standalone`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/ui/src/item/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
  args: {
    'aria-label': 'Settings',
    children: [<Item.LinkRow href="#users" key="users">
                <Item.Visual>
                    <Icon icon={people} />
                </Item.Visual>
                <Item.Label>Users</Item.Label>
                <Item.Description>
                    Choose who can access your site, and what they can do.
                </Item.Description>
                <Item.Meta>
                    <Badge intent="informational">4 users</Badge>
                </Item.Meta>
            </Item.LinkRow>, <Item.LinkRow href="#general" key="general">
                <Item.Visual>
                    <Icon icon={cog} />
                </Item.Visual>
                <Item.Label>General</Item.Label>
                <Item.Description>
                    Site title, tagline, language, and time zone.
                </Item.Description>
            </Item.LinkRow>]
  }
}`,...G.parameters?.docs?.source},description:{story:`Rows that take you somewhere. The whole row is the link.`,...G.parameters?.docs?.description}}},K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  args: {
    'aria-label': 'Row types',
    children: [<Item.LinkRow href="#styles" key="link">
                <Item.Label>Global Styles</Item.Label>
                <Item.Description>Open typography and colors.</Item.Description>
            </Item.LinkRow>, <Item.ButtonRow onClick={() => {}} key="button">
                <Item.Label>Export presets</Item.Label>
                <Item.Description>
                    Download the current presets as JSON.
                </Item.Description>
            </Item.ButtonRow>, <Item.ContentRow key="content">
                <Item.Label>Soft shadow</Item.Label>
                <Item.Actions>
                    <Button variant="outline" size="compact" aria-label="Edit soft shadow">
                        Edit
                    </Button>
                    <Button variant="minimal" tone="neutral" size="compact" aria-label="Remove soft shadow">
                        Remove
                    </Button>
                </Item.Actions>
            </Item.ContentRow>]
  }
}`,...K.parameters?.docs?.source},description:{story:`The three rows: a link, a button, and static content with its own
controls.`,...K.parameters?.docs?.description}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  args: {
    'aria-label': 'Background',
    density: 'compact',
    children: [<Item.ButtonRow onClick={() => {}} key="color">
                <Item.Visual>
                    <Icon icon={color} />
                </Item.Visual>
                <Item.Label>Color</Item.Label>
                <Item.Meta>#3858e9</Item.Meta>
                <Item.Actions>
                    <IconButton label="Reset background color" icon={reset} variant="minimal" tone="neutral" size="small" />
                </Item.Actions>
            </Item.ButtonRow>]
  }
}`,...q.parameters?.docs?.source},description:{story:`A button row with a control of its own. The control sits beside the
row's button, not inside it, and its name includes the row.`,...q.parameters?.docs?.description}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  args: {
    'aria-label': 'Connectors',
    variant: 'detached',
    children: [<Item.ContentRow key="akismet">
                <Item.Label>Akismet Anti-spam</Item.Label>
                <Item.Description>
                    Protect your site from spam.
                </Item.Description>
                <Item.Actions>
                    <Button variant="outline" size="compact" aria-label="Set up Akismet Anti-spam">
                        Set up
                    </Button>
                </Item.Actions>
            </Item.ContentRow>, <Item.ContentRow key="anthropic">
                <Item.Label>Anthropic</Item.Label>
                <Item.Description>
                    Text generation with Claude.
                </Item.Description>
                <Item.Actions>
                    <Button variant="outline" size="compact" aria-label="Install Anthropic">
                        Install
                    </Button>
                </Item.Actions>
            </Item.ContentRow>]
  }
}`,...J.parameters?.docs?.source},description:{story:`Each row has its own frame, and the rows are still one list. For rows
that each stand alone, such as connectors.`,...J.parameters?.docs?.description}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  render: args => <Card.Root>
            <Card.Header>
                <Card.Title render={<h2 />} id="item-story-notifications">
                    Notifications
                </Card.Title>
                <Text variant="body-sm">
                    Choose how you hear about activity on your site.
                </Text>
            </Card.Header>
            <Card.Content>
                <Card.FullBleed>
                    <Item.Group {...args} />
                </Card.FullBleed>
            </Card.Content>
        </Card.Root>,
  args: {
    'aria-labelledby': 'item-story-notifications',
    children: [<Item.LinkRow href="#email" key="email">
                <Item.Label>Email</Item.Label>
                <Item.Meta>
                    <Badge intent="stable">On</Badge>
                </Item.Meta>
            </Item.LinkRow>, <Item.LinkRow href="#push" key="push">
                <Item.Label>Push notifications</Item.Label>
                <Item.Meta>
                    <Badge>Off</Badge>
                </Item.Meta>
            </Item.LinkRow>]
  }
}`,...Y.parameters?.docs?.source},description:{story:"In a `Card.FullBleed`, the rows run edge to edge and the card is the\nframe.",...Y.parameters?.docs?.description}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
  args: {
    'aria-label': 'Connected services',
    children: [{
      key: 'payments',
      name: 'Payments',
      connected: true,
      description: 'Take card payments on your site.',
      icon: payment
    }, {
      key: 'analytics',
      name: 'Analytics',
      connected: false,
      description: 'See how visitors find and use your site.',
      icon: chartBar
    }, {
      key: 'email',
      name: 'Email delivery',
      connected: true,
      description: 'Send site emails through a dedicated service.',
      icon: envelope
    }].map(service => <Item.LinkRow href={\`#\${service.key}\`} key={service.key}>
                <Item.Visual>
                    <Icon icon={service.icon} />
                </Item.Visual>
                <Item.Label>{service.name}</Item.Label>
                <Item.Description>{service.description}</Item.Description>
                <Item.Meta>
                    {service.connected ? <Badge intent="stable">Connected</Badge> : <Badge>Not connected</Badge>}
                </Item.Meta>
                <Item.Actions>
                    <Menu.Root>
                        <Menu.Trigger render={<IconButton label={\`More actions for \${service.name}\`} icon={moreVertical} variant="minimal" tone="neutral" size="compact" />} />
                        <Menu.Popup>
                            <Menu.LinkItem href={\`#\${service.key}-docs\`}>
                                <Menu.ItemLabel>
                                    View documentation
                                </Menu.ItemLabel>
                            </Menu.LinkItem>
                            <Menu.Item>
                                <Menu.ItemLabel>
                                    {service.connected ? 'Disconnect' : 'Connect'}
                                </Menu.ItemLabel>
                            </Menu.Item>
                        </Menu.Popup>
                    </Menu.Root>
                </Item.Actions>
            </Item.LinkRow>)
  }
}`,...X.parameters?.docs?.source},description:{story:`Controls that do not fit go in a menu. The whole row opens the service,
and the menu holds its other actions. The trigger's name includes the
row.`,...X.parameters?.docs?.description}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  decorators: [Story => <div style={{
    maxWidth: 280
  }}>
                <Story />
            </div>],
  args: {
    'aria-label': 'Store',
    children: [<Item.ContentRow key="payments">
                <Item.Label>Payment methods</Item.Label>
                <Item.Description>Cards and wallets.</Item.Description>
                <Item.Meta>
                    <Badge intent="stable">3 active</Badge>
                </Item.Meta>
                <Item.Actions>
                    <Button variant="outline" size="compact" aria-label="Edit payment methods">
                        Edit
                    </Button>
                    <Button variant="minimal" tone="neutral" size="compact" aria-label="Remove payment methods">
                        Remove
                    </Button>
                </Item.Actions>
            </Item.ContentRow>, <Item.LinkRow href="#docs" openInNewTab key="docs">
                <Item.Label>Documentation</Item.Label>
                <Item.Actions>
                    <IconButton label="Download documentation" icon={download} variant="minimal" tone="neutral" size="compact" />
                </Item.Actions>
            </Item.LinkRow>]
  }
}`,...Z.parameters?.docs?.source},description:{story:`When the meta and the actions do not fit beside the label, they move under
it together, on one line. A small action, such as an icon button, stays
beside the label. A link row keeps its chevron, or its new-tab arrow, at
the end.`,...Z.parameters?.docs?.description}}},Q.parameters={...Q.parameters,docs:{...Q.parameters?.docs,source:{originalSource:`{
  render: () => <CollapsibleCard.Root defaultOpen>
            <CollapsibleCard.Header role="heading" aria-level={2}>
                <Card.Title>More settings</Card.Title>
            </CollapsibleCard.Header>
            <CollapsibleCard.Content render={<Stack direction="column" gap="md" />}>
                <Text variant="heading-sm" render={<h3 />} id="item-story-site">
                    Site
                </Text>
                <Card.FullBleed>
                    <Item.Group aria-labelledby="item-story-site">
                        <Item.LinkRow href="#privacy">
                            <Item.Visual>
                                <Icon icon={lock} />
                            </Item.Visual>
                            <Item.Label>Privacy</Item.Label>
                            <Item.Description>
                                Choose who can see your site.
                            </Item.Description>
                        </Item.LinkRow>
                        <Item.LinkRow href="#discussion">
                            <Item.Visual>
                                <Icon icon={comment} />
                            </Item.Visual>
                            <Item.Label>Discussion</Item.Label>
                            <Item.Description>
                                Comments, pingbacks and moderation.
                            </Item.Description>
                        </Item.LinkRow>
                    </Item.Group>
                </Card.FullBleed>
                <Text variant="heading-sm" render={<h3 />} id="item-story-content">
                    Content
                </Text>
                <Card.FullBleed>
                    <Item.Group aria-labelledby="item-story-content">
                        <Item.LinkRow href="#writing">
                            <Item.Visual>
                                <Icon icon={post} />
                            </Item.Visual>
                            <Item.Label>Writing</Item.Label>
                            <Item.Description>
                                Default category and post format.
                            </Item.Description>
                        </Item.LinkRow>
                        <Item.LinkRow href="#media">
                            <Item.Visual>
                                <Icon icon={image} />
                            </Item.Visual>
                            <Item.Label>Media</Item.Label>
                            <Item.Description>
                                Image sizes and upload folders.
                            </Item.Description>
                        </Item.LinkRow>
                    </Item.Group>
                </Card.FullBleed>
                <Link href="#all-settings">All settings</Link>
            </CollapsibleCard.Content>
        </CollapsibleCard.Root>
}`,...Q.parameters?.docs?.source},description:{story:"Several groups in one card, each named by its heading and in its own\n`Card.FullBleed`. The content renders as a `Stack` to space them, so each\n`Card.FullBleed` stays a direct child.",...Q.parameters?.docs?.description}}},$.parameters={...$.parameters,docs:{...$.parameters?.docs,source:{originalSource:`{
  render: args => <Item.LinkRow {...args}>
            <Item.Visual>
                <Icon icon={download} />
            </Item.Visual>
            <Item.Label>Export</Item.Label>
            <Item.Description>
                Download your posts, pages, and media.
            </Item.Description>
        </Item.LinkRow>,
  args: {
    href: '#export'
  }
}`,...$.parameters?.docs?.source},description:{story:`A row on its own, for something that is always one item. It draws its own
frame and is not a list.`,...$.parameters?.docs?.description}}}})))()}export{qe as n,init_index_story as r,J as t};