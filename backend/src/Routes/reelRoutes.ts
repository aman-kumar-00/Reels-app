import {Router, Request, Response} from 'express';
import Like from '../Model/Like';
import mongoose from 'mongoose';
import Reel from '../Model/Reel';
import authMiddleware from '../Middleware/authMiddleware';

const router = Router();

// GET all reels
router.get(
  '/',
  async (req: Request, res: Response) => {
    try {
      const reels = await Reel.find()
        .sort({createdAt: -1})
        .lean();

      res.status(200).json({
        success: true,
        count: reels.length,
        data: reels,
      });
    } catch (error) {
      console.error(
        'Error fetching reels:',
        error,
      );

      res.status(500).json({
        success: false,
        message: 'Failed to fetch reels',
      });
    }
  },
);

// CREATE a reel
router.post(
  '/',
    authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const {
        title,
        videoUrl,
        publicId,
        description,
      } = req.body;

      if (!title || !videoUrl || !publicId) {
        res.status(400).json({
          success: false,
          message:
            'title, videoUrl and publicId are required',
        });

        return;
      }

      const reel = await Reel.create({
        title,
        videoUrl,
        publicId,
        description: description || '',
      });

      res.status(201).json({
        success: true,
        message: 'Reel created successfully',
        data: reel,
      });
    } catch (error) {
      console.error(
        'Error creating reel:',
        error,
      );

      res.status(500).json({
        success: false,
        message: 'Failed to create reel',
      });
    }
  },
);


// LIKE / UNLIKE a reel
router.post(
  '/:reelId/like',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const reelIdParam = req.params.reelId;
      const userIdParam = req.userId;

      if (
        typeof reelIdParam !== 'string' ||
        !mongoose.Types.ObjectId.isValid(reelIdParam)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid reel ID',
        });
      }

      if (
        typeof userIdParam !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userIdParam)
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
      }

      const reelId = new mongoose.Types.ObjectId(reelIdParam);
      const userId = new mongoose.Types.ObjectId(userIdParam);

      // Check whether reel exists
      const reel = await Reel.findById(reelId);

      if (!reel) {
        res.status(404).json({
          success: false,
          message: 'Reel not found',
        });
        return;
      }

      // Check whether user already liked this reel
      const existingLike = await Like.findOne({
        userId,
        reelId,
      });

      if (existingLike) {
        // Unlike
        await Like.deleteOne({
          _id: existingLike._id,
        });

        await Reel.updateOne(
          {_id: reelId},
          {$inc: {likes: -1}},
        );

        const updatedReel = await Reel.findById(reelId);

        res.status(200).json({
          success: true,
          liked: false,
          likes: updatedReel?.likes ?? 0,
          message: 'Reel unliked successfully',
        });

        return;
      }

      // Create new like
      try {
        await Like.create({
          userId,
          reelId,
        });
      } catch (error: any) {
        // Handle duplicate likes from simultaneous requests
        if (error.code === 11000) {
          res.status(200).json({
            success: true,
            liked: true,
            message: 'Reel already liked',
          });
          return;
        }

        throw error;
      }

      // Increase reel like count
      await Reel.updateOne(
        {_id: reelId},
        {$inc: {likes: 1}},
      );

      const updatedReel = await Reel.findById(reelId);

      res.status(200).json({
        success: true,
        liked: true,
        likes: updatedReel?.likes ?? 0,
        message: 'Reel liked successfully',
      });

    } catch (error) {
      console.error('LIKE ERROR:', error);

      res.status(500).json({
        success: false,
        message: 'Failed to update like',
      });
    }
  },
);

// CHECK whether current user liked a reel
router.get(
  '/:reelId/like',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const reelIdParam = req.params.reelId;
      const userIdParam = req.userId;

      if (
        typeof reelIdParam !== 'string' ||
        !mongoose.Types.ObjectId.isValid(reelIdParam)
      ) {
        res.status(400).json({
          success: false,
          message: 'Invalid reel ID',
        });
        return;
      }

      if (
        typeof userIdParam !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userIdParam)
      ) {
        res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
        return;
      }

      const reelId = new mongoose.Types.ObjectId(reelIdParam);
      const userId = new mongoose.Types.ObjectId(userIdParam);

      const like = await Like.findOne({
        userId,
        reelId,
      });

      res.status(200).json({
        success: true,
        liked: !!like,
      });

    } catch (error) {
      console.error('CHECK LIKE ERROR:', error);

      res.status(500).json({
        success: false,
        message: 'Failed to check like status',
      });
    }
  },
);



export default router;