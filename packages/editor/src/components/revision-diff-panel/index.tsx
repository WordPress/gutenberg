import { PanelBody } from '@wordpress/components';
import PostPanelRow from '../post-panel-row';

export interface DiffPart {
	added?: boolean;
	removed?: boolean;
	value: string;
}

/**
 * Renders a panel of word-level diffs.
 *
 * @param props
 * @param props.title       Panel title.
 * @param props.entries     Map of key → diffWords parts arrays.
 * @param props.initialOpen Whether the panel starts open.
 * @param props.opened      Current open state in controlled mode.
 * @param props.onToggle    Receives the next open state.
 * @param props.className   Optional class for the content wrapper.
 */
export default function RevisionDiffPanel( {
	title,
	entries,
	initialOpen,
	opened,
	onToggle,
	className,
}: {
	title: string;
	entries?: Record< string, DiffPart[] > | null;
	initialOpen?: boolean;
	opened?: boolean;
	onToggle?: ( opened: boolean ) => void;
	className?: string;
} ) {
	if ( ! entries ) {
		return null;
	}

	const fields = Object.entries( entries ).map( ( [ key, parts ] ) => (
		<PostPanelRow key={ key } label={ key }>
			<span className="editor-revision-fields-diff__value">
				{ parts.map( ( part, index ) => {
					if ( part.added ) {
						return (
							<ins
								key={ index }
								className="editor-revision-fields-diff__added"
							>
								{ part.value }
							</ins>
						);
					}
					if ( part.removed ) {
						return (
							<del
								key={ index }
								className="editor-revision-fields-diff__removed"
							>
								{ part.value }
							</del>
						);
					}
					return <span key={ index }>{ part.value }</span>;
				} ) }
			</span>
		</PostPanelRow>
	) );

	return (
		<PanelBody
			title={ title }
			initialOpen={ initialOpen }
			opened={ opened }
			onToggle={ onToggle }
		>
			<div className={ className }>{ fields }</div>
		</PanelBody>
	);
}
