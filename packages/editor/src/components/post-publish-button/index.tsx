import {
	Button as WCButton,
	Dropdown,
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { Text } from '@wordpress/ui';
import PublishButtonLabel from './label';
import { store as editorStore } from '../../store';
import { EDITOR_INTENT_SUGGEST } from '../../store/constants';
import { unlock } from '../../lock-unlock';
import type { PostPublishButtonProps, SavedEntity } from './types';

const noop = () => {};

export function PostPublishButton( {
	forceIsDirty,
	isOpen,
	isToggle,
	onSubmit = noop,
	onToggle,
	setEntitiesSavedStatesCallback,
}: PostPublishButtonProps ) {
	const {
		hasPublishAction,
		isBeingScheduled,
		isPostSavingLocked,
		isPublishable,
		isPublished,
		isSaveable,
		isSaving,
		isAutoSaving,
		visibility,
		hasNonPostEntityChanges,
		isSavingNonPostEntityChanges,
		postStatus,
		postStatusHasChanged,
		postType,
		postId,
		isSuggesting,
	} = useSelect( ( select ) => {
		const store = select( editorStore );
		return {
			isSaving: store.isSavingPost(),
			isAutoSaving: store.isAutosavingPost(),
			isBeingScheduled: store.isEditedPostBeingScheduled(),
			visibility: store.getEditedPostVisibility(),
			isSaveable: store.isEditedPostSaveable(),
			isPostSavingLocked: store.isPostSavingLocked(),
			isPublishable: store.isEditedPostPublishable(),
			isPublished: store.isCurrentPostPublished(),
			hasPublishAction:
				!! store.getCurrentPost()?._links?.[ 'wp:action-publish' ],
			postType: store.getCurrentPostType(),
			postId: store.getCurrentPostId(),
			postStatus: store.getEditedPostAttribute( 'status' ),
			postStatusHasChanged: store.getPostEdits()?.status,
			hasNonPostEntityChanges: store.hasNonPostEntityChanges(),
			isSavingNonPostEntityChanges: store.isSavingNonPostEntityChanges(),
			// `getEditorIntent` is private while Suggestion mode is experimental.
			isSuggesting:
				unlock( store ).getEditorIntent() === EDITOR_INTENT_SUGGEST,
		};
	}, [] );

	const { editPost, savePost } = useDispatch( editorStore );

	// If the new status has not changed explicitly, we derive it from
	// other factors, like having a publish action, etc.. We need to preserve
	// this because it affects when to show the pre and post publish panels.
	// If it has changed though explicitly, we need to respect that.
	let publishStatus = 'publish';
	if ( postStatusHasChanged ) {
		publishStatus = postStatus as string;
	} else if ( ! hasPublishAction ) {
		publishStatus = 'pending';
	} else if ( visibility === 'private' ) {
		publishStatus = 'private';
	} else if ( isBeingScheduled ) {
		publishStatus = 'future';
	}

	/*
	 * Publishing is the editorial decision Suggestion mode exists to withhold,
	 * and so are scheduling and submitting for review: each moves the post
	 * along the workflow. A click that leaves the status where it is - the
	 * "Save" of a published or scheduled post - is a plain save, and suggesting
	 * has no save lock: suggestions write their markers into the post content,
	 * so on a published post this button is the only way to persist them.
	 * Withhold the status change, not the save. See issue #73411 (F-15).
	 */
	const isPublishWithheld = isSuggesting && publishStatus !== postStatus;

	const savePostStatus = ( status: string ) => {
		editPost( { status }, { undoIgnore: true } );
		savePost();
	};

	const createOnClick =
		( callback: ( ...args: unknown[] ) => void ) =>
		( ...args: unknown[] ) => {
			// If a post with non-post entities is published, but the user
			// elects to not save changes to the non-post entities, those
			// entities will still be dirty when the Publish button is clicked.
			// We also need to check that the `setEntitiesSavedStatesCallback`
			// prop was passed. See https://github.com/WordPress/gutenberg/pull/37383
			if ( hasNonPostEntityChanges && setEntitiesSavedStatesCallback ) {
				// The modal for multiple entity saving will open. If the post
				// entity is checked when it closes, run the held callback.
				const onClose = ( savedEntities: SavedEntity[] ) => {
					if (
						savedEntities &&
						savedEntities.some(
							( elt ) =>
								elt.kind === 'postType' &&
								elt.name === postType &&
								elt.key === postId
						)
					) {
						callback( ...args );
					}
				};

				// Open the save panel by setting its callback.
				// To set a function on the useState hook, we must set it
				// with another function (() => myFunction). Passing the
				// function on its own will cause an error when called.
				setEntitiesSavedStatesCallback( () => onClose );
				return noop;
			}

			return callback( ...args );
		};

	const isButtonDisabled =
		isPostSavingLocked ||
		// Disable while a non-post entity (e.g. a newly created term) is mid-save.
		isSavingNonPostEntityChanges ||
		( ( isSaving ||
			! isSaveable ||
			( ! isPublishable && ! forceIsDirty ) ) &&
			! hasNonPostEntityChanges );

	const isToggleDisabled =
		isPostSavingLocked ||
		isSavingNonPostEntityChanges ||
		( ( isPublished ||
			isSaving ||
			! isSaveable ||
			( ! isPublishable && ! forceIsDirty ) ) &&
			! hasNonPostEntityChanges );

	const onClickButton = () => {
		if ( isButtonDisabled ) {
			return;
		}
		onSubmit();
		savePostStatus( publishStatus );
	};

	// Callback to open the publish panel.
	const onClickToggle = () => {
		if ( isToggleDisabled ) {
			return;
		}
		onToggle!();
	};

	const buttonProps = {
		'aria-disabled': isButtonDisabled,
		className: 'editor-post-publish-button',
		isBusy: ! isAutoSaving && isSaving,
		variant: 'primary' as const,
		onClick: createOnClick( onClickButton ),
		'aria-haspopup': hasNonPostEntityChanges
			? ( 'dialog' as const )
			: undefined,
	};

	const toggleProps = {
		'aria-disabled': isToggleDisabled,
		'aria-expanded': isOpen,
		className: 'editor-post-publish-panel__toggle',
		isBusy: isSaving && isPublished,
		variant: 'primary' as const,
		size: 'compact' as const,
		onClick: createOnClick( onClickToggle ),
		'aria-haspopup': hasNonPostEntityChanges
			? ( 'dialog' as const )
			: undefined,
	};
	const componentProps = isToggle ? toggleProps : buttonProps;

	/*
	 * `editPost` would drop the status, but `savePost()` would still write the
	 * post to the server while the pre-publish flow waits on a status change
	 * that never comes. Keep the button enabled so the reason is reachable on
	 * click, by touch and assistive technology alike, and say where to change
	 * the status instead of running either half.
	 */
	if ( isPublishWithheld ) {
		return (
			<Dropdown
				contentClassName="editor-post-publish-button__withheld-hint"
				popoverProps={ { placement: 'bottom-end' } }
				renderToggle={ ( {
					isOpen: isHintOpen,
					onToggle: onToggleHint,
				} ) => (
					<WCButton
						className={ `${ componentProps.className } editor-post-publish-button__button` }
						variant="primary"
						size="compact"
						onClick={ onToggleHint }
						aria-expanded={ isHintOpen }
					>
						<PublishButtonLabel />
					</WCButton>
				) }
				renderContent={ () => (
					<DropdownContentWrapper paddingSize="medium">
						<Text render={ <p /> }>
							{ __(
								'Switch to Editing to change the post status.'
							) }
						</Text>
					</DropdownContentWrapper>
				) }
			/>
		);
	}

	return (
		<WCButton
			{ ...componentProps }
			className={ `${ componentProps.className } editor-post-publish-button__button` }
			size="compact"
		>
			<PublishButtonLabel />
		</WCButton>
	);
}

/**
 * Renders the publish button.
 */
export default PostPublishButton;
