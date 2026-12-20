(() => {
  'use strict';

  const iconApiBaseUrl = 'https://icon.horse/icon/';
  const iconFetchTimeoutMilliseconds = 5000;
  const maximumIconByteLength = 128 * 1024;
  const maximumUploadedIconByteLength = 2 * 1024 * 1024;
  const maximumIconDataUrlLength = Math.ceil((maximumIconByteLength * 4) / 3) + 100;
  const normalizedIconSize = 64;
  const supportedIconContentTypes = new Set([
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/vnd.microsoft.icon',
    'image/webp',
    'image/x-icon',
  ]);

  main();

  function main() {
    const applicationNamespace = resolveApplicationNamespace();
    const shortcutIconCacheApi = createShortcutIconCacheApi();

    applicationNamespace.shortcutIconCache = shortcutIconCacheApi;
    window.browserHomepage = applicationNamespace;
  }

  function resolveApplicationNamespace() {
    const existingApplicationNamespace = window.browserHomepage;
    const hasApplicationNamespace =
      typeof existingApplicationNamespace === 'object' && existingApplicationNamespace !== null;
    const applicationNamespace = hasApplicationNamespace ? existingApplicationNamespace : {};
    return applicationNamespace;
  }

  function createShortcutIconCacheApi() {
    const shortcutIconCacheApi = {
      createUploadedIconDataUrl,
      fetchCachedIconDataUrl,
      isValidCachedIconDataUrl,
    };
    return shortcutIconCacheApi;
  }

  async function createUploadedIconDataUrl(uploadedIconFile) {
    const validationErrorMessage = validateUploadedIconFile(uploadedIconFile);

    if (validationErrorMessage) {
      const invalidUploadResult = createUploadedIconResult(null, validationErrorMessage);
      return invalidUploadResult;
    }

    const uploadedIconObjectUrl = URL.createObjectURL(uploadedIconFile);

    try {
      const uploadedIconImage = await loadIconImage(uploadedIconObjectUrl);
      const normalizedIconBlob = await normalizeUploadedIcon(uploadedIconImage);
      const hasValidNormalizedIcon = validateIconBlob(normalizedIconBlob);

      if (!hasValidNormalizedIcon) {
        const invalidNormalizedIconResult = createUploadedIconResult(
          null,
          'The icon could not be processed. Choose another image.'
        );
        return invalidNormalizedIconResult;
      }

      const iconDataUrl = await convertBlobToDataUrl(normalizedIconBlob);
      const hasValidIconDataUrl = isValidCachedIconDataUrl(iconDataUrl);

      if (!hasValidIconDataUrl) {
        const invalidDataUrlResult = createUploadedIconResult(
          null,
          'The icon could not be processed. Choose another image.'
        );
        return invalidDataUrlResult;
      }

      const uploadedIconResult = createUploadedIconResult(iconDataUrl, null);
      return uploadedIconResult;
    } catch {
      const failedUploadResult = createUploadedIconResult(
        null,
        'The icon could not be processed. Choose another image.'
      );
      return failedUploadResult;
    } finally {
      URL.revokeObjectURL(uploadedIconObjectUrl);
    }
  }

  function validateUploadedIconFile(uploadedIconFile) {
    const hasFile = uploadedIconFile instanceof File;

    if (!hasFile) {
      return 'Choose an icon image.';
    }

    const normalizedContentType = uploadedIconFile.type.toLowerCase();
    const isSvgUpload = normalizedContentType === 'image/svg+xml';
    const isSupportedRasterImage = supportedIconContentTypes.has(normalizedContentType);
    const hasSupportedContentType = isSvgUpload || isSupportedRasterImage;

    if (!hasSupportedContentType) {
      return 'Choose a PNG, JPEG, WebP, GIF, ICO, or SVG image.';
    }

    const hasValidByteLength = uploadedIconFile.size > 0 && uploadedIconFile.size <= maximumUploadedIconByteLength;

    if (!hasValidByteLength) {
      return 'The icon must be 2 MiB or smaller.';
    }

    return null;
  }

  function loadIconImage(iconObjectUrl) {
    const iconImagePromise = new Promise((resolve, reject) => {
      const iconImage = new Image();

      iconImage.addEventListener('load', () => {
        resolve(iconImage);
      });
      iconImage.addEventListener('error', () => {
        const iconImageError = new Error('The uploaded icon could not be decoded.');
        reject(iconImageError);
      });
      iconImage.src = iconObjectUrl;
    });
    return iconImagePromise;
  }

  async function normalizeUploadedIcon(uploadedIconImage) {
    const normalizedIconCanvas = document.createElement('canvas');
    normalizedIconCanvas.width = normalizedIconSize;
    normalizedIconCanvas.height = normalizedIconSize;

    const canvasContext = normalizedIconCanvas.getContext('2d');

    if (!canvasContext) {
      return null;
    }

    const sourceWidth = uploadedIconImage.naturalWidth;
    const sourceHeight = uploadedIconImage.naturalHeight;
    const hasValidDimensions = sourceWidth > 0 && sourceHeight > 0;

    if (!hasValidDimensions) {
      return null;
    }

    const widthScale = normalizedIconSize / sourceWidth;
    const heightScale = normalizedIconSize / sourceHeight;
    const containedScale = Math.min(widthScale, heightScale);
    const destinationWidth = sourceWidth * containedScale;
    const destinationHeight = sourceHeight * containedScale;
    const destinationX = (normalizedIconSize - destinationWidth) / 2;
    const destinationY = (normalizedIconSize - destinationHeight) / 2;

    canvasContext.drawImage(uploadedIconImage, destinationX, destinationY, destinationWidth, destinationHeight);

    const normalizedIconBlob = await convertCanvasToPngBlob(normalizedIconCanvas);
    return normalizedIconBlob;
  }

  function convertCanvasToPngBlob(iconCanvas) {
    const iconBlobPromise = new Promise(resolve => {
      const resolveIconBlob = iconBlob => {
        resolve(iconBlob);
      };

      iconCanvas.toBlob(resolveIconBlob, 'image/png');
    });
    return iconBlobPromise;
  }

  function createUploadedIconResult(iconDataUrl, errorMessage) {
    const uploadedIconResult = { iconDataUrl, errorMessage };
    return uploadedIconResult;
  }

  async function fetchCachedIconDataUrl(shortcutUrl) {
    const iconApiUrl = createIconApiUrl(shortcutUrl);

    if (!iconApiUrl) {
      return null;
    }

    const abortController = new AbortController();
    const abortIconRequest = () => {
      abortController.abort();
    };
    const requestTimeoutId = window.setTimeout(abortIconRequest, iconFetchTimeoutMilliseconds);

    try {
      const iconResponse = await fetch(iconApiUrl, { signal: abortController.signal });
      const hasValidIconResponse = validateIconResponse(iconResponse);

      if (!hasValidIconResponse) {
        return null;
      }

      const iconBlob = await iconResponse.blob();
      const hasValidIconBlob = validateIconBlob(iconBlob);

      if (!hasValidIconBlob) {
        return null;
      }

      const iconDataUrl = await convertBlobToDataUrl(iconBlob);
      const hasValidIconDataUrl = isValidCachedIconDataUrl(iconDataUrl);
      const cachedIconDataUrl = hasValidIconDataUrl ? iconDataUrl : null;
      return cachedIconDataUrl;
    } catch {
      return null;
    } finally {
      window.clearTimeout(requestTimeoutId);
    }
  }

  function createIconApiUrl(shortcutUrl) {
    try {
      const parsedShortcutUrl = new URL(shortcutUrl);
      const isHttpUrl = parsedShortcutUrl.protocol === 'http:';
      const isHttpsUrl = parsedShortcutUrl.protocol === 'https:';
      const hasSupportedProtocol = isHttpUrl || isHttpsUrl;

      if (!hasSupportedProtocol) {
        return null;
      }

      const encodedHostname = encodeURIComponent(parsedShortcutUrl.hostname);
      const iconApiUrl = `${iconApiBaseUrl}${encodedHostname}`;
      return iconApiUrl;
    } catch {
      return null;
    }
  }

  function validateIconResponse(iconResponse) {
    const iconContentTypeHeader = iconResponse.headers.get('content-type');
    const iconContentType = normalizeContentType(iconContentTypeHeader);
    const hasSupportedContentType = supportedIconContentTypes.has(iconContentType);
    const contentLengthHeader = iconResponse.headers.get('content-length');
    const contentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : null;
    const hasOversizedContentLength = Number.isFinite(contentLength) && contentLength > maximumIconByteLength;
    const hasValidIconResponse = iconResponse.ok && hasSupportedContentType && !hasOversizedContentLength;
    return hasValidIconResponse;
  }

  function normalizeContentType(contentTypeHeader) {
    const contentTypeParts = contentTypeHeader ? contentTypeHeader.split(';') : [];
    const rawContentType = contentTypeParts[0] || '';
    const normalizedContentType = rawContentType.trim().toLowerCase();
    return normalizedContentType;
  }

  function validateIconBlob(iconBlob) {
    const hasIconBlob = iconBlob instanceof Blob;

    if (!hasIconBlob) {
      return false;
    }

    const normalizedBlobType = iconBlob.type.toLowerCase();
    const hasSupportedContentType = supportedIconContentTypes.has(normalizedBlobType);
    const hasValidByteLength = iconBlob.size > 0 && iconBlob.size <= maximumIconByteLength;
    const hasValidIconBlob = hasSupportedContentType && hasValidByteLength;
    return hasValidIconBlob;
  }

  function convertBlobToDataUrl(iconBlob) {
    const iconDataUrlPromise = new Promise((resolve, reject) => {
      const fileReader = new FileReader();

      fileReader.addEventListener('load', () => {
        const fileReaderResult = fileReader.result;
        const iconDataUrl = typeof fileReaderResult === 'string' ? fileReaderResult : null;
        resolve(iconDataUrl);
      });
      fileReader.addEventListener('error', () => {
        reject(fileReader.error);
      });
      fileReader.readAsDataURL(iconBlob);
    });
    return iconDataUrlPromise;
  }

  function isValidCachedIconDataUrl(value) {
    const hasStringValue = typeof value === 'string';

    if (!hasStringValue || value.length > maximumIconDataUrlLength) {
      return false;
    }

    const iconDataUrlPattern = /^data:image\/(?:gif|jpeg|png|vnd\.microsoft\.icon|webp|x-icon);base64,/i;
    const hasValidIconDataUrl = iconDataUrlPattern.test(value);
    return hasValidIconDataUrl;
  }
})();
