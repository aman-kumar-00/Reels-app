
import {Request, Response, NextFunction} from 'express';
import jwt from 'jsonwebtoken';
import User from '../Model/User';

interface JwtPayload {
  userId: string;
}

const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // 1. Get Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: 'Authentication token is required',
      });
    }

    // 2. Check Bearer format
    const parts = authHeader.split(' ');

    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({
        success: false,
        message: 'Invalid authorization format',
      });
    }

    // 3. Verify JWT
    const decoded = jwt.verify(
      parts[1],
      process.env.JWT_SECRET as string,
    ) as JwtPayload;

    // 4. Check whether the user still exists
    const user = await User.findById(decoded.userId).select('_id');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Account no longer exists. Please sign in again.',
      });
    }

    // 5. Store verified user ID
    req.userId = user._id.toString();

    // 6. Continue to the route
    return next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    });
  }
};

export default authMiddleware;
