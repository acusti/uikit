// What vite-plugin-svg-react’s source gets for @oxvg/napi in the browser
// (scripts/svg-react-browser.mjs): OXVG’s WASM node build, behind napi’s
// API. The plugin imports @oxvg/napi dynamically, so this loads, wasm and
// all, only when something first optimizes.
//
// The node build’s glue reads its .wasm with a synchronous
// `require('fs').readFileSync` as it starts, so the bytes have to be in
// place before the glue runs: this module fetches them, hands them to the
// fs the glue gets (virtual:oxvg-wasm-bytes), and only then imports it.
import wasmURL from '@oxvg/wasm/dist/node/oxvg_wasm_bg.wasm?url';
import { setWasmBytes } from 'virtual:oxvg-wasm-bytes';

import { createNapiStandIn } from './napi.js';

const response = await fetch(wasmURL);
if (!response.ok) {
    throw new Error(
        `OXVG’s wasm failed to load: ${response.status} ${response.statusText}`,
    );
}
setWasmBytes(new Uint8Array(await response.arrayBuffer()));

export const { extend, optimise } = createNapiStandIn(await import('@oxvg/wasm/server'));
