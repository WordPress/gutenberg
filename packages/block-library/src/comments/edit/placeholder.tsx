import { store as blockEditorStore } from '@wordpress/block-editor';
import { __, _x, sprintf } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import { createInterpolateElement } from '@wordpress/element';
import { inertValue } from '@wordpress/react-inert-value';
import CommentsForm from '../../post-comments-form/form';
import type { CommentsContext } from '../types';

export default function PostCommentsPlaceholder( {
	postType,
	postId,
}: CommentsContext ) {
	let [ postTitle ] = useEntityProp( 'postType', postType!, 'title', postId );
	postTitle = postTitle || __( 'Post Title' );

	const avatarURL = useSelect(
		( select ) =>
			(
				select( blockEditorStore ).getSettings() as {
					__experimentalDiscussionSettings?: {
						avatarURL?: string;
					};
				}
			 ).__experimentalDiscussionSettings?.avatarURL,
		[]
	);

	return (
		<div
			className="wp-block-comments__legacy-placeholder"
			inert={ inertValue( true ) }
		>
			<h3>
				{
					/* translators: %s: Post title. */
					sprintf( __( 'One response to %s' ), postTitle as string )
				}
			</h3>

			<div className="navigation">
				<div className="alignleft">
					<a href="#top">
						<span aria-hidden="true">« </span>
						{ __( 'Older Comments' ) }
					</a>
				</div>
				<div className="alignright">
					<a href="#top">
						{ __( 'Newer Comments' ) }
						<span aria-hidden="true"> »</span>
					</a>
				</div>
			</div>

			<ol className="commentlist">
				<li className="comment even thread-even depth-1">
					<article className="comment-body">
						<footer className="comment-meta">
							<div className="comment-author vcard">
								<img
									alt={ __( 'Commenter Avatar' ) }
									src={ avatarURL }
									className="avatar avatar-32 photo"
									height="32"
									width="32"
									loading="lazy"
								/>
								<b className="fn">
									<a href="#top" className="url">
										{ __( 'A WordPress Commenter' ) }
									</a>
								</b>{ ' ' }
								<span className="says">{ __( 'says:' ) }</span>
							</div>

							<div className="comment-metadata">
								<a href="#top">
									<time dateTime="2000-01-01T00:00:00+00:00">
										{ __( 'January 1, 2000 at 00:00 am' ) }
									</time>
								</a>{ ' ' }
								<span className="edit-link">
									<a
										className="comment-edit-link"
										href="#top"
									>
										{ __( 'Edit' ) }
									</a>
								</span>
							</div>
						</footer>

						<div className="comment-content">
							<p>
								{ __( 'Hi, this is a comment.' ) }
								<br />
								{ __(
									'To get started with moderating, editing, and deleting comments, please visit the Comments screen in the dashboard.'
								) }
								<br />
								{ createInterpolateElement(
									__(
										'Commenter avatars come from <a>Gravatar</a>.'
									),
									{
										a: (
											// eslint-disable-next-line jsx-a11y/anchor-has-content
											<a href="https://gravatar.com/" />
										),
									}
								) }
							</p>
						</div>

						<div className="reply">
							<a
								className="comment-reply-link"
								href="#top"
								aria-label={ __(
									'Reply to A WordPress Commenter'
								) }
							>
								{
									/* translators: Comment reply button text. */
									_x( 'Reply', 'verb' )
								}
							</a>
						</div>
					</article>
				</li>
			</ol>

			<div className="navigation">
				<div className="alignleft">
					<a href="#top">
						<span aria-hidden="true">« </span>
						{ __( 'Older Comments' ) }
					</a>
				</div>
				<div className="alignright">
					<a href="#top">
						{ __( 'Newer Comments' ) }
						<span aria-hidden="true"> »</span>
					</a>
				</div>
			</div>

			<CommentsForm postId={ postId } postType={ postType } />
		</div>
	);
}
