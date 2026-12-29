import {OAuth2Client} from 'google-auth-library';
import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt, { SignOptions } from 'jsonwebtoken';

import User from '../Model/User';
import authMiddleware from '../Middleware/authMiddleware';
import mongoose from 'mongoose';
import Reel from '../Model/Reel';
import Like from '../Model/Like';
import Comment from '../Model/Comment';
import cloudinary from '../config/cloudinary';

const router = Router();

// REGISTER
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body;

    // 1. Check required fields
    if (!name || !email || !password) {
      res.status(400).json({
        success: false,
        message: 'Name, email and password are required',
      });
      return;
    }

    // 2. Check password length
    if (password.length < 6) {
      res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
      return;
    }

    // 3. Check whether email already exists
    const existingUser = await User.findOne({
      email: email.toLowerCase(),
    });

    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'Email already registered',
      });
      return;
    }

    // 4. Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // 5. Generate ReelsApp ID
    const reelsAppId = Math.floor(10000000000 + Math.random() * 90000000000);

    // 6. Create user
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      reelsAppId,
    });

    // 7. Send response
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        reelsAppId: user.reelsAppId,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to register user',
    });
  }
});

// LOGIN
router.post('/login', async (req: Request, res: Response) => {
  try {
    console.log('LOGIN BODY:', req.body);
    console.log('CONTENT TYPE:', req.headers['content-type']);

    const { email, password } = req.body ?? {};

    // 1. Check required fields
    if (!email || !password) {
      res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
      return;
    }

    // 2. Find user by email
    const user = await User.findOne({
      email: email.toLowerCase(),
    });

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
      return;
    }

    // 3. Compare entered password with stored hash
    const isPasswordCorrect = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordCorrect) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
      return;
    }

    // 4. Create JWT
    const tokenOptions: SignOptions = {
      expiresIn: process.env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    };

    const token = jwt.sign(
      {
        userId: user._id.toString(),
      },
      process.env.JWT_SECRET as string,
      tokenOptions,
    );

    // 5. Send response
    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          reelsAppId: user.reelsAppId,
        },
      },
    });
  } catch (error) {
    console.error('Login error:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to login',
    });
  }
});



// GOOGLE LOGIN
router.post('/google', async (req: Request, res: Response) => {
  try {
    const {idToken} = req.body;

    if (!idToken) {
      res.status(400).json({
        success: false,
        message: 'Google ID token is required',
      });
      return;
    }

    const webClientId = process.env.GOOGLE_WEB_CLIENT_ID;

    if (!webClientId) {
      console.error('GOOGLE_WEB_CLIENT_ID is missing');

      res.status(500).json({
        success: false,
        message: 'Google authentication is not configured',
      });
      return;
    }

    // 1. Verify Google ID token
    const googleClient = new OAuth2Client();

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: webClientId,
    });

    const payload = ticket.getPayload();

    if (
      !payload ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true
    ) {
      res.status(401).json({
        success: false,
        message: 'Invalid Google account or unverified email',
      });
      return;
    }

    const googleId = payload.sub;
    const email = payload.email.toLowerCase();
    const name = payload.name || email.split('@')[0];

    // 2. Find existing user by Google ID first
    let user = await User.findOne({googleId});

    // 3. If not found, check whether email already exists
    if (!user) {
      user = await User.findOne({email});

      if (user) {
        // Link the verified Google account to the existing user
        user.googleId = googleId;
        await user.save();
      } else {
        // 4. Create a new Google user
        const reelsAppId = Math.floor(
          10000000000 + Math.random() * 90000000000,
        );

        user = await User.create({
          name,
          email,
          googleId,
          reelsAppId,
        });
      }
    }

    // 5. Generate your existing JWT
    const tokenOptions: SignOptions = {
      expiresIn: process.env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    };

    const token = jwt.sign(
      {
        userId: user._id.toString(),
      },
      process.env.JWT_SECRET as string,
      tokenOptions,
    );

    // 6. Return the same response structure as normal login
    res.status(200).json({
      success: true,
      message: 'Google login successful',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          reelsAppId: user.reelsAppId,
        },
      },
    });
  } catch (error) {
    console.error('Google login error:', error);

    res.status(401).json({
      success: false,
      message: 'Google authentication failed',
    });
  }
});


// GET CURRENT USER
router.get('/me', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.userId).select('-passwordHash');

    if (!user) {
      res.status(404).json({
        success: false,
        message: 'User not found',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        reelsAppId: user.reelsAppId,
      },
    });
  } catch (error) {
    console.error('Get current user error:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to get user',
    });
  }
});


// /////////////////////////////////
//DELETE ACCOUNT  /////////////////

router.delete(
  '/delete-account',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const userId = req.userId;

      if (
        typeof userId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userId)
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
      }

      const userObjectId = new mongoose.Types.ObjectId(userId);

      // 1. Verify user exists
      const user = await User.findById(userObjectId);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      // 2. Find all reels uploaded by this user
      const userReels = await Reel.find({
        userId: userObjectId,
      }).select('_id publicId');

      const reelIds = userReels.map(reel => reel._id);

      // 3. Delete all uploaded videos from Cloudinary
      const cloudinaryResults = await Promise.all(
        userReels.map(reel =>
          cloudinary.uploader.destroy(reel.publicId, {
            resource_type: 'video',
          }),
        ),
      );

      // Stop if any video could not be deleted
      const failedDeletion = cloudinaryResults.some(
        result =>
          result.result !== 'ok' &&
          result.result !== 'not found',
      );

      if (failedDeletion) {
        return res.status(502).json({
          success: false,
          message:
            'Some videos could not be deleted. Account was not deleted. Please retry.',
        });
      }

      // 4. Delete MongoDB records in a transaction
      const session = await mongoose.startSession();

      try {
        await session.withTransaction(async () => {
          // Delete likes given by this user
          await Like.deleteMany(
            { userId: userObjectId },
            { session },
          );

          // Delete likes received by this user's reels
          if (reelIds.length > 0) {
            await Like.deleteMany(
              { reelId: { $in: reelIds } },
              { session },
            );

            // Delete comments on this user's reels
            await Comment.deleteMany(
              { reelId: { $in: reelIds } },
              { session },
            );

            // Delete uploaded reels
            await Reel.deleteMany(
              { userId: userObjectId },
              { session },
            );
          }

          // Delete comments written by this user on other reels
          await Comment.deleteMany(
            { userId: userObjectId },
            { session },
          );

          // Finally delete the user
          await User.deleteOne(
            { _id: userObjectId },
            { session },
          );
        });
      } finally {
        await session.endSession();
      }

      return res.status(200).json({
        success: true,
        message: 'Account and associated data deleted successfully',
      });
    } catch (error) {
      console.error('DELETE ACCOUNT ERROR:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to delete account. Please try again.',
      });
    }
  },
);





export default router;
