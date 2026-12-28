import { __, sprintf } from '@wordpress/i18n';
import type { Loss } from '../core/types.ts';

/** A titled list of messages from an import or export. */
export function Losses( {
	title,
	help,
	losses,
	hasCounts = true,
}: {
	title: string;
	help: string;
	losses: Loss[];
	/** Whether to say how often. An export says so in its messages. */
	hasCounts?: boolean;
} ) {
	return (
		<section>
			<h2>{ title }</h2>
			<p>{ help }</p>
			<ul>
				{ losses.map( ( loss, index ) => (
					<li key={ index }>
						{ hasCounts && loss.count > 1
							? sprintf(
									/* translators: 1: What happened. 2: How often. */
									__( '%1$s (%2$d times)' ),
									loss.message,
									loss.count
								)
							: loss.message }
					</li>
				) ) }
			</ul>
		</section>
	);
}
