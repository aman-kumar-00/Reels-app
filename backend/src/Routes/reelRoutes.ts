import { Router, Request, Response } from 'express';
import Like from '../Model/Like';
import Comment from '../Model/Comment';
import mongoose from 'mongoose';
import Reel from '../Model/Reel';
import authMiddleware from '../Middleware/authMiddleware';
import User from '../Model/User';
import cloudinary from '../config/cloudinary';
import ViewHistory from '../Model/ViewHistory';

const router = Router();

// GET all reels
router.get('/', async (req: Request, res: Response) => {
  try {
    const reels = await Reel.find()
      .populate({
        path: 'userId',
        select: 'name email',
      })
      .sort({ createdAt: -1 })
      .lean();

    // Calculate counts from the Comment collection so existing reels
    // and comments created before this feature are included.
    const commentCounts = await Comment.aggregate([
      {
        $group: {
          _id: '$reelId',
          count: { $sum: 1 },
        },
      },
    ]);

    const commentCountMap = new Map(
      commentCounts.map(item => [String(item._id), item.count]),
    );

    const reelsWithCommentCounts = reels.map(reel => ({
      ...reel,
      commentsCount: commentCountMap.get(String(reel._id)) ?? 0,
    }));

    res.status(200).json({
      success: true,
      count: reelsWithCommentCounts.length,
      data: reelsWithCommentCounts,
    });
  } catch (error) {
    console.error('Error fetching reels:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch reels',
    });
  }
});

// GET reels uploaded by the currently logged-in user//
router.get('/mine', authMiddleware, async (req: Request, res: Response) => {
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

    const reels = await Reel.find({
      userId: new mongoose.Types.ObjectId(userId),
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: reels.length,
      data: reels,
    });
  } catch (error) {
    console.error('FETCH MY REELS ERROR:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch your reels',
    });
  }
});

// GET a single reel by ID

// GET reels liked by the currently logged-in user
router.get('/liked', authMiddleware, async (req: Request, res: Response) => {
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

    const likes = await Like.find({
      userId: new mongoose.Types.ObjectId(userId),
    })
      .sort({ createdAt: -1 })
      .populate({
        path: 'reelId',
        select: 'title videoUrl description likes views createdAt',
      })
      .lean();

    const likedReels = likes
      .map(like => like.reelId)
      .filter(reel => reel !== null);

    return res.status(200).json({
      success: true,
      count: likedReels.length,
      data: likedReels,
    });
  } catch (error) {
    console.error('FETCH LIKED REELS ERROR:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch liked reels',
    });
  }
});

// CREATE a reel
router.post('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { title, videoUrl, publicId, description } = req.body;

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

    if (!title || !videoUrl || !publicId) {
      res.status(400).json({
        success: false,
        message: 'title, videoUrl and publicId are required',
      });

      return;
    }

    const reel = await Reel.create({
      title,
      videoUrl,
      publicId,
      description: description || '',
      userId: new mongoose.Types.ObjectId(userId),
    });

    res.status(201).json({
      success: true,
      message: 'Reel created successfully',
      data: reel,
    });
  } catch (error) {
    console.error('Error creating reel:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to create reel',
    });
  }
});

// DELETE a reel (only its owner can delete it)
router.delete(
  '/:reelId',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { reelId } = req.params;
      const userId = req.userId;

      if (
        typeof reelId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(reelId)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid reel ID',
        });
      }

      if (
        typeof userId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userId)
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
      }

      // Find the reel only if it belongs to the logged-in user
      const reel = await Reel.findOne({
        _id: reelId,
        userId: new mongoose.Types.ObjectId(userId),
      });

      if (!reel) {
        return res.status(404).json({
          success: false,
          message: 'Reel not found or you are not allowed to delete it',
        });
      }

      // Delete video from Cloudinary
      const cloudinaryResult = await cloudinary.uploader.destroy(
        reel.publicId,
        {
          resource_type: 'video',
        },
      );

      if (
        cloudinaryResult.result !== 'ok' &&
        cloudinaryResult.result !== 'not found'
      ) {
        return res.status(502).json({
          success: false,
          message: 'Failed to delete video from Cloudinary',
        });
      }

      // Remove related likes and comments
      await Like.deleteMany({ reelId: reel._id });
      await Comment.deleteMany({ reelId: reel._id });

      // Finally remove the reel from MongoDB
      await Reel.deleteOne({ _id: reel._id });

      return res.status(200).json({
        success: true,
        message: 'Reel deleted successfully',
      });
    } catch (error) {
      console.error('DELETE REEL ERROR:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to delete reel',
      });
    }
  },
);

// COUNT A REEL VIEW (public: logged-in and guest viewers)
router.post('/:reelId/view', async (req: Request, res: Response) => {
  try {
    const { reelId } = req.params;

    if (
      typeof reelId !== 'string' ||
      !mongoose.Types.ObjectId.isValid(reelId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid reel ID',
      });
    }

    const updatedReel = await Reel.findByIdAndUpdate(
      reelId,
      { $inc: { views: 1 } },
      {
        returnDocument: 'after',
        select: 'views',
      },
    );

    if (!updatedReel) {
      return res.status(404).json({
        success: false,
        message: 'Reel not found',
      });
    }

    return res.status(200).json({
      success: true,
      views: updatedReel.views,
    });
  } catch (error) {
    console.error('COUNT REEL VIEW ERROR:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to count reel view',
    });
  }
});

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

        await Reel.updateOne({ _id: reelId }, { $inc: { likes: -1 } });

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
      await Reel.updateOne({ _id: reelId }, { $inc: { likes: 1 } });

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

// SAVE OR UPDATE WATCH HISTORY
router.post(
  '/:reelId/history',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { reelId } = req.params;
      const userId = req.userId;

      if (
        typeof reelId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(reelId)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid reel ID',
        });
      }

      if (
        typeof userId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userId)
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
      }

      const reel = await Reel.findById(reelId).select('_id');

      if (!reel) {
        return res.status(404).json({
          success: false,
          message: 'Reel not found',
        });
      }

      await ViewHistory.findOneAndUpdate(
        {
          userId: new mongoose.Types.ObjectId(userId),
          reelId: new mongoose.Types.ObjectId(reelId),
        },
        {
          $set: {
            viewedAt: new Date(),
          },
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
        },
      );

      return res.status(200).json({
        success: true,
        message: 'Watch history updated',
      });
    } catch (error) {
      console.error('SAVE WATCH HISTORY ERROR:', error);

      return res.status(500).json({
        success: false,
        message: 'Failed to save watch history',
      });
    }
  },
);

// GET CURRENT USER'S WATCH HISTORY
router.get('/history', authMiddleware, async (req: Request, res: Response) => {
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

    const history = await ViewHistory.find({
      userId: new mongoose.Types.ObjectId(userId),
    })
      .sort({ viewedAt: -1 })
      .populate({
        path: 'reelId',
        select: 'title videoUrl description likes views createdAt userId',
        populate: {
          path: 'userId',
          select: 'name',
        },
      })
      .lean();

    const historyData = history
      .filter(item => item.reelId !== null)
      .map(item => ({
        ...item.reelId,
        viewedAt: item.viewedAt,
      }));

    return res.status(200).json({
      success: true,
      count: historyData.length,
      data: historyData,
    });
  } catch (error) {
    console.error('FETCH WATCH HISTORY ERROR:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch watch history',
    });
  }
});

// GET comments for a reel (public)
router.get('/:reelId/comments', async (req: Request, res: Response) => {
  try {
    const { reelId } = req.params;

    if (
      typeof reelId !== 'string' ||
      !mongoose.Types.ObjectId.isValid(reelId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid reel ID',
      });
    }

    const reel = await Reel.findById(reelId).select('_id');
    if (!reel) {
      return res.status(404).json({
        success: false,
        message: 'Reel not found',
      });
    }

    const comments = await Comment.find({ reelId })
      .populate('userId', 'name reelsAppId')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: comments.length,
      data: comments,
    });
  } catch (error) {
    console.error('FETCH COMMENTS ERROR:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch comments',
    });
  }
});

// CREATE a comment for a reel (authenticated)
router.post(
  '/:reelId/comments',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { reelId } = req.params;
      const userId = req.userId;
      const text =
        typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (
        typeof reelId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(reelId)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid reel ID',
        });
      }

      if (
        typeof userId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userId)
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
      }

      if (!text) {
        return res.status(400).json({
          success: false,
          message: 'Comment cannot be empty',
        });
      }

      if (text.length > 1000) {
        return res.status(400).json({
          success: false,
          message: 'Comment cannot exceed 1000 characters',
        });
      }

      const reel = await Reel.findById(reelId).select('_id');
      if (!reel) {
        return res.status(404).json({
          success: false,
          message: 'Reel not found',
        });
      }

      const comment = await Comment.create({
        reelId: new mongoose.Types.ObjectId(reelId),
        userId: new mongoose.Types.ObjectId(userId),
        text,
      });

      const populatedComment = await Comment.findById(comment._id)
        .populate('userId', 'name reelsAppId')
        .lean();

      const commentsCount = await Comment.countDocuments({ reelId });

      return res.status(201).json({
        success: true,
        message: 'Comment posted successfully',
        data: populatedComment,
        commentsCount,
      });
    } catch (error) {
      console.error('CREATE COMMENT ERROR:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to post comment',
      });
    }
  },
);

// DELETE a comment (authenticated; only the comment owner can delete it)
router.delete(
  '/:reelId/comments/:commentId',
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const { reelId, commentId } = req.params;
      const userId = req.userId;

      if (
        typeof reelId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(reelId) ||
        typeof commentId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(commentId)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid reel or comment ID',
        });
      }

      if (
        typeof userId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(userId)
      ) {
        return res.status(401).json({
          success: false,
          message: 'Invalid user ID',
        });
      }

      // Match all three fields so a user cannot delete another user's comment
      // or delete a comment belonging to a different reel.
      const comment = await Comment.findOneAndDelete({
        _id: commentId,
        reelId,
        userId,
      });

      if (!comment) {
        return res.status(404).json({
          success: false,
          message: 'Comment not found or you are not allowed to delete it',
        });
      }

      const commentsCount = await Comment.countDocuments({ reelId });

      return res.status(200).json({
        success: true,
        message: 'Comment deleted successfully',
        commentsCount,
      });
    } catch (error) {
      console.error('DELETE COMMENT ERROR:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to delete comment',
      });
    }
  },
);

export default router;
