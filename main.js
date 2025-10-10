function main() {
  const links = Array.isArray(window.siteLinks) ? window.siteLinks : [];
  const grid = document.getElementById('shortcuts-container');

  if (!grid) {
    return;
  }

  renderShortcuts(links, grid);
}

function renderShortcuts(links, grid) {
  links.forEach((link) => {
    if (!link || !link.name || !link.url) {
      return;
    }

    const item = document.createElement('a');
    item.className = 'shortcut-item';
    item.href = link.url;
    item.target = '_blank';
    item.rel = 'noopener noreferrer';

    const tile = document.createElement('span');
    tile.className = 'shortcut-tile';

    const faviconNode = createFaviconNode(link);
    tile.appendChild(faviconNode);

    const label = document.createElement('span');
    label.className = 'shortcut-label';
    label.textContent = link.name;

    item.appendChild(tile);
    item.appendChild(label);

    grid.appendChild(item);
  });
}

function createFaviconNode(link) {
  const iconContainer = document.createElement('span');
  iconContainer.className = 'shortcut-icon';

  const faviconUrl = buildFaviconUrl(link.url, link.faviconUrl);
  if (faviconUrl) {
    const img = document.createElement('img');
    img.src = faviconUrl;
    img.alt = `Favicon de ${link.name}`;
    img.loading = 'lazy';
    img.onerror = () => {
      img.remove();
      iconContainer.textContent = (link.name || '?').charAt(0).toUpperCase();
    };

    iconContainer.appendChild(img);
  } else {
    iconContainer.textContent = (link.name || '?').charAt(0).toUpperCase();
  }

  return iconContainer;
}

function buildFaviconUrl(rawUrl, override) {
  if (override) {
    return override;
  }

  try {
    const parsed = new URL(rawUrl);
    const faviconUrl = `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(parsed.origin)}`;
    return faviconUrl;
  } catch (error) {
    return '';
  }
}

window.addEventListener('DOMContentLoaded', main);
