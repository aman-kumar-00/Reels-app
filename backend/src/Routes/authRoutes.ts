import {OAuth2Client} from 'google-auth-library';
import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt, { SignOptions } from 'jsonwebtoken';

import User from '../Model/User';
import authMiddleware from '../Middleware/authMiddleware';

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

export default router;
