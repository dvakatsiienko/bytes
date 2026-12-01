import { afterEach } from 'vitest';
import { cleanup } from 'vitest-browser-react';

// the page's own stylesheet, so a row asserts what a user sees, never a class string
import './src/theme.css';

// browser mode runs every test in one page: a mounted tree outlives its test unless it is removed
afterEach(cleanup);
