// live frames against placeholders: `<frames> frames, <placeholders> placeholders`
(() =>
  `${ document.querySelectorAll('[data-screen] iframe').length } frames, ${ document.querySelectorAll('[data-placeholder]').length } placeholders`)();
