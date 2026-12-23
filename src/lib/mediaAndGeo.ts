export interface GeoCoords {
  lat: number;
  lng: number;
  accuracyMeters: number;
}

// Wraps browser Geolocation API in a Promise with a clear timeout
export function getCurrentPositionAsync(
  timeoutMs = 10000
): Promise<GeoCoords> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Geolocation is not supported on this device."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location permission was denied. Please allow location access to verify venue entry."
            )
          );
        } else if (err.code === err.TIMEOUT) {
          reject(new Error("Location request timed out. Try again."));
        } else {
          reject(new Error("Unable to fetch your current location."));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30000,
      }
    );
  });
}

// Compresses an uploaded image file to WebP (max 800px) aiming for small egress size
export async function compressImageToWebp(
  file: File,
  maxDimension = 800,
  targetMaxBytes = 65 * 1024
): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }

  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;

  let targetW = width;
  let targetH = height;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      targetW = maxDimension;
      targetH = Math.round((height / width) * maxDimension);
    } else {
      targetH = maxDimension;
      targetW = Math.round((width / height) * maxDimension);
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize image canvas.");
  }

  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  // Iteratively lower quality slightly if needed to stay near target byte budget
  let quality = 0.78;
  let blob: Blob | null = null;

  for (let i = 0; i < 5; i++) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", quality)
    );
    if (blob && blob.size <= targetMaxBytes) {
      return blob;
    }
    quality = Math.max(0.4, Number((quality - 0.1).toFixed(2)));
  }

  if (!blob) {
    throw new Error("Failed to compress image.");
  }
  return blob;
}