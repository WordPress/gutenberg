import { __ } from '@wordpress/i18n';
import getInspectorSection from './inspector-section';
import type { CustomizeWindow, ExpandArgs } from '../types';
import type { InspectorSectionInstance } from './types';

const getInspectorSectionId = ( sidebarId: string ) =>
	`widgets-inspector-${ sidebarId }`;

export default function getSidebarSection() {
	const {
		wp: { customize },
	} = window as unknown as CustomizeWindow;

	const reduceMotionMediaQuery = window.matchMedia(
		'(prefers-reduced-motion: reduce)'
	);
	let isReducedMotion = reduceMotionMediaQuery.matches;
	reduceMotionMediaQuery.addEventListener( 'change', ( event ) => {
		isReducedMotion = event.matches;
	} );

	return class SidebarSection extends customize.Section {
		declare inspector: InspectorSectionInstance;

		ready() {
			const InspectorSection = getInspectorSection();
			this.inspector = new InspectorSection(
				getInspectorSectionId( this.id ),
				{
					title: __( 'Block Settings' ),
					parentSection: this,
					customizeAction: [
						__( 'Customizing' ),
						__( 'Widgets' ),
						this.params.title,
					].join( ' ▸ ' ),
				}
			);
			customize.section.add( this.inspector );
			this.contentContainer[ 0 ].classList.add(
				'customize-widgets__sidebar-section'
			);
		}
		hasSubSectionOpened() {
			return this.inspector.expanded();
		}
		onChangeExpanded( expanded: boolean, _args: ExpandArgs ) {
			const controls = this.controls();
			const args: ExpandArgs = {
				..._args,
				completeCallback() {
					controls.forEach( ( control ) => {
						control.onChangeSectionExpanded?.( expanded, args );
					} );
					_args.completeCallback?.();
				},
			};

			if ( args.manualTransition ) {
				if ( expanded ) {
					this.contentContainer.addClass( [ 'busy', 'open' ] );
					this.contentContainer.removeClass( 'is-sub-section-open' );
					this.contentContainer
						.closest( '.wp-full-overlay' )
						.addClass( 'section-open' );
				} else {
					this.contentContainer.addClass( [
						'busy',
						'is-sub-section-open',
					] );
					this.contentContainer
						.closest( '.wp-full-overlay' )
						.addClass( 'section-open' );
					this.contentContainer.removeClass( 'open' );
				}

				const handleTransitionEnd = () => {
					this.contentContainer.removeClass( 'busy' );
					args.completeCallback!();
				};

				if ( isReducedMotion ) {
					handleTransitionEnd();
				} else {
					this.contentContainer.one(
						'transitionend',
						handleTransitionEnd
					);
				}
			} else {
				super.onChangeExpanded( expanded, args );
			}
		}
	};
}
