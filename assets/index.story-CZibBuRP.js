import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{t}from"./jsx-runtime-tVL-isdW.js";import{n}from"./react-CDawPWGA.js";import{n as r,t as i}from"./implementation-Cdcjc9Wq.js";import{n as a}from"./build-module-BdvdGVLw.js";import{t as o}from"./build-module-CKsR5-74.js";import{t as s}from"./build-module-CPSSWLKN.js";import{Fc as c,n as l}from"./build-module-BeCUqgQy.js";import{n as u,t as d}from"./icon-nJ0bHcn5.js";import{n as f,t as p}from"./spinner-CAMj8CaC.js";import{n as m,t as h}from"./snackbar-CZ7lkdH9.js";import{t as g}from"./store-CXq-4DPI.js";import{t as _}from"./build-module-DgCfu8-m.js";function init_tracker(){return(init_tracker=e((()=>{n()})))()}var v,y;function init_lock_unlock(){return(init_lock_unlock=e((()=>{r(),{lock:v,unlock:y}=i(`I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.`,`@wordpress/editor`)})))()}var b,x,S;function init_upload_progress_snackbar(){return(init_upload_progress_snackbar=e((()=>{a(),n(),o(),s(),_(),g(),u(),f(),l(),init_tracker(),init_lock_unlock(),b=t(),x=(0,b.jsx)(`span`,{className:`editor-upload-progress-snackbar__spinner`,"aria-hidden":`true`,children:(0,b.jsx)(p,{})}),S=(0,b.jsx)(`span`,{className:`editor-upload-progress-snackbar__check`,"aria-hidden":`true`,children:(0,b.jsx)(d,{icon:c})})})))()}var C,w,T,E,D,O;function init_index_story(){return(init_index_story=e((()=>{m(),init_upload_progress_snackbar(),C=t(),w={id:`editor-uploadprogresssnackbar`,title:`Editor/Upload Progress Snackbar`,component:h,parameters:{docs:{canvas:{sourceState:`shown`},description:{component:`The \`UploadProgressSnackbar\` component itself renders no UI: it manages a
snackbar notice via the notices store while media uploads are in progress.

These stories render the \`Snackbar\` with the same icon markup and text the
notice produces, so the in-progress and completed states can be reviewed
visually without running an actual upload.`}}},argTypes:{icon:{control:!1},children:{control:!1}}},T={args:{icon:x,children:`Uploading — sunset-over-the-bay.jpg`,explicitDismiss:!0}},E={args:{icon:x,children:`Uploading 1 of 3 — sunset-over-the-bay.jpg`,explicitDismiss:!0}},D={args:{icon:S,children:`Upload complete`}},O={render:()=>(0,C.jsxs)(`div`,{style:{display:`flex`,flexDirection:`column`,alignItems:`flex-start`,gap:`12px`},children:[(0,C.jsx)(h,{icon:x,explicitDismiss:!0,children:`Uploading — sunset-over-the-bay.jpg`}),(0,C.jsx)(h,{icon:x,explicitDismiss:!0,children:`Uploading 1 of 3 — sunset-over-the-bay.jpg`}),(0,C.jsx)(h,{icon:S,children:`Upload complete`})]})};try{O.__docgenInfo={description:`All states shown together for quick comparison of the icon alignment and
sizing between the spinner and the completion checkmark.`,displayName:`AllStates`,filePath:`/home/runner/work/gutenberg/gutenberg/packages/editor/src/components/upload-progress-snackbar/stories/index.story.tsx`,methods:[],props:{},tags:{}}}catch{}T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  args: {
    icon: UPLOAD_SPINNER,
    children: 'Uploading — sunset-over-the-bay.jpg',
    explicitDismiss: true
  }
}`,...T.parameters?.docs?.source}}},E.parameters={...E.parameters,docs:{...E.parameters?.docs,source:{originalSource:`{
  args: {
    icon: UPLOAD_SPINNER,
    children: 'Uploading 1 of 3 — sunset-over-the-bay.jpg',
    explicitDismiss: true
  }
}`,...E.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    icon: UPLOAD_DONE,
    children: 'Upload complete'
  }
}`,...D.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  render: () => <div style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '12px'
  }}>
            <Snackbar icon={UPLOAD_SPINNER} explicitDismiss>
                Uploading — sunset-over-the-bay.jpg
            </Snackbar>
            <Snackbar icon={UPLOAD_SPINNER} explicitDismiss>
                Uploading 1 of 3 — sunset-over-the-bay.jpg
            </Snackbar>
            <Snackbar icon={UPLOAD_DONE}>Upload complete</Snackbar>
        </div>
}`,...O.parameters?.docs?.source},description:{story:`All states shown together for quick comparison of the icon alignment and
sizing between the spinner and the completion checkmark.`,...O.parameters?.docs?.description}}}})))()}init_index_story();export{O as AllStates,D as Complete,T as Uploading,E as UploadingMultiple,w as default};