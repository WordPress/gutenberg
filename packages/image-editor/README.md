# Image Editor

<div class="callout callout-alert">
This package is still experimental. “Experimental” means this is an early implementation subject to drastic and breaking changes.
</div>

A React image editor with pan, zoom, rotation, flip and crop controls, plus functions for saving the result. This package powers the WordPress media editor.

This package replaces `@wordpress/image-cropper`, which is deprecated and will be removed in a later release.

## Installation

Install the module

```bash
npm install @wordpress/image-editor --save
```

## Styles

The canvas needs its stylesheet for layout. Load `build-style/style.css` from your app's Sass:

```scss
@use "@wordpress/image-editor/build-style/style.css";
```

Or import it from JavaScript:

```js
import '@wordpress/image-editor/build-style/style.css';
```

The canvas follows WordPress Design System colours and spacing when their tokens are present. A surrounding `ThemeProvider` can supply a light or dark palette. The built stylesheet also supplies standalone defaults when the tokens are absent. The grid stays translucent white because it sits over the image.

Set these CSS custom properties on a parent element or a class passed to `ImageEditorCanvas` through `className` to change its appearance without targeting its internal elements:

| Property                             | Changes                                                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `--wp-image-editor-accent-color`     | Handle borders and keyboard focus colour. Defaults to the admin theme colour, or blue outside WordPress.         |
| `--wp-image-editor-foreground-color` | Crop outline at rest and dimensions tooltip text. The focused outline uses the accent colour.                    |
| `--wp-image-editor-surface-color`    | Handle fill, dimensions tooltip background and the inner focus ring.                                             |
| `--wp-image-editor-dimming-color`    | Colour outside the crop. During a drag, the same colour is used at two-thirds opacity.                           |
| `--wp-image-editor-grid-color`       | Rule-of-thirds lines.                                                                                            |
| `--wp-image-editor-canvas-inset`     | Space around the editing surface. Defaults to 24px and cannot go below 22px, so resize handles remain reachable. |

For example, `<ImageEditorCanvas className="my-cropper" ... />` can use:

```css
.my-cropper {
	--wp-image-editor-accent-color: rebeccapurple;
}

.my-cropper.is-dark {
	--wp-image-editor-foreground-color: #f0f0f0;
	--wp-image-editor-surface-color: #1e1e1e;
	--wp-image-editor-dimming-color: rgb( 0 0 0 / 60% );
}
```

To use the design tokens outside WordPress, install `@wordpress/theme` and load its `design-tokens.css` in your app. The image editor runs without it, and your custom properties take precedence over the design tokens.

## Outside WordPress

The package runs without a WordPress site and makes no requests to WordPress APIs.

-   The examples import React hooks from `@wordpress/element`, which re-exports React. Import them from `react` instead if you prefer.
-   Labels and screen reader announcements default to English. Supply translations through `@wordpress/i18n`.

## Quick Start

Store the editor state in your component and pass its setter as `onChange`.

```tsx
import { useState } from '@wordpress/element';
import {
	ImageEditorCanvas,
	createImageEditorState,
	useImageEditor,
} from '@wordpress/image-editor';

function MyImageEditor( { src }: { src: string } ) {
	const [ state, setState ] = useState( () => createImageEditorState() );
	const controller = useImageEditor( { state, onChange: setState } );

	return (
		<div style={ { width: 600, height: 400 } }>
			<ImageEditorCanvas
				src={ src }
				controller={ controller }
				showGrid="interactive"
			/>
		</div>
	);
}
```

## API

### `ImageEditorCanvas`

The interactive editing surface. It fills its parent, which must have a defined width and height.

-   `src` (required): the image URL.
-   `controller` (required): the controller from `useImageEditor`.
-   `showGrid`: show the rule-of-thirds grid: `true`, `false` or `'interactive'` (only while the crop is being changed). Defaults to `false`.
-   `showDimming`: dim the image outside the crop area. Defaults to `true`.
-   `showDimensions`: show the crop size in pixels while resizing. Defaults to `true`.
-   `freeformCrop`: show resize handles so the crop area can be resized and moved. Defaults to `true`. When `false`, the crop area is fixed and centred, and the image pans and zooms under it.
-   `previewCrop`: a crop to show instead of the one in the state, while a control elsewhere is being edited and its value has not been committed. It is described the way `ImageEdit.crop` is: fractions of the rotated image. The dimming, the grid and an outline follow it and the crop area's handles are held still. Commit it with `applyImageEdit`.
-   `focusOnMount`: focus the crop area when it mounts. Defaults to `false`.
-   `disabled`: ignore all crop interaction, for example while saving, so the edit cannot change after saving starts. A gesture already in progress is cancelled. Defaults to `false`.
-   `onImageLoaded( size )`: called with the image's natural size when the image loads.
-   `onImageError()`: called when the image fails to load.
-   `onGestureStart()`: called when a drag, resize or pinch starts. Use it with `onGestureEnd` to record a gesture as one undo entry.
-   `onGestureEnd()`: called when a drag, resize or pinch ends.
-   `className`: an extra class for the container.

### `useImageEditor( { state, onChange, allowRotation, allowFlip, minCropSize } )`

Returns a controller for reading and updating the edit. Pass the current `state` and an `onChange( nextState, { isEdit } )` callback that stores each update.

`isEdit` distinguishes user edits from automatic updates. Image loading, viewport resizing and corrections to supplied state use `isEdit: false`. Store these updates, but usually omit them from undo history.

#### Editing options

Configure editing permissions and crop limits on the hook. Use `ImageEditorCanvas` props for appearance and input behaviour.

-   `allowRotation`: defaults to `true`. When `false`, disables `setRotation`, `snapRotate90` and the R key, and clears rotation from supplied state.
-   `allowFlip`: defaults to `true`. When `false`, disables `setFlip`, `toggleFlip` and the H and V keys, and clears flips from supplied state.
-   `minCropSize`: optional `{ width, height }` in source pixels, measured as in `getOutputSize`. Limits crop resizing and zooming through the canvas or `setZoom`. The controller's `maxZoom` reflects this limit. The minimum is capped at the largest crop that fits the image and any locked aspect ratio.

`minCropSize` does not validate supplied state, crops set with `setCropRect` or the crop that `setAspectRatio` selects. Rotation can also increase zoom to keep the image covering the crop, reducing the output below the minimum. If your application requires a minimum output size, check `getOutputSize` before saving.

Set rotation and flip permissions when the editor mounts. Clearing an existing transform can change which part of the image is selected. The corrected state is reported through `onChange` with `isEdit: false`; `reset()` also respects these permissions. Changing permissions after editing may leave `isDirty` true until reset.

For a site icon cropper, disable rotation and flipping, set the minimum crop size, and initialize a square crop with `createImageEditorState( { aspectRatio: 1 } )`.

#### Controller methods

-   `setPan( { x, y } )`: move the image beneath the crop. Values are signed offsets from the centre, measured in fractions of the view. Movement is limited so the image continues to cover the crop.
-   `setZoom( zoom )`: zoom around the crop's centre, within `minZoom` and `maxZoom`.
-   `setRotation( degrees )`: set the rotation in degrees clockwise.
-   `snapRotate90( 1 | -1 )`: rotate a quarter turn clockwise or anticlockwise.
-   `setFlip( { horizontal, vertical } )`: set which axes are flipped.
-   `toggleFlip( 'horizontal' | 'vertical' )`: toggle one axis.
-   `setCropRect( { x, y, width, height } )`: set the crop rectangle in fractions of the view.
-   `setAspectRatio( ratio )`: lock the crop's width-to-height ratio in source pixels and select the largest crop of that ratio. Pass `undefined` to unlock it. Crops supplied while a ratio is locked are adjusted to match it, preserving their centre and width where the bounds permit.
-   `setImage( image )`: load or replace an image; pass `null` to clear it. The canvas calls this when `src` loads. The first load preserves the initial edit. Replacing or clearing a loaded image resets the edit but preserves the locked ratio.
-   `reset()`: restore the initial edit, including automatic adjustments made before the first user edit. A ratio locked after editing began is reset too. Disallowed rotations and flips remain cleared.

#### Controller state and limits

-   `state`: the current editor state.
-   `isDirty`: whether pan, zoom, rotation, flip or crop differs from the reset baseline. Changing the aspect-ratio lock alone does not make the edit dirty; reshaping the crop does.
-   `minZoom`: the lowest zoom that keeps the image covering the crop. Changes with the edit.
-   `maxZoom`: the highest allowed zoom. With `minCropSize`, this also depends on the crop dimensions.
-   `maxRotationOffset`: the maximum fine-rotation angle on either side of a quarter turn, in degrees.

### `ImageEditorState`, `createImageEditorState( options? )`

`ImageEditorState` is the state accepted and returned by the editor. Initialize it with `createImageEditorState()`. The optional `image` and `aspectRatio` options set the starting image and crop ratio.

Store the returned state and pass it back to `useImageEditor`. Use the controller for interactive changes, or `applyImageEdit` to apply saved operations. Preserve the returned state object, including its internal values needed for subsequent edits.

### `areImageEditorStatesEqual( a, b )`

Returns whether two states have the same public edit fields, ignoring tiny floating-point differences and internal rotation bookkeeping. Use it to avoid recording duplicate states in undo history.

### `getOutputSize( state )`

Returns the edited image's `{ width, height }` in source pixels, or `null` when no image with valid dimensions is loaded. Use it for a size readout or to validate output dimensions before saving.

The calculation uses `getImageEdit` and the image in `state.image`. An omitted crop uses the full dimensions of the rotated image. A server processing a different source file or rounding to whole pixels may produce different dimensions.

Values within a millionth of a pixel of an integer are rounded to that integer to remove floating-point noise.

### `getImageEdit( state )`

Converts the editor state into the operations needed to save the result. Coordinates refer to the loaded image in `state.image`, even if that file was previously edited.

Returns an object with optional `flip`, `rotation` and `crop` fields. Apply them in that order. An omitted field requires no operation; an empty object means there are no edits to apply. Returns `null` when no image is loaded. A locked aspect ratio can produce a crop before the user makes an edit.

Use the returned `rotation`, rather than `state.rotation`: when exactly one axis is flipped, the returned angle is `360 - state.rotation` to account for applying the flip first.

The crop's `x`, `y`, `width` and `height` are fractions of the image after flipping and rotation. Fractions within a millionth of 0 or 1 are rounded to that boundary.

#### Converting a crop to whole pixels

For a server that accepts integer pixel coordinates:

1. Multiply `x` and `width` by the rotated image's width, and `y` and `height` by its height.
2. Round each result to the nearest integer.
3. Clamp `width` to at most `imageWidth - x` and `height` to at most `imageHeight - y`, using the rotated image dimensions.

If `crop` is omitted, use the whole image. For a server that only crops the original file, set `allowRotation: false` and `allowFlip: false` and use the image's natural dimensions for the conversion.

### `mapImageEdit( edit, handlers )`

Converts an edit into an ordered array of instructions, such as modifiers for the WordPress media REST endpoint. Supply `flip`, `rotation` and `crop` handler functions. Each handler runs only if its field is present in the edit.

Returns the handler results in flip, rotation, crop order. Preserve that order when applying the instructions: rotation is measured after flipping, and crop coordinates refer to the image after both transforms.

### `applyImageEdit( state, edit, options? )`

Converts an `ImageEdit` into editor state. Use it to restore saved operations or apply an edit programmatically.

```ts
const result = applyImageEdit( state, {
	rotation: 90,
	crop: { x: 0, y: 0, width: 0.5, height: 1 },
} );
if ( 'state' in result ) {
	setState( result.state );
}
```

Each call replaces the entire edit. Omitted fields reset to their defaults:

-   No `flip`: the image is not flipped.
-   No `rotation`: the image is not rotated.
-   No `crop`: the editor selects a crop that fits the rotation and any locked aspect ratio. With no ratio lock, a quarter turn selects the whole image.

To retain an existing crop, include it in the edit. Its coordinates must refer to the image after the requested flip and rotation; reusing the same coordinates with a different rotation can select a different region.

Only the image and locked aspect ratio are retained from `state`. Pan and zoom are recalculated to centre and fit the new crop in the view.

By default, a crop that extends outside the image is shrunk proportionally and moved inside. A locked ratio also adjusts the crop's height around its centre. Pass `{ strict: true }` to reject a supplied crop that needs either adjustment. Strict mode still permits an omitted crop, including with fine rotation such as `{ rotation: 5 }`.

Returns `{ state }` on success or `{ rejected }` with one of these reasons:

-   `'no-image'`: no image with a usable size has loaded.
-   `'invalid'`: a number is not finite, a flip value is not `true` or `false`, or the crop is under one pixel wide or high.
-   `'locked-ratio'`, strict mode only: the crop would fit without the aspect-ratio lock, but does not match the locked ratio.
-   `'outside-image'`, strict mode only: the crop reaches outside the image.

### `fineRotation`

Fine rotation is the angle either side of a quarter turn, up to `maxRotationOffset` each way. `fineRotation.offsetFromState( rotation, flip )` reads it from the state as the person sees it, so clockwise is positive whichever way the image is flipped. `fineRotation.absoluteFromOffset( rotation, flip, offset )` gives the angle to pass to `setRotation`, held just inside the range so the quarter turn it belongs to does not change. `fineRotation.min`, `max` and `step` are for building a control, and `fineRotation.clamp( value )` holds a typed value to them.

### `exportImage( state, options? )`

Exports the edited image as a `Promise< Blob >` in the browser. Use it to upload the result as a new file. The export includes the crop and transforms, with output dimensions rounded to whole pixels.

-   `options.type`: output MIME type. Defaults to `image/png`.
-   `options.quality`: encoding quality for lossy formats, from 0 to 1.

Rejects if no image is loaded, loading fails, or the browser cannot read the canvas. Images are loaded with `crossOrigin: 'anonymous'`; images hosted on another origin must provide CORS headers that permit access.

## Not Yet Included

-   **A self-contained mode**, where `useImageEditor()` keeps the state itself, for an editor without its own undo history.

## More

-   [Architecture](/packages/image-editor/docs/architecture.md)
-   [Recipes](/packages/image-editor/docs/recipes.md)

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/) and used by [WordPress](https://make.wordpress.org/core/) as well as other software projects.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

<br /><br /><p align="center"><img src="https://s.w.org/style/images/codeispoetry.png?1" alt="Code is Poetry." /></p>
