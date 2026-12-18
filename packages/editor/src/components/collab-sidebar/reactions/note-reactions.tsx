import clsx from 'clsx';
import type { MouseEvent } from 'react';
import { Menu as BUMenu } from '@base-ui/react/menu';
import { __, sprintf, _n } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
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
import { REACTION_EMOJIS, getReactionEmoji } from './reaction-emojis';
import {
	fetchNoteReactions,
	useToggleNoteReaction,
} from './use-note-reactions';
import type { ReactionSummary, Reactors } from './use-note-reactions';

interface ReactionButtonProps {
	hexKey: string;
	names?: string[];
	onShowNames: () => void;
	count: number;
	isActive: boolean;
	disabled: boolean;
	onToggle: ( hexKey: string ) => void;
}

interface ReactionPickerProps {
	reactions?: ReactionSummary | null;
	onToggle: ( hexKey: string ) => void;
}

interface NoteReactionsProps {
	noteId: number;
	threadId: number;
	reactions?: ReactionSummary | null;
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
	hexKey,
	names,
	onShowNames,
	count,
	isActive,
	disabled,
	onToggle,
}: ReactionButtonProps ) {
	const emoji = getReactionEmoji( hexKey );
	const emojiLabel = emoji?.label ?? hexKey;
	// Names that don't add up to the count are stale until the refetch lands.
	const label =
		names?.length === count
			? formatReactorNames( names, emoji?.sentenceLabel ?? hexKey )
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
									.closest< HTMLElement >(
										'.editor-collab-sidebar-panel__thread'
									)
									?.focus();
							}
							onToggle( hexKey );
						} }
						onMouseEnter={ onShowNames }
						onFocus={ onShowNames }
					/>
				}
			>
				<span className="editor-collab-sidebar-panel__reaction-button-emoji">
					{ emoji?.emoji ?? hexKey }
				</span>
				<span>{ count.toLocaleString() }</span>
			</Tooltip.Trigger>
			<Tooltip.Popup>{ label }</Tooltip.Popup>
		</Tooltip.Root>
	);
}

function ReactionPicker( { reactions, onToggle }: ReactionPickerProps ) {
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
						onKeyDownCapture={ ( event ) => {
							// Escape would otherwise close only the focused
							// item's tooltip.
							if ( event.key === 'Escape' ) {
								event.stopPropagation();
								setIsOpen( false );
							}
						} }
					>
						{ REACTION_EMOJIS.map( ( { emoji, hexKey, label } ) => (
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
 * @param props           Component props.
 * @param props.noteId    The note ID.
 * @param props.threadId  The ID of the note's thread: its own for a root note,
 *                        its parent's for a reply.
 * @param props.reactions The note's reaction summary.
 * @param props.canReact  Whether to offer the add-reaction picker.
 * @param props.disabled  Whether reactions can no longer be toggled (the thread
 *                        is resolved).
 */
export function NoteReactions( {
	noteId,
	threadId,
	reactions,
	canReact,
	disabled,
}: NoteReactionsProps ) {
	// Fetched on the first hover or focus, then kept fresh by toggles.
	const [ reactors, setReactors ] = useState< Reactors >();
	const toggleReaction = useToggleNoteReaction(
		noteId,
		threadId,
		reactions,
		setReactors
	);
	const entries = Object.entries( reactions ?? {} );

	// Refetch when someone else's reactions have changed the counts.
	const isStale =
		! reactors ||
		entries.some(
			( [ hexKey, entry ] ) =>
				( reactors[ hexKey ]?.length ?? 0 ) !== entry.count
		);
	function showNames() {
		if ( ! isStale ) {
			return;
		}
		// Without names the pills keep their count labels.
		fetchNoteReactions( noteId ).then(
			( response ) => setReactors( response.reactors ),
			() => {}
		);
	}

	if ( ! entries.length && ! canReact ) {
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
				{ entries.map( ( [ hexKey, entry ] ) => (
					<ReactionButton
						key={ hexKey }
						hexKey={ hexKey }
						names={ reactors?.[ hexKey ]?.map(
							( { name } ) => name
						) }
						onShowNames={ showNames }
						count={ entry.count }
						isActive={ entry.current_user_reaction > 0 }
						disabled={ disabled }
						onToggle={ toggleReaction }
					/>
				) ) }
				{ /*
				 * Same tree position with or without pills: moving it when the
				 * first reaction lands would remount the open picker's trigger.
				 */ }
				{ canReact && (
					<ReactionPicker
						reactions={ reactions }
						onToggle={ toggleReaction }
					/>
				) }
			</Stack>
		</ThemeProvider>
	);
}
