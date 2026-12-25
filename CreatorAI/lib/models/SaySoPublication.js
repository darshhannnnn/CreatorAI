import mongoose from 'mongoose';

const SaySoPublicationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  publicationId: { type: String, required: true, unique: true },
  contentId: { type: String, required: true },
  saySoClientId: { type: String, required: true },
  title: { type: String, required: true, maxlength: 200 },
  caption: { type: String, required: true },
  scheduledFor: { type: Date, required: true },
  timezone: { type: String, required: true },
  status: { type: String, required: true },
  platform: { type: String, default: 'facebook' },
  platformUrl: { type: String, default: null },
  publishedAt: { type: Date, default: null },
  lastCheckedAt: { type: Date, default: null }
}, { timestamps: true });

SaySoPublicationSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.models.SaySoPublication || mongoose.model('SaySoPublication', SaySoPublicationSchema);
