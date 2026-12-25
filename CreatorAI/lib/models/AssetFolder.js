import mongoose from 'mongoose';

const AssetFolderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssetFolder', default: null, index: true },
}, { timestamps: true });

AssetFolderSchema.index({ userId: 1, parentId: 1, name: 1 }, { unique: true });

export default mongoose.models.AssetFolder || mongoose.model('AssetFolder', AssetFolderSchema);
