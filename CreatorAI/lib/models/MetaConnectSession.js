import mongoose from 'mongoose';
import { decryptToken, encryptToken, isEncrypted } from '../publishing/token-crypto';

const encryptedCandidates = {
  type: String,
  select: false,
  set: (value) => (value === null || value === undefined || isEncrypted(value) ? value : encryptToken(value)),
  get: (value) => (value === null || value === undefined ? value : decryptToken(value))
};

const MetaConnectSessionSchema = new mongoose.Schema(
  {
    nonce: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    metaUserId: { type: String, default: null },
    metaUserName: { type: String, default: null },
    grantedScopes: { type: [String], default: [] },
    candidates: encryptedCandidates,
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

MetaConnectSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.MetaConnectSession || mongoose.model('MetaConnectSession', MetaConnectSessionSchema);
