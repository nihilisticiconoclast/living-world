import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const dev = process.argv.includes('dev');

// GitHub Pages serves the site from /living-world/. CI sets BASE_PATH from the
// repository name; '' builds for a domain root. Fail the build on anything
// else rather than emit a site whose asset paths are silently wrong.
const rawBase = dev ? '' : (process.env.BASE_PATH ?? '/living-world');
if (rawBase !== '' && !/^\/[^/].*[^/]$|^\/[^/]$/.test(rawBase)) {
	throw new Error(`BASE_PATH must be '' or start with '/' and not end with '/': got ${JSON.stringify(rawBase)}`);
}
const base = rawBase as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter({
				pages: 'build',
				assets: 'build',
				fallback: undefined,
				strict: true
			}),
			paths: {
				base,
				relative: false
			}
		})
	]
});
