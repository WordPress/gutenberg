# Media Editor

Media editor components for WordPress.

## Installation

```bash
npm install @wordpress/media-editor --save
```

_This package assumes that your code will run in an **ES2015+** environment. If you're using an environment that has limited or no support for such language features and APIs, you should include [the polyfill shipped in `@wordpress/babel-preset-default`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/babel-preset-default#polyfill) in your code._

## Usage

```jsx
import {
	MediaEditorProvider,
	MediaPreview,
	MediaForm,
	type Field,
} from '@wordpress/media-editor';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';

function MyMediaEditor( { mediaId } ) {
	const media = useSelect(
		( select ) =>
			select( coreStore ).getEditedEntityRecord(
				'postType',
				'attachment',
				mediaId
			),
		[ mediaId ]
	);

	const { editEntityRecord } = useDispatch( coreStore );

	const handleChange = ( updates ) => {
		editEntityRecord( 'postType', 'attachment', mediaId, updates );
	};

	// Define fields using the Field type from @wordpress/dataviews
	const fields: Field[] = [
		{ id: 'title', label: 'Title', type: 'text' },
		{ id: 'alt_text', label: 'Alt Text', type: 'text' },
		{ id: 'caption', label: 'Caption', type: 'textarea' },
		{ id: 'description', label: 'Description', type: 'textarea' },
	];

	return (
		<MediaEditorProvider
			value={ media }
			onChange={ handleChange }
			settings={ { fields } }
		>
			<div style={ { display: 'flex', gap: '24px' } }>
				<div style={ { flex: 1 } }>
					<MediaPreview />
				</div>
				<div style={ { width: '360px' } }>
					<MediaForm />
				</div>
			</div>
		</MediaEditorProvider>
	);
}
```

## API

### `<MediaEditorProvider>`

Context provider that supplies media data and actions to child components.

**Props:**

- `value`: (optional) Media object from the WordPress REST API
- `onChange`: (optional) Callback when media is updated `(updates: Partial<Media>) => void`. If not provided, the MediaEditor can be used in a read-only mode, which is useful for preview-only scenarios where editing is not needed.
- `settings`: (optional) Configuration object
    - `settings.fields`: Array of field definitions (uses `Field` type from `@wordpress/dataviews`)
    - `settings.form`: (optional) Form the fields are laid out with (uses `Form` type from `@wordpress/dataviews`). When omitted, `MediaForm` uses a default layout of the core attachment fields.
- `children`: Child components

### `<MediaPreview>`

Displays a preview of the media file. Automatically detects and renders images, videos, audio, or generic files based on MIME type.

**Props:**

Accepts any props that will be spread onto the preview container element (useful for click handlers, accessibility attributes, etc.)

### `<MediaForm>`

Form for editing media metadata using `DataForm` from `@wordpress/dataviews`.

**Props:**

- `form`: Optional form configuration (uses `Form` type from `@wordpress/dataviews`), which takes precedence over `settings.form` of the provider. When neither is set, the form lays out the core attachment fields (`title`, `alt_text`, `caption`, `description`, `date`, `author`, `filename`, `mime_type`, `filesize`, `media_dimensions`, `attached_to`) in a fixed order, and leaves out any other field.
- `header`: Optional header content to display above the form

## The modal on other pages

The media editor also comes as a modal, opened through the `core/media-editor` store. The block editor mounts it for its blocks. A page without a React tree of its own, such as a wp-admin screen, enqueues the `wp-media-editor` script and stylesheet and mounts the modal once:

```js
wp.mediaEditor.initializeMediaEditorModal();
```

The modal is then opened for an attachment with:

```js
wp.data.dispatch( 'core/media-editor' ).openMediaEditorModal( {
	id: attachmentId,
	// The sidebar panel to open on: 'core/details' or 'core/crop' (the default).
	defaultPanel: 'core/details',
	// Called after every save with the saved attachment's `id` and `url`. A
	// crop saves a new attachment, so the id can differ from the one opened.
	onUpdate: ( { id, url } ) => {},
	// Called when the modal closes, after `onUpdate` on save.
	onClose: () => {},
} );
```

The modal loads the fields registered on the server for attachments itself. Their JavaScript parts come from script modules, which the page has to declare as dependencies of a script it enqueues so that WordPress prints the import map for them. See `_wp_add_entity_field_modules_to_editor_script()`, which does that for the editor script, and `lib/experimental/media-editor/media-library-grid.php` for a page that does it on a stub handle and loads `wp-media-editor` itself on first use, since the script and its dependencies are large next to a page that does not otherwise use them.

The store and the modal's components are private APIs for now; the shape above is the one planned for a public API.

## TypeScript

This package is written in TypeScript and exports all relevant types:

```typescript
import type {
	Media,
	MediaEditorProviderProps,
	MediaPreviewProps,
	MediaFormProps,
	Field,
	Form,
} from '@wordpress/media-editor';
```

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/) and used by [WordPress](https://make.wordpress.org/core/) as well as other software projects.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

<br /><br /><p align="center"><img src="https://s.w.org/style/images/codeispoetry.png?1" alt="Code is Poetry." /></p>
