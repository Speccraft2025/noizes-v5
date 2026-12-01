import { redirect } from '@sveltejs/kit';

// Keep the browser viewer and installed PWA on the same offline-first page.
export function load() {
	throw redirect(303, '/viewer.html');
}
