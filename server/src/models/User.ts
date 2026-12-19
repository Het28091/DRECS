import { Schema, model, Document, Model } from 'mongoose';
import bcrypt from 'bcryptjs';

export type UserRole = 'citizen' | 'volunteer' | 'authority' | 'admin';

export interface IUser {
  verifiedAt?: Date;
  staffActiveAt?: Date;
  factor?: string;
  factorStep?: number;
  demoAccount?: boolean;
  sessionVersion: number;
  incidentReportDay?: string;
  incidentReportCount?: number;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
}

export type IUserDocument = IUser & Document & IUserMethods;

export type IUserModel = Model<IUserDocument, {}, IUserMethods>;

const userSchema = new Schema<IUserDocument, IUserModel, IUserMethods>(
  {
    verifiedAt: { type: Date, select: false },
    staffActiveAt: { type: Date, select: false },
    factor: { type: String, select: false },
    factorStep: { type: Number, select: false },
    demoAccount: { type: Boolean, select: false },
    sessionVersion: { type: Number, default: 0 },
    incidentReportDay: { type: String, select: false },
    incidentReportCount: { type: Number, default: 0, select: false },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ['citizen', 'volunteer', 'authority', 'admin'],
        message: '{VALUE} is not a valid role',
      },
      default: 'citizen',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  },
);

// Pre-save hook: Hash password if modified
userSchema.pre('save', async function () {
  if (this.isModified('password') && this.password) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

// Method: Compare candidate password with stored hash
userSchema.methods.comparePassword = async function (
  candidatePassword: string,
): Promise<boolean> {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = model<IUserDocument, IUserModel>('User', userSchema);
