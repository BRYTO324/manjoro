import { Request, Response, NextFunction } from 'express';
import { Router } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, sendCreated, parsePagination } from '@utils/response.util';
import { authenticate } from '@middleware/auth.middleware';
import { validate } from '@middleware/validate.middleware';
import { uploadMedia, persistSingleUpload } from '@middleware/upload.middleware';
import { StorageFolder } from '@integrations/backblaze/backblaze.service';
import { uploadLimiter } from '@middleware/rateLimiter.middleware';
import { z } from 'zod';
import * as chatService from './chat.service';

// ─── Controller ───────────────────────────────────────────────────────────────

const getRooms = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await chatService.getMyRooms(authReq.user!.id, page, limit));
  } catch (err) { next(err); }
};

const sendMessage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const mediaUrl = (authReq as any).uploadedFile?.url;
    const msg = await chatService.sendMessage(authReq.user!.id, req.body.recipientId, req.body.text ?? '', mediaUrl);
    sendCreated(res, msg, 'Message sent');
  } catch (err) { next(err); }
};

const getMessages = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await chatService.getRoomMessages(authReq.user!.id, req.params.roomId, page, limit));
  } catch (err) { next(err); }
};

// ─── Routes ───────────────────────────────────────────────────────────────────

const router = Router();
router.use(authenticate);

router.get('/rooms', getRooms);

router.post(
  '/messages',
  uploadLimiter,
  uploadMedia.single('media'),
  persistSingleUpload(StorageFolder.CHAT_MEDIA),
  validate(
    z.object({
      body: z.object({
        recipientId: z.string().uuid(),
        text: z.string().max(2000).optional(),
      }).refine((b) => b.text || true, { message: 'Message or media required' }),
    }),
  ),
  sendMessage,
);

router.get(
  '/rooms/:roomId/messages',
  validate(z.object({ params: z.object({ roomId: z.string().uuid() }) })),
  getMessages,
);

export default router;
