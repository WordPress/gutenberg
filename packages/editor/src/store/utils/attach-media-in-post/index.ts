import { parse } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import getMediaIdsInBlocks from './media-ids-in-blocks';
import invalidateAttachmentResolutions from './invalidate-attachment-resolutions';
import type { MediaAttachRegistry, PostToAttachMedia } from './types';

/**
 * Max number of images a single save will attach. Past this the post is left alone.
 *
 * 100 is the REST API's own `per_page` maximum, so looking the images up is
 * always one request, and having a cap to requests keeps the query around 2KB —
 * inside every server's URL limit. It also matches `MAX_IMAGES` in the Gallery
 * block's dynamic source, the other place the editor bounds a media query.
 *
 * This guards against an inevitable edge case of someone creating a post with
 * hundreds of unattached images. Attaching them would mean hundreds of requests
 * going out at once. And the feature is really a background convenience, it
 * should not be the reason for a save to fail.
 */
const MAX_MEDIA_TO_ATTACH = 100;

/**
 * Logs a failure rather than putting it in the message. A failed `apiFetch`
 * isn't always an `Error` — often it's a plain object — so writing it into a
 * string would print "[object Object]".
 *
 * @param reason Whatever the failure carried.
 */
function warnAttachFailed( reason: unknown ) {
	// eslint-disable-next-line no-console
	console.warn( 'Could not attach media to the post.', reason );
}

/**
 * When a post is saved, attach any images in the post content that aren't already
 * attached to a post. Uploading an image into a post has always done this,
 * but selecting existing images in the block editor historically hasn't.
 * This feature closes a gap between the block editor and the classic editor.
 *
 * Given the content from before the save, only images added since are
 * attached, so ones that were already in the post are left alone.
 *
 * @param registry             A `@wordpress/data` registry.
 * @param post                 The post that was saved.
 * @param post.id              Its ID.
 * @param post.type            Its post type.
 * @param post.blocks          The post's own blocks — not the ones on screen.
 *                             With "Show template" on, the editor shows the
 *                             template with the post inside it, so what's on
 *                             screen also includes the template's images.
 * @param post.previousContent The post's content before the save.
 */
export default async function attachMediaInPost(
	registry: MediaAttachRegistry,
	post: PostToAttachMedia
) {
	try {
		await attach( registry, post );
	} catch ( error ) {
		// Nothing is waiting on this, so an error thrown here would go nowhere.
		// Either lookup below can reject for any of the ordinary reasons a
		// request fails, and `resolveSelect` passes a failed resolver's error on.
		warnAttachFailed( error );
	}
}

async function attach(
	registry: MediaAttachRegistry,
	{ id: postId, type: postType, blocks, previousContent }: PostToAttachMedia
) {
	let mediaIds = getMediaIdsInBlocks( blocks );

	if ( ! mediaIds.length ) {
		return;
	}

	// Templates and the like have no front end of their own, so an image can't
	// really belong to one — and `savePost` saves those too.
	const postTypeObject = await registry
		.resolveSelect?.( coreStore )
		.getPostType( postType );

	if ( ! postTypeObject?.viewable ) {
		return;
	}

	// Parsed only once we know the post can have media attached.
	if ( typeof previousContent === 'string' ) {
		const previousMediaIds = new Set(
			getMediaIdsInBlocks(
				parse( previousContent, {
					__unstableSkipMigrationLogs: true,
				} )
			)
		);
		mediaIds = mediaIds.filter( ( id ) => ! previousMediaIds.has( id ) );

		if ( ! mediaIds.length ) {
			return;
		}
	}

	if ( mediaIds.length > MAX_MEDIA_TO_ATTACH ) {
		// eslint-disable-next-line no-console
		console.warn(
			`Not attaching media: the post has more than ${ MAX_MEDIA_TO_ATTACH } images.`
		);
		return;
	}

	// `resolveSelect` waits for the data. A plain `select` would start the
	// request and return `undefined` straight away.
	const media = await registry
		.resolveSelect?.( coreStore )
		.getEntityRecords( 'postType', 'attachment', {
			include: mediaIds,
			per_page: MAX_MEDIA_TO_ATTACH,
		} );

	// Only fill in an empty parent. An image can only belong to one post at a time,
	// so attaching one that's already taken would quietly remove it from its post.
	const unattached = ( media ?? [] ).filter( ( item ) => ! item.post );

	if ( ! unattached.length ) {
		return;
	}

	const { saveEntityRecord } = registry.dispatch( coreStore );

	// `allSettled` so one image the user can't edit doesn't stop the others.
	const results = await Promise.allSettled(
		unattached.map( ( item ) =>
			saveEntityRecord?.( 'postType', 'attachment', {
				id: item.id,
				post: postId,
			} )
		)
	);

	results.forEach( ( result ) => {
		if ( result.status === 'rejected' ) {
			warnAttachFailed( result.reason );
		}
	} );

	if ( ! results.some( ( { status } ) => status === 'fulfilled' ) ) {
		return;
	}

	// Ensure the attachments cache is updated so that on save,
	// the Dynamic Gallery and Attached images category can refresh.
	invalidateAttachmentResolutions( registry );
}
