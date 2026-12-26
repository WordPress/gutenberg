import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{a as t,i as n,n as ee,r}from"./iframe-Bx_Hmhr4.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{n as a,t as o}from"./react-emoTrG4y.js";import{n as s,t as c}from"./implementation-DFbhQwBY.js";import{n as l,t as u}from"./private-apis-Bun5tfJ3.js";import{n as te,t as d}from"./DialogDescription-DKV_zioi.js";import{n as ne,t as f}from"./button-BzU9u_ba.js";import{n as re,t as ie}from"./icon-DHxIH7ug.js";import{i as ae,n as oe}from"./build-module-qu6YmTRx.js";import{a as se,d as ce,i as le,l as ue,m as p,n as m,o as de,p as h,r as g,t as _}from"./trigger-Dni3i8jj.js";import{n as v,t as y}from"./text-DvFvSttH.js";import{n as fe,t as b}from"./link-DzTO96Qq.js";import{n as pe,t as x}from"./link-item-B_ibR6xe.js";import{a as S,c as me,i as he,l as ge,n as _e,o as ve,r as ye,s as C,t as w,u as T}from"./tab-Dn5yHbhU.js";import{i as E,n as D,r as O,t as k}from"./content-DflkRz1c.js";import{i as A,n as j,r as M,t as N}from"./title-DJxPiO_y.js";import{a as P,i as be}from"./use-overlay-scroll-state-attributes-DmKRuuFN.js";import{n as xe,t as F}from"./stack-xXV-CQ2b.js";import{a as Se,c as Ce,i as we,n as Te,o as Ee,r as De,s as Oe,t as ke}from"./breadcrumbs-AeuKM0QA.js";import{n as I,t as Ae}from"./close-icon-button-DBlTXiLC.js";import{a as je,d as Me,f as Ne,i as Pe,m as Fe,n as Ie,o as Le,p as Re,r as ze,t as Be}from"./title-BUDGrLi3.js";import{i as Ve,n as He,r as Ue,t as We}from"./description-UiJEAczq.js";import{n as Ge,t as Ke}from"./badge-BWpH7TCw.js";import{n as qe,t as Je}from"./select-control-BoDYcQla.js";import{n as Ye,t as L}from"./input-control-CY6cdYSZ.js";import{n as Xe,t as Ze}from"./page-BK8sG306.js";var R,z;function init_description(){return(init_description=e((()=>{te(),a(),v(),be(),R=i(),z=(0,o.forwardRef)(function DialogDescription$1({children:e,...t},n){return(0,R.jsx)(y,{ref:n,variant:`body-md`,render:(0,R.jsx)(d,{...t}),className:P.description,children:e})})})))()}function withRouter(e){let t=U({component:e}),n=W({routeTree:t,history:H({initialEntries:[`/`]}),defaultNotFoundComponent:()=>null});return(0,B.jsx)(G,{router:n})}var B,V,H,U,W,G;function init_with_router(){return(init_with_router=e((()=>{u(),s(),B=i(),{unlock:V}=c(`I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.`,`@wordpress/storybook`),{createMemoryHistory:H,createRootRoute:U,createRouter:W,RouterProvider:G}=V(l);try{withRouter.__docgenInfo={description:"Storybook decorator that provides a router context.\n\nWraps stories in a minimal tanstack router (via `@wordpress/route` private\nAPIs) so that components consuming `Link` from `@wordpress/route` can\nrender without errors.",displayName:`withRouter`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/decorators/with-router.tsx`,methods:[],props:{},tags:{}}}catch{}})))()}function getSidebarThemePreset(e){return Y.find(t=>t.id===e)??Y[0]}function SidebarThemeControls({selectedTheme:e,onSelectTheme:t}){return(0,K.jsxs)(F,{direction:`row`,gap:`sm`,align:`center`,justify:`space-between`,style:{flexWrap:`wrap`,marginBlockEnd:`var(--wpds-dimension-gap-md, 12px)`},children:[(0,K.jsx)(y,{variant:`heading-sm`,children:`Sidebar theme`}),(0,K.jsx)(F,{direction:`row`,gap:`xs`,render:(0,K.jsx)(`div`,{role:`group`,"aria-label":`Sidebar theme`}),children:Y.map(n=>(0,K.jsxs)(f,{size:`compact`,variant:e===n.id?`solid`:`outline`,"aria-pressed":e===n.id,onClick:()=>t(n.id),style:{gap:`var(--wpds-dimension-gap-xs, 4px)`},children:[(0,K.jsx)(`span`,{"aria-hidden":`true`,style:{display:`flex`,isolation:`isolate`},children:Object.values(n.colors).map((e,t)=>(0,K.jsx)(`span`,{style:{backgroundColor:e,border:`var(--wpds-border-width-xs, 1px) solid var(--wpds-color-stroke-surface-neutral, #dbdbdb)`,borderRadius:`50%`,boxSizing:`border-box`,display:`block`,height:`var(--wpds-dimension-size-xs, 20px)`,marginInlineStart:t===0?0:`-4px`,width:`var(--wpds-dimension-size-xs, 20px)`,zIndex:-t}},e))}),n.title]},n.id))})]})}var K,q,J,Y,X,Z,Q,$;function init_theme_example_application_story(){return(init_theme_example_application_story=e((()=>{Te(),Xe(),oe(),t(),Ge(),ne(),E(),A(),j(),D(),Pe(),Le(),Ne(),Ie(),I(),Fe(),init_description(),Ee(),Ce(),re(),Ye(),fe(),le(),m(),de(),pe(),p(),T(),ce(),Ve(),we(),He(),qe(),xe(),he(),me(),_e(),ve(),v(),init_with_router(),r(),K=i(),{useArgs:q,useState:J}=__STORYBOOK_MODULE_PREVIEW_API__,Y=[{id:`fresh`,title:`Fresh`,colors:{primary:`#006daa`,background:`#121618`}},{id:`blue`,title:`Blue`,colors:{primary:`#437aa8`,background:`#24567e`}},{id:`ectoplasm`,title:`Ectoplasm`,colors:{primary:`#606e00`,background:`#544769`}}],X=[`Dashboard`,`Posts`,`Pages`,`Comments`,`Appearance`,`Settings`],Z=[{value:`en-US`,label:`English (United States)`},{value:`en-GB`,label:`English (United Kingdom)`},{value:`fr-FR`,label:`Français`},{value:`de-DE`,label:`Deutsch`},{value:`ja`,label:`日本語`}],Q={title:`Design System/Theme/Theme Provider/Example Application`,component:n,parameters:{controls:{expanded:!0},docs:{canvas:{sourceState:`hidden`}}}},$={args:{sidebarTheme:Y[0].id},render:function Render(e,t){let[{sidebarTheme:r},i]=q(),[a,o]=J(!1),s=ee(t.globals),c=getSidebarThemePreset(r),l=`${t.id}-general-settings`,u=`${t.id}-display-settings`;return(0,K.jsxs)(`div`,{children:[(0,K.jsx)(SidebarThemeControls,{selectedTheme:c.id,onSelectTheme:e=>i({sidebarTheme:e})}),(0,K.jsx)(n,{color:c.colors,children:(0,K.jsxs)(`div`,{style:{display:`grid`,gridTemplateColumns:`200px 1fr`,minHeight:`500px`,color:`var(--wpds-color-foreground-content-neutral, #1e1e1e)`,borderRadius:`var(--wpds-border-radius-xl, 12px)`,border:`var(--wpds-border-width-xs, 1px) solid var(--wpds-color-stroke-surface-neutral-weak, #f0f0f0)`,overflow:`hidden`},children:[(0,K.jsxs)(F,{direction:`column`,gap:`xl`,style:{backgroundColor:`var(--wpds-color-background-surface-neutral-weak, #f3f3f3)`,padding:`var(--wpds-dimension-padding-xl, 20px) var(--wpds-dimension-padding-lg, 16px)`,borderInlineEnd:`var(--wpds-border-width-xs, 1px) solid var(--wpds-color-stroke-surface-neutral-weak, #f0f0f0)`},children:[(0,K.jsx)(y,{variant:`heading-sm`,render:(0,K.jsx)(`h2`,{}),children:`My App`}),(0,K.jsx)(`nav`,{children:(0,K.jsx)(F,{direction:`column`,gap:`xs`,render:(0,K.jsx)(`ul`,{}),style:{listStyle:`none`,margin:0,padding:0},children:X.map(e=>(0,K.jsx)(`li`,{children:(0,K.jsx)(y,{variant:`body-md`,children:e})},e))})}),(0,K.jsx)(`div`,{children:(0,K.jsxs)(ze,{open:a,onOpenChange:o,children:[(0,K.jsxs)(g,{children:[(0,K.jsx)(_,{render:(0,K.jsx)(f,{size:`compact`,variant:`outline`,tone:`neutral`,style:{justifyContent:`flex-start`,width:`100%`}}),children:`Site actions`}),(0,K.jsxs)(se,{children:[(0,K.jsx)(x,{href:`#${l}`,children:(0,K.jsx)(h,{children:`General settings`})}),(0,K.jsx)(x,{href:`#${u}`,children:(0,K.jsx)(h,{children:`Display settings`})}),(0,K.jsx)(ge,{}),(0,K.jsx)(ue,{onClick:()=>o(!0),children:(0,K.jsx)(h,{children:`View site details…`})})]})]}),(0,K.jsxs)(je,{size:`small`,children:[(0,K.jsxs)(Me,{children:[(0,K.jsx)(Be,{children:`Site details`}),(0,K.jsx)(Ae,{})]}),(0,K.jsx)(Re,{children:(0,K.jsxs)(F,{direction:`column`,gap:`sm`,children:[(0,K.jsx)(z,{children:`This sample dialog shows information about the current site.`}),(0,K.jsxs)(y,{children:[(0,K.jsx)(`strong`,{children:`Site title:`}),` `,`My WordPress site`]}),(0,K.jsxs)(y,{children:[(0,K.jsx)(`strong`,{children:`Language:`}),` `,`English (United States)`]})]})}),(0,K.jsx)(Se,{children:(0,K.jsx)(Oe,{children:`Done`})})]})]})})]}),(0,K.jsx)(n,{...s,children:(0,K.jsx)(Ze,{ariaLabel:`Level 1 breadcrumb`,visual:(0,K.jsx)(ie,{icon:ae,size:24}),subTitle:`All of the subtitle text you need goes here.`,breadcrumbs:(0,K.jsx)(ke,{items:[{label:`Root breadcrumb`,to:`/connectors`},{label:`Level 1 breadcrumb`}]}),badges:(0,K.jsx)(Ke,{intent:`informational`,children:`Status`}),actions:(0,K.jsx)(K.Fragment,{children:(0,K.jsx)(f,{size:`compact`,variant:`solid`,children:`Save`})}),showSidebarToggle:!1,hasPadding:!0,children:(0,K.jsxs)(F,{direction:`column`,gap:`lg`,style:{width:`100%`,maxWidth:`640px`,marginInline:`auto`},children:[(0,K.jsxs)(Ue,{intent:`info`,children:[(0,K.jsx)(De,{children:`Welcome to your new site`}),(0,K.jsx)(We,{children:`Complete the steps below to finish setting up.`})]}),(0,K.jsxs)(O,{id:l,children:[(0,K.jsx)(M,{children:(0,K.jsx)(N,{children:`General`})}),(0,K.jsx)(k,{children:(0,K.jsxs)(F,{direction:`column`,gap:`md`,children:[(0,K.jsx)(y,{children:`Configure the basic settings for your site. The fields below adopt the corner radius preset alongside cards, buttons, and other surfaces.`}),(0,K.jsx)(L,{label:`Site title`,placeholder:`My WordPress site`,defaultValue:`My WordPress site`}),(0,K.jsx)(L,{label:`Tagline`,description:`A short phrase shown below the site title.`,placeholder:`Just another WordPress site`}),(0,K.jsx)(L,{label:`Admin email address`,type:`email`,placeholder:`you@example.com`,defaultValue:`admin@example.com`}),(0,K.jsx)(Je,{label:`Site language`,description:`The default language for the site interface.`,items:Z,defaultValue:Z[0]}),(0,K.jsx)(F,{direction:`row`,style:{justifyContent:`flex-end`},children:(0,K.jsx)(f,{children:`Save`})})]})})]}),(0,K.jsxs)(O,{id:u,children:[(0,K.jsx)(M,{children:(0,K.jsx)(N,{children:`Display`})}),(0,K.jsx)(k,{children:(0,K.jsxs)(ye,{defaultValue:`appearance`,children:[(0,K.jsxs)(C,{variant:`minimal`,children:[(0,K.jsx)(w,{value:`appearance`,children:`Appearance`}),(0,K.jsx)(w,{value:`layout`,children:`Layout`}),(0,K.jsx)(w,{value:`accessibility`,children:`Accessibility`})]}),(0,K.jsx)(S,{value:`appearance`,children:(0,K.jsx)(F,{direction:`column`,gap:`md`,style:{paddingBlockStart:`var(--wpds-dimension-padding-md, 12px)`},children:(0,K.jsxs)(y,{children:[`Control how your site looks to visitors. Adjust`,` `,(0,K.jsx)(b,{href:`#`,children:`typography`}),`,`,` `,(0,K.jsx)(b,{href:`#`,children:`colors`}),`, and spacing to match your brand.`]})})}),(0,K.jsx)(S,{value:`layout`,children:(0,K.jsx)(F,{direction:`column`,gap:`md`,style:{paddingBlockStart:`var(--wpds-dimension-padding-md, 12px)`},children:(0,K.jsxs)(y,{children:[`Choose a layout structure for your pages. Options include full-width, boxed, and`,` `,(0,K.jsx)(b,{href:`#`,children:`custom layouts`}),`.`]})})}),(0,K.jsx)(S,{value:`accessibility`,children:(0,K.jsx)(F,{direction:`column`,gap:`md`,style:{paddingBlockStart:`var(--wpds-dimension-padding-md, 12px)`},children:(0,K.jsxs)(y,{children:[`Review your site's`,` `,(0,K.jsx)(b,{href:`#`,children:`accessibility settings`}),` `,`to ensure it meets WCAG guidelines.`]})})})]})})]})]})})})]})})]})},decorators:[withRouter],parameters:{controls:{disable:!0}}};try{$.__docgenInfo={description:`A mock application demonstrating nested \`ThemeProvider\` components. The
sidebar uses its own color preset, while the page, including its header,
explicitly reapplies the root settings from the Storybook Theme toolbar.`,displayName:`ExampleApplication`,filePath:`/home/runner/work/gutenberg/gutenberg/storybook/stories/design-system/theme-example-application.story.tsx`,methods:[],props:{},tags:{}}}catch{}$.parameters={...$.parameters,docs:{...$.parameters?.docs,source:{originalSource:`{
  args: {
    sidebarTheme: SIDEBAR_THEME_PRESETS[0].id
  },
  render: function Render(_, context) {
    const [{
      sidebarTheme
    }, updateArgs] = useArgs<ExampleApplicationArgs>();
    const [isSiteDetailsOpen, setIsSiteDetailsOpen] = useState(false);
    const rootThemeSettings = getDesignSystemThemeSettings(context.globals);
    const sidebarThemePreset = getSidebarThemePreset(sidebarTheme);
    const generalSettingsId = \`\${context.id}-general-settings\`;
    const displaySettingsId = \`\${context.id}-display-settings\`;
    return <div>
                <SidebarThemeControls selectedTheme={sidebarThemePreset.id} onSelectTheme={selectedSidebarTheme => updateArgs({
        sidebarTheme: selectedSidebarTheme
      })} />
                <ThemeProvider color={sidebarThemePreset.colors}>
                    <div style={{
          display: 'grid',
          gridTemplateColumns: '200px 1fr',
          minHeight: '500px',
          color: 'var(--wpds-color-foreground-content-neutral)',
          borderRadius: 'var(--wpds-border-radius-xl)',
          border: 'var(--wpds-border-width-xs) solid var(--wpds-color-stroke-surface-neutral-weak)',
          overflow: 'hidden'
        }}>
                        {/* Sidebar */}
                        <Stack direction="column" gap="xl" style={{
            backgroundColor: 'var(--wpds-color-background-surface-neutral-weak)',
            padding: 'var(--wpds-dimension-padding-xl) var(--wpds-dimension-padding-lg)',
            borderInlineEnd: 'var(--wpds-border-width-xs) solid var(--wpds-color-stroke-surface-neutral-weak)'
          }}>
                            <Text variant="heading-sm" render={<h2 />}>
                                My App
                            </Text>
                            <nav>
                                <Stack direction="column" gap="xs" render={<ul />} style={{
                listStyle: 'none',
                margin: 0,
                padding: 0
              }}>
                                    {sidebarNavItems.map(item => <li key={item}>
                                            <Text variant="body-md">
                                                {item}
                                            </Text>
                                        </li>)}
                                </Stack>
                            </nav>
                            <div>
                                <Dialog.Root open={isSiteDetailsOpen} onOpenChange={setIsSiteDetailsOpen}>
                                    <Menu.Root>
                                        <Menu.Trigger render={<Button size="compact" variant="outline" tone="neutral" style={{
                    justifyContent: 'flex-start',
                    width: '100%'
                  }} />}>
                                            Site actions
                                        </Menu.Trigger>
                                        <Menu.Popup>
                                            <Menu.LinkItem href={\`#\${generalSettingsId}\`}>
                                                <Menu.ItemLabel>
                                                    General settings
                                                </Menu.ItemLabel>
                                            </Menu.LinkItem>
                                            <Menu.LinkItem href={\`#\${displaySettingsId}\`}>
                                                <Menu.ItemLabel>
                                                    Display settings
                                                </Menu.ItemLabel>
                                            </Menu.LinkItem>
                                            <Menu.Separator />
                                            <Menu.Item onClick={() => setIsSiteDetailsOpen(true)}>
                                                <Menu.ItemLabel>
                                                    View site details…
                                                </Menu.ItemLabel>
                                            </Menu.Item>
                                        </Menu.Popup>
                                    </Menu.Root>
                                    <Dialog.Popup size="small">
                                        <Dialog.Header>
                                            <Dialog.Title>
                                                Site details
                                            </Dialog.Title>
                                            <Dialog.CloseIconButton />
                                        </Dialog.Header>
                                        <Dialog.Content>
                                            <Stack direction="column" gap="sm">
                                                <Dialog.Description>
                                                    This sample dialog shows
                                                    information about the
                                                    current site.
                                                </Dialog.Description>
                                                <Text>
                                                    <strong>Site title:</strong>{' '}
                                                    My WordPress site
                                                </Text>
                                                <Text>
                                                    <strong>Language:</strong>{' '}
                                                    English (United States)
                                                </Text>
                                            </Stack>
                                        </Dialog.Content>
                                        <Dialog.Footer>
                                            <Dialog.Action>Done</Dialog.Action>
                                        </Dialog.Footer>
                                    </Dialog.Popup>
                                </Dialog.Root>
                            </div>
                        </Stack>

                        {/* Page, including its header, uses the toolbar theme. */}
                        <ThemeProvider {...rootThemeSettings}>
                            <Page ariaLabel="Level 1 breadcrumb" visual={<Icon icon={wordpress} size={24} />} subTitle="All of the subtitle text you need goes here." breadcrumbs={<Breadcrumbs items={[{
              label: 'Root breadcrumb',
              to: '/connectors'
            }, {
              label: 'Level 1 breadcrumb'
            }]} />} badges={<Badge intent="informational">Status</Badge>} actions={<>
                                        <Button size="compact" variant="solid">
                                            Save
                                        </Button>
                                    </>} showSidebarToggle={false} hasPadding>
                                <Stack direction="column" gap="lg" style={{
                width: '100%',
                maxWidth: '640px',
                marginInline: 'auto'
              }}>
                                    <Notice.Root intent="info">
                                        <Notice.Title>
                                            Welcome to your new site
                                        </Notice.Title>
                                        <Notice.Description>
                                            Complete the steps below to finish
                                            setting up.
                                        </Notice.Description>
                                    </Notice.Root>

                                    {/* Card 1: General */}
                                    <Card.Root id={generalSettingsId}>
                                        <Card.Header>
                                            <Card.Title>General</Card.Title>
                                        </Card.Header>
                                        <Card.Content>
                                            <Stack direction="column" gap="md">
                                                <Text>
                                                    Configure the basic settings
                                                    for your site. The fields
                                                    below adopt the corner
                                                    radius preset alongside
                                                    cards, buttons, and other
                                                    surfaces.
                                                </Text>
                                                <InputControl label="Site title" placeholder="My WordPress site" defaultValue="My WordPress site" />
                                                <InputControl label="Tagline" description="A short phrase shown below the site title." placeholder="Just another WordPress site" />
                                                <InputControl label="Admin email address" type="email" placeholder="you@example.com" defaultValue="admin@example.com" />
                                                <SelectControl label="Site language" description="The default language for the site interface." items={siteLanguageOptions} defaultValue={siteLanguageOptions[0]} />
                                                <Stack direction="row" style={{
                        justifyContent: 'flex-end'
                      }}>
                                                    <Button>Save</Button>
                                                </Stack>
                                            </Stack>
                                        </Card.Content>
                                    </Card.Root>

                                    {/* Card 2: Display */}
                                    <Card.Root id={displaySettingsId}>
                                        <Card.Header>
                                            <Card.Title>Display</Card.Title>
                                        </Card.Header>
                                        <Card.Content>
                                            <Tabs.Root defaultValue="appearance">
                                                <Tabs.List variant="minimal">
                                                    <Tabs.Tab value="appearance">
                                                        Appearance
                                                    </Tabs.Tab>
                                                    <Tabs.Tab value="layout">
                                                        Layout
                                                    </Tabs.Tab>
                                                    <Tabs.Tab value="accessibility">
                                                        Accessibility
                                                    </Tabs.Tab>
                                                </Tabs.List>
                                                <Tabs.Panel value="appearance">
                                                    <Stack direction="column" gap="md" style={{
                          paddingBlockStart: 'var(--wpds-dimension-padding-md)'
                        }}>
                                                        <Text>
                                                            Control how your
                                                            site looks to
                                                            visitors. Adjust{' '}
                                                            <Link href="#">
                                                                typography
                                                            </Link>
                                                            ,{' '}
                                                            <Link href="#">
                                                                colors
                                                            </Link>
                                                            , and spacing to
                                                            match your brand.
                                                        </Text>
                                                    </Stack>
                                                </Tabs.Panel>
                                                <Tabs.Panel value="layout">
                                                    <Stack direction="column" gap="md" style={{
                          paddingBlockStart: 'var(--wpds-dimension-padding-md)'
                        }}>
                                                        <Text>
                                                            Choose a layout
                                                            structure for your
                                                            pages. Options
                                                            include full-width,
                                                            boxed, and{' '}
                                                            <Link href="#">
                                                                custom layouts
                                                            </Link>
                                                            .
                                                        </Text>
                                                    </Stack>
                                                </Tabs.Panel>
                                                <Tabs.Panel value="accessibility">
                                                    <Stack direction="column" gap="md" style={{
                          paddingBlockStart: 'var(--wpds-dimension-padding-md)'
                        }}>
                                                        <Text>
                                                            Review your
                                                            site&apos;s{' '}
                                                            <Link href="#">
                                                                accessibility
                                                                settings
                                                            </Link>{' '}
                                                            to ensure it meets
                                                            WCAG guidelines.
                                                        </Text>
                                                    </Stack>
                                                </Tabs.Panel>
                                            </Tabs.Root>
                                        </Card.Content>
                                    </Card.Root>
                                </Stack>
                            </Page>
                        </ThemeProvider>
                    </div>
                </ThemeProvider>
            </div>;
  },
  decorators: [withRouter],
  parameters: {
    controls: {
      disable: true
    }
  }
}`,...$.parameters?.docs?.source},description:{story:`A mock application demonstrating nested \`ThemeProvider\` components. The
sidebar uses its own color preset, while the page, including its header,
explicitly reapplies the root settings from the Storybook Theme toolbar.`,...$.parameters?.docs?.description}}}})))()}init_theme_example_application_story();export{$ as ExampleApplication,Q as default};