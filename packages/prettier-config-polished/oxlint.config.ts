import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

export default {
  ...lint,
  extends: [ look ],
  // a prettier config is read by its default export
  rules:   { ...lint.rules, 'import/no-default-export': 'off' },
};
