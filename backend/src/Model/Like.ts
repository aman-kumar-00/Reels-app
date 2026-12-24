
import mongoose, {Document, Schema} from 'mongoose';

export interface ILike extends Document {
  userId: mongoose.Types.ObjectId;
  reelId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const likeSchema = new Schema<ILike>(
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
  },
  {
    timestamps: true,
  },
);

// One user can like a reel only once.
likeSchema.index(
  {userId: 1, reelId: 1},
  {unique: true},
);

const Like = mongoose.model<ILike>('Like', likeSchema);

export default Like;
