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

    const column = document.createElement('div');
    column.className = 'column is-one-quarter-desktop is-one-third-tablet is-half-mobile';

    const anchor = document.createElement('a');
    anchor.className = 'shortcut-card box has-text-centered';
    anchor.href = link.url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';

    const faviconNode = createFaviconNode(link);
    anchor.appendChild(faviconNode);

    const title = document.createElement('p');
    title.className = 'title is-5 has-text-white';
    title.textContent = link.name;

    const subtitle = document.createElement('p');
    subtitle.className = 'subtitle is-6 has-text-grey-light';
    subtitle.textContent = link.subtitle || '';

    anchor.appendChild(title);
    anchor.appendChild(subtitle);

    column.appendChild(anchor);
    grid.appendChild(column);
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
