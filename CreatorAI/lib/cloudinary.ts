import { v2 as cloudinary } from 'cloudinary';

export const isCloudinaryConfigured = () => Boolean(
  process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
);

const configureCloudinary = () => {
  if (!isCloudinaryConfigured()) throw new Error('Cloudinary image storage is not configured');
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
};

export const uploadImageToCloudinary = (data: Buffer, folder: string) => new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
  configureCloudinary();
  cloudinary.uploader.upload_stream(
    { folder, resource_type: 'image' },
    (error, result) => error || !result ? reject(error || new Error('Cloudinary did not return an upload result')) : resolve(result),
  ).end(data);
});

export const deleteImageFromCloudinary = async (publicId: string) => {
  configureCloudinary();
  const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  if (!['ok', 'not found'].includes(result.result)) throw new Error('Cloudinary could not delete this image');
};
