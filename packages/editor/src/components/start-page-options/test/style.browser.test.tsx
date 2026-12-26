import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import '../style.scss';
import '../../start-template-options/style.scss';

describe( 'Start pattern modal scrollbar gutter styles', () => {
	it.each( [
		'editor-start-page-options__modal',
		'editor-start-template-options__modal',
	] )(
		'reserves a stable scrollbar gutter for %s so clientWidth does not shift on overflow',
		async ( modalClass ) => {
			await render(
				<>
					<style>{ `
						.${ modalClass } .components-modal__content {
							overflow: auto;
							height: 200px;
							width: 400px;
							box-sizing: border-box;
						}
						.${ modalClass } .components-modal__content::-webkit-scrollbar {
							width: 15px;
						}
					` }</style>
					<div
						className={ `components-modal__frame is-full-screen ${ modalClass }` }
					>
						<div
							className="components-modal__content"
							data-testid="modal-content"
						>
							<div
								data-testid="modal-body"
								style={ { height: '100px', width: '100%' } }
							/>
						</div>
					</div>
				</>
			);

			const content = document.querySelector(
				'[data-testid="modal-content"]'
			) as HTMLElement;
			const body = document.querySelector(
				'[data-testid="modal-body"]'
			) as HTMLElement;

			expect( getComputedStyle( content ).scrollbarGutter ).toBe(
				'stable'
			);

			const widthWithoutOverflow = content.clientWidth;
			body.style.height = '400px';
			const widthWithOverflow = content.clientWidth;

			expect( content.scrollHeight ).toBeGreaterThan(
				content.clientHeight
			);
			expect( widthWithOverflow ).toBe( widthWithoutOverflow );
		}
	);
} );
