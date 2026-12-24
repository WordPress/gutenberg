import { createBlock, parse, serialize } from '@wordpress/blocks';
import { addWidgetIdToBlock } from '@wordpress/widgets';
import type { Block } from '@wordpress/blocks';
import type { Widget } from '@wordpress/core-data';
import type { WidgetEntity } from './types';

/**
 * Converts a widget entity record into a block.
 *
 * @param widget The widget entity record.
 * @return a block (converted from the entity record).
 */
export function transformWidgetToBlock( widget: WidgetEntity ): Block {
	if ( widget.id_base === 'block' ) {
		const parsedBlocks = parse( widget.instance.raw.content ?? '', {
			__unstableSkipAutop: true,
		} );
		if ( ! parsedBlocks.length ) {
			return addWidgetIdToBlock(
				createBlock( 'core/paragraph', {}, [] ),
				widget.id
			);
		}
		return addWidgetIdToBlock( parsedBlocks[ 0 ], widget.id );
	}

	let attributes;
	if ( widget._embedded.about[ 0 ].is_multi ) {
		attributes = {
			idBase: widget.id_base,
			instance: widget.instance,
		};
	} else {
		attributes = {
			id: widget.id,
		};
	}

	return addWidgetIdToBlock(
		createBlock( 'core/legacy-widget', attributes, [] ),
		widget.id
	);
}

/**
 * Converts a block to a widget entity record.
 *
 * @param block         The block.
 * @param relatedWidget A related widget entity record from the API (optional).
 * @return the widget object (converted from block).
 */
export function transformBlockToWidget(
	block: Block,
	relatedWidget: Partial< Widget > = {}
) {
	let widget: Record< string, unknown >;

	const isValidLegacyWidgetBlock =
		block.name === 'core/legacy-widget' &&
		( block.attributes.id || block.attributes.instance );

	if ( isValidLegacyWidgetBlock ) {
		widget = {
			...relatedWidget,
			id: block.attributes.id ?? relatedWidget.id,
			id_base: block.attributes.idBase ?? relatedWidget.id_base,
			instance: block.attributes.instance ?? relatedWidget.instance,
		};
	} else {
		widget = {
			...relatedWidget,
			id_base: 'block',
			instance: {
				raw: {
					content: serialize( block ),
				},
			},
		};
	}

	// Delete read-only properties.
	delete widget.rendered;
	delete widget.rendered_form;

	return widget;
}
