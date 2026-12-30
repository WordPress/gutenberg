import clsx from 'clsx';
import { useInstanceId } from '@wordpress/compose';
import { Stack, Tooltip } from '@wordpress/ui';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { getFullDateText, NoteByline } from './note-byline';
import type { ThreadRecord } from './hooks';

interface NoteCardProps extends ComponentPropsWithoutRef< typeof Stack > {
	note?: Partial< ThreadRecord >;
	actions?: ReactNode;
	/**
	 * Makes the byline a button, for the thread's disclosure toggle.
	 */
	toggleProps?: ComponentPropsWithoutRef< 'button' >;
	/**
	 * Rendered right after the toggle.
	 */
	afterToggle?: ReactNode;
}

export function NoteCard( {
	note,
	actions,
	toggleProps,
	afterToggle,
	className,
	children,
	...props
}: NoteCardProps ) {
	const fullDateId = useInstanceId( NoteCard, 'note-toggle-full-date' );
	const fullDateText = note?.date ? getFullDateText( note.date ) : undefined;
	const byline = (
		<NoteByline
			avatar={ note?.author_avatar_urls?.[ 48 ] }
			name={ note?.author_name }
			date={ note?.date }
			userId={ note?.author }
			hasDateTooltip={ ! toggleProps }
		/>
	);
	return (
		<Stack
			direction="column"
			gap="sm"
			className={ clsx( 'editor-collab-sidebar-panel__note', className ) }
			{ ...props }
		>
			<Stack
				direction="row"
				align="flex-start"
				justify="flex-start"
				gap="md"
			>
				{ toggleProps ? (
					<>
						<Tooltip.Root>
							<Tooltip.Trigger
								type="button"
								className="editor-collab-sidebar-panel__thread-toggle"
								{ ...toggleProps }
								// The note text comes first: the toggle's name already has the relative date.
								aria-describedby={
									clsx(
										toggleProps[ 'aria-describedby' ],
										fullDateText && fullDateId
									) || undefined
								}
							>
								{ byline }
							</Tooltip.Trigger>
							{ fullDateText && (
								<Tooltip.Popup>{ fullDateText }</Tooltip.Popup>
							) }
						</Tooltip.Root>
						{ /* The tooltip is visual only, so the description gives screen readers the date. */ }
						{ fullDateText && (
							<span id={ fullDateId } hidden>
								{ fullDateText }
							</span>
						) }
					</>
				) : (
					byline
				) }
				{ afterToggle }
				{ actions && (
					<Stack
						direction="row"
						align="center"
						className="editor-collab-sidebar-panel__note-actions"
						onClick={ ( event ) => event.stopPropagation() }
					>
						{ actions }
					</Stack>
				) }
			</Stack>
			{ children }
		</Stack>
	);
}
