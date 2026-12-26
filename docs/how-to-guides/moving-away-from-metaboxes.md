# Moving away from meta boxes

## Overview

Meta boxes still load in the block editor, but the editor provides better-integrated ways to achieve the same goals. Migrating a meta box gives authors a consistent editing experience and routes the data through the block editor's data layer, so it previews and saves in place.

This guide helps you pick the right approach and points to the guide that covers each one in detail. Most meta boxes map to one of a few patterns, and a large meta box can be split across more than one.

## Choose an approach

| The meta box… | Migrate to | Detailed guide |
| --- | --- | --- |
| Stores values tied to the post and shows them with the content | A block that reads and writes post meta, or Block Bindings | [Meta Boxes](/docs/how-to-guides/metabox.md), [Bindings](/docs/reference-guides/block-api/block-bindings.md) |
| Groups controls that describe the whole post | A plugin sidebar | [Plugin Sidebar](/docs/how-to-guides/plugin-sidebar-0.md) |
| Inserts a fixed set of fields or blocks | Block templates and patterns | [Block Templates](/docs/reference-guides/block-api/block-templates.md), [Curating the editor experience](/docs/how-to-guides/curating-the-editor-experience/README.md) |
| Is a bespoke form or widget with custom UI | A custom block | [Create a Block](/docs/getting-started/devenv/get-started-with-create-block.md) |

## Before you start

Whichever approach you choose, register the post meta with `show_in_rest` so the editor reads and writes it, and so the same stored value continues to work on the front end:

```php
register_post_meta(
	'post',
	'myplugin_meta_field',
	array(
		'show_in_rest' => true,
		'single'       => true,
		'type'         => 'string',
	)
);
```

The post type needs to support `custom-fields` for `register_post_meta()` to register the field. See [Managing Post Metadata](https://developer.wordpress.org/plugins/metadata/managing-post-metadata/) for the full set of options.

## Move meta into the content with Block Bindings

When a meta box exists only to display a value alongside the post content, Block Bindings connect a block attribute directly to post meta. The value becomes part of the content and previews in the editor.

Register the meta field as shown above, then bind a block attribute to it:

```html
<!-- wp:paragraph {
	"metadata":{
		"bindings":{
			"content":{
				"source":"core/post-meta",
				"args":{"key":"myplugin_meta_field"}
			}
		}
	}
} -->
<p>Fallback content</p>
<!-- /wp:paragraph -->
```

The `core/post-meta` source requires the meta field to be registered with `show_in_rest`, and the meta key cannot start with an underscore. For editable fields and a fuller walkthrough, see the [Meta Boxes](/docs/how-to-guides/metabox.md) guide. For the complete Bindings reference, including custom sources, see [Bindings](/docs/reference-guides/block-api/block-bindings.md).

## Replace settings panels with a plugin sidebar

A meta box that groups controls for the whole post maps to a plugin sidebar. Register the plugin and render your controls in a document settings panel:

```js
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { TextControl } from '@wordpress/components';
import { useEntityProp } from '@wordpress/core-data';

const MyPluginPanel = () => {
	const [ meta, setMeta ] = useEntityProp( 'postType', 'post', 'meta' );

	return (
		<PluginDocumentSettingPanel
			name="myplugin-panel"
			title="My Plugin"
		>
			<TextControl
				label="Meta field"
				value={ meta.myplugin_meta_field ?? '' }
				onChange={ ( value ) =>
					setMeta( { ...meta, myplugin_meta_field: value } )
				}
			/>
		</PluginDocumentSettingPanel>
	);
};

registerPlugin( 'myplugin-panel', { render: MyPluginPanel } );
```

Use `PluginSidebar` instead of `PluginDocumentSettingPanel` for a sidebar with its own icon in the editor toolbar. Both are covered in the [Plugin Sidebar](/docs/how-to-guides/plugin-sidebar-0.md) guide.

## Use block templates for fixed layouts

A meta box that always renders the same set of fields or blocks maps to a block template. A template defines the initial blocks for a post type, so the layout is present every time an author starts a post. See [Block Templates](/docs/reference-guides/block-api/block-templates.md) and [Curating the editor experience](/docs/how-to-guides/curating-the-editor-experience/README.md) for locking and patterns.

## Migration checklist

-   Register the meta field with `show_in_rest` and confirm the post type supports `custom-fields`.
-   Move each control to the approach that matches it: content bindings, a plugin sidebar, or a custom block.
-   Keep the meta key and data type unchanged so existing values carry over.
-   Serve the value on the front end the same way as before, with `get_post_meta()` in PHP or a binding.
-   Save and reload a post, then check the front end.
-   Keep the old meta box in place with `__back_compat_meta_box` while the new UI rolls out, then remove it.

## Additional resources

-   [Meta Boxes](/docs/how-to-guides/metabox.md)
-   [Plugin Sidebar](/docs/how-to-guides/plugin-sidebar-0.md)
-   [Bindings](/docs/reference-guides/block-api/block-bindings.md)
-   [Block Templates](/docs/reference-guides/block-api/block-templates.md)
