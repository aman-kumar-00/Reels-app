
import mongoose, {Document, Schema} from 'mongoose';

export interface IViewHistory extends Document {
  userId: mongoose.Types.ObjectId;
  reelId: mongoose.Types.ObjectId;
  viewedAt: Date;
}

const viewHistorySchema = new Schema<IViewHistory>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    reelId: {
      type: Schema.Types.ObjectId,
      ref: 'Reel',
      required: true,
    },

    viewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  },
);

// A user can have only one history entry per reel.
viewHistorySchema.index(
  {userId: 1, reelId: 1},
  {unique: true},
);

const ViewHistory = mongoose.model<IViewHistory>(
  'ViewHistory',
  viewHistorySchema,
);

export default ViewHistory;
