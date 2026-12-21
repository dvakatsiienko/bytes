import { lint } from './src/lint.ts';
import { look } from './src/look.ts';

export default { ...lint, extends: [ look ] };
