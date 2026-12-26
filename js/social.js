// The official profiles: the game's footer (js/ui-hub.js) and every readable page (tools/page-shell.js) show these.
(function (root) {
  'use strict';
  const LIST = root.SOCIAL = [
    { name: 'TikTok', url: 'https://www.tiktok.com/@playstartingfive', svg: '<path fill="currentColor" d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.8 5.8 0 1 0 5 5.7V9a7.3 7.3 0 0 0 4.2 1.3V7.2a4.3 4.3 0 0 1-3.2-1.4z"/>' },
    { name: 'Instagram', url: 'https://www.instagram.com/playstartingfive', svg: '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.3" fill="currentColor"/>' },
    { name: 'YouTube', url: 'https://www.youtube.com/@playstartingfive', svg: '<rect x="2" y="5" width="20" height="14" rx="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M10 8.9v6.2l5.4-3.1z"/>' }
  ];
  root.socialHtml = cls => '<div class="' + cls + '">' + LIST.map(s => '<a href="' + s.url + '" target="_blank" rel="noopener" aria-label="' + s.name + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + s.svg + '</svg></a>').join('') + '</div>';
})(window);
