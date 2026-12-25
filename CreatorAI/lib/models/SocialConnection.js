import mongoose from 'mongoose';
import { decryptToken, encryptToken, isEncrypted } from '../publishing/token-crypto';

const encryptedToken = {
  type: String,
  select: false,
  set: (value) => (value === null || value === undefined || isEncrypted(value) ? value : encryptToken(value)),
  get: (value) => (value === null || value === undefined ? value : decryptToken(value))
};

const SocialConnectionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    platform: { type: String, enum: ['facebook', 'instagram'], required: true },
    platformAccountId: { type: String, required: true },
    accountName: { type: String, default: null },
    username: { type: String, default: null },
    avatarUrl: { type: String, default: null },
    pageId: { type: String, required: true },
    pageName: { type: String, default: null },
    grantedScopes: { type: [String], default: [] },
    accessToken: encryptedToken,
    status: { type: String, enum: ['active', 'expired', 'disconnected', 'error'], default: 'active' },
    connectedAt: { type: Date, default: Date.now },
    lastError: { type: String, default: null }
  },
  {
    timestamps: true,
    toJSON: {
      getters: false,
      transform: (_doc, result) => {
        delete result.accessToken;
        return result;
      }
    }
  }
);

SocialConnectionSchema.index({ userId: 1, platform: 1, platformAccountId: 1 }, { unique: true });

export default mongoose.models.SocialConnection || mongoose.model('SocialConnection', SocialConnectionSchema);
