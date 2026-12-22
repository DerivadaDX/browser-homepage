(() => {
  'use strict';

  const iconApiBaseUrl = 'https://icon.horse/icon/';
  const iconFetchTimeoutMilliseconds = 5000;
  const maximumIconByteLength = 128 * 1024;
  const maximumUploadedIconByteLength = 2 * 1024 * 1024;
  const maximumIconDataUrlLength = Math.ceil((maximumIconByteLength * 4) / 3) + 100;
  const normalizedIconSize = 64;
  const contrastSampleSize = 32;
  const minimumIconContrast = 2;
  const lowContrastThreshold = 0.8;
  const maximumChannelSpread = 12;
  const iconSchemes = new Map();
  const maximumCachedSchemes = 128;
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
      resolveLowContrastTheme,
    };
    return shortcutIconCacheApi;
  }

  function resolveLowContrastTheme(image, source) {
    if (iconSchemes.has(source)) {
      const cachedScheme = iconSchemes.get(source);
      return cachedScheme;
    }

    let scheme;
    try {
      scheme = analyzeIconContrast(image);
    } catch {
      // Canvas readback may be blocked or the image may be unavailable.
      return null;
    }

    if (iconSchemes.size >= maximumCachedSchemes) {
      const keys = iconSchemes.keys();
      const oldest = keys.next();
      iconSchemes.delete(oldest.value);
    }
    iconSchemes.set(source, scheme);
    return scheme;
  }

  function analyzeIconContrast(image) {
    const canvas = document.createElement('canvas');
    canvas.width = contrastSampleSize;
    canvas.height = contrastSampleSize;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      return null;
    }

    context.drawImage(image, 0, 0, contrastSampleSize, contrastSampleSize);
    const sample = context.getImageData(0, 0, contrastSampleSize, contrastSampleSize);
    const pixels = sample.data;
    const visibleWeight = measureMonochromeWeight(pixels);
    if (visibleWeight === 0) {
      return null;
    }

    const styles = window.getComputedStyle(document.documentElement);
    const lightBackground = styles.getPropertyValue('--panel-light');
    const darkBackground = styles.getPropertyValue('--panel-dark');
    const lightLoss = measureLowContrastWeight(context, image, pixels, lightBackground);
    const darkLoss = measureLowContrastWeight(context, image, pixels, darkBackground);
    const threshold = visibleWeight * lowContrastThreshold;
    if (lightLoss > threshold && darkLoss < threshold) {
      return 'light';
    }
    if (darkLoss > threshold && lightLoss < threshold) {
      return 'dark';
    }
    return null;
  }

  function measureMonochromeWeight(pixels) {
    let visibleWeight = 0;
    let hasTransparentBackground = false;
    for (let index = 0; index < pixels.length; index += 4) {
      const alpha = pixels[index + 3];
      if (alpha === 0) {
        hasTransparentBackground = true;
        continue;
      }

      // Ignore near-transparent edge pixels where RGB rounding can introduce color.
      if (alpha >= 32) {
        const red = pixels[index];
        const green = pixels[index + 1];
        const blue = pixels[index + 2];
        const brightest = Math.max(red, green, blue);
        const darkest = Math.min(red, green, blue);
        const channelSpread = brightest - darkest;
        const roundingAllowance = 255 / alpha;
        const allowedChannelSpread = maximumChannelSpread + roundingAllowance;
        if (channelSpread > allowedChannelSpread) {
          return 0;
        }
      }
      visibleWeight += alpha;
    }

    const monochromeWeight = hasTransparentBackground ? visibleWeight : 0;
    return monochromeWeight;
  }

  function measureLowContrastWeight(context, image, pixels, background) {
    context.fillStyle = background;
    context.fillRect(0, 0, contrastSampleSize, contrastSampleSize);
    const swatch = context.getImageData(0, 0, 1, 1);
    const backgroundLuminance = relativeLuminance(swatch.data, 0);
    context.drawImage(image, 0, 0, contrastSampleSize, contrastSampleSize);
    const composite = context.getImageData(0, 0, contrastSampleSize, contrastSampleSize);

    let lowContrastWeight = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const alpha = pixels[index + 3];
      if (alpha === 0) {
        continue;
      }

      const luminance = relativeLuminance(composite.data, index);
      const brighter = Math.max(luminance, backgroundLuminance);
      const darker = Math.min(luminance, backgroundLuminance);
      const contrast = (brighter + 0.05) / (darker + 0.05);
      if (contrast < minimumIconContrast) {
        lowContrastWeight += alpha;
      }
    }
    return lowContrastWeight;
  }

  function relativeLuminance(pixels, index) {
    const red = linearChannel(pixels[index]);
    const green = linearChannel(pixels[index + 1]);
    const blue = linearChannel(pixels[index + 2]);
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    return luminance;
  }

  function linearChannel(channel) {
    const value = channel / 255;
    const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    return linear;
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
