import mongoose from 'mongoose';

const AssetSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 255 },
  kind: { type: String, enum: ['image', 'video', 'audio'], required: true, index: true },
  mimeType: { type: String, required: true },
  fileName: { type: String, required: true },
  size: { type: Number, required: true },
  storage: { type: String, enum: ['local', 'cloudinary'], default: 'local' },
  url: { type: String, default: null },
  publicId: { type: String, default: null },
  // Null means the asset lives in the creator's root vault.
  folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssetFolder', default: null, index: true },
}, { timestamps: true });

AssetSchema.index({ userId: 1, createdAt: -1 });
AssetSchema.index({ userId: 1, folderId: 1, createdAt: -1 });

export default mongoose.models.Asset || mongoose.model('Asset', AssetSchema);
