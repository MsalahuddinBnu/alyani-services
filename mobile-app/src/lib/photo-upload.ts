export const MAX_PHOTO_COUNT = 3;
export const MAX_PHOTO_DATA_URL_LENGTH = 1_400_000;

export async function resizePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / image.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    image.close();
    throw new Error("Photo resizing is not supported in this browser.");
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const jpeg = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not resize this photo."));
      },
      "image/jpeg",
      0.78,
    );
  });
  if (jpeg.size > 1_050_000) {
    throw new Error("This photo is still too large after resizing. Choose another image.");
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read this photo."));
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read this photo."));
    };
    reader.readAsDataURL(jpeg);
  });
  if (dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH) {
    throw new Error("This photo exceeds the upload limit after resizing.");
  }
  return dataUrl;
}

export async function resizePhotos(
  files: FileList,
  existingCount: number,
): Promise<string[]> {
  const selected = Array.from(files);
  if (existingCount + selected.length > MAX_PHOTO_COUNT) {
    throw new Error(`You can add up to ${MAX_PHOTO_COUNT} photos.`);
  }
  return Promise.all(selected.map(resizePhoto));
}
