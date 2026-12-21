import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

export default {
  ...lint,
  extends:        [ look ],
  ignorePatterns: [ '.agents/**', '.claude/**' ],
};
