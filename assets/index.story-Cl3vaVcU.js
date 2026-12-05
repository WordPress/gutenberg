import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{t}from"./jsx-runtime-tVL-isdW.js";import{n,t as r}from"./react-CDawPWGA.js";import{d as i,f as a,n as o,t as s}from"./theme-provider-BIIzKel1.js";import{n as c,r as l}from"./design-tokens-BJ1NyCg_.js";var u,d,f,ColorTokenTable,DSTokensList,p,m,NestingDebug,h;function init_index_story(){return(init_index_story=e((()=>{n(),o(),a(),c(),u=t(),d=Object.keys(l).filter(e=>e.startsWith(`--wpds-color`)),f={title:`Design System/Theme/Theme Provider`,component:s,args:{isRoot:!0},argTypes:{children:{control:!1}},parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`shown`}}}},ColorTokenTable=({tokens:e})=>(0,u.jsx)(`ul`,{style:{listStyle:`none`,display:`flex`,flexDirection:`column`,gap:`0.5rem`},children:e.map(e=>(0,u.jsxs)(`li`,{style:{display:`grid`,gridTemplateColumns:`80px	1fr`,alignItems:`center`,gap:`0.5rem`},children:[(0,u.jsx)(`span`,{"aria-hidden":`true`,style:{backgroundColor:`var(${e})`,border:`1px solid var(--wpds-color-stroke-surface-neutral, #dbdbdb)`,width:`100%`,aspectRatio:`2/1`,display:`block`}}),(0,u.jsx)(`code`,{children:e})]},e))}),DSTokensList=()=>(0,u.jsxs)(`div`,{style:{color:`var(--wpds-color-foreground-content-neutral, #1e1e1e)`},children:[(0,u.jsx)(`h1`,{children:`Design System Color tokens`}),(0,u.jsx)(ColorTokenTable,{tokens:d})]}),p={args:{children:(0,u.jsx)(DSTokensList,{})}},m={render:e=>{let t=(0,r.useId)(),[n,i]=(0,r.useState)();return(0,u.jsx)(s,{...e,color:{primary:n},children:(0,u.jsxs)(`div`,{style:{position:`relative`},children:[(0,u.jsx)(`div`,{style:{position:`sticky`,top:0,right:0,backgroundColor:`var(--wpds-color-background-surface-neutral, #fcfcfc)`,color:`var(--wpds-color-foreground-content-neutral, #1e1e1e)`,padding:`0.5rem`,borderRadius:`0.5rem`,boxShadow:`0 0 0.5rem 0 rgba(0, 0, 0, 0.1)`},children:(0,u.jsxs)(`div`,{style:{display:`flex`,alignItems:`center`,gap:`0.5rem`},children:[(0,u.jsx)(`input`,{type:`color`,id:t,name:`primary`,value:n,onChange:e=>i(e.target.value)}),(0,u.jsx)(`label`,{htmlFor:t,children:`Pick the primary color`})]})}),e.children]})})},args:{children:(0,u.jsx)(DSTokensList,{})}},NestingDebug=({background:e=``,primary:t=``})=>(0,u.jsxs)(`div`,{style:{padding:`var(--wpds-dimension-padding-lg, 16px)`,color:`var(--wpds-color-foreground-content-neutral, #1e1e1e)`,backgroundColor:`var(--wpds-color-background-surface-neutral, #fcfcfc)`,display:`flex`,alignItems:`center`,flexWrap:`wrap`,gap:`1rem`},children:[(0,u.jsxs)(`pre`,{style:{margin:0},children:[`background: `,e,` | primary: `,t]}),(0,u.jsx)(`span`,{style:{display:`inline-block`,padding:`var(--wpds-dimension-padding-sm, 8px)`,borderRadius:`0.25rem`,backgroundColor:`var(--wpds-color-background-interactive-brand-strong, var(--wp-admin-theme-color, #3858e9))`,color:`var(--wpds-color-foreground-interactive-brand-strong, #fff)`},children:`primary`}),(0,u.jsx)(`span`,{style:{display:`inline-block`,marginInlineStart:`0.25rem`,padding:`var(--wpds-dimension-padding-sm, 8px)`,borderRadius:`0.25rem`,backgroundColor:`var(--wpds-color-background-interactive-neutral-weak-disabled, #0000)`,color:`var(--wpds-color-foreground-content-neutral, #1e1e1e)`},children:`Neutral`})]}),h={render:()=>(0,u.jsxs)(s,{children:[(0,u.jsx)(NestingDebug,{background:`inherit (root)`,primary:`inherit (root)`}),(0,u.jsx)(`div`,{style:{paddingInlineStart:`1rem`},children:(0,u.jsxs)(s,{color:{background:`#1e1e1e`},children:[(0,u.jsx)(NestingDebug,{background:`#1e1e1e`,primary:`inherit (root)`}),(0,u.jsx)(`div`,{style:{paddingInlineStart:`1rem`},children:(0,u.jsxs)(s,{children:[(0,u.jsx)(NestingDebug,{background:`inherit (#1e1e1e)`,primary:`inherit (root)`}),(0,u.jsx)(`div`,{style:{paddingInlineStart:`1rem`},children:(0,u.jsxs)(s,{color:{primary:`hotpink`},children:[(0,u.jsx)(NestingDebug,{background:`inherit (#1e1e1e)`,primary:`hotpink`}),(0,u.jsx)(`div`,{style:{paddingInlineStart:`1rem`},children:(0,u.jsx)(s,{color:{background:i.color.background},children:(0,u.jsx)(NestingDebug,{background:`reset to default`,primary:`inherit (hotpink)`})})})]})})]})})]})})]})},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    children: <DSTokensList />
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  render: args => {
    const id = useId();
    const [primary, setPrimary] = useState<undefined | string>();
    return <ThemeProvider {...args} color={{
      primary
    }}>
                <div style={{
        position: 'relative'
      }}>
                    <div style={{
          position: 'sticky',
          top: 0,
          right: 0,
          backgroundColor: 'var(--wpds-color-background-surface-neutral)',
          color: 'var( --wpds-color-foreground-content-neutral )',
          padding: '0.5rem',
          borderRadius: '0.5rem',
          boxShadow: '0 0 0.5rem 0 rgba(0, 0, 0, 0.1)'
        }}>
                        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
                            <input type="color" id={id} name="primary" value={primary} onChange={e => setPrimary(e.target.value)} />
                            <label htmlFor={id}>Pick the primary color</label>
                        </div>
                    </div>
                    {args.children}
                </div>
            </ThemeProvider>;
  },
  args: {
    children: <DSTokensList />
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  render: () => {
    return <ThemeProvider>
                <NestingDebug background="inherit (root)" primary="inherit (root)" />
                <div style={{
        paddingInlineStart: '1rem'
      }}>
                    <ThemeProvider color={{
          background: '#1e1e1e'
        }}>
                        <NestingDebug background="#1e1e1e" primary="inherit (root)" />
                        <div style={{
            paddingInlineStart: '1rem'
          }}>
                            <ThemeProvider>
                                <NestingDebug background="inherit (#1e1e1e)" primary="inherit (root)" />
                                <div style={{
                paddingInlineStart: '1rem'
              }}>
                                    <ThemeProvider color={{
                  primary: 'hotpink'
                }}>
                                        <NestingDebug background="inherit (#1e1e1e)" primary="hotpink" />
                                        <div style={{
                    paddingInlineStart: '1rem'
                  }}>
                                            <ThemeProvider color={{
                      background: DEFAULT_THEME_SETTINGS.color.background
                    }}>
                                                <NestingDebug background="reset to default" primary="inherit (hotpink)" />
                                            </ThemeProvider>
                                        </div>
                                    </ThemeProvider>
                                </div>
                            </ThemeProvider>
                        </div>
                    </ThemeProvider>
                </div>
            </ThemeProvider>;
  }
}`,...h.parameters?.docs?.source}}}})))()}init_index_story();export{p as Default,h as NestingAndInheriting,m as WithPicker,f as default};