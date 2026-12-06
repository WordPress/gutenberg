import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{t}from"./jsx-runtime-tVL-isdW.js";import{n,t as r}from"./react-CDawPWGA.js";import{bn as i,n as a,t as o,yt as s,zt as c}from"./store-BOsbRlwH.js";import{At as l,jt as u}from"./build-module-Dn9HdUPz.js";import{m as d,n as f}from"./build-module-BdvdGVLw.js";import{nn as p,tn as m}from"./utils-DwOtWGHQ.js";import{n as h,t as g}from"./build-module-DhcD12Tt.js";import{H as _,U as v}from"./utils-r4vXMtX1.js";var y,b,x,S,C,w;function init_index_story(){return(init_index_story=e((()=>{n(),s(),g(),f(),v(),u(),p(),o(),y=t(),i(`core/paragraph`)||h(),b=[c(`core/group`,{layout:{type:`flex`}},[c(`core/paragraph`),c(`core/paragraph`),c(`core/paragraph`)]),c(`core/buttons`,{},[c(`core/button`),c(`core/button`),c(`core/button`)])],x={id:`blockeditor-blockmover`,title:`Editor/Block Editor/BlockMover`,component:l,parameters:{docs:{canvas:{sourceState:`shown`},description:{component:`BlockMover component allows moving blocks inside the editor using up and down buttons.`}}},decorators:[e=>(0,y.jsx)(m,{value:b,children:(0,y.jsx)(_,{label:`Block Mover`,children:(0,y.jsx)(e,{})})})],argTypes:{clientIds:{control:{type:`none`},description:`The client IDs of the blocks to move.`},hideDragHandle:{control:{type:`boolean`},description:`If this property is true, the drag handle is hidden.`}}},S={args:{clientIds:[b[0].innerBlocks[1].clientId]}},C={decorators:[e=>{let{updateBlockListSettings:t}=d(a);return(0,r.useEffect)(()=>{t(b[1].clientId,{orientation:`horizontal`})},[]),(0,y.jsx)(e,{})}],args:{clientIds:[b[1].innerBlocks[1].clientId]},parameters:{docs:{canvas:{sourceState:`hidden`}}}},w={args:{...S.args,hideDragHandle:!0}};try{x.__docgenInfo={description:``,displayName:`BlockMover`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/block-editor/src/components/block-mover/stories/index.story.tsx`,methods:[],props:{clientIds:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/block-editor/src/components/block-mover/types.ts`,name:`BlockMoverProps`}],description:`The client IDs of the blocks to move.`,name:`clientIds`,parent:{fileName:`gutenberg/packages/block-editor/src/components/block-mover/types.ts`,name:`BlockMoverProps`},required:!0,tags:{},type:{name:`string[]`}},hideDragHandle:{defaultValue:null,declarations:[{fileName:`gutenberg/packages/block-editor/src/components/block-mover/types.ts`,name:`BlockMoverProps`}],description:`If this property is true, the drag handle is hidden.`,name:`hideDragHandle`,parent:{fileName:`gutenberg/packages/block-editor/src/components/block-mover/types.ts`,name:`BlockMoverProps`},required:!1,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}try{C.__docgenInfo={description:`This story shows the block mover with horizontal orientation.
It is necessary to render the blocks to update the block settings in the state.`,displayName:`Horizontal`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/block-editor/src/components/block-mover/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}try{w.__docgenInfo={description:"You can hide the drag handle by `hideDragHandle` attribute.",displayName:`HideDragHandle`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/block-editor/src/components/block-mover/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    clientIds: [blocks[0].innerBlocks[1].clientId]
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  decorators: [Story => {
    const {
      updateBlockListSettings
    } = useDispatch(blockEditorStore);
    useEffect(() => {
      /**
       * This shouldn't be needed but unfortunately
       * the layout orientation is not declarative, we need
       * to render the blocks to update the block settings in the state.
       */
      updateBlockListSettings(blocks[1].clientId, {
        orientation: 'horizontal'
      });
    }, []);
    return <Story />;
  }],
  args: {
    clientIds: [blocks[1].innerBlocks[1].clientId]
  },
  parameters: {
    docs: {
      canvas: {
        sourceState: 'hidden'
      }
    }
  }
}`,...C.parameters?.docs?.source},description:{story:`This story shows the block mover with horizontal orientation.
It is necessary to render the blocks to update the block settings in the state.`,...C.parameters?.docs?.description}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: {
    ...Default.args,
    hideDragHandle: true
  }
}`,...w.parameters?.docs?.source},description:{story:"You can hide the drag handle by `hideDragHandle` attribute.",...w.parameters?.docs?.description}}}})))()}init_index_story();export{S as Default,w as HideDragHandle,C as Horizontal,x as default};