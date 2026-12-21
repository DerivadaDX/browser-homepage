module.exports = [
  {
    id: 'home',
    html: 'src/components/home/home.html',
    css: 'src/components/home/home.css',
    slot: '<app-main-component></app-main-component>',
  },
  {
    id: 'shortcuts',
    html: 'src/components/shortcuts/shortcuts.html',
    css: 'src/components/shortcuts/shortcuts.css',
    scripts: [
      'src/components/shortcuts/shortcut-context-menu.js',
      'src/components/shortcuts/shortcut-icon-cache.js',
      'src/components/shortcuts/shortcuts.js',
    ],
    assets: [
      'src/components/shortcuts/icons/plus.svg',
      'src/components/shortcuts/icons/pencil.svg',
      'src/components/shortcuts/icons/trash-2.svg',
      'src/components/shortcuts/icons/upload.svg',
      'src/components/shortcuts/icons/settings.svg',
      'src/components/shortcuts/icons/system.svg',
      'src/components/shortcuts/icons/light.svg',
      'src/components/shortcuts/icons/dark.svg',
      'src/components/shortcuts/icons/lucide-LICENSE.txt',
    ],
    slot: '<home-shortcuts></home-shortcuts>',
  },
];
