import mongoose from 'mongoose';

const PublishPostSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    connectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SocialConnection', required: true, index: true },
    platform: { type: String, enum: ['facebook', 'instagram'], required: true },
    title: { type: String, trim: true, maxlength: 200, default: '' },
    caption: { type: String, trim: true, maxlength: 5000, required: true },
    media: {
      type: [{ url: { type: String, required: true }, publicId: String, type: { type: String, enum: ['image'], default: 'image' }, order: { type: Number, default: 0 } }],
      default: []
    },
    scheduledFor: { type: Date, required: true, index: true },
    timezone: { type: String, required: true },
    status: { type: String, enum: ['draft', 'pending_approval', 'approved', 'queued', 'publishing', 'published', 'failed', 'cancelled'], default: 'draft', index: true },
    approval: { approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, approvedAt: { type: Date, default: null } },
    idempotencyKey: { type: String, required: true, unique: true },
    attempts: { type: Number, default: 0 },
    platformPostId: { type: String, default: null },
    platformUrl: { type: String, default: null },
    publishedAt: { type: Date, default: null },
    lastError: { category: String, message: String, at: Date }
  },
  { timestamps: true }
);

PublishPostSchema.index({ userId: 1, scheduledFor: 1 });

export default mongoose.models.PublishPost || mongoose.model('PublishPost', PublishPostSchema);
