function main() {
  const links = Array.isArray(window.siteLinks) ? window.siteLinks : [];
  const grid = document.getElementById('shortcuts-container');

  if (!grid) {
    return;
  }

  grid.innerHTML = '';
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
    item.setAttribute('role', 'listitem');

    const faviconNode = createFaviconNode(link);

    const label = document.createElement('span');
    label.className = 'shortcut-label';
    label.textContent = link.name;

    item.appendChild(faviconNode);
    item.appendChild(label);

    grid.appendChild(item);
  });
}

function createFaviconNode(link) {
  const iconContainer = document.createElement('span');
  iconContainer.className = 'shortcut-icon';

  if (link.faviconUrl) {
    const img = document.createElement('img');
    img.src = link.faviconUrl;
    img.alt = `Favicon de ${link.name}`;
    img.loading = 'lazy';
    img.onerror = () => {
      img.remove();
      iconContainer.textContent = getInitial(link.name);
    };

    iconContainer.appendChild(img);
  } else {
    iconContainer.textContent = getInitial(link.name);
  }

  return iconContainer;
}

function getInitial(name) {
  const cleaned = (name || '?').trim();
  const initial = cleaned.charAt(0).toUpperCase() || '?';
  return initial;
}

window.addEventListener('DOMContentLoaded', main);
