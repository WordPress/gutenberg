import clsx from 'clsx';
import type { CSSProperties, MouseEvent } from 'react';
import { Menu as BUMenu } from '@base-ui/react/menu';
import { __, sprintf, _n } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { Comment } from '@wordpress/core-data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Pending Design System review, see #76135.
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Pending Design System review, see #76135.
	IconButton,
	Stack,
	Tooltip,
	getWpCompatOverlaySlot,
} from '@wordpress/ui';
import { ThemeProvider } from '@wordpress/theme';
import { reaction as reactionIcon } from '@wordpress/icons';
import { store as editorStore } from '../../../store';
import {
	getReactionEmoji,
	hexKeyToEmoji,
	useReactionEmojis,
} from './reaction-emojis';
import type { ReactionEmoji } from './reaction-emojis';
import { useNoteReactions } from './use-note-reactions';
import type { ReactionSummary } from './use-note-reactions';

// Fits the default reaction list on one row; longer lists wrap.
const REACTION_PICKER_COLUMNS = 7;

interface ReactionButtonProps {
	noteId: number;
	hexKey: string;
	count: number;
	isActive: boolean;
	emoji: ReactionEmoji | undefined;
	disabled: boolean;
	onToggle: ( hexKey: string ) => void;
}

interface ReactionPickerProps {
	emojis: ReactionEmoji[];
	reactions?: ReactionSummary;
	onToggle: ( hexKey: string ) => void;
}

interface NoteReactionsProps {
	noteId: number;
	canReact: boolean;
	disabled: boolean;
}

/**
 * GitHub-style reactor list, e.g. "Ada, Grace, and 3 others reacted with heart".
 *
 * @param names      Reactor display names.
 * @param emojiLabel The emoji label.
 * @return The label.
 */
function formatReactorNames( names: string[], emojiLabel: string ): string {
	if ( names.length === 1 ) {
		return sprintf(
			/* translators: 1: user name, 2: emoji label. */
			__( '%1$s reacted with %2$s' ),
			names[ 0 ],
			emojiLabel
		);
	}

	if ( names.length === 2 ) {
		return sprintf(
			/* translators: 1: first user name, 2: second user name, 3: emoji label. */
			__( '%1$s and %2$s reacted with %3$s' ),
			names[ 0 ],
			names[ 1 ],
			emojiLabel
		);
	}

	const othersCount = names.length - 2;
	return sprintf(
		/* translators: 1: first user name, 2: second user name, 3: number of other users, 4: emoji label. */
		_n(
			'%1$s, %2$s, and %3$d other reacted with %4$s',
			'%1$s, %2$s, and %3$d others reacted with %4$s',
			othersCount
		),
		names[ 0 ],
		names[ 1 ],
		othersCount,
		emojiLabel
	);
}

function ReactionButton( {
	noteId,
	hexKey,
	count,
	isActive,
	emoji,
	disabled,
	onToggle,
}: ReactionButtonProps ) {
	const [ isShowingNames, setIsShowingNames ] = useState( false );
	// Fetched on hover or focus only; afterwards the cached records are read.
	const reactions = useSelect(
		( select ) => {
			if ( ! isShowingNames ) {
				return null;
			}
			return select( coreStore ).getEntityRecords< Comment< 'edit' > >(
				'root',
				'comment',
				{
					post: select( editorStore ).getCurrentPostId(),
					parent: noteId,
					type: 'reaction',
					// Match `reaction_summary`, which counts approved rows only.
					status: 'approve',
					per_page: -1,
					_fields: 'id,author_name,content',
				}
			);
		},
		[ isShowingNames, noteId ]
	);
	const names = reactions
		?.filter( ( reaction ) => reaction.content.raw === hexKey )
		.map( ( reaction ) => reaction.author_name );
	const glyph = emoji?.emoji ?? hexKeyToEmoji( hexKey );
	// An emoji the site no longer offers has no label: screen readers name
	// the emoji itself.
	const emojiLabel = emoji?.label ?? glyph;
	// Names that don't add up to the count are stale until the refetch lands.
	const label =
		names?.length === count
			? formatReactorNames( names, emojiLabel )
			: sprintf(
					/* translators: 1: emoji label, 2: count of reactions */
					_n( '%1$s, %2$s reaction', '%1$s, %2$s reactions', count ),
					emojiLabel,
					count.toLocaleString()
				);

	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<Button
						size="small"
						// The design has no solid fill, which the Design System
						// gives a pressed neutral minimal Button; `aria-pressed`
						// carries the state for assistive tech.
						variant={ isActive ? 'outline' : 'minimal' }
						tone={ isActive ? 'brand' : 'neutral' }
						className="editor-collab-sidebar-panel__reaction-button"
						disabled={ disabled }
						aria-pressed={ isActive }
						aria-label={ label }
						onClick={ ( event: MouseEvent< HTMLElement > ) => {
							event.stopPropagation();
							// Removing the last reaction unmounts this pill.
							if ( isActive && count === 1 ) {
								( event.target as HTMLElement )
									.closest(
										'.editor-collab-sidebar-panel__thread'
									)
									?.querySelector< HTMLElement >(
										'.editor-collab-sidebar-panel__thread-toggle'
									)
									?.focus();
							}
							onToggle( hexKey );
						} }
						onMouseEnter={ () => setIsShowingNames( true ) }
						onMouseLeave={ () => setIsShowingNames( false ) }
						onFocus={ () => setIsShowingNames( true ) }
						onBlur={ () => setIsShowingNames( false ) }
					/>
				}
			>
				<span className="editor-collab-sidebar-panel__reaction-button-emoji">
					{ glyph }
				</span>
				<span>{ count.toLocaleString() }</span>
			</Tooltip.Trigger>
			<Tooltip.Popup>{ label }</Tooltip.Popup>
		</Tooltip.Root>
	);
}

function ReactionPicker( {
	emojis,
	reactions,
	onToggle,
}: ReactionPickerProps ) {
	const [ isOpen, setIsOpen ] = useState( false );

	return (
		<BUMenu.Root
			orientation="horizontal"
			// Hover would move the highlight away from the item the keyboard
			// is on.
			highlightItemOnHover={ false }
			open={ isOpen }
			onOpenChange={ setIsOpen }
		>
			<BUMenu.Trigger
				render={
					<IconButton
						size="small"
						variant="minimal"
						tone="neutral"
						className="editor-collab-sidebar-panel__add-reaction-button"
						icon={ reactionIcon }
						label={ __( 'Add reaction' ) }
					/>
				}
			/>
			<BUMenu.Portal container={ getWpCompatOverlaySlot() }>
				<BUMenu.Positioner
					side="bottom"
					align="end"
					sideOffset={ 8 }
					collisionPadding={ 12 }
				>
					<BUMenu.Popup
						aria-label={ __( 'Add reaction' ) }
						className="editor-collab-sidebar-panel__reaction-picker"
						style={
							{
								'--editor-reaction-picker-columns': Math.min(
									emojis.length,
									REACTION_PICKER_COLUMNS
								),
							} as CSSProperties
						}
						onKeyDownCapture={ ( event ) => {
							// Escape would otherwise close only the focused
							// item's tooltip.
							if ( event.key === 'Escape' ) {
								event.stopPropagation();
								setIsOpen( false );
							}
						} }
					>
						{ emojis.map( ( { emoji, hexKey, label } ) => (
							<Tooltip.Root key={ hexKey }>
								<Tooltip.Trigger
									render={
										<BUMenu.CheckboxItem
											nativeButton
											checked={
												!! reactions?.[ hexKey ]
													?.current_user_reaction
											}
											onCheckedChange={ () =>
												onToggle( hexKey )
											}
											closeOnClick
											// Typeahead matches `label`, not `aria-label`.
											label={ label }
											aria-label={ label }
											className="editor-collab-sidebar-panel__reaction-option"
											render={
												<Button
													variant="minimal"
													tone="neutral"
												/>
											}
										/>
									}
								>
									<span className="editor-collab-sidebar-panel__reaction-option-emoji">
										{ emoji }
									</span>
								</Tooltip.Trigger>
								<Tooltip.Popup>{ label }</Tooltip.Popup>
							</Tooltip.Root>
						) ) }
					</BUMenu.Popup>
				</BUMenu.Positioner>
			</BUMenu.Portal>
		</BUMenu.Root>
	);
}

/**
 * A note's reaction pills, followed by the add-reaction picker.
 *
 * @param props          Component props.
 * @param props.noteId   The note comment ID.
 * @param props.canReact Whether to offer the add-reaction picker.
 * @param props.disabled Whether reactions can no longer be toggled (the thread
 *                       is resolved).
 */
export function NoteReactions( {
	noteId,
	canReact,
	disabled,
}: NoteReactionsProps ) {
	const [ reactions, toggleReaction ] = useNoteReactions( noteId );
	const emojis = useReactionEmojis();
	const entries = Object.entries( reactions ?? {} );
	// Nothing to offer when the site has filtered the reaction emoji to none.
	const canAddReaction = canReact && emojis.length > 0;

	if ( ! entries.length && ! canAddReaction ) {
		return null;
	}

	return (
		// The editor sets `cornerRadius="none"`; reactions read as badges, so
		// they take the pill shape.
		<ThemeProvider cornerRadius="pronounced">
			<Stack
				direction="row"
				// At `xs`, two adjacent outlined pills read as one shape.
				gap="sm"
				align="flex-start"
				justify="flex-start"
				wrap="wrap"
				className={ clsx( 'editor-collab-sidebar-panel__reactions', {
					'is-floating': ! entries.length,
				} ) }
			>
				{ entries.map( ( [ hexKey, entry ] ) => {
					const isActive = entry.current_user_reaction > 0;
					// An emoji the site no longer offers keeps its pill, which
					// can still remove the user's own reaction but not add one.
					const emoji = getReactionEmoji( emojis, hexKey );
					return (
						<ReactionButton
							key={ hexKey }
							noteId={ noteId }
							hexKey={ hexKey }
							count={ entry.count }
							isActive={ isActive }
							emoji={ emoji }
							disabled={ disabled || ( ! emoji && ! isActive ) }
							onToggle={ toggleReaction }
						/>
					);
				} ) }
				{ /*
				 * Same tree position with or without pills: moving it when the
				 * first reaction lands would remount the open picker's trigger.
				 */ }
				{ canAddReaction && (
					<ReactionPicker
						emojis={ emojis }
						reactions={ reactions }
						onToggle={ toggleReaction }
					/>
				) }
			</Stack>
		</ThemeProvider>
	);
}
