import mongoose, {Document, Schema} from 'mongoose';

export interface IComment extends Document {
  userId: mongoose.Types.ObjectId;
  reelId: mongoose.Types.ObjectId;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

const commentSchema = new Schema<IComment>(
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
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
  },
  {timestamps: true},
);

commentSchema.index({reelId: 1, createdAt: -1});

const Comment = mongoose.model<IComment>('Comment', commentSchema);
export default Comment;
