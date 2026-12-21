import mongoose, {Document, Schema} from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
   googleId?: string;
  reelsAppId: number;
  createdAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    passwordHash: {
      type: String,
      required: false,
    },

    googleId: {
      type: String,
      unique: true,
      sparse: true, // Allows multiple documents to have null values for googleId
    },

    reelsAppId: {
      type: Number,
      required: true,
      unique: true,
    },
  },
  {
    timestamps: true,
  },
);

const User = mongoose.model<IUser>('User', userSchema);

export default User;