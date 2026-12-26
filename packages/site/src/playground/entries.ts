// Every Interface component the Playground shows, each with the props a
// visitor can change (entries/). Content (a dropdown’s items, its trigger’s
// text, an input’s accessible name) is a prop like any other, so the Stage can
// edit it, and every callback turns what the component passes it into JSON.
//
// A page imports the entry it shows, not this: the registry brings in all of
// their components.
import cssValueInput from './entries/cssValueInput.js';
import datePicker from './entries/datePicker.js';
import dropdown from './entries/dropdown.js';
import inputText from './entries/inputText.js';
import { createRegistry } from './registry.js';

/** every registered component, by its NodeSpec type */
export const registry = createRegistry([dropdown, datePicker, inputText, cssValueInput]);
